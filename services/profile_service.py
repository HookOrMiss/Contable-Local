import math
from datetime import datetime, timedelta
from typing import Dict, Any, List
from database.db import (
    get_connection,
    get_net_worth_summary,
    get_accounts,
    get_investments,
    get_goals,
    get_all_settings
)

LEVEL_THRESHOLDS = [
    {"level": 1, "title": "Iniciado de Bóveda", "min_xp": 0, "max_xp": 800, "icon": "shield", "color": "#94a3b8"},
    {"level": 2, "title": "Ahorrador Estratégico", "min_xp": 801, "max_xp": 1800, "icon": "savings", "color": "#38bdf8"},
    {"level": 3, "title": "Inversor Bogleheads", "min_xp": 1801, "max_xp": 3200, "icon": "trending_up", "color": "#4edea3"},
    {"level": 4, "title": "Gestor Cuantitativo", "min_xp": 3201, "max_xp": 4800, "icon": "analytics", "color": "#a78bfa"},
    {"level": 5, "title": "Arquitecto de Riqueza", "min_xp": 4801, "max_xp": 6500, "icon": "diamond", "color": "#fbbf24"},
    {"level": 6, "title": "Soberano Financiero", "min_xp": 6501, "max_xp": 99999, "icon": "military_tech", "color": "#f43f5e"},
]

def calculate_profile_data() -> Dict[str, Any]:
    """
    Calcula el perfil de usuario, nivel patrimonial, XP,
    sistema de logros desbloqueables, score de salud financiera y proyección de metas.
    """
    summary = get_net_worth_summary()
    accounts = get_accounts()
    investments = get_investments()
    goals = get_goals()
    settings = get_all_settings()

    total_nw = summary.get("net_worth", 0.0)
    total_cash = summary.get("liquidity", 0.0)
    total_invested = summary.get("invested_value", 0.0)
    monthly_income = summary.get("monthly_income", 0.0)
    monthly_expense = summary.get("monthly_expense", 0.0)
    monthly_savings = summary.get("monthly_savings", 0.0)
    savings_rate = summary.get("savings_rate", 0.0)

    # Gastos mensuales promedio de supervivencia (mínimo 1000€ para evitar divisiones irreales)
    essential_monthly_burn = max(1000.0, monthly_expense if monthly_expense > 0 else 1500.0)
    emergency_months_covered = round(total_cash / essential_monthly_burn, 1)

    # Comprobar mensajes en chat para logros de uso de IA
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as cnt FROM chat_messages WHERE role = 'user';")
    chat_count = cursor.fetchone()["cnt"]
    conn.close()

    # Tipos de activos distintos en cartera
    asset_types = set()
    has_bogle_asset = False
    for inv in investments:
        asset_types.add(inv.get("type", "other"))
        sym = inv.get("symbol", "").upper()
        name = inv.get("name", "").upper()
        if any(b in sym or b in name for b in ["VWCE", "MSCI", "VANGUARD", "ISHARES", "INDEX"]):
            has_bogle_asset = True

    if total_cash > 0:
        asset_types.add("cash")

    # Metas completadas
    completed_goals = [g for g in goals if g.get("current_amount", 0) >= g.get("target_amount", 1)]

    # --- DEFINICIÓN DE LOGROS Y CÁLCULO DE XP ---
    achievements = [
        {
            "id": "emergency_3m",
            "title": "Colchón de Acero",
            "category": "Seguridad",
            "description": "Tener al menos 3 meses de gastos fijos cubiertos en liquidez.",
            "xp": 400,
            "icon": "shield",
            "color": "#38bdf8",
            "unlocked": emergency_months_covered >= 3.0,
            "progress_current": emergency_months_covered,
            "progress_target": 3.0,
            "progress_pct": min(100, int((emergency_months_covered / 3.0) * 100))
        },
        {
            "id": "emergency_6m",
            "title": "Bóveda Inexpugnable",
            "category": "Seguridad",
            "description": "Alcanzar 6 meses de gastos fijos en tu fondo de contingencia.",
            "xp": 600,
            "icon": "verified_user",
            "color": "#4edea3",
            "unlocked": emergency_months_covered >= 6.0,
            "progress_current": emergency_months_covered,
            "progress_target": 6.0,
            "progress_pct": min(100, int((emergency_months_covered / 6.0) * 100))
        },
        {
            "id": "first_investment",
            "title": "Semilla Inversora",
            "category": "Inversión",
            "description": "Registrar tu primer activo productivo en la cartera.",
            "xp": 300,
            "icon": "spa",
            "color": "#a78bfa",
            "unlocked": len(investments) >= 1,
            "progress_current": len(investments),
            "progress_target": 1,
            "progress_pct": 100 if len(investments) >= 1 else 0
        },
        {
            "id": "bogleheads_mindset",
            "title": "Mente Bogleheads",
            "category": "Inversión",
            "description": "Indexarse globalmente con un fondo o ETF (VWCE, MSCI World o Vanguard).",
            "xp": 450,
            "icon": "public",
            "color": "#4edea3",
            "unlocked": has_bogle_asset,
            "progress_current": 1 if has_bogle_asset else 0,
            "progress_target": 1,
            "progress_pct": 100 if has_bogle_asset else 0
        },
        {
            "id": "sovereign_diversification",
            "title": "Diversificación Soberana",
            "category": "Estrategia",
            "description": "Poseer activos en al menos 3 clases distintas (Caja, Renta Variable, Cripto/Bonos).",
            "xp": 500,
            "icon": "pie_chart",
            "color": "#f59e0b",
            "unlocked": len(asset_types) >= 3,
            "progress_current": len(asset_types),
            "progress_target": 3,
            "progress_pct": min(100, int((len(asset_types) / 3) * 100))
        },
        {
            "id": "net_worth_10k",
            "title": "Club de los 10k",
            "category": "Patrimonio",
            "description": "Superar los 10.000 € de patrimonio neto consolidado.",
            "xp": 350,
            "icon": "military_tech",
            "color": "#38bdf8",
            "unlocked": total_nw >= 10000.0,
            "progress_current": total_nw,
            "progress_target": 10000.0,
            "progress_pct": min(100, int((total_nw / 10000.0) * 100))
        },
        {
            "id": "net_worth_50k",
            "title": "Fortaleza de los 50k",
            "category": "Patrimonio",
            "description": "Alcanzar 50.000 € de patrimonio neto.",
            "xp": 600,
            "icon": "castle",
            "color": "#a78bfa",
            "unlocked": total_nw >= 50000.0,
            "progress_current": total_nw,
            "progress_target": 50000.0,
            "progress_pct": min(100, int((total_nw / 50000.0) * 100))
        },
        {
            "id": "net_worth_100k",
            "title": "Soberanía de los 100k",
            "category": "Patrimonio",
            "description": "Hito de los seis dígitos: 100.000 € de patrimonio neto.",
            "xp": 1000,
            "icon": "diamond",
            "color": "#fbbf24",
            "unlocked": total_nw >= 100000.0,
            "progress_current": total_nw,
            "progress_target": 100000.0,
            "progress_pct": min(100, int((total_nw / 100000.0) * 100))
        },
        {
            "id": "savings_rate_25",
            "title": "Ahorrador Disciplinado",
            "category": "Tesorería",
            "description": "Mantener una tasa de ahorro mensual de al menos el 25%.",
            "xp": 350,
            "icon": "trending_up",
            "color": "#4edea3",
            "unlocked": savings_rate >= 25.0,
            "progress_current": savings_rate,
            "progress_target": 25.0,
            "progress_pct": min(100, int((savings_rate / 25.0) * 100))
        },
        {
            "id": "savings_rate_40",
            "title": "Ahorrador de Élite (FIRE)",
            "category": "Tesorería",
            "description": "Tasa de ahorro superior al 40% mensual para acelerar la libertad financiera.",
            "xp": 500,
            "icon": "rocket_launch",
            "color": "#f43f5e",
            "unlocked": savings_rate >= 40.0,
            "progress_current": savings_rate,
            "progress_target": 40.0,
            "progress_pct": min(100, int((savings_rate / 40.0) * 100))
        },
        {
            "id": "goal_conqueror",
            "title": "Conquistador de Metas",
            "category": "Objetivos",
            "description": "Completar al 100% al menos un objetivo de ahorro marcado.",
            "xp": 450,
            "icon": "flag",
            "color": "#fbbf24",
            "unlocked": len(completed_goals) >= 1,
            "progress_current": len(completed_goals),
            "progress_target": 1,
            "progress_pct": 100 if len(completed_goals) >= 1 else 0
        },
        {
            "id": "ai_auditor",
            "title": "Auditor Forense con IA",
            "category": "Bóveda Local",
            "description": "Interactuar y auditar tus cuentas con el motor de IA local Aura-Finance.",
            "xp": 300,
            "icon": "psychology",
            "color": "#a78bfa",
            "unlocked": chat_count >= 3,
            "progress_current": chat_count,
            "progress_target": 3,
            "progress_pct": min(100, int((chat_count / 3) * 100))
        }
    ]

    # Calcular XP Total acumulado
    total_xp = sum(a["xp"] for a in achievements if a["unlocked"])

    # Determinar Nivel actual y progreso al siguiente nivel
    current_level = LEVEL_THRESHOLDS[0]
    next_level = LEVEL_THRESHOLDS[1]
    for i, lvl in enumerate(LEVEL_THRESHOLDS):
        if total_xp >= lvl["min_xp"]:
            current_level = lvl
            next_level = LEVEL_THRESHOLDS[i + 1] if i + 1 < len(LEVEL_THRESHOLDS) else None

    if next_level:
        level_span = next_level["min_xp"] - current_level["min_xp"]
        xp_in_level = total_xp - current_level["min_xp"]
        level_progress_pct = min(100, max(0, int((xp_in_level / max(1, level_span)) * 100)))
        xp_needed = next_level["min_xp"] - total_xp
    else:
        level_progress_pct = 100
        xp_needed = 0

    # --- SCORE DE SALUD FINANCIERA (0 - 100) ---
    score_emergency = min(25.0, (emergency_months_covered / 6.0) * 25.0)
    score_savings = min(25.0, (max(0.0, savings_rate) / 40.0) * 25.0)
    score_invest = 25.0 if len(investments) >= 2 and total_invested > 1000 else (12.5 if len(investments) >= 1 else 0.0)
    score_goals = 25.0 if len(goals) > 0 and any(g["current_amount"] > 0 for g in goals) else 10.0

    financial_health_score = int(round(score_emergency + score_savings + score_invest + score_goals))

    # --- PROYECCIÓN INTELIGENTE DE METAS ---
    month_names_es = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ]
    now = datetime.now()
    projected_goals = []

    for g in goals:
        target = float(g.get("target_amount", 0))
        current = float(g.get("current_amount", 0))
        remaining = max(0.0, target - current)
        pct = min(100, int((current / max(1.0, target)) * 100))

        # Estimación basada en el ahorro mensual real
        if remaining == 0:
            status_text = "¡Meta Cumplida con Éxito!"
            est_completion = "Completada"
            months_left = 0
        elif monthly_savings > 50:
            months_left = math.ceil(remaining / monthly_savings)
            future_date = now + timedelta(days=months_left * 30.5)
            month_label = month_names_es[future_date.month - 1]
            est_completion = f"{month_label} {future_date.year}"
            status_text = f"A tu ritmo actual de ahorro (+{monthly_savings:,.0f} €/mes), la alcanzarás en {months_left} meses."
        else:
            months_left = None
            est_completion = "Ahorro mensual bajo"
            status_text = "Aumenta tu tasa de ahorro para acelerar esta meta."

        projected_goals.append({
            "id": g.get("id"),
            "title": g.get("title"),
            "category": g.get("category", "Ahorro"),
            "target_amount": target,
            "current_amount": current,
            "remaining_amount": remaining,
            "progress_pct": pct,
            "icon": g.get("icon", "flag"),
            "color": g.get("color", "#4edea3"),
            "target_date": g.get("target_date"),
            "estimated_completion": est_completion,
            "months_left": months_left,
            "status_text": status_text
        })

    user_name = settings.get("user_name", "Alejandro")
    user_avatar = settings.get("user_avatar", "account_circle")
    user_bio = settings.get("user_bio", "Inversor Bogleheads a largo plazo y optimización fiscal soberana.")
    user_title = current_level["title"]

    return {
        "user": {
            "name": user_name,
            "avatar": user_avatar,
            "bio": user_bio,
            "title": user_title,
            "currency": settings.get("currency", "EUR")
        },
        "level": {
            "current": current_level["level"],
            "title": current_level["title"],
            "icon": current_level["icon"],
            "color": current_level["color"],
            "total_xp": total_xp,
            "progress_pct": level_progress_pct,
            "xp_needed": xp_needed,
            "next_title": next_level["title"] if next_level else "Máximo Nivel Alcanzado"
        },
        "health_score": {
            "total": financial_health_score,
            "emergency_coverage_months": emergency_months_covered,
            "savings_rate_pct": savings_rate,
            "monthly_savings": monthly_savings,
            "net_worth": total_nw,
            "cash_vs_invested_ratio": round((total_invested / max(1.0, total_nw)) * 100, 1)
        },
        "achievements": achievements,
        "unlocked_count": sum(1 for a in achievements if a["unlocked"]),
        "total_achievements": len(achievements),
        "goals": projected_goals
    }
