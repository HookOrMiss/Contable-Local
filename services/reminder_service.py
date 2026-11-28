import os
import sys
import asyncio
import logging
import subprocess
from datetime import datetime, date, timedelta
from typing import Dict, Any, Optional

from database.db import get_all_settings, set_setting

logger = logging.getLogger(__name__)

# Rutas de scripts auxiliares
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS_DIR = os.path.join(BASE_DIR, "scripts")
PS1_NOTIFY_PATH = os.path.join(SCRIPTS_DIR, "windows_notify.ps1")

class ReminderService:
    """
    Servicio de gestión de recordatorios quincenales (día 15 y último día de mes)
    con notificaciones nativas en el Centro de Notificaciones de Windows
    y verificación periódica en segundo plano.
    """

    @staticmethod
    def get_last_day_of_month(target_date: Optional[date] = None) -> int:
        """Devuelve el número del último día del mes (28, 29, 30 o 31)."""
        d = target_date or date.today()
        # Avanzar al siguiente mes y retroceder
        next_month = d.replace(day=28) + timedelta(days=4)
        last_day_date = next_month - timedelta(days=next_month.day)
        return last_day_date.day

    @classmethod
    def is_reminder_day(cls, check_date: Optional[date] = None) -> Dict[str, Any]:
        """
        Comprueba si la fecha indicada corresponde a un día de recordatorio quincenal:
        - Día 15: Revisión de mitad de mes.
        - Último día de mes (28-31): Cierre y conciliación mensual.
        """
        d = check_date or date.today()
        day = d.day
        last_day = cls.get_last_day_of_month(d)

        is_15th = (day == 15)
        is_last_day = (day == last_day)

        reminder_type = None
        title = ""
        message = ""

        if is_15th:
            reminder_type = "mid_month"
            title = "Aura Vault • Recordatorio Quincenal (Día 15)"
            message = "Hoy es día 15: Revisa tus cuentas, recibos cobrados y actualiza tu extracto bancario para mantener tus previsiones al día."
        elif is_last_day:
            reminder_type = "month_end"
            title = "Aura Vault • Cierre de Mes & Actualización"
            message = "Hoy es el último día del mes: Es momento de conciliar cuentas, registrar ahorros e inversiones y cerrar el balance mensual con Aura."

        return {
            "is_reminder_day": bool(is_15th or is_last_day),
            "type": reminder_type,
            "day": day,
            "last_day": last_day,
            "title": title,
            "message": message,
            "date": d.isoformat()
        }

    @classmethod
    def send_windows_toast(cls, title: str, message: str) -> Dict[str, Any]:
        """
        Dispara una notificación nativa en el panel de notificaciones de Windows
        utilizando PowerShell y el NotificationManager de Windows.
        """
        if not os.path.exists(PS1_NOTIFY_PATH):
            return {"success": False, "error": f"Script de notificación no encontrado en {PS1_NOTIFY_PATH}"}

        try:
            cmd = [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy", "Bypass",
                "-File", PS1_NOTIFY_PATH,
                title,
                message
            ]
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            if res.returncode == 0 and ("SUCCESS" in res.stdout or "FALLBACK_SUCCESS" in res.stdout):
                logger.info(f"Notificación nativa de Windows enviada con éxito: '{title}'")
                return {"success": True, "output": res.stdout.strip()}
            else:
                err_msg = res.stderr.strip() or res.stdout.strip() or f"Código de salida: {res.returncode}"
                logger.warning(f"Error emitiendo notificación de Windows: {err_msg}")
                return {"success": False, "error": err_msg}
        except Exception as e:
            logger.error(f"Excepción al invocar notificación de Windows: {e}")
            return {"success": False, "error": str(e)}

    @classmethod
    def check_and_send_scheduled_reminder(cls, force: bool = False) -> Dict[str, Any]:
        """
        Verifica si hoy es día de recordatorio y, si aún no se ha notificado hoy,
        emite la notificación nativa en Windows y guarda el registro.
        """
        today_str = date.today().isoformat()
        info = cls.is_reminder_day()

        if not info["is_reminder_day"] and not force:
            return {
                "triggered": False,
                "reason": f"Hoy ({today_str}) no es día 15 ni fin de mes.",
                "info": info
            }

        # Comprobar si las notificaciones / recordatorios están habilitados
        settings = get_all_settings()
        if not force:
            if settings.get("notifications_enabled", "1") == "0":
                return {"success": False, "triggered": False, "reason": "Notificaciones generales desactivadas.", "info": info}
            if settings.get("scheduled_reminders_enabled", "1") == "0":
                return {"success": False, "triggered": False, "reason": "Recordatorios programados desactivados.", "info": info}

        last_notified = settings.get("last_bimonthly_reminder_date")

        if last_notified == today_str and not force:
            return {
                "triggered": False,
                "reason": f"Ya se ha emitido el recordatorio de hoy ({today_str}).",
                "info": info
            }

        title = info["title"] or "Aura Vault • Recordatorio de Actualización"
        msg = info["message"] or "Recuerda actualizar tus cuentas bancarias, extractos e inversiones hoy."

        toast_res = cls.send_windows_toast(title, msg)
        if toast_res.get("success"):
            set_setting("last_bimonthly_reminder_date", today_str)
            set_setting("last_bimonthly_reminder_type", info.get("type") or "manual")

        return {
            "success": toast_res.get("success", False),
            "triggered": toast_res.get("success", False),
            "error": toast_res.get("error"),
            "info": info,
            "toast_result": toast_res,
            "date": today_str
        }

    @classmethod
    def register_windows_task_scheduler(cls, day_15_time: str = "10:00", end_time: str = "18:00") -> Dict[str, Any]:
        """
        Registra o actualiza las Tareas Programadas en Windows (schtasks)
        para ejecutar la notificación quincenal el 15 y último día de mes a las horas configuradas.
        """
        import re
        t15 = day_15_time if re.match(r"^\d{2}:\d{2}$", str(day_15_time)) else "10:00"
        tend = end_time if re.match(r"^\d{2}:\d{2}$", str(end_time)) else "18:00"

        set_setting("reminder_day_15_time", t15)
        set_setting("reminder_end_time", tend)
        set_setting("scheduled_reminders_enabled", "1")

        task_name = "AuraVault_Quincenal_Reminder"
        ps1_path = PS1_NOTIFY_PATH
        cmd_action = f'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "{ps1_path}" "Aura Vault • Recordatorio Quincenal" "Recuerda actualizar tus datos contables e inversiones hoy."'

        try:
            cmd_task = [
                "schtasks", "/Create", "/F",
                "/SC", "MONTHLY",
                "/D", "15",
                "/TN", f"{task_name}_15",
                "/TR", cmd_action,
                "/ST", t15
            ]
            res15 = subprocess.run(cmd_task, capture_output=True, text=True, timeout=10)

            cmd_task_end = [
                "schtasks", "/Create", "/F",
                "/SC", "MONTHLY",
                "/MO", "LASTDAY",
                "/M", "*",
                "/TN", f"{task_name}_FinMes",
                "/TR", cmd_action,
                "/ST", tend
            ]
            res_end = subprocess.run(cmd_task_end, capture_output=True, text=True, timeout=10)

            success = (res15.returncode == 0 and res_end.returncode == 0)
            out15 = res15.stdout.strip() or res15.stderr.strip()
            out_end = res_end.stdout.strip() or res_end.stderr.strip()
            return {
                "success": success,
                "error": None if success else (res15.stderr.strip() or res_end.stderr.strip() or out_end or out15),
                "task_15": out15,
                "task_end": out_end,
                "tasks": {
                    "day_15": f"Día 15 a las {t15}",
                    "end_of_month": f"Último día de mes a las {tend}"
                },
                "day_15_time": t15,
                "end_time": tend,
                "message": f"Tareas programadas en Windows (Día 15 a las {t15} y Fin de mes a las {tend})."
            }
        except Exception as e:
            logger.error(f"Error registrando tarea programada en Windows: {e}")
            return {"success": False, "error": str(e)}

    @classmethod
    def disable_windows_task_scheduler(cls) -> Dict[str, Any]:
        """Elimina las tareas programadas de recordatorios en Windows."""
        set_setting("scheduled_reminders_enabled", "0")
        for suffix in ("_15", "_FinMes"):
            try:
                subprocess.run(
                    ["schtasks", "/Delete", "/F", "/TN", f"AuraVault_Quincenal_Reminder{suffix}"],
                    capture_output=True, text=True, timeout=10
                )
            except Exception:
                pass
        return {"success": True, "message": "Recordatorios programados en Windows desactivados."}

    @classmethod
    def get_reminder_status(cls) -> Dict[str, Any]:
        """Devuelve el estado y configuración actual de notificaciones y recordatorios."""
        info = cls.is_reminder_day()
        settings = get_all_settings()
        last_date = settings.get("last_bimonthly_reminder_date")
        return {
            "success": True,
            "reminder_info": info,
            "last_notified_date": last_date,
            "is_already_notified_today": (last_date == date.today().isoformat()),
            "notifications_enabled": settings.get("notifications_enabled", "1") != "0",
            "scheduled_reminders_enabled": settings.get("scheduled_reminders_enabled", "1") != "0",
            "day_15_time": settings.get("reminder_day_15_time", "10:00"),
            "end_time": settings.get("reminder_end_time", "18:00"),
        }

reminder_service = ReminderService()
