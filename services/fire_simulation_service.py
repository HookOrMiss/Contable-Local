from datetime import date, timedelta
from typing import Any, Dict, List

from database.db import get_connection, get_net_worth_summary


FIRE_MODES = {
    "lean": {"label": "Lean FIRE (80% gastos)", "multiplier": 0.80},
    "regular": {"label": "Regular FIRE (100% gastos)", "multiplier": 1.00},
    "fat": {"label": "Fat FIRE (150% gastos)", "multiplier": 1.50},
}


class FireSimulationService:
    """
    Calculadora de Independencia Financiera (FIRE) estilo Maybe Finance.
    Calcula Número FIRE, Coast FIRE, años/edad objetivo, trayectoria real
    ajustada a inflación y tabla de sensibilidad según tasa de ahorro y SWR.
    """

    @staticmethod
    def get_defaults() -> Dict[str, Any]:
        """Obtiene patrimonio neto actual y promedios mensuales de los últimos 90 días."""
        nw = get_net_worth_summary()
        current_net_worth = round(float(nw.get("total_net_worth", 0.0)), 2)

        since_date = (date.today() - timedelta(days=90)).isoformat()
        conn = get_connection()
        try:
            row = conn.execute(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS total_inc,
                    COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_exp
                FROM transactions
                WHERE date >= ? AND COALESCE(category, '') != 'Transferencia Interna'
                """,
                (since_date,),
            ).fetchone()
            avg_income = round(float(row["total_inc"]) / 3.0, 2) if row else 0.0
            avg_expenses = round(float(row["total_exp"]) / 3.0, 2) if row else 0.0
        finally:
            conn.close()

        monthly_expenses = avg_expenses if avg_expenses > 0 else 1200.0
        monthly_savings = round(max(0.0, avg_income - avg_expenses), 2) if avg_income > 0 else 500.0

        return {
            "current_net_worth": current_net_worth,
            "current_age": 28,
            "monthly_expenses": monthly_expenses,
            "monthly_income": avg_income,
            "monthly_savings": monthly_savings,
            "expected_return": 7.0,
            "inflation_rate": 2.5,
            "swr": 4.0,
            "fire_mode": "regular",
            "target_retirement_age": 65,
        }

    @staticmethod
    def _simulate_years_to_fire(
        start_nw: float,
        annual_savings: float,
        real_return: float,
        fire_number: float,
        max_years: int = 70,
    ) -> Dict[str, Any]:
        if fire_number <= 0:
            return {"years": 0.0, "reached": True, "series": []}

        nw = float(start_nw)
        contrib_only = float(start_nw)
        series: List[Dict[str, Any]] = [
            {
                "year_offset": 0,
                "net_worth": round(nw, 2),
                "contributions_only": round(contrib_only, 2),
                "fire_number": round(fire_number, 2),
            }
        ]

        if nw >= fire_number:
            # Proyectar 10 años mínimos para la gráfica aunque ya se haya alcanzado
            for y in range(1, 11):
                nw = nw * (1.0 + real_return) + annual_savings
                contrib_only += annual_savings
                series.append({
                    "year_offset": y,
                    "net_worth": round(nw, 2),
                    "contributions_only": round(contrib_only, 2),
                    "fire_number": round(fire_number, 2),
                })
            return {"years": 0.0, "reached": True, "series": series}

        reached_years = None
        horizon = max_years
        for y in range(1, max_years + 1):
            prev_nw = nw
            nw = nw * (1.0 + real_return) + annual_savings
            contrib_only += annual_savings
            series.append({
                "year_offset": y,
                "net_worth": round(nw, 2),
                "contributions_only": round(contrib_only, 2),
                "fire_number": round(fire_number, 2),
            })
            if reached_years is None and nw >= fire_number:
                # Interpolación lineal dentro del año para mayor precisión
                delta = nw - prev_nw
                frac = (fire_number - prev_nw) / delta if delta > 0 else 1.0
                reached_years = round((y - 1) + max(0.0, min(1.0, frac)), 1)
                horizon = min(max_years, y + 3)
            if reached_years is not None and y >= horizon:
                break

        return {
            "years": reached_years,
            "reached": reached_years is not None,
            "series": series,
        }

    @classmethod
    def calculate_fire(cls, params: Dict[str, Any]) -> Dict[str, Any]:
        current_nw = float(params.get("current_net_worth", 0.0) or 0.0)
        current_age = int(float(params.get("current_age", 28) or 28))
        monthly_expenses = max(100.0, float(params.get("monthly_expenses", 1200.0) or 1200.0))
        monthly_savings = max(0.0, float(params.get("monthly_savings", 500.0) or 500.0))
        expected_return = float(params.get("expected_return", 7.0) or 7.0)
        inflation_rate = float(params.get("inflation_rate", 2.5) or 2.5)
        swr = max(1.0, min(10.0, float(params.get("swr", 4.0) or 4.0)))
        fire_mode = str(params.get("fire_mode", "regular") or "regular").lower()
        target_ret_age = max(current_age + 1, int(float(params.get("target_retirement_age", 65) or 65)))

        mode_cfg = FIRE_MODES.get(fire_mode, FIRE_MODES["regular"])
        annual_expenses = monthly_expenses * 12.0 * mode_cfg["multiplier"]
        fire_number = round(annual_expenses / (swr / 100.0), 2)

        # Rentabilidad real compuesta: (1 + nominal) / (1 + inflación) - 1
        real_return = ((1.0 + expected_return / 100.0) / (1.0 + inflation_rate / 100.0)) - 1.0
        annual_savings = monthly_savings * 12.0

        years_to_ret = max(1, target_ret_age - current_age)
        coast_factor = (1.0 + real_return) ** years_to_ret if real_return > -0.99 else 1.0
        coast_fire_number = round(fire_number / coast_factor, 2) if coast_factor > 0 else fire_number
        coast_reached = current_nw >= coast_fire_number

        sim = cls._simulate_years_to_fire(current_nw, annual_savings, real_return, fire_number)
        years_to_fire = sim["years"]
        fire_age = round(current_age + years_to_fire, 1) if years_to_fire is not None else None

        progress_pct = round(min(100.0, max(0.0, (current_nw / fire_number) * 100.0)), 1) if fire_number > 0 else 100.0
        savings_rate_pct = round((monthly_savings / (monthly_savings + monthly_expenses)) * 100.0, 1) if (monthly_savings + monthly_expenses) > 0 else 0.0
        passive_monthly_today = round((current_nw * (swr / 100.0)) / 12.0, 2)

        # Añadir edad a cada punto de la serie
        trajectory = [
            {**pt, "age": current_age + pt["year_offset"]}
            for pt in sim["series"]
        ]

        # Sensibilidad rápida (ahorro -20%, actual, +20%, y SWR 3.5%)
        sensitivity = []
        for label, sav_mult, swr_val in [
            ("Ahorro -20%", 0.8, swr),
            ("Escenario Actual", 1.0, swr),
            ("Ahorro +20%", 1.2, swr),
            ("Conservador (SWR 3.5%)", 1.0, 3.5),
        ]:
            fn = round(annual_expenses / (swr_val / 100.0), 2)
            s_res = cls._simulate_years_to_fire(current_nw, annual_savings * sav_mult, real_return, fn)
            sensitivity.append({
                "label": label,
                "monthly_savings": round(monthly_savings * sav_mult, 2),
                "swr": swr_val,
                "fire_number": fn,
                "years": s_res["years"],
                "age": round(current_age + s_res["years"], 1) if s_res["years"] is not None else None,
            })

        return {
            "success": True,
            "fire_mode": fire_mode,
            "fire_mode_label": mode_cfg["label"],
            "fire_number": fire_number,
            "coast_fire_number": coast_fire_number,
            "coast_reached": coast_reached,
            "progress_pct": progress_pct,
            "years_to_fire": years_to_fire,
            "fire_age": fire_age,
            "real_return_pct": round(real_return * 100.0, 2),
            "savings_rate_pct": savings_rate_pct,
            "passive_monthly_today": passive_monthly_today,
            "annual_expenses_target": round(annual_expenses, 2),
            "trajectory": trajectory,
            "sensitivity": sensitivity,
        }


fire_simulation_service = FireSimulationService()
