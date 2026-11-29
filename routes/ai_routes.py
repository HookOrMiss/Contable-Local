import asyncio
import os
import json
import logging
import uuid
import webbrowser
import threading
from aiohttp import web
from datetime import datetime, date, timedelta

from database.db import (
    get_connection,
    get_net_worth_summary,
    get_accounts,
    get_investments,
    get_transactions,
    get_financial_context_for_ai,
    clear_all_data,
    seed_demo_data,
    create_transfer,
    get_expenses_by_category,
    get_income_by_category,
    get_all_settings,
    set_setting,
    export_database_json,
    import_database_json,
    get_goals,
    get_goal_by_id,
    create_goal,
    update_goal,
    delete_goal,
    contribute_goal,
    get_historical_timeline,
    get_account_detail_stats,
    delete_chat_session,
    update_chat_session,
    get_chat_projects,
    create_chat_project,
    update_chat_project,
    delete_chat_project,
    create_backup,
    list_backups,
    restore_backup,
    delete_backup,
    get_cashflow_events,
    add_cashflow_event,
    delete_cashflow_event,
    get_monthly_cashflow_projection,
    BACKUP_DIR,
)
from services.knowledge_service import knowledge_service
from services.document_parser import document_parser
from services.profile_service import calculate_profile_data
from services.bank_import_service import bank_importer
from services.report_service import report_service
from services.news_service import news_service
from services.tool_service import tool_service
from services.recurrent_service import recurrent_service
from services.reminder_service import reminder_service
from services.investment_simulation_service import investment_simulation_service, SIMULATION_PRESETS
from services.simulation_hub_service import simulation_hub_service
from services.tax_simulation_service import tax_simulation_service
from services.ollama_service import detect_persona_from_query
from routes.shared import ollama_svc, logger

async def handle_chat_sessions(request):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM chat_sessions ORDER BY updated_at DESC;")
    sessions = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return web.json_response(sessions)

async def handle_create_chat_session(request):
    data = await request.json()
    session_id = data.get("id", f"session_{int(datetime.now().timestamp())}")
    title = data.get("title", "Nueva Consulta")
    persona = data.get("persona", "general")
    icon = data.get("icon", "smart_toy")
    project = data.get("project", "General")

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO chat_sessions (id, title, persona, icon, project)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            persona = excluded.persona,
            icon = excluded.icon,
            project = excluded.project,
            updated_at = CURRENT_TIMESTAMP;
    """, (session_id, title, persona, icon, project))
    conn.commit()
    conn.close()
    return web.json_response({"success": True, "session_id": session_id})

async def handle_chat_messages(request):
    session_id = request.query.get("session_id")
    if not session_id:
        return web.json_response({"error": "session_id required"}, status=400)

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM chat_messages WHERE session_id = ? ORDER BY id ASC;", (session_id,))
    messages = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return web.json_response(messages)

async def handle_inject_chat_audit(request):
    """
    Inyecta una auditoría ya realizada en el historial del chat:
    guarda el mensaje de solicitud del usuario y la respuesta forense completa del asistente,
    permitiendo continuar conversando fluidamente sobre las conclusiones obtenidas.
    """
    try:
        data = await request.json()
        title = data.get("title", "Auditoría IA")
        icon = data.get("icon", "psychology")
        persona = data.get("persona", "contable")
        project = data.get("project", "General")
        user_prompt = data.get("user_prompt", f"Solicito auditoría completa de {title}")
        assistant_analysis = data.get("assistant_analysis", "")

        if not assistant_analysis:
            return web.json_response({"success": False, "error": "No hay análisis para inyectar"}, status=400)

        session_id = data.get("session_id")
        if not session_id:
            import uuid
            session_id = f"audit_{uuid.uuid4().hex[:12]}"

        conn = get_connection()
        cursor = conn.cursor()

        if project:
            cursor.execute("SELECT id FROM chat_projects WHERE name = ?;", (project,))
            if not cursor.fetchone():
                cursor.execute("INSERT OR IGNORE INTO chat_projects (id, name, folder_path) VALUES (?, ?, '');", (f"proj_{session_id}", project))

        cursor.execute("""
            INSERT INTO chat_sessions (id, title, persona, icon, project, updated_at)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                persona = excluded.persona,
                icon = excluded.icon,
                project = excluded.project,
                updated_at = CURRENT_TIMESTAMP;
        """, (session_id, title, persona, icon, project))

        cursor.execute("""
            INSERT INTO chat_messages (session_id, role, content)
            VALUES (?, 'user', ?);
        """, (session_id, user_prompt))

        cursor.execute("""
            INSERT INTO chat_messages (session_id, role, content)
            VALUES (?, 'assistant', ?);
        """, (session_id, assistant_analysis))

        conn.commit()
        conn.close()

        return web.json_response({
            "success": True,
            "session_id": session_id,
            "title": title
        })
    except Exception as e:
        logger.error(f"Error inyectando auditoría en chat: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_parse_document(request):
    """
    Parsea documentos adjuntos (PDF de extractos bancarios, CSV de movimientos,
    hojas Excel .xlsx o archivos de texto) y extrae datos estructurados listos para el LLM.
    """
    try:
        reader = await request.multipart()
        field = await reader.next()
        if not field:
            return web.json_response({"success": False, "error": "No se recibió ningún archivo"}, status=400)
        
        filename = field.filename or "archivo_adjunto"
        file_bytes = await field.read()
        
        res = document_parser.parse_file(file_bytes, filename)
        return web.json_response(res)
    except Exception as e:
        logger.error(f"Error procesando documento adjunto: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_chat_stream(request):
    """
    Envía la respuesta de Ollama por streaming Server-Sent Events (SSE)
    guardando el mensaje del usuario y del asistente en la base de datos.
    """
    data = await request.json()
    session_id = data.get("session_id")
    user_message = data.get("message")
    persona = data.get("persona", "general")
    active_skills = data.get("skills", ["tax_spain", "math_finance", "treasury_budget", "fundamental_analysis"])
    attached_doc = data.get("attached_document")

    if not user_message:
        return web.json_response({"error": "message is required"}, status=400)

    document_context = ""
    if attached_doc:
        if isinstance(attached_doc, dict):
            document_context = attached_doc.get("extracted_content", "")
        elif isinstance(attached_doc, str):
            document_context = attached_doc

    conn = get_connection()
    cursor = conn.cursor()

    try:
        # Guardar mensaje del usuario (verificando que session_id exista para evitar IntegrityError)
        if session_id:
            session_id = str(session_id)
            cursor.execute("SELECT id FROM chat_sessions WHERE id = ?;", (session_id,))
            if not cursor.fetchone():
                auto_title = (user_message[:45] + "...") if len(user_message) > 45 else user_message
                cursor.execute(
                    "INSERT INTO chat_sessions (id, title, persona) VALUES (?, ?, ?);",
                    (session_id, auto_title, persona),
                )

            cursor.execute("""
                INSERT INTO chat_messages (session_id, role, content)
                VALUES (?, 'user', ?);
            """, (session_id, user_message))
            cursor.execute("UPDATE chat_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?;", (session_id,))
            conn.commit()

            # Obtener únicamente los últimos 8 mensajes para mantener la ventana ágil en 8GB VRAM
            cursor.execute("""
                SELECT role, content FROM (
                    SELECT id, role, content FROM chat_messages
                    WHERE session_id = ?
                    ORDER BY id DESC LIMIT 8
                ) ORDER BY id ASC;
            """, (session_id,))
            history = [{"role": r["role"], "content": r["content"]} for r in cursor.fetchall()]
        else:
            history = [{"role": "user", "content": user_message}]
    finally:
        conn.close()

    # Resolver rol efectivo y enrutar contexto financiero + skills específicas
    resolved_persona = detect_persona_from_query(user_message) if persona == "auto" else persona
    persona_skill_map = {
        "contable": ["treasury_budget"],
        "inversiones": ["math_finance", "fundamental_analysis"],
        "fiscal": ["tax_spain"],
        "trading": ["math_finance"],
    }
    if resolved_persona in persona_skill_map and len(active_skills) >= 4:
        routed_skills = persona_skill_map[resolved_persona]
    else:
        routed_skills = active_skills

    financial_context = get_financial_context_for_ai(persona=resolved_persona)
    knowledge_context = knowledge_service.get_relevant_knowledge(
        user_message, active_skills=routed_skills, max_chars=3500
    )

    response = web.StreamResponse(
        status=200,
        reason='OK',
        headers={
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*'
        }
    )
    await response.prepare(request)

    full_ai_response = []
    loop = asyncio.get_running_loop()
    token_queue: asyncio.Queue = asyncio.Queue()
    _SENTINEL = object()

    def stream_producer():
        try:
            for tok in ollama_svc.chat_stream(
                history,
                persona=resolved_persona,
                financial_context=financial_context,
                knowledge_context=knowledge_context,
                document_context=document_context,
            ):
                loop.call_soon_threadsafe(token_queue.put_nowait, ("token", tok))
        except Exception as exc:
            loop.call_soon_threadsafe(token_queue.put_nowait, ("error", str(exc)))
        finally:
            loop.call_soon_threadsafe(token_queue.put_nowait, ("done", _SENTINEL))

    try:
        producer_future = loop.run_in_executor(None, stream_producer)
        while True:
            kind, payload_val = await token_queue.get()
            if kind == "done":
                break
            if kind == "error":
                raise RuntimeError(payload_val)
            full_ai_response.append(payload_val)
            data_str = json.dumps({"token": payload_val})
            await response.write(f"data: {data_str}\n\n".encode('utf-8'))
        await producer_future

        # Enviar evento de finalización
        await response.write(b"data: {\"done\": true}\n\n")
    except Exception as e:
        logger.error(f"Error streaming chat: {e}")
        err_msg = json.dumps({"error": str(e)})
        await response.write(f"data: {err_msg}\n\n".encode('utf-8'))

    # Guardar la respuesta final de la IA en la base de datos
    ai_text = "".join(full_ai_response).strip()
    if session_id and ai_text:
        conn = get_connection()
        conn.execute("""
            INSERT INTO chat_messages (session_id, role, content)
            VALUES (?, 'assistant', ?);
        """, (session_id, ai_text))
        conn.commit()
        conn.close()

    return response

async def handle_quick_ai(request):
    """
    Respuesta rápida para el drawer / asistente flotante según la pantalla activa.
    """
    data = await request.json()
    user_query = data.get("query", "")
    screen = data.get("screen", "dashboard") # dashboard, cuentas, inversiones

    persona_map = {
        "dashboard": "quick_dashboard",
        "inversiones": "quick_inversiones",
        "cuentas": "quick_cuentas"
    }
    persona = persona_map.get(screen, "quick_dashboard")
    financial_context = get_financial_context_for_ai()
    knowledge_context = knowledge_service.get_relevant_knowledge(user_query)

    loop = asyncio.get_event_loop()
    def query_ollama():
        return ollama_svc.chat_complete(
            [{"role": "user", "content": user_query}],
            persona=persona,
            financial_context=financial_context,
            knowledge_context=knowledge_context
        )

    try:
        reply = await loop.run_in_executor(None, query_ollama)
        return web.json_response({"success": True, "reply": reply, "screen": screen})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_delete_chat_session(request):
    session_id = request.match_info.get("id")
    delete_chat_session(session_id)
    return web.json_response({"success": True})

async def handle_update_chat_session(request):
    session_id = request.match_info.get("id")
    data = await request.json()
    update_chat_session(
        session_id,
        title=data.get("title"),
        persona=data.get("persona"),
        icon=data.get("icon"),
        project=data.get("project")
    )
    return web.json_response({"success": True})

async def handle_get_chat_projects(request):
    projects = get_chat_projects()
    return web.json_response(projects)

async def handle_create_chat_project(request):
    data = await request.json()
    p_id = data.get("id", f"proj_{int(datetime.now().timestamp())}")
    name = data.get("name", "Nuevo Proyecto")
    folder_path = data.get("folder_path", "")
    create_chat_project(p_id, name, folder_path)
    return web.json_response({"success": True, "id": p_id})

async def handle_update_chat_project(request):
    p_id = request.match_info.get("id")
    data = await request.json()
    name = data.get("name")
    if name:
        update_chat_project(p_id, name)
    return web.json_response({"success": True})

async def handle_delete_chat_project(request):
    p_id = request.match_info.get("id")
    delete_chat_project(p_id)
    return web.json_response({"success": True})


async def handle_detect_persona(request):
    """Detecta automáticamente el rol/persona de IA según el contenido del mensaje."""
    data = await request.json()
    msg = data.get("message", "")
    detected = detect_persona_from_query(msg)
    names = {
        "fiscal": "Estratega Fiscal",
        "inversiones": "Broker & Inversiones",
        "contable": "Contable Personal",
        "trading": "Tutor Trading & Estrategia",
        "general": "General",
    }
    return web.json_response({"persona": detected, "name": names.get(detected, "General")})


async def handle_get_tools(request):
    try:
        tools = tool_service.get_available_tools()
        return web.json_response({"tools": tools})
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)

async def handle_execute_tool(request):
    try:
        body = await request.json()
        tool_id = body.get("tool_id")
        params = body.get("parameters", {})
        result = tool_service.execute_tool(tool_id, params)
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error ejecutando herramienta {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)



async def handle_ai_warmup(request):
    """Precarga el modelo de Ollama en VRAM al entrar en la aplicación."""
    try:
        loop = asyncio.get_running_loop()
        warmed = await loop.run_in_executor(None, ollama_svc.warmup)
        return web.json_response({"success": True, "warmed": bool(warmed)})
    except Exception as e:
        return web.json_response({"success": False, "warmed": False, "error": str(e)})


def register_routes(app):
    app.router.add_post("/api/ai/warmup", handle_ai_warmup)
    app.router.add_get("/api/chat/sessions", handle_chat_sessions)
    app.router.add_post("/api/chat/sessions", handle_create_chat_session)
    app.router.add_delete("/api/chat/sessions/{id}", handle_delete_chat_session)
    app.router.add_patch("/api/chat/sessions/{id}", handle_update_chat_session)
    app.router.add_get("/api/chat/projects", handle_get_chat_projects)
    app.router.add_post("/api/chat/projects", handle_create_chat_project)
    app.router.add_patch("/api/chat/projects/{id}", handle_update_chat_project)
    app.router.add_delete("/api/chat/projects/{id}", handle_delete_chat_project)
    app.router.add_get("/api/chat/messages", handle_chat_messages)
    app.router.add_post("/api/chat/inject-audit", handle_inject_chat_audit)
    app.router.add_post("/api/chat/stream", handle_chat_stream)
    app.router.add_post("/api/chat/parse-document", handle_parse_document)
    app.router.add_post("/api/quick-ai", handle_quick_ai)
    app.router.add_post("/api/auto-detect-persona", handle_detect_persona)
    app.router.add_get("/api/tools", handle_get_tools)
    app.router.add_post("/api/tools/execute", handle_execute_tool)
