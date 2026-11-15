import re
import logging
from datetime import datetime, date
from typing import Dict, Any, List, Optional
from database.db import get_connection

logger = logging.getLogger(__name__)

# Palabras clave especializadas para clasificar gastos recurrentes variables
VARIABLE_CATEGORIES = {
    "alimentacion": {
        "label": "Alimentación",
        "icon": "shopping_cart",
        "color": "#4edea3", # Verde menta / primario
        "keywords": [
            "dia retail", "mercadona", "carrefour", "lidl", "alcampo", "eroski", 
            "consum", "supermercado", "hipercor", "bonpreu", "alimerka", "froiz", 
            "fruteria", "panaderia", "carniceria", "aldi", "spar", "covirán", 
            "compra dia", "comida", "alimentos", "alimentacion", "alimentación"
        ]
    },
    "luz": {
        "label": "Luz & Electricidad",
        "icon": "bolt",
        "color": "#fbbf24", # Ámbar / dorado
        "keywords": [
            "endesa", "iberdrola", "naturgy", "holaluz", "totalenergies", 
            "luz", "electricidad", "recibo luz", "energia", "energía", 
            "curenergia", "repsol luz", "peaje luz"
        ]
    },
    "agua": {
        "label": "Agua",
        "icon": "water_drop",
        "color": "#38bdf8", # Azul cielo
        "keywords": [
            "agua", "aqualia", "canal de isabel", "canal isabel", "aguas", 
            "emasesa", "aqualogy", "agbar", "sorea", "hidralia", "recibo agua"
        ]
    },
    "gas": {
        "label": "Gas & Calefacción",
        "icon": "local_fire_department",
        "color": "#f87171", # Rojo coral
        "keywords": [
            "gas natural", "gas butano", "butano", "bombona", "naturgy gas", 
            "madrileña red", "repsol gas", "cepsa gas", "recibo gas", "calefaccion gas"
        ]
    }
}

MONTH_NAMES_ES = {
    "01": "Enero", "02": "Febrero", "03": "Marzo", "04": "Abril",
    "05": "Mayo", "06": "Junio", "07": "Julio", "08": "Agosto",
    "09": "Septiembre", "10": "Octubre", "11": "Noviembre", "12": "Diciembre"
}

def classify_variable_expense(description: str, category: str) -> Optional[str]:
    """Clasifica un gasto en una de las 4 categorías variables clave (o None si no pertenece)."""
    d = (description or "").lower()
    c = (category or "").lower()

    # Si dice 'gas y luz'
    if "gas y luz" in d or "luz y gas" in d:
        return "split_luz_gas"

    # 1. Alimentación
    if c == "alimentación" or any(kw in d for kw in VARIABLE_CATEGORIES["alimentacion"]["keywords"]):
        return "alimentacion"

    # 2. Luz
    if any(kw in d for kw in VARIABLE_CATEGORIES["luz"]["keywords"]):
        return "luz"

    # 3. Agua
    if any(kw in d for kw in VARIABLE_CATEGORIES["agua"]["keywords"]):
        return "agua"

    # 4. Gas
    if any(kw in d for kw in VARIABLE_CATEGORIES["gas"]["keywords"]):
        return "gas"

    return None

class RecurrentService:
    @staticmethod
    def get_variable_recurrent_evolution() -> Dict[str, Any]:
        """
        Obtiene la evolución mes a mes de los 4 gastos recurrentes variables esenciales:
        Alimentación, Luz, Agua y Gas.
        """
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id, date, amount, category, description, account_id
            FROM transactions
            WHERE type = 'expense'
            ORDER BY date ASC;
        """)
        rows = cursor.fetchall()
        conn.close()

        # Diccionario para agrupar por mes: { "2026-07": { "alimentacion": X, "luz": Y, ... } }
        monthly_data: Dict[str, Dict[str, float]] = {}
        category_txs: Dict[str, List[Dict[str, Any]]] = {
            "alimentacion": [], "luz": [], "agua": [], "gas": []
        }

        for r in rows:
            amt = float(r["amount"])
            dt = r["date"]
            if not dt or len(dt) < 7:
                continue
            ym = dt[:7] # YYYY-MM

            if ym not in monthly_data:
                monthly_data[ym] = {
                    "alimentacion": 0.0,
                    "luz": 0.0,
                    "agua": 0.0,
                    "gas": 0.0,
                    "total": 0.0
                }

            cat = classify_variable_expense(r["description"], r["category"])
            if cat == "split_luz_gas":
                half = round(amt / 2.0, 2)
                monthly_data[ym]["luz"] += half
                monthly_data[ym]["gas"] += (amt - half)
                monthly_data[ym]["total"] += amt
                category_txs["luz"].append({
                    "id": r["id"], "date": dt, "amount": half, "description": f"{r['description']} (50% Luz)", "category": "Luz"
                })
                category_txs["gas"].append({
                    "id": r["id"], "date": dt, "amount": amt - half, "description": f"{r['description']} (50% Gas)", "category": "Gas"
                })
            elif cat in monthly_data[ym]:
                monthly_data[ym][cat] += amt
                monthly_data[ym]["total"] += amt
                category_txs[cat].append({
                    "id": r["id"], "date": dt, "amount": amt, "description": r["description"], "category": VARIABLE_CATEGORIES[cat]["label"]
                })

        # Ordenar cronológicamente los meses
        sorted_months = sorted(monthly_data.keys())
        timeline_series = []

        for m in sorted_months:
            parts = m.split("-")
            month_label = f"{MONTH_NAMES_ES.get(parts[1], parts[1])} {parts[0]}" if len(parts) == 2 else m
            timeline_series.append({
                "month": m,
                "label": month_label,
                "alimentacion": round(monthly_data[m]["alimentacion"], 2),
                "luz": round(monthly_data[m]["luz"], 2),
                "agua": round(monthly_data[m]["agua"], 2),
                "gas": round(monthly_data[m]["gas"], 2),
                "total": round(monthly_data[m]["total"], 2)
            })

        # Calcular métricas y tendencias para cada una de las 4 categorías
        categories_summary = {}
        for cat_key, cat_meta in VARIABLE_CATEGORIES.items():
            amounts = [monthly_data[m][cat_key] for m in sorted_months if monthly_data[m][cat_key] > 0]
            active_months = [m for m in sorted_months if monthly_data[m][cat_key] > 0]
            total_spent = sum(monthly_data[m][cat_key] for m in sorted_months)
            avg_monthly = (total_spent / len(amounts)) if amounts else 0.0

            # Último y penúltimo mes con actividad real registrada
            if len(active_months) >= 2:
                last_active_m = active_months[-1]
                prev_active_m = active_months[-2]
                last_val = monthly_data[last_active_m][cat_key]
                prev_val = monthly_data[prev_active_m][cat_key]
            elif len(active_months) == 1:
                last_val = monthly_data[active_months[0]][cat_key]
                prev_val = 0.0
            else:
                last_val = 0.0
                prev_val = 0.0
            
            trend_pct = 0.0
            if prev_val > 0:
                trend_pct = round(((last_val - prev_val) / prev_val) * 100, 1)

            # Últimas transacciones registradas (hasta 5)
            recent = sorted(category_txs[cat_key], key=lambda x: x["date"], reverse=True)[:5]

            categories_summary[cat_key] = {
                "key": cat_key,
                "label": cat_meta["label"],
                "icon": cat_meta["icon"],
                "color": cat_meta["color"],
                "total_accumulated": round(total_spent, 2),
                "monthly_average": round(avg_monthly, 2),
                "current_month": round(last_val, 2),
                "previous_month": round(prev_val, 2),
                "trend_pct": trend_pct,
                "active_months_count": len(amounts),
                "recent_transactions": recent
            }

        return {
            "success": True,
            "timeline": timeline_series,
            "categories": categories_summary,
            "months_analyzed": len(sorted_months)
        }

    @staticmethod
    def predict_next_month_expenses() -> Dict[str, Any]:
        """
        Calcula la predicción de gastos del próximo mes basada en:
        1. Gastos fijos recurrentes verificados (Alquiler, suscripciones fijas, hipoteca, comunidad).
        2. Gastos variables recurrentes (Alimentación, Luz, Agua, Gas) usando medias reales.
        3. Estimación de ingresos y tasa de ahorro proyectada.
        Si la base de datos está vacía, devuelve estado limpio (0.00€) sin ningún dato sintético.
        """
        conn = get_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT id, date, amount, category, description, type
            FROM transactions
            ORDER BY date DESC;
        """)
        all_txs = cursor.fetchall()
        conn.close()

        # Determinación de próximo mes
        now = datetime.now()
        next_month_num = now.month + 1 if now.month < 12 else 1
        next_year = now.year if now.month < 12 else now.year + 1
        next_month_str = f"{next_month_num:02d}"
        target_month_name = f"{MONTH_NAMES_ES.get(next_month_str, next_month_str)} {next_year}"

        # Si no hay transacciones en absoluto, devolver estado limpio vacío (0€)
        if not all_txs:
            return {
                "success": True,
                "has_data": False,
                "target_month": target_month_name,
                "total_predicted": 0.0,
                "range_min": 0.0,
                "range_max": 0.0,
                "total_fixed": 0.0,
                "total_variable": 0.0,
                "expected_income": 0.0,
                "projected_savings": 0.0,
                "projected_savings_rate": 0.0,
                "fixed_items": [],
                "variable_items": [],
                "all_items": []
            }

        # 1. Identificar Ingresos Recurrentes (Nómina)
        incomes_by_month: Dict[str, float] = {}
        for t in all_txs:
            if t["type"] == "income" and any(k in (t["description"] or "").lower() for k in ["nomina", "nómina", "salario", "sueldo"]):
                ym = t["date"][:7]
                incomes_by_month[ym] = incomes_by_month.get(ym, 0.0) + float(t["amount"])

        expected_income = 0.0
        if incomes_by_month:
            expected_income = round(sum(incomes_by_month.values()) / len(incomes_by_month), 2)
        else:
            # Si no hay nómina explícita, revisar cualquier ingreso regular registrado
            general_incomes = [float(t["amount"]) for t in all_txs if t["type"] == "income"]
            if general_incomes:
                expected_income = round(sum(general_incomes) / max(1, len(general_incomes)), 2)
            else:
                expected_income = 0.0

        # 2. Identificar Gastos Fijos Recurrentes (Alquiler, Suscripciones, etc.)
        fixed_items = []
        fixed_concepts_seen = set()

        # Detección de Alquiler / Vivienda periódica
        rent_amounts = []
        for t in all_txs:
            if t["type"] == "expense":
                d_l = (t["description"] or "").lower()
                c_l = (t["category"] or "").lower()
                if any(k in d_l for k in ["alquiler", "periodica", "periódica", "comunidad", "hipoteca"]) or (c_l == "vivienda" and t["amount"] >= 150):
                    rent_amounts.append(float(t["amount"]))

        if rent_amounts:
            estimated_rent = round(max(set(rent_amounts), key=rent_amounts.count), 2)
            fixed_items.append({
                "category": "Vivienda",
                "concept": "Alquiler / Hipoteca",
                "type": "fixed",
                "amount": estimated_rent,
                "frequency": "Mensual",
                "confidence": "Alta (Fijo obligatorio)",
                "icon": "home"
            })
            fixed_concepts_seen.add("vivienda")

        # Suscripciones y servicios de telecomunicaciones fijos (Digi, Netflix, Spotify, etc.)
        telecom_amounts = []
        for t in all_txs:
            if t["type"] == "expense":
                d_l = (t["description"] or "").lower()
                if any(k in d_l for k in ["digi", "movistar", "vodafone", "orange", "netflix", "spotify", "gimnasio", "basic-fit"]):
                    telecom_amounts.append((t["description"], float(t["amount"])))

        # Agrupar telecomunicaciones y suscripciones fijas
        grouped_subs: Dict[str, List[float]] = {}
        for desc, amt in telecom_amounts:
            clean_name = "Digi Fibra/Móvil" if "digi" in desc.lower() else desc[:20]
            grouped_subs.setdefault(clean_name, []).append(amt)

        for name, ams in grouped_subs.items():
            avg_sub = round(sum(ams) / len(ams), 2)
            fixed_items.append({
                "category": "Suscripciones",
                "concept": name,
                "type": "fixed",
                "amount": avg_sub,
                "frequency": "Mensual",
                "confidence": "Alta (Tarifa plana)",
                "icon": "cell_tower" if "digi" in name.lower() else "subscriptions"
            })

        # 3. Proyectar Gastos Variables Recurrentes (Alimentación, Luz, Agua, Gas) ÚNICAMENTE SI EXISTEN DATOS
        evolution = RecurrentService.get_variable_recurrent_evolution()
        cats = evolution.get("categories", {})

        variable_items = []

        # Alimentación
        food_meta = cats.get("alimentacion", {})
        food_avg = food_meta.get("monthly_average", 0.0)
        food_cur = food_meta.get("current_month", 0.0)
        food_prev = food_meta.get("previous_month", 0.0)
        
        if food_avg > 0 or food_cur > 0 or food_prev > 0:
            food_est = round(max(food_avg, food_prev * 0.9, food_cur), 2)
            variable_items.append({
                "category": "Alimentación",
                "concept": "Supermercados & Despensa",
                "type": "variable",
                "amount": food_est,
                "range": [round(food_est * 0.85, 2), round(food_est * 1.15, 2)],
                "confidence": "Media (Histórico de consumo)",
                "icon": "shopping_cart",
                "notes": f"Media real: €{food_avg}/mes"
            })

        # Luz / Electricidad
        luz_meta = cats.get("luz", {})
        luz_avg = luz_meta.get("monthly_average", 0.0)
        luz_prev = luz_meta.get("previous_month", 0.0)
        luz_cur = luz_meta.get("current_month", 0.0)

        if luz_avg > 0 or luz_prev > 0 or luz_cur > 0:
            luz_est = round(max(luz_avg, luz_prev, luz_cur), 2)
            variable_items.append({
                "category": "Suministros",
                "concept": "Luz & Electricidad",
                "type": "variable",
                "amount": luz_est,
                "range": [round(luz_est * 0.85, 2), round(luz_est * 1.20, 2)],
                "confidence": "Media (Sujeto a estacionalidad)",
                "icon": "bolt",
                "notes": f"Media real: €{luz_avg}/mes"
            })

        # Agua
        agua_meta = cats.get("agua", {})
        agua_avg = agua_meta.get("monthly_average", 0.0)
        agua_cur = agua_meta.get("current_month", 0.0)

        if agua_avg > 0 or agua_cur > 0:
            agua_est = round(max(agua_avg, agua_cur), 2)
            variable_items.append({
                "category": "Suministros",
                "concept": "Agua (Consumo doméstico)",
                "type": "variable",
                "amount": agua_est,
                "range": [round(agua_est * 0.9, 2), round(agua_est * 1.15, 2)],
                "confidence": "Media (Histórico)",
                "icon": "water_drop",
                "notes": f"Media real: €{agua_avg}/mes"
            })

        # Gas
        gas_meta = cats.get("gas", {})
        gas_avg = gas_meta.get("monthly_average", 0.0)
        gas_cur = gas_meta.get("current_month", 0.0)

        if gas_avg > 0 or gas_cur > 0:
            gas_est = round(max(gas_avg, gas_cur), 2)
            variable_items.append({
                "category": "Suministros",
                "concept": "Gas & Calefacción",
                "type": "variable",
                "amount": gas_est,
                "range": [round(gas_est * 0.8, 2), round(gas_est * 1.25, 2)],
                "confidence": "Media (Estacional)",
                "icon": "local_fire_department",
                "notes": f"Media real: €{gas_avg}/mes"
            })

        # Totales Consolidados
        total_fixed = sum(item["amount"] for item in fixed_items)
        total_variable = sum(item["amount"] for item in variable_items)
        total_predicted = round(total_fixed + total_variable, 2)

        min_range = round(total_fixed + sum(item["range"][0] for item in variable_items), 2)
        max_range = round(total_fixed + sum(item["range"][1] for item in variable_items), 2)

        projected_savings = round(expected_income - total_predicted, 2)
        savings_rate = round((projected_savings / expected_income) * 100, 1) if expected_income > 0 else 0.0

        has_data = (total_predicted > 0 or expected_income > 0)

        return {
            "success": True,
            "has_data": has_data,
            "target_month": target_month_name,
            "total_predicted": total_predicted,
            "range_min": min_range,
            "range_max": max_range,
            "total_fixed": round(total_fixed, 2),
            "total_variable": round(total_variable, 2),
            "expected_income": round(expected_income, 2),
            "projected_savings": projected_savings,
            "projected_savings_rate": savings_rate,
            "fixed_items": fixed_items,
            "variable_items": variable_items,
            "all_items": fixed_items + variable_items
        }

    @staticmethod
    def generate_ai_forecast() -> Dict[str, Any]:
        """
        Ejecuta un análisis predictivo con el modelo financiero local de Aura (Ollama).
        Analiza patrones de consumo, estacionalidad del próximo mes y margen de ahorro.
        """
        prediction = RecurrentService.predict_next_month_expenses()
        if not prediction.get("has_data", False):
            return {
                "success": True,
                "analysis": "Aún no hay suficientes movimientos bancarios registrados para generar una predicción con IA. Importa un extracto bancario en Cuentas para activar las previsiones predictivas.",
                "insights": [],
                "prediction": prediction
            }

        try:
            from services.ollama_service import ollama_svc
            prompt = (
                f"Actúa como el Contable Personal y Auditor de Gastos de Aura Vault. Analiza la siguiente previsión de gastos para el próximo mes ({prediction['target_month']}):\n"
                f"- Ingresos esperados: €{prediction['expected_income']:.2f}\n"
                f"- Total gastos fijos previstos: €{prediction['total_fixed']:.2f} ({', '.join([i['concept'] + ': €' + str(i['amount']) for i in prediction['fixed_items']]) or 'Ninguno'})\n"
                f"- Total gastos variables recurrentes previstos: €{prediction['total_variable']:.2f} ({', '.join([i['concept'] + ': €' + str(i['amount']) for i in prediction['variable_items']]) or 'Ninguno'})\n"
                f"- Gasto total proyectado: €{prediction['total_predicted']:.2f}\n"
                f"- Ahorro neto proyectado: €{prediction['projected_savings']:.2f} (Tasa: {prediction['projected_savings_rate']}%)\n\n"
                "Proporciona un informe ejecutivo ultraconciso (máximo 2 párrafos breves o 4 viñetas accionables) destacando:\n"
                "1. Alertas de estacionalidad (ej. mayor consumo de calefacción/gas o luz en invierno, compras en alimentación).\n"
                "2. Viabilidad del objetivo de ahorro y margen de seguridad.\n"
                "3. Una recomendación directa de optimización."
            )
            ai_text = ollama_svc.chat_complete(
                prompt,
                persona="contable"
            )
            return {
                "success": True,
                "analysis": ai_text.strip(),
                "target_month": prediction["target_month"],
                "prediction": prediction
            }
        except Exception as e:
            logger.error(f"Error generando previsión IA: {e}")
            return {
                "success": False,
                "error": str(e),
                "prediction": prediction
            }

recurrent_service = RecurrentService()
