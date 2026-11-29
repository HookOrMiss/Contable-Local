import asyncio
import logging
from aiohttp import web

from services.enable_banking_service import EnableBankingError, enable_banking_service

logger = logging.getLogger(__name__)


async def handle_get_banksync_config(request):
    try:
        return web.json_response(enable_banking_service.get_config(include_secret=False))
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)


async def handle_save_banksync_config(request):
    try:
        data = await request.json()
        cfg = enable_banking_service.save_config(
            app_id=data.get("app_id"),
            private_key_pem=data.get("private_key_pem"),
            redirect_url=data.get("redirect_url"),
            auto_sync=data.get("auto_sync"),
        )
        return web.json_response({"success": True, "config": cfg})
    except EnableBankingError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        logger.error(f"Error guardando config Enable Banking: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_list_banks(request):
    country = request.query.get("country", "ES")
    try:
        loop = asyncio.get_running_loop()
        banks = await loop.run_in_executor(None, lambda: enable_banking_service.list_aspsps(country))
        return web.json_response({"success": True, "banks": banks})
    except EnableBankingError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_start_bank_auth(request):
    try:
        data = await request.json()
        bank_name = (data.get("bank_name") or "").strip()
        country = (data.get("country") or "ES").strip()
        redirect_url = data.get("redirect_url")
        if not bank_name:
            return web.json_response({"success": False, "error": "bank_name es obligatorio"}, status=400)

        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(
            None,
            lambda: enable_banking_service.start_auth(bank_name, country, redirect_url),
        )
        return web.json_response({"success": True, **res})
    except EnableBankingError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_bank_callback_post(request):
    try:
        data = await request.json()
        code_or_url = data.get("code_or_url") or data.get("code") or ""
        bank_name = data.get("bank_name", "")
        country = data.get("country", "ES")
        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(
            None,
            lambda: enable_banking_service.complete_session(code_or_url, bank_name, country),
        )
        return web.json_response({"success": True, **res})
    except EnableBankingError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        logger.error(f"Error completando sesión Enable Banking: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_bank_callback_get(request):
    code = request.query.get("code", "")
    if not code:
        return web.Response(text="Falta parámetro ?code= en la redirección.", status=400)
    try:
        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(None, lambda: enable_banking_service.complete_session(code))
        return web.Response(
            text=(
                f"<html><body style='background:#090d14;color:#e2e2e9;font-family:sans-serif;padding:40px;text-align:center;'>"
                f"<h2 style='color:#4edea3;'>Banco vinculado con éxito ({res.get('bank_name')})</h2>"
                f"<p>Ya puedes cerrar esta pestaña y volver a Aura Vault para mapear tus cuentas.</p>"
                f"</body></html>"
            ),
            content_type="text/html",
        )
    except Exception as e:
        return web.Response(text=f"Error completando autorización: {e}", status=400)


async def handle_list_connections(request):
    try:
        return web.json_response({"connections": enable_banking_service.list_connections()})
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)


async def handle_map_connection(request):
    try:
        conn_id = int(request.match_info["id"])
        data = await request.json()
        res = enable_banking_service.update_account_map(conn_id, data.get("account_map") or {})
        return web.json_response(res)
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)


async def handle_delete_connection(request):
    try:
        conn_id = int(request.match_info["id"])
        enable_banking_service.delete_connection(conn_id)
        return web.json_response({"success": True})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)


async def handle_sync_banks(request):
    try:
        data = {}
        if request.can_read_body:
            try:
                data = await request.json()
            except Exception:
                data = {}
        conn_id = data.get("connection_id")
        loop = asyncio.get_running_loop()
        if conn_id:
            res = await loop.run_in_executor(None, lambda: enable_banking_service.sync_connection(int(conn_id)))
            return web.json_response({"success": True, **res})
        res = await loop.run_in_executor(None, enable_banking_service.sync_all_connections)
        return web.json_response(res)
    except EnableBankingError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        logger.error(f"Error sincronizando bancos: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_preview_sync(request):
    try:
        data = {}
        if request.can_read_body:
            try:
                data = await request.json()
            except Exception:
                data = {}
        conn_id = data.get("connection_id")
        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(
            None,
            lambda: enable_banking_service.preview_sync(int(conn_id) if conn_id else None),
        )
        return web.json_response(res)
    except EnableBankingError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        logger.error(f"Error previsualizando sync bancaria: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_commit_sync(request):
    try:
        data = await request.json()
        items = data.get("items") or []
        account_updates = data.get("account_updates") or []
        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(
            None,
            lambda: enable_banking_service.commit_sync(items, account_updates),
        )
        return web.json_response(res)
    except Exception as e:
        logger.error(f"Error confirmando sync bancaria: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)


def register_routes(app):
    app.router.add_get("/api/banksync/config", handle_get_banksync_config)
    app.router.add_post("/api/banksync/config", handle_save_banksync_config)
    app.router.add_get("/api/banksync/banks", handle_list_banks)
    app.router.add_post("/api/banksync/auth", handle_start_bank_auth)
    app.router.add_post("/api/banksync/callback", handle_bank_callback_post)
    app.router.add_get("/api/banksync/callback", handle_bank_callback_get)
    app.router.add_get("/api/banksync/connections", handle_list_connections)
    app.router.add_post("/api/banksync/connections/{id}/map", handle_map_connection)
    app.router.add_delete("/api/banksync/connections/{id}", handle_delete_connection)
    app.router.add_post("/api/banksync/sync", handle_sync_banks)
    app.router.add_post("/api/banksync/preview", handle_preview_sync)
    app.router.add_post("/api/banksync/commit", handle_commit_sync)
