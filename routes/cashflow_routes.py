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
from routes.shared import ollama_svc, logger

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
        return web.json_response(reminder_service.get_reminder_status())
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
        data = await request.json() if request.can_read_body else {}
        day_15_time = data.get("day_15_time", "10:00")
        end_time = data.get("end_time", "18:00")
        enabled = data.get("enabled", True)
        loop = asyncio.get_event_loop()
        if not enabled:
            result = await loop.run_in_executor(None, reminder_service.disable_windows_task_scheduler)
        else:
            result = await loop.run_in_executor(None, lambda: reminder_service.register_windows_task_scheduler(day_15_time, end_time))
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error instalando tarea de Windows {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_update_notification_settings(request):
    try:
        from database.db import set_setting
        data = await request.json()
        if "notifications_enabled" in data:
            set_setting("notifications_enabled", "1" if data["notifications_enabled"] else "0")
        if "scheduled_reminders_enabled" in data:
            enabled = bool(data["scheduled_reminders_enabled"])
            set_setting("scheduled_reminders_enabled", "1" if enabled else "0")
            if not enabled:
                loop = asyncio.get_event_loop()
                await loop.run_in_executor(None, reminder_service.disable_windows_task_scheduler)
        return web.json_response(reminder_service.get_reminder_status())
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_send_desktop_notification(request):
    try:
        settings = get_all_settings()
        if settings.get("notifications_enabled", "1") == "0":
            return web.json_response({"success": False, "skipped": True, "reason": "Notificaciones desactivadas"})
        data = await request.json() if request.can_read_body else {}
        title = str(data.get("title", "Aura Vault • Asistente IA"))
        message = str(data.get("message", "Tu respuesta financiera está lista."))
        loop = asyncio.get_event_loop()
        res = await loop.run_in_executor(None, lambda: reminder_service.send_windows_toast(title, message))
        return web.json_response(res)
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)



def register_routes(app):
    app.router.add_get("/api/cashflow/monthly", handle_get_monthly_cashflow)
    app.router.add_post("/api/cashflow/events", handle_create_cashflow_event)
    app.router.add_delete("/api/cashflow/events/{id}", handle_delete_cashflow_event)
    app.router.add_post("/api/cashflow/ai-audit", handle_cashflow_ai_audit)
    app.router.add_get("/api/reports/monthly", handle_get_monthly_report)
    app.router.add_get("/api/news/weekly", handle_get_weekly_news)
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
    app.router.add_post("/api/reminders/settings", handle_update_notification_settings)
    app.router.add_post("/api/reminders/notify", handle_send_desktop_notification)
