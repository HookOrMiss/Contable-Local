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
    init_db,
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
    BACKUP_DIR
)
from services.ollama_service import OllamaService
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

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("AuraServer")

ollama_svc = OllamaService()

# --- Handlers de la API ---

async def handle_status(request):
    status = ollama_svc.check_connection()
    return web.json_response(status)

async def handle_set_model(request):
    data = await request.json()
    model = data.get("model")
    if model:
        ollama_svc.model = model
        conn = get_connection()
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('ollama_model', ?)", (model,))
        conn.commit()
        conn.close()
        return web.json_response({"success": True, "active_model": model})
    return web.json_response({"error": "No model specified"}, status=400)

async def handle_summary(request):
    summary = get_net_worth_summary()
    return web.json_response(summary)

async def handle_get_accounts(request):
    accounts = get_accounts()
    return web.json_response(accounts)

async def handle_create_account(request):
    data = await request.json()
    name = data.get("name")
    acc_type = data.get("type", "checking")
    balance = float(data.get("balance", 0.0))
    interest_rate = float(data.get("interest_rate", 0.0))
    goal_amount = float(data.get("goal_amount", 0.0))
    color = data.get("color", "#4edea3")
    icon = data.get("icon", "account_balance")

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO accounts (name, type, balance, currency, interest_rate, goal_amount, is_active, color, icon)
        VALUES (?, ?, ?, 'EUR', ?, ?, 1, ?, ?);
    """, (name, acc_type, balance, interest_rate, goal_amount, color, icon))
    conn.commit()
    new_id = cursor.lastrowid
    conn.close()
    return web.json_response({"success": True, "id": new_id})

async def handle_get_investments(request):
    investments = get_investments()
    return web.json_response(investments)

POPULAR_ASSETS_CATALOG = {
    "VWCE": {"name": "Vanguard FTSE All-World UCITS ETF (Acc)", "asset_type": "etf", "price": 132.50},
    "SMH": {"name": "VanEck Semiconductor ETF", "asset_type": "etf", "price": 248.80},
    "DRAM": {"name": "Defiance Memory & Storage ETF", "asset_type": "etf", "price": 29.40},
    "EUV": {"name": "Defiance Lithography & Semi Equip ETF", "asset_type": "etf", "price": 34.20},
    "SPY": {"name": "SPDR S&P 500 ETF Trust", "asset_type": "etf", "price": 585.10},
    "QQQ": {"name": "Invesco QQQ Trust (Nasdaq 100)", "asset_type": "etf", "price": 508.30},
    "VUAA": {"name": "Vanguard S&P 500 UCITS ETF (Acc)", "asset_type": "etf", "price": 104.20},
    "EQAC": {"name": "Amundi Nasdaq 100 UCITS ETF", "asset_type": "etf", "price": 45.60},
    "AGGH": {"name": "iShares Global Aggregate Bond (EUR Hedged)", "asset_type": "bond", "price": 4.85},
    "IWDA": {"name": "iShares Core MSCI World UCITS ETF", "asset_type": "etf", "price": 98.40},
    "EMIM": {"name": "iShares Core MSCI Emerging Markets IMI", "asset_type": "etf", "price": 34.10},
    "QDVE": {"name": "iShares S&P 500 Information Technology Sector", "asset_type": "etf", "price": 28.50},
    "VVSM": {"name": "VanEck Semiconductor UCITS ETF EUR", "asset_type": "etf", "price": 44.20},
    "IBEX": {"name": "IBEX 35 TR ETF", "asset_type": "etf", "price": 11600.00},
    "BTC": {"name": "Bitcoin (Spot / MiCA)", "asset_type": "crypto", "price": 89500.00},
    "ETH": {"name": "Ethereum (Spot / MiCA)", "asset_type": "crypto", "price": 3150.00},
    "SOL": {"name": "Solana (Spot / MiCA)", "asset_type": "crypto", "price": 215.00},
    "NVDA": {"name": "NVIDIA Corporation", "asset_type": "stock", "price": 138.25},
    "AAPL": {"name": "Apple Inc.", "asset_type": "stock", "price": 210.50},
    "MSFT": {"name": "Microsoft Corporation", "asset_type": "stock", "price": 395.00},
    "GOOGL": {"name": "Alphabet Inc. (Google)", "asset_type": "stock", "price": 165.40},
    "AMZN": {"name": "Amazon.com Inc.", "asset_type": "stock", "price": 192.10},
    "META": {"name": "Meta Platforms Inc.", "asset_type": "stock", "price": 545.00},
    "TSLA": {"name": "Tesla Inc.", "asset_type": "stock", "price": 295.00},
    "ASML": {"name": "ASML Holding N.V.", "asset_type": "stock", "price": 680.00},
    "TSM": {"name": "Taiwan Semiconductor Manufacturing Co.", "asset_type": "stock", "price": 175.00},
    "SAN": {"name": "Banco Santander S.A.", "asset_type": "stock", "price": 4.45},
    "BBVA": {"name": "Banco Bilbao Vizcaya Argentaria S.A.", "asset_type": "stock", "price": 9.20},
    "ITX": {"name": "Inditex S.A. (Zara)", "asset_type": "stock", "price": 51.50},
    "IBE": {"name": "Iberdrola S.A.", "asset_type": "stock", "price": 13.80}
}

async def handle_get_investments_catalog(request):
    """Devuelve el catálogo de activos de referencia enriquecido con los precios de la cartera del usuario."""
    catalog = dict(POPULAR_ASSETS_CATALOG)
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT symbol, name, asset_type, current_price, avg_buy_price FROM investments;")
    for row in cursor.fetchall():
        sym = row["symbol"].upper()
        catalog[sym] = {
            "name": row["name"],
            "asset_type": row["asset_type"],
            "price": float(row["current_price"] or row["avg_buy_price"] or 100.0)
        }
    conn.close()
    return web.json_response(catalog)

async def handle_create_investment(request):
    data = await request.json()
    symbol = data.get("symbol", "").strip().upper()
    name = data.get("name", "").strip() or symbol
    asset_type = data.get("asset_type", "stock")
    quantity = float(data.get("quantity", 0))
    avg_buy_price = float(data.get("avg_buy_price", 0))
    current_price = float(data.get("current_price", avg_buy_price))
    allocation_target = float(data.get("allocation_target", 0))
    notes = data.get("notes", "")
    account_id = data.get("account_id")
    purchase_date = data.get("purchase_date") or datetime.now().strftime("%Y-%m-%d")

    if not symbol or quantity <= 0 or avg_buy_price <= 0:
        return web.json_response({"success": False, "error": "Datos incompletos: introduce símbolo, cantidad y precio válidos"}, status=400)

    conn = get_connection()
    cursor = conn.cursor()

    # Si el activo ya existe en cartera, promediar la posición de forma inteligente
    cursor.execute("SELECT * FROM investments WHERE UPPER(symbol) = UPPER(?)", (symbol,))
    existing = cursor.fetchone()

    if existing:
        inv = dict(existing)
        old_qty = float(inv["quantity"])
        old_avg = float(inv["avg_buy_price"])
        new_qty = round(old_qty + quantity, 6)
        new_avg = round(((old_qty * old_avg) + (quantity * avg_buy_price)) / new_qty, 4) if new_qty > 0 else avg_buy_price
        target = allocation_target if allocation_target > 0 else float(inv.get("allocation_target") or 0)
        
        cursor.execute("""
            UPDATE investments
            SET quantity = ?, avg_buy_price = ?, current_price = ?, allocation_target = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (new_qty, new_avg, current_price, target, notes or inv.get("notes", ""), inv["id"]))
        inv_id = inv["id"]
        is_update = True
    else:
        cursor.execute("""
            INSERT INTO investments (symbol, name, asset_type, quantity, avg_buy_price, current_price, currency, allocation_target, notes)
            VALUES (?, ?, ?, ?, ?, ?, 'EUR', ?, ?);
        """, (symbol, name, asset_type, quantity, avg_buy_price, current_price, allocation_target, notes))
        inv_id = cursor.lastrowid
        is_update = False

    # Si se seleccionó una cuenta de cargo, descontar fondos y asentar transacción contable
    total_spent = round(quantity * avg_buy_price, 2)
    if account_id and total_spent > 0:
        cursor.execute("SELECT id, name FROM accounts WHERE id = ?", (account_id,))
        acc = cursor.fetchone()
        if acc:
            cursor.execute("""
                INSERT INTO transactions (account_id, amount, type, category, description, date)
                VALUES (?, ?, 'expense', 'Inversión', ?, ?);
            """, (account_id, total_spent, f"Compra {quantity} {symbol} a {avg_buy_price} €", purchase_date))
            cursor.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?;", (total_spent, account_id))

    conn.commit()
    conn.close()
    return web.json_response({
        "success": True,
        "id": inv_id,
        "symbol": symbol,
        "is_update": is_update,
        "total_spent": total_spent
    })

async def handle_get_transactions(request):
    limit = int(request.query.get("limit", 50))
    txs = get_transactions(limit=limit)
    return web.json_response(txs)

async def handle_create_transaction(request):
    data = await request.json()
    account_id = data.get("account_id")
    tx_type = data.get("type", "expense") # 'income', 'expense'
    amount = float(data.get("amount", 0))
    category = data.get("category", "General")
    description = data.get("description", "")
    date_val = data.get("date", datetime.now().strftime("%Y-%m-%d"))

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO transactions (account_id, type, amount, category, description, date)
        VALUES (?, ?, ?, ?, ?, ?);
    """, (account_id, tx_type, amount, category, description, date_val))

    # Actualizar balance de la cuenta si está asociada
    if account_id:
        delta = amount if tx_type == "income" else -amount
        cursor.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?;", (delta, account_id))

    conn.commit()
    new_id = cursor.lastrowid
    conn.close()
    return web.json_response({"success": True, "id": new_id})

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

    # Guardar mensaje del usuario
    if session_id:
        cursor.execute("""
            INSERT INTO chat_messages (session_id, role, content)
            VALUES (?, 'user', ?);
        """, (session_id, user_message))
        cursor.execute("UPDATE chat_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?;", (session_id,))
        conn.commit()

        # Obtener historial de la sesión para contexto de conversación
        cursor.execute("""
            SELECT role, content FROM chat_messages 
            WHERE session_id = ? 
            ORDER BY id ASC LIMIT 20;
        """, (session_id,))
        history = [{"role": r["role"], "content": r["content"]} for r in cursor.fetchall()]
    else:
        history = [{"role": "user", "content": user_message}]

    conn.close()

    # Contexto financiero actualizado de la base de datos y de la base de conocimiento
    financial_context = get_financial_context_for_ai()
    knowledge_context = knowledge_service.get_relevant_knowledge(user_message, active_skills=active_skills)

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
    loop = asyncio.get_event_loop()

    def generate_tokens():
        return list(ollama_svc.chat_stream(
            history,
            persona=persona,
            financial_context=financial_context,
            knowledge_context=knowledge_context,
            document_context=document_context
        ))

    try:
        # Ejecutar en hilo para no bloquear el bucle de eventos async
        tokens = await loop.run_in_executor(None, generate_tokens)
        for token in tokens:
            full_ai_response.append(token)
            data_str = json.dumps({"token": token})
            await response.write(f"data: {data_str}\n\n".encode('utf-8'))
        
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

async def handle_delete_transaction(request):
    tx_id = request.match_info.get("id")
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT account_id, type, amount FROM transactions WHERE id = ?", (tx_id,))
    tx = cursor.fetchone()
    if tx:
        acc_id = tx["account_id"]
        t_type = tx["type"]
        amt = float(tx["amount"])
        # Revertir saldo: si era gasto (-amt), sumamos +amt; si era ingreso (+amt), restamos -amt
        delta = amt if t_type == "expense" else -amt
        cursor.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (delta, acc_id))
        cursor.execute("DELETE FROM transactions WHERE id = ?", (tx_id,))
        conn.commit()
    conn.close()
    return web.json_response({"success": True})

async def handle_delete_investment(request):
    inv_id = request.match_info.get("id")
    conn = get_connection()
    conn.execute("DELETE FROM investments WHERE id = ?", (inv_id,))
    conn.commit()
    conn.close()
    return web.json_response({"success": True})

async def handle_investment_ai_analysis(request):
    symbol = request.match_info.get("symbol", "").strip()
    if not symbol:
        return web.json_response({"success": False, "error": "Símbolo no especificado"}, status=400)
    
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT *,
               (quantity * current_price) as current_val,
               (quantity * avg_buy_price) as cost_val,
               ((quantity * current_price) - (quantity * avg_buy_price)) as profit,
               CASE WHEN avg_buy_price > 0 THEN (((current_price - avg_buy_price) / avg_buy_price) * 100) ELSE 0 END as return_pct
        FROM investments
        WHERE UPPER(symbol) = UPPER(?)
    """, (symbol,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        inv = {
            "symbol": symbol.upper(),
            "name": symbol.upper(),
            "asset_type": "etf" if any(k in symbol.upper() for k in ["VWCE", "SMH", "EUV", "DRAM", "SPY", "QQQ", "IBEX", "AGGH"]) else "stock",
            "quantity": 0,
            "avg_buy_price": 0.0,
            "current_price": 100.0,
            "current_val": 0.0,
            "cost_val": 0.0,
            "profit": 0.0,
            "return_pct": 0.0
        }
    else:
        inv = dict(row)

    summary = get_net_worth_summary()
    total_invested = summary.get("invested_value", 0.0)
    net_worth = summary.get("net_worth", 0.0)
    
    weight_portfolio = round((inv["current_val"] / total_invested * 100), 1) if total_invested > 0 else 0.0
    weight_networth = round((inv["current_val"] / net_worth * 100), 1) if net_worth > 0 else 0.0
    
    knowledge_context = knowledge_service.get_relevant_knowledge(
        f"estrategia broker {inv['name']} {inv['symbol']} fiscalidad dca rebalanceo acciones etf bogleheads",
        active_skills=["tax_spain", "math_finance"]
    )
    
    financial_context = f"""
DATOS DEL ACTIVO AUDITADO:
- Ticker: {inv['symbol']} ({inv['name']})
- Tipo: {inv['asset_type'].upper()}
- Cantidad en cartera: {inv['quantity']} títulos
- Precio medio de adquisición: €{inv['avg_buy_price']:,.2f}
- Cotización de mercado actual: €{inv['current_price']:,.2f}
- Valor total posición: €{inv['current_val']:,.2f}
- Coste base desembolsado: €{inv['cost_val']:,.2f}
- Plusvalía / Minusvalía latente: €{inv['profit']:+,.2f} ({inv['return_pct']:+.2f}%)
- Peso en cartera de inversión: {weight_portfolio}%
- Peso sobre patrimonio neto total: {weight_networth}%
- Patrimonio neto global del usuario: €{net_worth:,.2f}
- Liquidez total en cuentas bancarias: €{summary.get('liquid_cash', 0.0):,.2f}
"""
    
    prompt = f"""
Actúa como Gestor Cuantitativo Senior y Asesor Financiero experto en fiscalidad española.
Realiza un informe de diagnóstico y recomendación táctica para la posición en {inv['symbol']} ({inv['name']}).

Estructura tu respuesta exactamente en estas 4 secciones en Markdown claro, redactando párrafos fluidos y profesionales:

### 1. Diagnóstico Cuantitativo de la Posición
- Análisis de rentabilidad: evalúa la plusvalía/minusvalía de €{inv['profit']:+,.2f} ({inv['return_pct']:+.2f}%) y el margen entre el precio medio de compra (€{inv['avg_buy_price']:,.2f}) y el precio de mercado actual (€{inv['current_price']:,.2f}).
- Concentración y diversificación: evalúa si el peso del {weight_portfolio}% en la cartera y {weight_networth}% en el patrimonio neto es prudente o representa un riesgo de concentración.

### 2. Factores Clave & Puntos de Inflexión
- Puntos de inflexión técnica (niveles de soporte y resistencia relevantes para el activo).
- Factores macro y fundamentales específicos: volatilidad del activo ({inv['asset_type']}), riesgo divisa si cotiza fuera de EUR, y correlación con el ciclo económico.

### 3. Operaciones Recomendadas & Justificación (¿Qué hacer y por qué?)
- Define la estrategia óptima: ¿Aportación periódica (DCA) para acumular y promediar precio a la baja?, ¿Mantener (Hold) sin tocar?, o ¿Rebalancear con nuevas aportaciones?
- Justificación matemática: explica cómo beneficia promediar a la baja si está en corrección o consolidar plusvalías si excede su peso objetivo.
- Justificación fiscal (España - OBLIGATORIO): REGLA ESTRICTA: En España los ETFs (como VWCE, SMH, EUV, etc.) NO cuentan con régimen de traspaso exento (Art. 94 LIRPF no aplica a ETFs); cualquier venta tributa en el IRPF al 19%-28%. Por ello, la estrategia de rebalanceo óptima es aportar nuevo ahorro a activos rezagados, EVITANDO vender ETFs con plusvalías. Si se generaran minusvalías, recuerda que la regla de los 2 meses (Art. 33.5.f) impide compensar pérdidas si se recompra el mismo valor en los 2 meses anteriores o posteriores. NUNCA califiques las criptomonedas como activos defensivos ni digas que un ETF unhedged carece de riesgo divisa porque cotice en EUR.

### 4. Veredicto Táctico
**VEREDICTO: [ZONA DCA COMPRA] / [MANTENER (HOLD)] / [REBALANCEO TÁCTICO]**
Resumen de 1-2 líneas concluyentes para el inversor.

REGLA CRÍTICA: Escribe párrafos continuos y limpios sin saltos de línea arbitrarios entre palabras.
"""
    
    try:
        loop = asyncio.get_event_loop()
        analysis_text = await loop.run_in_executor(
            None, 
            lambda: ollama_svc.chat_complete(
                prompt, 
                persona="inversiones", 
                financial_context=financial_context, 
                knowledge_context=knowledge_context
            )
        )
    except Exception as e:
        logging.error(f"Error generando análisis IA de activo: {e}")
        analysis_text = f"No se pudo completar el análisis en tiempo real debido a: {str(e)}"
    
    # Extraer veredicto
    verdict = "MANTENER (HOLD)"
    up = analysis_text.upper()
    if "ZONA DCA COMPRA" in up or "COMPRA" in up or "DCA" in up:
        verdict = "ZONA DCA COMPRA"
    elif "REBALANCEO" in up:
        verdict = "REBALANCEO TÁCTICO"
    elif "MANTENER" in up or "HOLD" in up:
        verdict = "MANTENER (HOLD)"
        
    return web.json_response({
        "success": True,
        "symbol": inv["symbol"],
        "name": inv["name"],
        "verdict": verdict,
        "analysis": analysis_text,
        "metrics": {
            "weight_portfolio": weight_portfolio,
            "weight_networth": weight_networth,
            "current_val": inv["current_val"],
            "cost_val": inv["cost_val"],
            "profit": inv["profit"],
            "return_pct": inv["return_pct"]
        }
    })

async def handle_investment_dca_buy(request):
    symbol = request.match_info.get("symbol", "").strip()
    try:
        data = await request.json()
        add_qty = float(data.get("quantity", 0))
        buy_price = float(data.get("buy_price", 0))
        account_id = data.get("account_id")
    except Exception:
        return web.json_response({"success": False, "error": "Datos inválidos"}, status=400)
    
    if add_qty <= 0 or buy_price <= 0:
        return web.json_response({"success": False, "error": "Cantidad y precio deben ser positivos"}, status=400)
    
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM investments WHERE UPPER(symbol) = UPPER(?)", (symbol,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return web.json_response({"success": False, "error": "Activo no encontrado"}, status=404)
        
    inv = dict(row)
    old_qty = float(inv["quantity"])
    old_avg = float(inv["avg_buy_price"])
    
    new_qty = round(old_qty + add_qty, 6)
    new_avg = round(((old_qty * old_avg) + (add_qty * buy_price)) / new_qty, 4)
    total_cost = round(add_qty * buy_price, 2)
    
    cursor.execute("""
        UPDATE investments
        SET quantity = ?, avg_buy_price = ?, current_price = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    """, (new_qty, new_avg, buy_price, inv["id"]))
    
    if account_id:
        cursor.execute("SELECT balance, name FROM accounts WHERE id = ?", (account_id,))
        acc_row = cursor.fetchone()
        if acc_row:
            cursor.execute("""
                INSERT INTO transactions (account_id, amount, type, category, description, date)
                VALUES (?, ?, 'expense', 'Inversión', ?, CURRENT_DATE)
            """, (account_id, total_cost, f"Aportación DCA en {inv['symbol']} ({add_qty} títulos @ €{buy_price:,.2f})"))
            cursor.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?", (total_cost, account_id))
            
    conn.commit()
    conn.close()
    
    return web.json_response({
        "success": True, 
        "symbol": inv["symbol"],
        "new_quantity": new_qty, 
        "new_avg_price": new_avg,
        "total_cost": total_cost
    })

async def handle_get_simulation_presets(request):
    return web.json_response({"success": True, "presets": SIMULATION_PRESETS})

async def handle_calculate_simulation(request):
    try:
        body = await request.json()
        initial_a = float(body.get("initial_a", 1000))
        initial_b = float(body.get("initial_b", 500))
        monthly_a = float(body.get("monthly_a", 200))
        monthly_b = float(body.get("monthly_b", 100))
        rate_a = float(body.get("rate_a", 8.0))
        rate_b = float(body.get("rate_b", 3.5))
        years = int(body.get("years", 15))
        inflation_rate = float(body.get("inflation_rate", 2.0))

        sim = investment_simulation_service.calculate_compound_dca(
            initial_a, initial_b, monthly_a, monthly_b, rate_a, rate_b, years, inflation_rate
        )
        return web.json_response(sim)
    except Exception as e:
        logger.error(f"Error calculando simulación de inversión: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=400)

async def handle_simulate_investment_ai(request):
    try:
        body = await request.json()
        initial_a = float(body.get("initial_a", 1000))
        initial_b = float(body.get("initial_b", 500))
        monthly_a = float(body.get("monthly_a", 200))
        monthly_b = float(body.get("monthly_b", 100))
        rate_a = float(body.get("rate_a", 8.0))
        rate_b = float(body.get("rate_b", 3.5))
        years = int(body.get("years", 15))
        inflation_rate = float(body.get("inflation_rate", 2.0))
        strategy_name = body.get("strategy_name") or body.get("asset_name")

        loop = asyncio.get_event_loop()
        res = await loop.run_in_executor(
            None,
            lambda: investment_simulation_service.audit_simulation_with_ai(
                initial_a, initial_b, monthly_a, monthly_b, rate_a, rate_b, years, inflation_rate, strategy_name
            )
        )
        return web.json_response(res)
    except Exception as e:
        logger.error(f"Error en auditoría IA de simulación: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_simulation_hub_ai(request):
    try:
        body = await request.json()
        sim_type = body.get("type", "housing")
        params = body.get("params", {})
        prompt = body.get("prompt")
        loop = asyncio.get_event_loop()
        res = await loop.run_in_executor(
            None,
            lambda: simulation_hub_service.audit_simulation_with_ai(sim_type, params, prompt)
        )
        return web.json_response(res)
    except Exception as e:
        logger.error(f"Error en simulation hub AI: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

_sim_reports_cache = {}

async def handle_export_simulation_pdf(request):
    try:
        data = await request.json()
        report_html = data.get("html", "")
        title = data.get("title", "Informe_Financiero")
        report_id = str(uuid.uuid4())[:8]
        _sim_reports_cache[report_id] = report_html

        # Guardar en disco temporal y renderizar PDF con Edge headless
        import tempfile, re, subprocess
        reports_dir = os.path.join(tempfile.gettempdir(), "contable_reports")
        os.makedirs(reports_dir, exist_ok=True)
        
        safe_title = re.sub(r'[^\w\-_]', '_', title)
        html_filename = f"{report_id}.html"
        pdf_filename = f"{report_id}.pdf"
        html_path = os.path.join(reports_dir, html_filename)
        pdf_path = os.path.join(reports_dir, pdf_filename)

        with open(html_path, "w", encoding="utf-8") as f:
            f.write(report_html)

        edge_bin = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
        if not os.path.exists(edge_bin):
            edge_bin = r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'

        has_pdf = False
        if os.path.exists(edge_bin):
            url = 'file:///' + html_path.replace('\\', '/')
            cmd = [
                edge_bin,
                '--headless',
                '--disable-gpu',
                '--no-pdf-header-footer',
                f'--print-to-pdf={pdf_path}',
                url
            ]
            try:
                subprocess.run(cmd, capture_output=True, timeout=15)
                has_pdf = os.path.exists(pdf_path) and os.path.getsize(pdf_path) > 1000
            except Exception as err:
                logger.warning(f"Error generando PDF nativo con Edge: {err}")

        report_url = f"/report/{report_id}"
        pdf_download_url = f"/api/simulations/download-pdf/{pdf_filename}?name={safe_title}" if has_pdf else None

        return web.json_response({
            "success": True, 
            "report_id": report_id, 
            "url": report_url,
            "has_pdf": has_pdf,
            "pdf_url": pdf_download_url,
            "filename": f"{safe_title}.pdf"
        })
    except Exception as e:
        logger.error(f"Error al preparar informe PDF: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_download_simulation_pdf(request):
    try:
        import tempfile
        filename = request.match_info.get("filename")
        display_name = request.query.get("name", "Informe_Financiero")
        if not display_name.endswith(".pdf"):
            display_name += ".pdf"
        
        reports_dir = os.path.join(tempfile.gettempdir(), "contable_reports")
        file_path = os.path.join(reports_dir, filename)
        if os.path.exists(file_path):
            return web.FileResponse(
                file_path,
                headers={
                    "Content-Disposition": f'attachment; filename="{display_name}"',
                    "Content-Type": "application/pdf"
                }
            )
        return web.json_response({"error": "Archivo PDF no encontrado"}, status=404)
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)

async def handle_serve_report(request):
    report_id = request.match_info.get("id")
    html = _sim_reports_cache.get(report_id)
    if not html:
        return web.Response(text="<h2>Informe pericial no encontrado o expirado.</h2>", content_type="text/html", status=404)
    return web.Response(text=html, content_type="text/html")

async def handle_update_account(request):
    acc_id = request.match_info.get("id")
    try:
        acc_id = int(acc_id)
    except (ValueError, TypeError):
        return web.json_response({"success": False, "error": "ID de cuenta inválido"}, status=400)

    data = await request.json()
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM accounts WHERE id = ?;", (acc_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return web.json_response({"success": False, "error": "Cuenta no encontrada"}, status=404)

    curr = dict(row)
    name = str(data.get("name", curr["name"])).strip()
    acc_type = str(data.get("type", curr["type"])).strip()
    color = str(data.get("color", curr.get("color", "#4edea3"))).strip()
    icon = str(data.get("icon", curr.get("icon", "account_balance"))).strip()

    try:
        interest_rate = float(data.get("interest_rate", curr.get("interest_rate", 0.0) or 0.0))
    except (ValueError, TypeError):
        interest_rate = 0.0

    try:
        goal_amount = float(data.get("goal_amount", curr.get("goal_amount", 0.0) or 0.0))
    except (ValueError, TypeError):
        goal_amount = 0.0

    if "balance" in data and data["balance"] is not None and data["balance"] != "":
        try:
            balance = float(data["balance"])
            cursor.execute("""
                UPDATE accounts
                SET name = ?, type = ?, color = ?, icon = ?, interest_rate = ?, goal_amount = ?, balance = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?;
            """, (name, acc_type, color, icon, interest_rate, goal_amount, balance, acc_id))
        except (ValueError, TypeError):
            cursor.execute("""
                UPDATE accounts
                SET name = ?, type = ?, color = ?, icon = ?, interest_rate = ?, goal_amount = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?;
            """, (name, acc_type, color, icon, interest_rate, goal_amount, acc_id))
    else:
        cursor.execute("""
            UPDATE accounts
            SET name = ?, type = ?, color = ?, icon = ?, interest_rate = ?, goal_amount = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?;
        """, (name, acc_type, color, icon, interest_rate, goal_amount, acc_id))

    conn.commit()
    conn.close()
    return web.json_response({"success": True, "id": acc_id})

async def handle_delete_account(request):
    acc_id = request.match_info.get("id")
    try:
        acc_id = int(acc_id)
    except (ValueError, TypeError):
        return web.json_response({"error": "ID de cuenta inválido"}, status=400)

    conn = get_connection()
    cursor = conn.cursor()
    # Eliminar primero todas las transacciones vinculadas a esta cuenta para no dejar restos
    cursor.execute("DELETE FROM transactions WHERE account_id = ?", (acc_id,))
    deleted_txs = cursor.rowcount
    # Eliminar la cuenta
    cursor.execute("DELETE FROM accounts WHERE id = ?", (acc_id,))
    conn.commit()
    conn.close()

    logger.info(f"Cuenta {acc_id} eliminada junto a {deleted_txs} movimientos asociados.")
    return web.json_response({"success": True, "deleted_transactions": deleted_txs})

async def handle_create_transfer(request):
    data = await request.json()
    from_acc_id = int(data.get("from_account_id"))
    to_acc_id = int(data.get("to_account_id"))
    amount = float(data.get("amount", 0))
    desc = data.get("description", "")
    date_val = data.get("date")

    if from_acc_id == to_acc_id:
        return web.json_response({"error": "La cuenta origen y destino no pueden ser la misma"}, status=400)
    if amount <= 0:
        return web.json_response({"error": "El importe debe ser superior a 0"}, status=400)

    success = create_transfer(from_acc_id, to_acc_id, amount, desc, date_val)
    return web.json_response({"success": success})

async def handle_expenses_by_category(request):
    expenses = get_expenses_by_category()
    return web.json_response(expenses)

async def handle_income_by_category(request):
    incomes = get_income_by_category()
    return web.json_response(incomes)

async def handle_get_settings(request):
    settings = get_all_settings()
    return web.json_response(settings)

async def handle_update_settings(request):
    data = await request.json()
    for k, v in data.items():
        set_setting(k, str(v))
    return web.json_response({"success": True})

async def handle_reset_database(request):
    clear_all_data()
    return web.json_response({"success": True, "message": "Bóveda vaciada correctamente."})

async def handle_seed_demo(request):
    seed_demo_data()
    return web.json_response({"success": True, "message": "Datos de simulación demo restaurados."})

async def handle_export_backup(request):
    backup = export_database_json()
    return web.json_response(backup)

async def handle_import_backup(request):
    data = await request.json()
    import_database_json(data)
    return web.json_response({"success": True, "message": "Copia de seguridad restaurada."})

async def handle_system_backups_list(request):
    """Lista las copias de seguridad físicas disponibles en database/backups/."""
    backups = list_backups()
    return web.json_response({"success": True, "backups": backups, "count": len(backups)})

async def handle_system_create_backup(request):
    """Genera una copia de seguridad física bajo demanda."""
    result = create_backup(manual=True)
    return web.json_response(result)

async def handle_system_restore_backup(request):
    """Restaura una copia de seguridad física específica."""
    data = await request.json()
    filename = data.get("filename", "")
    result = restore_backup(filename)
    return web.json_response(result)

async def handle_system_delete_backup(request):
    """Elimina una copia de seguridad física específica."""
    filename = request.match_info.get("filename", "")
    result = delete_backup(filename)
    return web.json_response(result)

async def handle_system_download_backup(request):
    """Descarga el archivo físico .db de copia de seguridad."""
    filename = request.match_info.get("filename", "")
    safe_name = os.path.basename(filename)
    target_path = os.path.join(BACKUP_DIR, safe_name)
    if not os.path.exists(target_path):
        return web.Response(text="Archivo de copia no encontrado", status=404)
    return web.FileResponse(target_path, headers={
        "Content-Disposition": f'attachment; filename="{safe_name}"'
    })

async def handle_get_monthly_cashflow(request):
    """Calcula y devuelve la proyección diaria de flujo de caja para el mes indicado."""
    try:
        now = datetime.now()
        year = int(request.query.get("year", now.year))
        month = int(request.query.get("month", now.month))
        data = get_monthly_cashflow_projection(year, month)
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error en proyección de cashflow: {e}")
        return web.json_response({"error": str(e)}, status=500)

async def handle_create_cashflow_event(request):
    """Registra un evento programado en el calendario de tesorería."""
    data = await request.json()
    res = add_cashflow_event(data)
    return web.json_response(res)

async def handle_delete_cashflow_event(request):
    """Elimina un evento programado del calendario de tesorería."""
    event_id = int(request.match_info.get("id"))
    res = delete_cashflow_event(event_id)
    return web.json_response(res)

async def handle_cashflow_ai_audit(request):
    """Genera una auditoría con IA de la previsión de tesorería y eventos futuribles."""
    try:
        now = datetime.now()
        data = await request.json() if request.can_read_body else {}
        year = int(data.get("year", now.year))
        month = int(data.get("month", now.month))
    except Exception:
        now = datetime.now()
        year = now.year
        month = now.month

    try:
        projection = get_monthly_cashflow_projection(year, month)
        events_summary = []
        for day_info in projection.get("daily_projection", []):
            d = day_info.get("day")
            for e in day_info.get("events", []):
                if e.get("is_projected"):
                    sign = "+" if e.get("type") == "income" else "-"
                    events_summary.append(f"- Día {d}: {sign}€{e.get('amount', 0):.2f} • {e.get('title')} ({e.get('category')})")

        events_text = "\n".join(events_summary) if events_summary else "No hay eventos futuribles previstos para los días restantes del mes."

        prompt = f"""Eres el Auditor Forense y Asesor Cuantitativo de Tesorería de Aura-Finance (8B).
Realiza una auditoría exhaustiva y verificación de la previsión de tesorería y flujo de caja para el mes {month}/{year}.

DATOS CLAVE DE TESORERÍA:
- Saldo / Liquidez Actual: €{projection.get('current_liquidity', 0):.2f}
- Saldo Mínimo Proyectado: €{projection.get('min_balance', 0):.2f} (alcanzado el día {projection.get('min_balance_day', 1)})
- Flujo Neto Estimado del Mes: €{projection.get('net_cashflow', 0):.2f}
- Alerta de descubierto: {'⚠️ RIESGO DETECTADO' if projection.get('overdraft_risk') else '✅ NINGUNO (Saldo en positivo)'}

EVENTOS FUTURIBLES PROYECTADOS (GASTOS E INGRESOS PREVISTOS):
{events_text}

INSTRUCCIONES DE PERITAJE:
1. **Verificación de Futuribles**: Analiza uno a uno los eventos previstos anteriores. Explica al usuario por qué se prevén (p. ej. contratos de suministros DIGI/ENDESA, alquiler o nómina periódica), si son consistentes con la operativa habitual o si detectas alguna cifra anómala.
2. **Evaluación de Liquidez y Riesgo de Saldo**: Dictamina si el saldo mínimo previsto (€{projection.get('min_balance', 0):.2f}) es un colchón holgado o si requiere traspasar fondos entre cuentas.
3. **Recomendaciones Operativas**: 2 recomendaciones prácticas para optimizar el calendario de pagos y rentabilizar la liquidez ociosa si hay excedente.

Escribe un informe conciso, directo, en markdown con viñetas y formato profesional.
"""
        loop = asyncio.get_event_loop()
        analysis = await loop.run_in_executor(
            None,
            lambda: ollama_svc.chat_complete(
                prompt,
                persona="contable"
            )
        )
        return web.json_response({"success": True, "analysis": analysis, "projection": projection})
    except Exception as e:
        logger.error(f"Error en auditoría IA cashflow: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_calculate_irpf(request):
    """Calcula la simulación completa de IRPF, retención y deducción de alquiler."""
    data = await request.json()
    result = tax_simulation_service.calculate_irpf(data)
    return web.json_response(result)

async def handle_timeline(request):
    view = request.query.get("view", "daily")
    acc_id = request.query.get("account_id")
    account_id = int(acc_id) if acc_id else None
    is_goal_param = request.query.get("is_goal")
    is_goal = None
    if is_goal_param is not None:
        is_goal = is_goal_param.lower() in ("true", "1", "yes")
    data = get_historical_timeline(view, account_id, is_goal=is_goal)
    return web.json_response(data)

async def handle_account_detail_stats(request):
    acc_id = int(request.match_info.get("id"))
    data = get_account_detail_stats(acc_id)
    if not data:
        return web.json_response({"error": "Account not found"}, status=404)
    return web.json_response(data)

async def handle_account_ai_analysis(request):
    account_id_str = request.match_info.get("id", "").strip()
    try:
        account_id = int(account_id_str)
    except (ValueError, TypeError):
        return web.json_response({"success": False, "error": "ID de cuenta inválido"}, status=400)

    stats = get_account_detail_stats(account_id)
    if not stats or not stats.get("account"):
        return web.json_response({"success": False, "error": f"Cuenta con ID {account_id} no encontrada"}, status=404)

    acc = stats["account"]
    current_income = float(stats.get("current_income", 0.0))
    current_expense = float(stats.get("current_expense", 0.0))
    monthly_savings = float(stats.get("monthly_savings", 0.0))
    income_pct = float(stats.get("income_change_pct", 0.0))
    expense_pct = float(stats.get("expense_change_pct", 0.0))
    categories = stats.get("categories", [])
    recent_txs = stats.get("transactions", [])[:20]

    summary = get_net_worth_summary()
    total_liquidity = float(summary.get("liquidity", 0.0))
    net_worth = float(summary.get("net_worth", 0.0))

    balance = float(acc.get("balance", 0.0))
    acc_type = acc.get("type", "checking")
    acc_category = acc.get("category", "operativa")
    acc_name = acc.get("name", "Cuenta")

    # Ratio de liquidez y burn rate
    weight_liquidity = round((balance / total_liquidity * 100), 1) if total_liquidity > 0 else 0.0
    weight_networth = round((balance / net_worth * 100), 1) if net_worth > 0 else 0.0

    if current_expense > 0:
        months_runway = balance / current_expense
        runway_desc = f"{months_runway:.1f} meses de cobertura al ritmo de gasto actual de esta cuenta"
    else:
        runway_desc = "Sin gastos registrados este mes (cobertura ilimitada sin salidas)"

    top_categories_str = "\n".join([f"  - {c.get('category', 'Otros')}: €{float(c.get('total', 0)):,.2f}" for c in categories[:5]]) or "  - Sin categorías registradas"

    tx_summary_lines = []
    for tx in recent_txs[:10]:
        sign = "+" if tx.get("type") == "income" else "-"
        tx_summary_lines.append(f"  - {tx.get('date')}: {sign}€{float(tx.get('amount', 0)):,.2f} | {tx.get('category', '')} | {tx.get('description', '')}")
    tx_summary_str = "\n".join(tx_summary_lines) or "  - Sin movimientos recientes"

    knowledge_context = knowledge_service.get_relevant_knowledge(
        f"gestión de tesorería colchón de emergencia flujo de caja cuentas bancarias {acc_name} {acc_type} ahorro e inversión",
        active_skills=["personal_finance_spain", "tax_spain", "math_finance"]
    )

    financial_context = f"""
DATOS DE LA CUENTA AUDITADA:
- Nombre: {acc_name}
- Tipo: {acc_type.upper()}
- Propósito / Categoría de uso: {acc_category}
- Saldo Actual Disponible: €{balance:,.2f}
- Ingresos de este mes: €{current_income:,.2f} ({income_pct:+.1f}% vs mes anterior)
- Gastos de este mes: €{current_expense:,.2f} ({expense_pct:+.1f}% vs mes anterior)
- Flujo neto mensual (Ahorro/Desahorro): €{monthly_savings:+,.2f}
- Cobertura estimada (Runway): {runway_desc}
- Peso de esta cuenta en la liquidez total del usuario: {weight_liquidity}% (Liquidez global: €{total_liquidity:,.2f})
- Peso sobre el patrimonio neto total: {weight_networth}% (Patrimonio neto global: €{net_worth:,.2f})

TOP GASTOS POR CATEGORÍA EN ESTA CUENTA:
{top_categories_str}

ÚLTIMOS MOVIMIENTOS RECIENTES EN ESTA CUENTA:
{tx_summary_str}
"""

    prompt = f"""
Actúa como Auditor Contable Forense y Asesor Financiero Personal Senior experto en finanzas de particulares en España.
Realiza un informe de auditoría, diagnóstico y optimización financiera para la cuenta '{acc_name}' ({acc_type}, propósito: {acc_category}).

Estructura tu respuesta exactamente en estas 4 secciones en Markdown claro, usando párrafos fluidos y directos al grano:

### 1. Diagnóstico de Salud & Flujo de Caja
- Evalúa la solvencia actual de la cuenta: saldo disponible (€{balance:,.2f}) frente a los ingresos (€{current_income:,.2f}) y gastos (€{current_expense:,.2f}) de este mes.
- Analiza si la cuenta genera superávit neto (€{monthly_savings:+,.2f}) o si sufre sangrado de capital, y calcula la sostenibilidad de la cobertura ({runway_desc}).

### 2. Auditoría de Gastos & Fugas de Capital
- Analiza las principales categorías de gasto registradas en esta cuenta.
- Identifica posibles consumos innecesarios, gastos fijos desproporcionados o cargos que deberían optimizarse o renegociarse.

### 3. Idoneidad del Rol & Arquitectura de Cuentas
- Evalúa si el saldo actual y su operativa se corresponden con su función declarada ({acc_category} / {acc_type}):
  * Si es Operativa/Nómina: ¿mantiene un colchón sano de 1 a 2 meses de gastos sin acumular exceso de liquidez ociosa castigada por la inflación?
  * Si es Colchón de Emergencia/Ahorro: ¿es suficiente para 3 a 6 meses de gastos esenciales o está subdimensionada/sobredimensionada? Recomienda si conviene mover excedentes a fondos monetarios o cuentas remuneradas.
  * Si es Meta/Proyecto/Inversión: ¿mantiene el ritmo de fondeo necesario?

### 4. 3 Recomendaciones Estratégicas Accionables
Proporciona exactamente 3 consejos concretos, realistas y matemáticamente fundamentados para ejecutar inmediatamente sobre esta cuenta.

REGLA CRÍTICA: No inventes movimientos no listados. Todos los números deben coincidir estrictamente con los datos reales suministrados. Redacta párrafos continuos y limpios sin saltos de línea arbitrarios entre palabras.
"""

    try:
        loop = asyncio.get_event_loop()
        analysis_text = await loop.run_in_executor(
            None,
            lambda: ollama_svc.chat_complete(
                prompt,
                persona="contable",
                financial_context=financial_context,
                knowledge_context=knowledge_context
            )
        )
    except Exception as e:
        logger.error(f"Error generando análisis IA de cuenta {account_id}: {e}")
        analysis_text = f"No se pudo completar el análisis en tiempo real debido a: {str(e)}"

    return web.json_response({
        "success": True,
        "account": acc,
        "analysis": analysis_text
    })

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

async def handle_get_goals(request):
    goals = get_goals()
    return web.json_response(goals)

async def handle_create_goal(request):
    data = await request.json()
    title = data.get("title")
    target_amount = float(data.get("target_amount", 0))
    current_amount = float(data.get("current_amount", 0))
    target_date = data.get("target_date")
    category = data.get("category", "Ahorro")
    icon = data.get("icon", "flag")
    color = data.get("color", "#4edea3")

    goal_id = create_goal(title, target_amount, current_amount, target_date, category, icon, color)
    return web.json_response({"success": True, "id": goal_id})

async def handle_delete_goal(request):
    goal_id = int(request.match_info.get("id"))
    res = delete_goal(goal_id, cascade=True)
    return web.json_response(res if isinstance(res, dict) else {"success": True})

async def handle_contribute_goal(request):
    goal_id = int(request.match_info.get("id"))
    data = await request.json()
    amount = float(data.get("amount", 0))
    contribute_goal(goal_id, amount)
    return web.json_response({"success": True})

def calculate_user_cashflow_stats():
    """Calcula ingresos medios mensuales, gastos medios y capacidad neta de ahorro real."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT type, SUM(amount) as total
        FROM transactions
        WHERE date >= date('now', '-90 days')
        GROUP BY type;
    """)
    rows = cursor.fetchall()
    income_90 = 0.0
    expense_90 = 0.0
    for r in rows:
        if r["type"] == "income":
            income_90 = float(r["total"] or 0)
        elif r["type"] == "expense":
            expense_90 = float(r["total"] or 0)
    
    if income_90 > 0 or expense_90 > 0:
        avg_income = round(income_90 / 3.0, 2)
        avg_expense = round(expense_90 / 3.0, 2)
    else:
        cursor.execute("SELECT type, SUM(amount) as total, COUNT(DISTINCT strftime('%Y-%m', date)) as months FROM transactions GROUP BY type;")
        all_rows = cursor.fetchall()
        tot_inc = 0.0
        tot_exp = 0.0
        months_cnt = 1
        for r in all_rows:
            m_cnt = r["months"] or 1
            if m_cnt > months_cnt:
                months_cnt = m_cnt
            if r["type"] == "income":
                tot_inc = float(r["total"] or 0)
            elif r["type"] == "expense":
                tot_exp = float(r["total"] or 0)
        avg_income = round(tot_inc / max(1, months_cnt), 2)
        avg_expense = round(tot_exp / max(1, months_cnt), 2)
    
    conn.close()
    net_savings = round(max(0.0, avg_income - avg_expense), 2)
    return avg_income, avg_expense, net_savings

async def handle_update_goal(request):
    try:
        goal_id = int(request.match_info.get("id"))
        data = await request.json()
        existing = get_goal_by_id(goal_id)
        if not existing:
            return web.json_response({"success": False, "error": "Meta no encontrada"}, status=404)

        title = data.get("title", existing.get("title", "")).strip() if data.get("title") else existing.get("title", "")
        target_amount = float(data.get("target_amount") or existing.get("target_amount", 0))
        current_amount = float(data.get("current_amount") if data.get("current_amount") is not None else existing.get("current_amount", 0))
        target_date = data.get("target_date") if "target_date" in data else existing.get("target_date")
        category = data.get("category", existing.get("category", "Ahorro"))
        icon = data.get("icon", existing.get("icon", "flag"))
        color = data.get("color", existing.get("color", "#4edea3"))

        if not title or target_amount <= 0:
            return web.json_response({"success": False, "error": "Datos inválidos para la meta"}, status=400)

        update_goal(goal_id, title, target_amount, current_amount, target_date, category, icon, color)
        return web.json_response({"success": True, "id": goal_id})
    except Exception as e:
        logger.error(f"Error actualizando meta: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_goal_ai_feasibility_test(request):
    """
    Test de estrés y viabilidad con IA para un objetivo nuevo o en edición.
    Comprueba si el esfuerzo mensual requerido es matemáticamente realista
    frente a los ingresos, gastos y ahorro real del usuario.
    """
    try:
        data = await request.json()
        title = data.get("title", "Objetivo de Ahorro").strip()
        target_amount = float(data.get("target_amount") or 0.0)
        current_amount = float(data.get("current_amount") or 0.0)
        target_date_str = data.get("target_date")
        category = data.get("category", "Ahorro")
        
        if not title or target_amount <= 0:
            return web.json_response({"success": False, "error": "Introduce un título e importe meta mayor a 0."}, status=400)

        today = date.today()
        if target_date_str:
            try:
                target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
                diff_days = (target_date - today).days
                months_left = max(0.5, round(diff_days / 30.44, 1))
            except Exception:
                months_left = 12.0
                target_date_str = (today + timedelta(days=365)).strftime("%Y-%m-%d")
        else:
            months_left = 12.0
            target_date_str = (today + timedelta(days=365)).strftime("%Y-%m-%d")

        remaining = max(0.0, target_amount - current_amount)
        monthly_needed = round(remaining / max(0.5, months_left), 2)

        avg_income, avg_expense, net_savings = calculate_user_cashflow_stats()
        summary = get_net_worth_summary()
        total_liquidity = float(summary.get("liquidity", 0.0))

        # Diagnóstico determinista de estrés
        if avg_income > 0 and monthly_needed > avg_income:
            verdict_badge = "🔴 CRÍTICO / DISPARATADO"
            verdict_summary = f"Inviable: El ahorro exigido (€{monthly_needed:,.2f}/mes) supera tus ingresos mensuales totales (€{avg_income:,.2f}/mes)."
            verdict_code = "impossible"
        elif net_savings <= 0:
            verdict_badge = "🔴 INVIABLE / DÉFICIT DE CAJA"
            verdict_summary = f"Actualmente tus gastos medios (€{avg_expense:,.2f}/mes) consumen el 100% de tus ingresos, por lo que no hay flujo libre sin recortar partidas primero."
            verdict_code = "deficit"
        elif monthly_needed > net_savings:
            ratio = (monthly_needed / net_savings) * 100
            verdict_badge = "🔴 INVIABLE / SUPERA CAPACIDAD"
            verdict_summary = f"Requiere €{monthly_needed:,.2f}/mes pero tu ahorro neto real es de €{net_savings:,.2f}/mes (absorbe el {ratio:.0f}% de tu ahorro libre)."
            verdict_code = "exceeds"
        elif monthly_needed > (net_savings * 0.70):
            ratio = (monthly_needed / net_savings) * 100
            verdict_badge = "🟡 EXIGENTE / ALTO COMPROMISO"
            verdict_summary = f"Viable pero muy ajustado: Absorbe el {ratio:.0f}% de tu capacidad neta de ahorro mensual, dejando poco margen para imprevistos."
            verdict_code = "tight"
        else:
            ratio = (monthly_needed / max(1.0, net_savings)) * 100
            verdict_badge = "🟢 100% REALISTA Y VIABLE"
            verdict_summary = f"Totalmente factible: Solo absorbe el {ratio:.0f}% de tu capacidad de ahorro neto mensual (€{net_savings:,.2f}/mes), preservando tu colchón."
            verdict_code = "viable"

        # Propuesta de calibración automática
        target_monthly_sustainable = round(max(30.0, net_savings * 0.50) if net_savings > 60 else 50.0, 2)
        rec_months = max(1, int(round(remaining / target_monthly_sustainable))) if remaining > 0 else int(months_left)
        rec_date = (today + timedelta(days=rec_months * 30)).strftime("%Y-%m-%d")
        rec_target = round(current_amount + (target_monthly_sustainable * max(1.0, months_left)), 2)

        financial_context = get_financial_context_for_ai()
        knowledge_context = knowledge_service.get_relevant_knowledge(f"meta ahorro {title} {category}")

        prompt = f"""
Actúa como un Auditor Forense y Planificador Financiero de Élite.
Realiza un TEST DE ESTRÉS Y REALISMO sobre la siguiente meta de ahorro que el usuario desea fijar:

OBJETIVO PROPUESTO:
- Nombre: {title}
- Categoría: {category}
- Meta Total: €{target_amount:,.2f}
- Ahorro Inicial ya aportado: €{current_amount:,.2f}
- Capital restante por ahorrar: €{remaining:,.2f}
- Fecha Límite: {target_date_str} (~{months_left:.1f} meses)
- Esfuerzo Mensual Requerido: €{monthly_needed:,.2f} / mes

SITUACIÓN REAL DE LAS CUENTAS DEL USUARIO:
- Liquidez total en cuentas bancarias: €{total_liquidity:,.2f}
- Ingreso medio mensual real: €{avg_income:,.2f} / mes
- Gasto medio mensual real: €{avg_expense:,.2f} / mes
- Capacidad neta real de ahorro mensual: €{net_savings:,.2f} / mes
- Dictamen algorítmico preliminar: {verdict_badge} ({verdict_summary})

INSTRUCCIONES DE AUDITORÍA:
1. Emite un dictamen tajante, profesional y sin rodeos. Si la meta es disparatada (ej: ahorrar más de lo que se cobra o más del ahorro libre), señálalo con total firmeza para proteger al usuario de frustraciones.
2. Si es viable, valida cómo encaja en la regla 50/30/20 y qué precauciones tomar con su colchón de emergencia.
3. Estructura tu respuesta exactamente en estas 4 secciones en Markdown limpio:

### 🚦 Veredicto del Test de Realismo
{verdict_badge}
(Párrafo explicativo con el dictamen de viabilidad).

### 🔍 Diagnóstico Cuantitativo del Esfuerzo
- Desglose exacto: Ahorro exigido de €{monthly_needed:,.2f}/mes frente a los €{net_savings:,.2f}/mes de capacidad real libre.
- Impacto en la tesorería diaria y en el colchón de seguridad.

### ⚙️ Propuesta de Calibración Realista
- Si el objetivo actual es forzado o inviable: Sugiere ampliar el plazo a ~{rec_months} meses ({rec_date}) con una cuota cómoda de ~€{target_monthly_sustainable:,.2f}/mes.
- Si el plazo es inamovible: Explica cuánto capital inicial transferir desde cuentas líquidas o qué meta intermedia fijar.

### 💡 3 Medidas Prácticas para Cumplirla con Éxito
1. Primera medida directa (recorte o automatización de transferencia).
2. Segunda medida (fijación de cuenta dedicada o remunerada para aislar los fondos).
3. Tercera medida (regla de contingencia si surge un gasto imprevisto).

REGLA CRÍTICA: Basa todo en los números reales suministrados. Redacta de forma limpia y directa.
"""

        loop = asyncio.get_event_loop()
        analysis_text = await loop.run_in_executor(
            None,
            lambda: ollama_svc.chat_complete(
                prompt,
                persona="contable",
                financial_context=financial_context,
                knowledge_context=knowledge_context
            )
        )

        return web.json_response({
            "success": True,
            "verdict_code": verdict_code,
            "verdict_badge": verdict_badge,
            "verdict_summary": verdict_summary,
            "monthly_needed": monthly_needed,
            "net_savings": net_savings,
            "avg_income": avg_income,
            "avg_expense": avg_expense,
            "months_left": months_left,
            "recommended_months": rec_months,
            "recommended_date": rec_date,
            "recommended_monthly": target_monthly_sustainable,
            "recommended_target": rec_target,
            "analysis": analysis_text
        })
    except Exception as e:
        logger.error(f"Error en test de viabilidad de meta: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_goal_ai_audit(request):
    """
    Auditoría en curso de una meta existente:
    analiza el ritmo de progreso, si va adelantada o retrasada según el tiempo transcurrido
    y da recomendaciones para reajustarla o acelerarla.
    """
    try:
        goal_id = int(request.match_info.get("id"))
        goal = get_goal_by_id(goal_id)
        if not goal:
            return web.json_response({"success": False, "error": "Meta no encontrada"}, status=404)

        today = date.today()
        target_amount = float(goal.get("target_amount") or 0.0)
        current_amount = float(goal.get("current_amount") or 0.0)
        created_at_str = str(goal.get("created_at") or today.strftime("%Y-%m-%d"))[:10]
        target_date_str = str(goal.get("target_date") or "")

        try:
            created_date = datetime.strptime(created_at_str, "%Y-%m-%d").date()
        except Exception:
            created_date = today

        if target_date_str:
            try:
                target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
            except Exception:
                target_date = today + timedelta(days=365)
        else:
            target_date = today + timedelta(days=365)

        total_days = max(1, (target_date - created_date).days)
        elapsed_days = max(0, (today - created_date).days)
        remaining_days = max(0, (target_date - today).days)

        time_pct = min(100.0, round((elapsed_days / total_days) * 100, 1))
        progress_pct = min(100.0, round((current_amount / max(1.0, target_amount)) * 100, 1))

        remaining_amount = max(0.0, target_amount - current_amount)
        months_left = max(0.5, round(remaining_days / 30.44, 1))
        monthly_needed = round(remaining_amount / max(0.5, months_left), 2)

        # Diagnóstico de ritmo (Pacing)
        diff_pct = progress_pct - time_pct
        if progress_pct >= 100:
            pace_badge = "🏆 OBJETIVO CUMPLIDO AL 100%"
            pace_desc = "¡Meta completada con éxito! Ya dispones de la totalidad del capital fijado."
        elif diff_pct >= 5.0:
            pace_badge = "🟢 ADELANTADO SOBRE EL RITMO PREVISTO"
            pace_desc = f"Vas un {diff_pct:.1f}% por encima del cronograma temporal teórico. ¡Excelente ritmo!"
        elif diff_pct >= -7.0:
            pace_badge = "🟡 AL DÍA / EN FECHA"
            pace_desc = "El progreso de ahorro acompaña de forma equilibrada el tiempo transcurrido."
        else:
            pace_badge = "🔴 RETRASADO RESPECTO AL PLAZO"
            pace_desc = f"Llevas un desvío de {abs(diff_pct):.1f}% respecto al tiempo transcurrido. Requiere aceleración o ajuste de fecha."

        avg_income, avg_expense, net_savings = calculate_user_cashflow_stats()
        summary = get_net_worth_summary()
        total_liquidity = float(summary.get("liquidity", 0.0))

        # Propuestas de calibración automática
        target_monthly_sustainable = round(max(30.0, net_savings * 0.50) if net_savings > 60 else 50.0, 2)
        rec_months = max(1, int(round(remaining_amount / target_monthly_sustainable))) if remaining_amount > 0 else int(months_left)
        rec_date = (today + timedelta(days=rec_months * 30)).strftime("%Y-%m-%d")
        rec_target = round(current_amount + (target_monthly_sustainable * max(1.0, months_left)), 2)

        financial_context = get_financial_context_for_ai()
        knowledge_context = knowledge_service.get_relevant_knowledge(f"auditoria meta {goal['title']} {goal.get('category', '')}")

        prompt = f"""
Actúa como Auditor Financiero Personal Forense. Realiza una AUDITORÍA EN CURSO del siguiente objetivo de ahorro:

METAS Y PROGRESO:
- Título: {goal['title']} ({goal.get('category', 'Ahorro')})
- Meta Objetivo: €{target_amount:,.2f}
- Ahorro Acumulado: €{current_amount:,.2f} ({progress_pct:.1f}%)
- Capital Restante: €{remaining_amount:,.2f}
- Cronograma: Inicio {created_at_str} -> Límite {target_date_str} (Tiempo consumido: {time_pct:.1f}%, quedan ~{months_left:.1f} meses)
- Ritmo de Cumplimiento: {pace_badge} ({pace_desc})
- Esfuerzo Requerido Actual: €{monthly_needed:,.2f} / mes para llegar a tiempo

ESTADO DE CUENTAS DEL USUARIO:
- Liquidez en cuentas: €{total_liquidity:,.2f}
- Capacidad de ahorro mensual neto medio: €{net_savings:,.2f} / mes (Ingresos: €{avg_income:,.2f} - Gastos: €{avg_expense:,.2f})

INSTRUCCIONES DE AUDITORÍA:
1. Evalúa el estado del objetivo con rigor y objetividad.
2. Estructura el informe en Markdown limpio con estas secciones:

### 🚦 Estado de Cumplimiento & Ritmo
{pace_badge}
(Diagnóstico forense del desvío temporal o sobrecumplimiento).

### 📊 Análisis de Sostenibilidad
- Ritmo mensual necesario (€{monthly_needed:,.2f}/mes) frente al ahorro neto real (€{net_savings:,.2f}/mes).
- Diagnóstico de viabilidad de alcanzar la meta en la fecha objetivo ({target_date_str}).

### ⚙️ Opciones de Calibración
(Indica si conviene mantener el rumbo, inyectar un extra puntual desde la liquidez o extender el plazo X meses si hay retraso).

### 💡 3 Acciones Inmediatas
(Tres medidas accionables para optimizar esta meta hoy).
"""

        loop = asyncio.get_event_loop()
        analysis_text = await loop.run_in_executor(
            None,
            lambda: ollama_svc.chat_complete(
                prompt,
                persona="contable",
                financial_context=financial_context,
                knowledge_context=knowledge_context
            )
        )

        return web.json_response({
            "success": True,
            "goal": goal,
            "pace_badge": pace_badge,
            "pace_desc": pace_desc,
            "progress_pct": progress_pct,
            "time_pct": time_pct,
            "monthly_needed": monthly_needed,
            "months_left": months_left,
            "net_savings": net_savings,
            "recommended_months": rec_months,
            "recommended_date": rec_date,
            "recommended_monthly": target_monthly_sustainable,
            "recommended_target": rec_target,
            "analysis": analysis_text
        })
    except Exception as e:
        logger.error(f"Error auditando meta con IA: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_detect_persona(request):
    """Detecta automáticamente el rol/persona de IA según el contenido del mensaje."""
    data = await request.json()
    msg = data.get("message", "").lower()
    
    fiscal_words = ["irpf", "impuesto", "hacienda", "fiscal", "plusvalia", "ganancia", "perdida", "tributa", "traspaso"]
    broker_words = ["inversion", "cartera", "rebalanceo", "bogle", "dca", "etf", "vwce", "sharpe", "acciones", "comprar", "vender"]
    contable_words = ["gasto", "ahorro", "presupuesto", "recortar", "nomina", "sueldo", "factura", "tarjeta", "50/30/20"]

    if any(w in msg for w in fiscal_words):
        return web.json_response({"persona": "fiscal", "name": "Estratega Fiscal"})
    elif any(w in msg for w in broker_words):
        return web.json_response({"persona": "inversiones", "name": "Broker & Inversiones"})
    elif any(w in msg for w in contable_words):
        return web.json_response({"persona": "contable", "name": "Contable Personal"})
    else:
        return web.json_response({"persona": "general", "name": "General"})

async def handle_get_profile(request):
    try:
        data = calculate_profile_data()
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error calculando perfil: {e}")
        return web.json_response({"error": str(e)}, status=500)

async def handle_update_profile(request):
    try:
        body = await request.json()
        if "name" in body and body["name"]:
            set_setting("user_name", body["name"].strip())
        if "avatar" in body and body["avatar"]:
            set_setting("user_avatar", body["avatar"].strip())
        if "bio" in body:
            set_setting("user_bio", body["bio"].strip())
        if "currency" in body and body["currency"]:
            set_setting("currency", body["currency"].strip())
        return web.json_response({"success": True})
    except Exception as e:
        logger.error(f"Error actualizando perfil: {e}")
        return web.json_response({"error": str(e)}, status=500)

async def handle_parse_bank_statement(request):
    try:
        reader = await request.multipart()
        field = await reader.next()
        if not field:
            return web.json_response({"success": False, "error": "No se recibió archivo"}, status=400)
        
        filename = field.filename or "extracto.csv"
        file_bytes = await field.read()
        
        account_id_param = request.query.get("account_id")
        account_id = int(account_id_param) if account_id_param else 1

        result = bank_importer.parse_statement_file(file_bytes, filename, account_id)
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error procesando extracto bancario: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_commit_bank_import(request):
    try:
        data = await request.json()
        account_id = int(data.get("account_id", 1))
        items = data.get("items", [])
        raw_set_balance = data.get("set_balance")
        set_balance = None
        if raw_set_balance is not None and raw_set_balance != "":
            try:
                set_balance = float(raw_set_balance)
            except (ValueError, TypeError):
                set_balance = None

        result = bank_importer.commit_import(account_id, items, set_balance=set_balance)
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error importando transacciones: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_ai_enrich_statement(request):
    try:
        data = await request.json()
        items = data.get("items", [])
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, lambda: bank_importer.ai_enrich_transactions(items))
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error enriqueciendo movimientos con IA: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_get_monthly_report(request):
    try:
        month = request.query.get('month')
        year = request.query.get('year')
        m = int(month) if month else None
        y = int(year) if year else None
        data = report_service.get_monthly_report(y, m)
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error generando reporte mensual: {e}")
        return web.json_response({"error": str(e)}, status=500)

async def handle_get_weekly_news(request):
    try:
        data = news_service.get_weekly_digest()
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error cargando noticias semanales: {e}")
        return web.json_response({"error": str(e)}, status=500)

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

async def handle_get_recurrent_evolution(request):
    try:
        data = recurrent_service.get_variable_recurrent_evolution()
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error obteniendo evolución de gastos variables: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_get_expenses_prediction(request):
    try:
        data = recurrent_service.predict_next_month_expenses()
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error prediciendo gastos del próximo mes: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_get_ai_forecast(request):
    try:
        loop = asyncio.get_event_loop()
        data = await loop.run_in_executor(None, recurrent_service.generate_ai_forecast)
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error generando previsión con IA: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_get_supply_detail(request):
    try:
        key = request.match_info.get("key", "agua")
        concept = request.query.get("concept")
        loop = asyncio.get_event_loop()
        data = await loop.run_in_executor(None, lambda: recurrent_service.get_supply_detail(key, concept))
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error obteniendo detalle de suministro {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_supply_chat(request):
    try:
        key = request.match_info.get("key", "agua")
        body = await request.json()
        message = body.get("message", "Compara mi recibo con los anteriores y con la media en España.")
        attachment_text = body.get("attachment_text") or body.get("attached_doc_text")
        loop = asyncio.get_event_loop()
        data = await loop.run_in_executor(None, lambda: recurrent_service.audit_supply_with_ai(key, message, attachment_text))
        return web.json_response(data)
    except Exception as e:
        logger.error(f"Error en chat de suministro {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_supply_parse_bill(request):
    try:
        reader = await request.multipart()
        field = await reader.next()
        if not field or field.name != 'file':
            return web.json_response({"success": False, "error": "No se recibió archivo 'file'"}, status=400)
        
        filename = field.filename or "factura.pdf"
        file_bytes = await field.read()
        
        loop = asyncio.get_event_loop()
        parsed = await loop.run_in_executor(None, lambda: document_parser.parse_file(file_bytes, filename))
        return web.json_response(parsed)
    except Exception as e:
        logger.error(f"Error parseando factura de suministro {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_get_reminders_status(request):
    try:
        info = reminder_service.is_reminder_day()
        settings = get_all_settings()
        last_date = settings.get("last_bimonthly_reminder_date")
        return web.json_response({
            "success": True,
            "reminder_info": info,
            "last_notified_date": last_date,
            "is_already_notified_today": (last_date == date.today().isoformat())
        })
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_test_windows_notification(request):
    try:
        data = await request.json() if request.can_read_body else {}
        force = data.get("force", True)
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, lambda: reminder_service.check_and_send_scheduled_reminder(force=force))
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error probando notificación de Windows {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_install_windows_task(request):
    try:
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, reminder_service.register_windows_task_scheduler)
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error instalando tarea de Windows {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def background_reminder_worker(app):
    logger.info("Monitor en segundo plano de recordatorios quincenales (Día 15 y Fin de mes) activo.")
    try:
        await asyncio.sleep(15) # Esperar a que la app termine de levantar
        reminder_service.check_and_send_scheduled_reminder(force=False)
        while True:
            await asyncio.sleep(3600) # Comprobación cada 1 hora
            reminder_service.check_and_send_scheduled_reminder(force=False)
    except asyncio.CancelledError:
        logger.info("Monitor de recordatorios quincenales detenido.")
    except Exception as e:
        logger.error(f"Error en worker de recordatorios: {e}")

def create_app():
    app = web.Application()

    # CORS middleware si es necesario
    async def cors_middleware(app, handler):
        async def middleware(request):
            if request.method == "OPTIONS":
                response = web.Response()
            else:
                response = await handler(request)
            response.headers['Access-Control-Allow-Origin'] = '*'
            response.headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
            response.headers['Access-Control-Allow-Headers'] = 'Content-Type'
            return response
        return middleware

    app.middlewares.append(cors_middleware)

    # Rutas API
    app.router.add_get("/api/status", handle_status)
    app.router.add_post("/api/model", handle_set_model)
    app.router.add_get("/api/summary", handle_summary)
    app.router.add_get("/api/accounts", handle_get_accounts)
    app.router.add_post("/api/accounts", handle_create_account)
    app.router.add_get("/api/investments", handle_get_investments)
    app.router.add_get("/api/investments/catalog", handle_get_investments_catalog)
    app.router.add_post("/api/investments", handle_create_investment)
    app.router.add_get("/api/transactions", handle_get_transactions)
    app.router.add_post("/api/transactions", handle_create_transaction)
    app.router.add_delete("/api/transactions/{id}", handle_delete_transaction)
    app.router.add_delete("/api/investments/{id}", handle_delete_investment)
    app.router.add_post("/api/investments/{symbol}/ai-analysis", handle_investment_ai_analysis)
    app.router.add_post("/api/investments/{symbol}/dca-buy", handle_investment_dca_buy)
    app.router.add_get("/api/investments/simulation-presets", handle_get_simulation_presets)
    app.router.add_post("/api/investments/simulate", handle_calculate_simulation)
    app.router.add_post("/api/investments/simulate-ai", handle_simulate_investment_ai)
    app.router.add_post("/api/simulations/ai-audit", handle_simulation_hub_ai)
    app.router.add_post("/api/simulations/export-pdf-report", handle_export_simulation_pdf)
    app.router.add_get("/report/{id}", handle_serve_report)
    app.router.add_get("/api/simulations/download-pdf/{filename}", handle_download_simulation_pdf)
    app.router.add_patch("/api/accounts/{id}", handle_update_account)
    app.router.add_put("/api/accounts/{id}", handle_update_account)
    app.router.add_delete("/api/accounts/{id}", handle_delete_account)
    app.router.add_post("/api/transfers", handle_create_transfer)
    app.router.add_get("/api/expenses/by-category", handle_expenses_by_category)
    app.router.add_get("/api/income/by-category", handle_income_by_category)
    app.router.add_get("/api/settings", handle_get_settings)
    app.router.add_post("/api/settings", handle_update_settings)
    app.router.add_post("/api/settings/reset", handle_reset_database)
    app.router.add_post("/api/settings/seed-demo", handle_seed_demo)
    app.router.add_get("/api/backup/export", handle_export_backup)
    app.router.add_post("/api/backup/import", handle_import_backup)
    app.router.add_get("/api/system/backups", handle_system_backups_list)
    app.router.add_post("/api/system/backup", handle_system_create_backup)
    app.router.add_post("/api/system/backup/restore", handle_system_restore_backup)
    app.router.add_delete("/api/system/backup/{filename}", handle_system_delete_backup)
    app.router.add_get("/api/system/backup/download/{filename}", handle_system_download_backup)
    app.router.add_get("/api/cashflow/monthly", handle_get_monthly_cashflow)
    app.router.add_post("/api/cashflow/events", handle_create_cashflow_event)
    app.router.add_delete("/api/cashflow/events/{id}", handle_delete_cashflow_event)
    app.router.add_post("/api/cashflow/ai-audit", handle_cashflow_ai_audit)
    app.router.add_post("/api/simulations/irpf/calculate", handle_calculate_irpf)
    app.router.add_get("/api/timeline", handle_timeline)
    app.router.add_get("/api/goals", handle_get_goals)
    app.router.add_post("/api/goals", handle_create_goal)
    app.router.add_delete("/api/goals/{id}", handle_delete_goal)
    app.router.add_patch("/api/goals/{id}", handle_update_goal)
    app.router.add_put("/api/goals/{id}", handle_update_goal)
    app.router.add_post("/api/goals/{id}/contribute", handle_contribute_goal)
    app.router.add_post("/api/goals/ai-feasibility-test", handle_goal_ai_feasibility_test)
    app.router.add_post("/api/goals/{id}/ai-audit", handle_goal_ai_audit)
    app.router.add_post("/api/auto-detect-persona", handle_detect_persona)
    app.router.add_get("/api/accounts/{id}/detail-stats", handle_account_detail_stats)
    app.router.add_post("/api/accounts/{id}/ai-analysis", handle_account_ai_analysis)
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
    app.router.add_get("/api/profile", handle_get_profile)
    app.router.add_post("/api/profile", handle_update_profile)
    app.router.add_post("/api/bank/parse-statement", handle_parse_bank_statement)
    app.router.add_post("/api/bank/ai-enrich", handle_ai_enrich_statement)
    app.router.add_post("/api/bank/commit-import", handle_commit_bank_import)
    app.router.add_get("/api/reports/monthly", handle_get_monthly_report)
    app.router.add_get("/api/news/weekly", handle_get_weekly_news)
    app.router.add_get("/api/tools", handle_get_tools)
    app.router.add_post("/api/tools/execute", handle_execute_tool)
    app.router.add_get("/api/recurrent/evolution", handle_get_recurrent_evolution)
    app.router.add_get("/api/recurrent/prediction", handle_get_expenses_prediction)
    app.router.add_post("/api/recurrent/ai-forecast", handle_get_ai_forecast)
    app.router.add_get("/api/recurrent/ai-forecast", handle_get_ai_forecast)
    app.router.add_get("/api/recurrent/supply/{key}", handle_get_supply_detail)
    app.router.add_post("/api/recurrent/supply/{key}/chat", handle_supply_chat)
    app.router.add_post("/api/recurrent/supply/{key}/parse-bill", handle_supply_parse_bill)

    app.router.add_get("/api/reminders/status", handle_get_reminders_status)
    app.router.add_post("/api/reminders/test", handle_test_windows_notification)
    app.router.add_post("/api/reminders/install-windows-task", handle_install_windows_task)

    async def background_backup_worker(application):
        """Ejecuta copias de seguridad automáticas rotativas cada 12 horas."""
        while True:
            try:
                await asyncio.sleep(43200) # 12 horas
                loop = asyncio.get_running_loop()
                await loop.run_in_executor(None, lambda: create_backup(manual=False))
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error en worker de backup automático: {e}")

    # Iniciar monitores en segundo plano
    async def start_background_tasks(application):
        application['reminder_task'] = asyncio.create_task(background_reminder_worker(application))
        application['backup_task'] = asyncio.create_task(background_backup_worker(application))

    async def cleanup_background_tasks(application):
        for task_key in ['reminder_task', 'backup_task']:
            task = application.get(task_key)
            if task:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass

    app.on_startup.append(start_background_tasks)
    app.on_cleanup.append(cleanup_background_tasks)

    # Servir archivos estáticos del frontend
    frontend_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend")
    
    async def index_handler(request):
        resp = web.FileResponse(os.path.join(frontend_dir, "index.html"))
        resp.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        resp.headers["Pragma"] = "no-cache"
        resp.headers["Expires"] = "0"
        return resp
    
    async def favicon_handler(request):
        ico_file = os.path.join(frontend_dir, "assets", "icon.ico")
        if os.path.exists(ico_file):
            return web.FileResponse(ico_file)
        return web.Response(status=404)

    app.router.add_get("/", index_handler)
    app.router.add_get("/favicon.ico", favicon_handler)
    app.router.add_static("/js", os.path.join(frontend_dir, "js"))
    app.router.add_static("/css", os.path.join(frontend_dir, "css"))
    app.router.add_static("/assets", os.path.join(frontend_dir, "assets"))

    @web.middleware
    async def no_cache_static_middleware(request, handler):
        resp = await handler(request)
        if request.path.startswith("/js/") or request.path.startswith("/css/"):
            resp.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
            resp.headers["Pragma"] = "no-cache"
            resp.headers["Expires"] = "0"
        return resp

    app.middlewares.append(no_cache_static_middleware)

    return app

if __name__ == "__main__":
    init_db()
    app = create_app()
    web.run_app(app, host="127.0.0.1", port=5892)
