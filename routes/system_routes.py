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
    clear_all_data,
    seed_demo_data,
    get_all_settings,
    set_setting,
    verify_vault_password,
    set_vault_password,
    export_database_json,
    import_database_json,
    create_backup,
    list_backups,
    restore_backup,
    delete_backup,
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


async def handle_get_settings(request):
    settings = get_all_settings()
    return web.json_response(settings)

async def handle_update_settings(request):
    data = await request.json()
    for k, v in data.items():
        set_setting(k, str(v))
    if data.get("ollama_url"):
        ollama_svc.base_url = str(data["ollama_url"]).rstrip("/")
    if data.get("ollama_model"):
        ollama_svc.model = str(data["ollama_model"])
    if data.get("ai_api_key"):
        ollama_svc.api_key = str(data["ai_api_key"])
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
        if "avatar" in body and body["avatar"] is not None:
            set_setting("user_avatar", str(body["avatar"]).strip())
        if "bio" in body:
            set_setting("user_bio", body["bio"].strip())
        if "currency" in body and body["currency"]:
            set_setting("currency", body["currency"].strip())
        return web.json_response({"success": True})
    except Exception as e:
        logger.error(f"Error actualizando perfil: {e}")
        return web.json_response({"error": str(e)}, status=500)



async def handle_auth_status(request):
    return web.json_response({"success": True, "has_password": True})

async def handle_auth_verify(request):
    try:
        data = await request.json()
        pwd = str(data.get("password", ""))
        if verify_vault_password(pwd):
            return web.json_response({"success": True})
        return web.json_response({"success": False, "error": "Contraseña o PIN incorrecto"}, status=401)
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)

async def handle_auth_change_password(request):
    try:
        data = await request.json()
        current_pwd = str(data.get("current_password", ""))
        new_pwd = str(data.get("new_password", "")).strip()
        if not verify_vault_password(current_pwd):
            return web.json_response({"success": False, "error": "La contraseña actual no es correcta"}, status=401)
        if len(new_pwd) < 4:
            return web.json_response({"success": False, "error": "La nueva contraseña debe tener al menos 4 caracteres"}, status=400)
        set_vault_password(new_pwd)
        return web.json_response({"success": True, "message": "Contraseña actualizada correctamente"})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)


async def handle_system_exit(request):
    """Cierra la ventana nativa (si aplica) y detiene el proceso local de Aura Vault."""
    import threading
    import os

    def _shutdown():
        try:
            import webview
            for w in list(getattr(webview, "windows", []) or []):
                try:
                    w.destroy()
                except Exception:
                    pass
        except Exception:
            pass
        os._exit(0)

    threading.Timer(0.15, _shutdown).start()
    return web.json_response({"success": True, "closing": True})


def register_routes(app):
    app.router.add_post("/api/system/exit", handle_system_exit)
    app.router.add_get("/api/auth/status", handle_auth_status)
    app.router.add_post("/api/auth/verify", handle_auth_verify)
    app.router.add_post("/api/auth/change-password", handle_auth_change_password)
    app.router.add_get("/api/status", handle_status)
    app.router.add_post("/api/model", handle_set_model)
    app.router.add_get("/api/settings", handle_get_settings)
    app.router.add_post("/api/settings", handle_update_settings)
    app.router.add_post("/api/reset-database", handle_reset_database)
    app.router.add_post("/api/seed-demo", handle_seed_demo)
    app.router.add_get("/api/backup/export", handle_export_backup)
    app.router.add_post("/api/backup/import", handle_import_backup)
    app.router.add_get("/api/system/backups", handle_system_backups_list)
    app.router.add_post("/api/system/backup", handle_system_create_backup)
    app.router.add_post("/api/system/backup/restore", handle_system_restore_backup)
    app.router.add_delete("/api/system/backup/{filename}", handle_system_delete_backup)
    app.router.add_get("/api/system/backup/download/{filename}", handle_system_download_backup)
    app.router.add_get("/api/profile", handle_get_profile)
    app.router.add_post("/api/profile", handle_update_profile)
