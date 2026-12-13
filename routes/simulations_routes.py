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
from services.fire_simulation_service import fire_simulation_service
from routes.shared import ollama_svc, logger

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
    report_id = request.match_info.get("id") or request.match_info.get("filename")
    html = _sim_reports_cache.get(report_id)
    if not html:
        return web.Response(text="<h2>Informe pericial no encontrado o expirado.</h2>", content_type="text/html", status=404)
    return web.Response(text=html, content_type="text/html")


async def handle_calculate_irpf(request):
    """Calcula la simulación completa de IRPF, retención y deducción de alquiler."""
    data = await request.json()
    result = tax_simulation_service.calculate_irpf(data)
    return web.json_response(result)


async def handle_get_fire_defaults(request):
    """Devuelve valores iniciales reales para la calculadora FIRE."""
    return web.json_response({"success": True, "defaults": fire_simulation_service.get_defaults()})


async def handle_calculate_fire(request):
    """Calcula la trayectoria FIRE, Coast FIRE y sensibilidad."""
    data = await request.json()
    result = fire_simulation_service.calculate_fire(data)
    return web.json_response(result)


def register_routes(app):
    app.router.add_get("/api/simulations/presets", handle_get_simulation_presets)
    app.router.add_post("/api/simulations/calculate", handle_calculate_simulation)
    app.router.add_post("/api/simulations/investment-ai", handle_simulate_investment_ai)
    app.router.add_post("/api/simulations/hub-ai", handle_simulation_hub_ai)
    app.router.add_post("/api/simulations/export-pdf", handle_export_simulation_pdf)
    app.router.add_get("/api/simulations/download-pdf/{filename}", handle_download_simulation_pdf)
    app.router.add_get("/report/{id}", handle_serve_report)
    app.router.add_get("/api/reports/serve/{id}", handle_serve_report)
    app.router.add_post("/api/simulations/irpf/calculate", handle_calculate_irpf)
    app.router.add_get("/api/simulations/fire/defaults", handle_get_fire_defaults)
    app.router.add_post("/api/simulations/fire/calculate", handle_calculate_fire)
