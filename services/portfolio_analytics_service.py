from datetime import date, datetime
import math
from typing import Any, Dict, List, Optional, Tuple

from database.db import get_connection, get_investments


# Rentabilidad por dividendo anual estimada (%) y volatilidad anualizada histórica típica (%)
ASSET_YIELD_ESTIMATES = {
    "VWCE": 0.0,   # Acumulación (reinvertido)
    "VUAA": 0.0,   # Acumulación
    "IWDA": 0.0,   # Acumulación
    "EMIM": 0.0,   # Acumulación
    "EQAC": 0.0,   # Acumulación
    "QDVE": 0.0,   # Acumulación
    "VVSM": 0.0,   # Acumulación
    "SPY": 1.3,
    "QQQ": 0.6,
    "SMH": 0.5,
    "AGGH": 3.2,
    "IBEX": 3.8,
    "SAN": 4.2,
    "BBVA": 5.8,
    "ITX": 3.1,
    "IBE": 4.4,
    "AAPL": 0.5,
    "MSFT": 0.7,
    "NVDA": 0.03,
    "BTC": 0.0,
    "ETH": 0.0,
    "SOL": 0.0,
}

DEFAULT_YIELD_BY_TYPE = {
    "etf": 1.2,
    "stock": 2.0,
    "bond": 3.2,
    "fund": 1.0,
    "crypto": 0.0,
}

VOLATILITY_BY_TYPE = {
    "bond": 0.06,
    "etf": 0.15,
    "fund": 0.14,
    "stock": 0.24,
    "crypto": 0.65,
}


class PortfolioAnalyticsService:
    """
    Motor de métricas cuantitativas de cartera estilo Ghostfolio:
    - TWR (Time-Weighted Return) y XIRR (Money-Weighted Return)
    - Dividendo anual estimado y Yield on Cost
    - Concentración (Índice HHI), peso máximo y Sharpe estimado por clase de activo
    """

    @staticmethod
    def _solve_xirr(cashflows: List[Tuple[date, float]]) -> Optional[float]:
        """Calcula TIR no periódica (XIRR) mediante Newton-Raphson."""
        if len(cashflows) < 2:
            return None
        has_pos = any(cf > 0 for _, cf in cashflows)
        has_neg = any(cf < 0 for _, cf in cashflows)
        if not (has_pos and has_neg):
            return None

        t0 = cashflows[0][0]
        years = [((d - t0).days / 365.0) for d, _ in cashflows]
        amounts = [cf for _, cf in cashflows]

        if max(years) <= 0.02:
            return None

        rate = 0.10
        for _ in range(60):
            npv = 0.0
            d_npv = 0.0
            for t, amt in zip(years, amounts):
                denom = (1.0 + rate) ** t if (1.0 + rate) > 0 else 1e-9
                npv += amt / denom
                if t != 0:
                    d_npv -= t * amt / ((1.0 + rate) ** (t + 1.0))
            if abs(npv) < 1e-6:
                return round(rate * 100.0, 2)
            if abs(d_npv) < 1e-9:
                break
            next_rate = rate - npv / d_npv
            if next_rate <= -0.99 or next_rate > 10.0:
                break
            rate = next_rate

        return round(rate * 100.0, 2) if -0.99 < rate < 10.0 else None

    @classmethod
    def compute_portfolio_analytics(cls) -> Dict[str, Any]:
        investments = get_investments()
        if not investments:
            return {
                "success": True,
                "has_positions": False,
                "total_value": 0.0,
                "total_cost": 0.0,
                "twr_pct": 0.0,
                "xirr_pct": None,
                "xirr_source": "none",
                "annual_dividend_eur": 0.0,
                "monthly_dividend_eur": 0.0,
                "portfolio_yield_pct": 0.0,
                "yield_on_cost_pct": 0.0,
                "hhi_index": 0.0,
                "diversification_label": "Sin posiciones",
                "top_holding": None,
                "estimated_sharpe": None,
                "estimated_volatility_pct": 0.0,
                "by_asset_type": [],
            }

        total_value = 0.0
        total_cost = 0.0
        annual_div_eur = 0.0
        type_totals: Dict[str, float] = {}
        positions_enriched: List[Dict[str, Any]] = []

        for inv in investments:
            qty = float(inv.get("quantity", 0.0) or 0.0)
            avg_buy = float(inv.get("avg_buy_price", 0.0) or 0.0)
            cur_price = float(inv.get("current_price", 0.0) or 0.0)
            val = qty * cur_price
            cost = qty * avg_buy
            sym = str(inv.get("symbol", "")).upper().strip()
            atype = str(inv.get("asset_type", "etf") or "etf").lower()

            total_value += val
            total_cost += cost
            type_totals[atype] = type_totals.get(atype, 0.0) + val

            yld_pct = ASSET_YIELD_ESTIMATES.get(sym, DEFAULT_YIELD_BY_TYPE.get(atype, 0.0))
            est_div = val * (yld_pct / 100.0)
            annual_div_eur += est_div

            positions_enriched.append({
                "symbol": sym,
                "name": inv.get("name", sym),
                "asset_type": atype,
                "value": round(val, 2),
                "cost": round(cost, 2),
                "yield_pct": yld_pct,
                "est_dividend": round(est_div, 2),
            })

        twr_pct = round(((total_value - total_cost) / total_cost) * 100.0, 2) if total_cost > 0 else 0.0
        portfolio_yield_pct = round((annual_div_eur / total_value) * 100.0, 2) if total_value > 0 else 0.0
        yield_on_cost_pct = round((annual_div_eur / total_cost) * 100.0, 2) if total_cost > 0 else 0.0

        # Concentración HHI (0 - 10,000) y peso máximo
        hhi = 0.0
        top_holding = None
        weighted_vol = 0.0
        if total_value > 0:
            for p in positions_enriched:
                w = p["value"] / total_value
                p["weight_pct"] = round(w * 100.0, 1)
                hhi += (w * 100.0) ** 2
                weighted_vol += w * VOLATILITY_BY_TYPE.get(p["asset_type"], 0.20)
            positions_enriched.sort(key=lambda x: x["value"], reverse=True)
            top_holding = {
                "symbol": positions_enriched[0]["symbol"],
                "weight_pct": positions_enriched[0]["weight_pct"],
            }

        hhi_rounded = round(hhi, 0)
        if hhi_rounded < 1500:
            div_label = "Bien diversificada"
        elif hhi_rounded <= 2500:
            div_label = "Concentración moderada"
        else:
            div_label = "Alta concentración"

        # XIRR desde transacciones de Inversión si existen en DB
        xirr_pct = None
        xirr_source = "cost_basis"
        conn = get_connection()
        try:
            rows = conn.execute(
                """
                SELECT date, type, amount
                FROM transactions
                WHERE category = 'Inversión'
                ORDER BY date ASC
                """
            ).fetchall()
            if rows:
                cfs: List[Tuple[date, float]] = []
                for r in rows:
                    try:
                        d_obj = datetime.strptime(str(r["date"])[:10], "%Y-%m-%d").date()
                        amt = float(r["amount"] or 0.0)
                        if amt > 0:
                            # Salida de caja hacia inversión = flujo negativo para el inversor
                            cfs.append((d_obj, -amt if r["type"] == "expense" else amt))
                    except Exception:
                        continue
                if cfs and total_value > 0:
                    cfs.append((date.today(), total_value))
                    xirr_pct = cls._solve_xirr(cfs)
                    if xirr_pct is not None:
                        xirr_source = "transactions"
        finally:
            conn.close()

        # Sharpe estimado sobre retorno anualizado (XIRR si existe, si no TWR) y tasa libre de riesgo 2.5%
        rf_pct = 2.5
        ret_for_sharpe = xirr_pct if xirr_pct is not None else twr_pct
        vol_pct = round(weighted_vol * 100.0, 1)
        estimated_sharpe = round((ret_for_sharpe - rf_pct) / vol_pct, 2) if vol_pct > 0 else None

        by_asset_type = []
        if total_value > 0:
            for atype, val in sorted(type_totals.items(), key=lambda kv: kv[1], reverse=True):
                by_asset_type.append({
                    "asset_type": atype,
                    "value": round(val, 2),
                    "weight_pct": round((val / total_value) * 100.0, 1),
                })

        return {
            "success": True,
            "has_positions": True,
            "total_value": round(total_value, 2),
            "total_cost": round(total_cost, 2),
            "twr_pct": twr_pct,
            "xirr_pct": xirr_pct,
            "xirr_source": xirr_source,
            "annual_dividend_eur": round(annual_div_eur, 2),
            "monthly_dividend_eur": round(annual_div_eur / 12.0, 2),
            "portfolio_yield_pct": portfolio_yield_pct,
            "yield_on_cost_pct": yield_on_cost_pct,
            "hhi_index": hhi_rounded,
            "diversification_label": div_label,
            "top_holding": top_holding,
            "estimated_sharpe": estimated_sharpe,
            "estimated_volatility_pct": vol_pct,
            "by_asset_type": by_asset_type,
        }


portfolio_analytics_service = PortfolioAnalyticsService()
