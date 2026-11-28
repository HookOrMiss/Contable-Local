import asyncio
import logging
import os
from datetime import datetime
from aiohttp import web

from database.db import create_backup, get_connection, init_db
from routes import register_all_routes
from services.reminder_service import reminder_service

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("AuraServer")


async def background_reminder_worker(app):
    """Comprueba cada hora si es día 15 o fin de mes para enviar el recordatorio en Windows."""
    logger.info("Monitor en segundo plano de recordatorios quincenales (Día 15 y Fin de mes) activo.")
    try:
        await asyncio.sleep(15)
        reminder_service.check_and_send_scheduled_reminder(force=False)
        while True:
            await asyncio.sleep(3600)
            reminder_service.check_and_send_scheduled_reminder(force=False)
    except asyncio.CancelledError:
        logger.info("Monitor de recordatorios quincenales detenido.")
    except Exception as e:
        logger.error(f"Error en worker de recordatorios: {e}")


async def background_backup_worker(application):
    """Ejecuta copias de seguridad automáticas rotativas cada 12 horas."""
    while True:
        try:
            await asyncio.sleep(43200)
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, lambda: create_backup(manual=False))
        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.error(f"Error en worker de backup automático: {e}")


def create_app():
    app = web.Application(client_max_size=1024**2 * 25)  # 25 MB para adjuntos/backups

    async def cors_middleware(app, handler):
        async def middleware(request):
            if request.method == "OPTIONS":
                return web.Response(headers={
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
                    "Access-Control-Allow-Headers": "Content-Type"
                })
            response = await handler(request)
            response.headers["Access-Control-Allow-Origin"] = "*"
            return response
        return middleware

    app.middlewares.append(cors_middleware)

    # Registrar todas las rutas modulares por dominio
    register_all_routes(app)

    async def _run_ollama_warmup():
        try:
            from routes.shared import ollama_svc
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, ollama_svc.warmup)
        except Exception as e:
            logger.debug(f"Warmup de Ollama en segundo plano omitido: {e}")

    async def start_background_tasks(application):
        application["reminder_task"] = asyncio.create_task(background_reminder_worker(application))
        application["backup_task"] = asyncio.create_task(background_backup_worker(application))
        application["ollama_warmup_task"] = asyncio.create_task(_run_ollama_warmup())

    async def cleanup_background_tasks(application):
        for task_key in ["reminder_task", "backup_task"]:
            task = application.get(task_key)
            if task:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass

    app.on_startup.append(start_background_tasks)
    app.on_cleanup.append(cleanup_background_tasks)

    # Servir archivos estáticos del frontend sin caché agresiva en JS/CSS/HTML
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
    app.router.add_static("/vendor", os.path.join(frontend_dir, "vendor"))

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
