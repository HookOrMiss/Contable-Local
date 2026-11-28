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

# Benchmarks oficiales de referencia en España (INE, CNMC, IDAE, MITMA, AEAS, Sedigas)
SPAIN_BENCHMARKS = {
    "alquiler": {
        "label": "Alquiler / Vivienda",
        "icon": "home",
        "color": "#6366f1",
        "national_avg_monthly": 780.00,
        "unit_metric": "€/mes vivienda habitual",
        "avg_unit_cost": 11.20,
        "typical_consumption": "Vivienda en arrendamiento habitual (media nacional MITMA: ~780 €/m; ciudades medianas: 450-550 €/m; capitales: 850-1.300 €/m)",
        "rate_structure": "Renta pactada según contrato LAU (actualización anual vinculada por ley al IPC/IRAV) + comunidad/IBI según pacto",
        "common_suppliers": ["Propietarios particulares", "Inmobiliarias", "Socimis", "Vivienda pública / VPO"],
        "source": "Ministerio de Vivienda / MITMA (Sistema Estatal de Precios de Alquiler) e INE",
        "optimization_tips": [
            "Regla del Banco de España: la renta del alquiler no debe sobrepasar el 30%-35% de los ingresos netos familiares.",
            "Aplica la deducción por alquiler de vivienda habitual en tu declaración de IRPF autonómica (ahorro de hasta un 10%-15% anual según tu edad y CCAA).",
            "Verifica que la fianza obligatoria de 1 mes esté legalmente depositada en el organismo público autonómico (ej. AVRA en Andalucía, IVIMA en Madrid).",
            "Si tienes los suministros a tu nombre y cumples los requisitos de renta, puedes solicitar el Bono Social Eléctrico para reducir tu factura de luz entre un 40% y 80%."
        ]
    },
    "agua": {
        "label": "Agua & Saneamiento",
        "icon": "water_drop",
        "color": "#38bdf8",
        "national_avg_monthly": 19.80,
        "unit_metric": "€/m³",
        "avg_unit_cost": 2.07,
        "typical_consumption": "133 litros/persona/día (~3,5-4 m³/mes por habitante según INE, ~9,5 m³/mes por hogar medio de 2,4 personas)",
        "rate_structure": "Cuota fija de servicio + bloques de consumo progresivo (más caro por tramos) + canon de saneamiento y depuración + IVA (10%)",
        "common_suppliers": ["Aqualia (FCC)", "Canal de Isabel II", "Aigües de Barcelona (Agbar)", "Emasesa", "Hidralia", "Facsa"],
        "source": "INE (Estadística de Suministro de Agua) / AEAS (Asociación Española de Abastecimientos de Agua y Saneamiento)",
        "optimization_tips": [
            "Comprueba fugas invisibles: anota el contador antes de acostarte y verifica si ha corrido sin usar agua por la noche.",
            "Instala reductores de caudal o aireadores en grifos y alcachofas (ahorro directo de hasta un 40% de consumo de agua).",
            "Verifica si te están aplicando cuotas de mantenimiento de contador, seguros o conceptos no regulados.",
            "Si sois más miembros empadronados en la vivienda, solicita a tu suministradora ampliar los m³ del tramo básico bonificado."
        ]
    },
    "luz": {
        "label": "Luz & Electricidad",
        "icon": "bolt",
        "color": "#fbbf24",
        "national_avg_monthly": 62.50,
        "unit_metric": "€/kWh",
        "avg_unit_cost": 0.155,
        "typical_consumption": "240-280 kWh/mes (hogar medio de 2-3 personas, potencia contratada media 4,0 kW)",
        "rate_structure": "Término fijo de potencia (€/kW/año) + Término de energía consumida (€/kWh en tramos punta/llano/valle) + Alquiler de contador + Impuesto Eléctrico (3,8%-5,11%) + IVA (21%)",
        "common_suppliers": ["Iberdrola", "Endesa", "Naturgy", "TotalEnergies", "Curenergía (PVPC)", "Energía XXI", "Repsol", "Holaluz"],
        "source": "Comisión Nacional de los Mercados y la Competencia (CNMC) / Red Eléctrica de España (REE)",
        "optimization_tips": [
            "Ajusta la potencia contratada: revisa el pico de potencia máxima real (maxímetro) en la web de tu distribuidora (i-DE, E-Redes, UFD). Bajar 1 kW ahorra ~45 €/año.",
            "Revisa si tu tarifa de mercado libre supera el precio de referencia del PVPC regulado o si incluye servicios de mantenimiento innecesarios.",
            "Aprovecha las horas valle (fines de semana completos y de 00:00 a 08:00 h) para electrodomésticos intensivos.",
            "Comprueba si cumples los requisitos para solicitar el Bono Social Eléctrico (descuento del 40% al 80%)."
        ]
    },
    "gas": {
        "label": "Gas & Calefacción",
        "icon": "local_fire_department",
        "color": "#f87171",
        "national_avg_monthly": 45.00,
        "unit_metric": "€/kWh",
        "avg_unit_cost": 0.065,
        "typical_consumption": "Hogar con calefacción a gas: 500-800 kWh/mes en invierno (~70-110 €/mes) / Solo agua caliente y cocina: ~150 kWh/mes (~18-22 €/mes)",
        "rate_structure": "Término fijo mensual + Término de energía por kWh (con factor de conversión m³ a kWh)",
        "common_suppliers": ["Naturgy", "Endesa Gas", "Iberdrola Clientes", "TotalEnergies", "Comercializadora Regulada Gas (TUR)"],
        "source": "Sedigas / CNMC Panel de Hogares",
        "optimization_tips": [
            "Contrata la Tarifa de Último Recurso (TUR de Gas): está intervenida por ley y suele ser un 30-50% más económica que el mercado libre.",
            "Regula el termostato a 20-21 °C de día y 16-17 °C de noche. Cada grado adicional incrementa el consumo un 7-10%.",
            "Purga los radiadores al inicio del otoño para eliminar bolsas de aire.",
            "Revisa la presión de la caldera en frío (debe situarse entre 1,2 y 1,5 bar)."
        ]
    },
    "alimentacion": {
        "label": "Alimentación & Despensa",
        "icon": "shopping_cart",
        "color": "#4edea3",
        "national_avg_monthly": 444.00,
        "unit_metric": "€/mes hogar medio",
        "avg_unit_cost": 210.0,
        "typical_consumption": "Cesta de la compra familiar (hogar medio 2,4 personas según INE): ~420-480 €/mes (o ~190-220 €/persona/mes)",
        "rate_structure": "Gasto recurrente de consumo básico en supermercados y alimentación",
        "common_suppliers": ["Mercadona", "Carrefour", "Lidl", "Dia", "Alcampo", "Eroski", "Aldi", "Consum"],
        "source": "INE - Encuesta de Presupuestos Familiares (EPF)",
        "optimization_tips": [
            "Planifica menús semanales antes de comprar para evitar compras impulsivas y desperdicio.",
            "Prioriza marcas de distribución / marca blanca en alimentos básicos (ahorro de hasta un 25-35%).",
            "Compra fruta y verdura de temporada y a granel."
        ]
    },
    "telecom": {
        "label": "Fibra, Wifi & Telefonía",
        "icon": "wifi",
        "color": "#a78bfa",
        "national_avg_monthly": 44.50,
        "unit_metric": "€/mes paquete fibra+móvil",
        "avg_unit_cost": 44.50,
        "typical_consumption": "Fibra óptica 300-600 Mbps + móvil con datos ilimitados (Low-Cost Digi/O2/Pepephone: 20-33€ | Operadores tradicionales: 55-75€)",
        "rate_structure": "Cuota fija mensual convergente (tarifa plana sin componente de estacionalidad)",
        "common_suppliers": ["Digi", "O2", "Pepephone", "Vodafone", "Movistar", "Orange", "MásMóvil", "Lowi", "Simyo", "Finetwork", "Yoigo"],
        "source": "CNMC - Panel de Hogares Telecomunicaciones (Informe Trimestral)",
        "optimization_tips": [
            "Operadores low-cost (Digi, O2, Simyo, Pepephone, Lowi, Finetwork) ofrecen fibra + móvil desde 20-30 €/mes utilizando exactamente las mismas redes (Movistar, Orange, Vodafone).",
            "Revisa si pagas por servicios de TV, paquetes de datos ilimitados innecesarios o líneas suplementarias sin uso.",
            "Comprueba tu velocidad contratada: para teletrabajo y streaming 4K, 300-500 Mbps es óptimo y mucho más económico que 1 Gbps."
        ]
    }
}

# Factores de estacionalidad mensual para España (Ene..Dic / 12 meses)
# Representan el multiplicador respecto a la media anual (1.0 = media anual)
SPAIN_SEASONALITY = {
    "alquiler": {
        "weights": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
        "explanation": "El alquiler se rige por contratos anuales fijos LAU con renta pactada continua sin estacionalidad climática."
    },
    "agua": {
        # Mayor consumo en verano: olas de calor, piscinas, duchas frecuentes, riego
        "weights": [0.93, 0.92, 0.94, 0.95, 0.98, 1.10, 1.20, 1.22, 1.08, 0.96, 0.94, 0.93],
        "explanation": "El agua en España aumenta entre un +10% y +22% en los meses estivales (junio a septiembre) por altas temperaturas, riego y duchas más frecuentes, descendiendo el resto del año."
    },
    "luz": {
        # Bimodal en España: pico de invierno (calefacción/luces) y pico de verano (aire acondicionado)
        "weights": [1.18, 1.15, 0.95, 0.88, 0.86, 0.98, 1.14, 1.18, 0.94, 0.92, 1.04, 1.16],
        "explanation": "La electricidad en España tiene dos picos: invierno (diciembre-febrero por frío y menos horas de sol) y verano (julio-agosto por climatización extrema). Primavera y otoño son los periodos más económicos."
    },
    "gas": {
        # Máxima estacionalidad: calefacción invernal vs mínimos veraniegos (solo ACS)
        "weights": [1.65, 1.55, 1.25, 0.90, 0.65, 0.45, 0.40, 0.40, 0.48, 0.85, 1.30, 1.60],
        "explanation": "El gas registra la estacionalidad más extrema en España: en los meses fríos (noviembre-marzo) la calefacción puede disparar el recibo hasta un +65% sobre la media anual, mientras que en verano se reduce a mínimos (solo agua caliente y cocina)."
    },
    "alimentacion": {
        # Pico navideño en diciembre, contención en enero
        "weights": [0.92, 0.94, 0.97, 0.98, 0.99, 1.00, 1.03, 1.05, 0.98, 0.98, 1.02, 1.25],
        "explanation": "La cesta de la compra en España repunta fuertemente en diciembre (+25% por festividades y eventos navideños), seguido de una caída en enero por la 'cuesta de enero' y contención del gasto familiar."
    },
    "telecom": {
        # Prácticamente plana todo el año
        "weights": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
        "explanation": "La telefonía y fibra óptica se rige por contratos y tarifas planas mensuales continuas, sin fluctuación climática ni estacional."
    }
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

    # 2. Gas (antes que luz para que 'naturgy gas' / 'repsol gas' no caigan en genérico 'naturgy')
    if any(kw in d for kw in VARIABLE_CATEGORIES["gas"]["keywords"]):
        return "gas"

    # 3. Luz
    if any(kw in d for kw in VARIABLE_CATEGORIES["luz"]["keywords"]):
        return "luz"

    # 4. Agua
    if any(kw in d for kw in VARIABLE_CATEGORIES["agua"]["keywords"]):
        return "agua"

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

    @classmethod
    def get_supply_detail(cls, supply_key: str, custom_concept: Optional[str] = None) -> Dict[str, Any]:
        """
        Obtiene el desglose forense exhaustivo de una partida o suministro específico (ej: Agua, Luz, Gas, Alimentación),
        con su serie histórica de recibos, métricas y comparativa con el benchmark medio oficial de España.
        """
        key = (supply_key or "agua").lower().strip()
        # Mapeo a benchmark
        benchmark = SPAIN_BENCHMARKS.get(key)
        if not benchmark:
            # Buscar coincidencia aproximada o fallback a categoría general
            for k, b in SPAIN_BENCHMARKS.items():
                if k in key or key in k:
                    key = k
                    benchmark = b
                    break
            if not benchmark:
                benchmark = {
                    "label": custom_concept or supply_key.capitalize(),
                    "icon": "receipt_long",
                    "color": "#38bdf8",
                    "national_avg_monthly": 30.0,
                    "unit_metric": "€/mes",
                    "avg_unit_cost": 30.0,
                    "typical_consumption": "Gasto recurrente de suministro / servicio",
                    "rate_structure": "Cuota periódica habitual",
                    "common_suppliers": ["Compañías suministradoras en España"],
                    "source": "Estimación de mercado y CNMC",
                    "optimization_tips": [
                        "Compara tarifas periódicamente y revisa si existen servicios adicionales innecesarios.",
                        "Revisa las condiciones contractuales y penalizaciones por permanencia."
                    ]
                }

        conn = get_connection()
        cursor = conn.cursor()

        # Extraer transacciones relevantes
        cursor.execute("""
            SELECT id, date, amount, category, description, account_id
            FROM transactions
            WHERE type = 'expense'
            ORDER BY date ASC;
        """)
        all_expenses = [dict(r) for r in cursor.fetchall()]
        conn.close()

        # Filtrar movimientos de este suministro o partida recurrente
        matched_txs = []
        monthly_map: Dict[str, float] = {}

        for t in all_expenses:
            desc = (t.get("description", "") or "").lower()
            cat = (t.get("category", "") or "").lower()
            amt = float(t.get("amount", 0.0))
            is_match = False

            if key == "alquiler":
                alquiler_kws = ["alquiler", "arrendamiento", "renta", "hipoteca", "casero", "inmobiliaria"]
                if cat in ["vivienda", "alquiler", "hipoteca"] or any(k in desc for k in alquiler_kws):
                    is_match = True
            elif key == "telecom" or key in ["wifi", "fibra", "internet"]:
                if "alsa" in desc:
                    is_match = False
                else:
                    telecom_kws = [
                        "digi", "vodafone", "orange", "movistar", "telefonica", "telefónica", 
                        "o2", "pepephone", "yoigo", "masmovil", "másmóvil", "finetwork", 
                        "lowi", "simyo", "jazztel", "wifi", "wi-fi", "fibra", "telecom", 
                        "adsl", "linea movil", "línea móvil", "tarifa movil"
                    ]
                    if any(k in desc for k in telecom_kws) or cat in ["telecom", "comunicaciones", "internet"] or ("suscripciones" in cat and any(k in desc for k in ["digi", "o2", "fibra", "movil", "móvil"])):
                        is_match = True
            elif key == "luz":
                luz_kws = ["endesa", "iberdrola", "naturgy", "holaluz", "totalenergies", "luz", "electricidad", "recibo luz", "energia", "energía", "curenergia", "repsol luz"]
                if any(k in desc for k in luz_kws):
                    is_match = True
                elif "gas y luz" in desc or "luz y gas" in desc:
                    is_match = True
                    amt = round(amt / 2.0, 2)
            elif key == "gas":
                gas_kws = ["gas natural", "gas butano", "butano", "bombona", "naturgy gas", "madrileña red", "repsol gas", "cepsa gas", "recibo gas", "calefaccion gas", "calefacción", "tur gas"]
                if any(k in desc for k in gas_kws):
                    is_match = True
                elif "gas y luz" in desc or "luz y gas" in desc:
                    is_match = True
                    amt = round(amt / 2.0, 2)
            elif key == "agua":
                agua_kws = ["agua", "aqualia", "canal de isabel", "canal isabel", "aguas", "emasesa", "aqualogy", "agbar", "sorea", "hidralia", "facsa", "recibo agua"]
                if any(k in desc for k in agua_kws):
                    is_match = True
            elif key == "alimentacion":
                super_kws = ["mercadona", "carrefour", "dia retail", "dia 2", "lidl", "alcampo", "eroski", "consum", "supermercado", "hipercor", "bonpreu", "alimerka", "froiz", "aldi", "spar", "coviran", "covirán", "panaderia", "fruteria", "carniceria", "comida", "alimentos", "alimentacion", "alimentación"]
                if cat in ["alimentación", "alimentacion", "supermercado"] or any(k in desc for k in super_kws):
                    is_match = True
            else:
                # Búsqueda por concepto personalizado
                search_term = (custom_concept or key).lower()
                tokens = [tk for tk in re.split(r'[\s/,\-_]+', search_term) if len(tk) >= 3 and tk not in ['recibo', 'pago', 'cuota', 'para']]
                if any(tk in desc or tk in cat for tk in tokens) if tokens else (search_term in desc or search_term in cat):
                    is_match = True

            if is_match:
                t_copy = dict(t)
                t_copy["amount"] = amt
                matched_txs.append(t_copy)
                dt = t.get("date", "")
                if dt and len(dt) >= 7:
                    ym = dt[:7]
                    monthly_map[ym] = monthly_map.get(ym, 0.0) + amt

        # Ordenar recibos por fecha descendente (más recientes primero)
        recent_receipts = sorted(matched_txs, key=lambda x: x.get("date", ""), reverse=True)

        # Obtener información de estacionalidad oficial en España
        season_info = SPAIN_SEASONALITY.get(key, {
            "weights": [1.0] * 12,
            "explanation": "Gasto estable sin fluctuación estacional notable en España."
        })
        season_weights = season_info.get("weights", [1.0] * 12)
        spain_annual_avg = float(benchmark.get("national_avg_monthly", 20.0))

        # Serie temporal mes a mes ordenada con benchmark estacional dinámico para cada mes
        sorted_months = sorted(monthly_map.keys())
        timeline = []
        for m in sorted_months:
            parts = m.split("-")
            label = f"{MONTH_NAMES_ES.get(parts[1], parts[1])} {parts[0]}" if len(parts) == 2 else m
            m_num = int(parts[1]) if len(parts) == 2 and parts[1].isdigit() else datetime.now().month
            m_factor = season_weights[max(0, min(11, m_num - 1))]
            spain_month_seasonal = round(spain_annual_avg * m_factor, 2)

            timeline.append({
                "month": m,
                "label": label,
                "amount": round(monthly_map[m], 2),
                "spain_seasonal": spain_month_seasonal,
                "spain_annual": spain_annual_avg,
                "seasonal_factor": m_factor
            })

        # Métricas del usuario
        total_spent = sum(monthly_map.values())
        active_months = len(monthly_map)
        user_avg = round(total_spent / active_months, 2) if active_months > 0 else 0.0

        last_receipt = recent_receipts[0] if recent_receipts else None
        last_amount = float(last_receipt["amount"]) if last_receipt else 0.0
        last_date = last_receipt["date"] if last_receipt else None

        # Mes de referencia para la comparativa estacional: el mes del último recibo o el mes actual
        ref_month_num = datetime.now().month
        if last_date and len(last_date) >= 7:
            try:
                ref_month_num = int(last_date.split("-")[1])
            except Exception:
                ref_month_num = datetime.now().month

        current_seasonal_factor = season_weights[max(0, min(11, ref_month_num - 1))]
        spain_seasonal_avg = round(spain_annual_avg * current_seasonal_factor, 2)
        month_label_es = MONTH_NAMES_ES.get(f"{ref_month_num:02d}", f"Mes {ref_month_num}")
        seasonal_factor_pct = round((current_seasonal_factor - 1.0) * 100, 1)

        # Comparativa con el benchmark (tanto anual como estacional mensual)
        diff_amount = round(user_avg - spain_annual_avg, 2)
        diff_pct = round(((user_avg - spain_annual_avg) / spain_annual_avg) * 100, 1) if spain_annual_avg > 0 else 0.0
        
        diff_amount_seasonal = round(user_avg - spain_seasonal_avg, 2)
        diff_pct_seasonal = round(((user_avg - spain_seasonal_avg) / spain_seasonal_avg) * 100, 1) if spain_seasonal_avg > 0 else 0.0
        is_efficient_seasonal = (diff_amount_seasonal <= 0)

        if not active_months:
            efficiency_status = "sin_datos"
            efficiency_title = "Sin recibos suficientes"
            efficiency_desc = f"Aún no se han detectado recibos de {benchmark['label']} en tus cuentas. La media en España se sitúa en €{spain_annual_avg:.2f}/mes (ajustada a {month_label_es}: €{spain_seasonal_avg:.2f}/mes)."
        elif is_efficient_seasonal:
            pct_saving = abs(diff_pct_seasonal)
            efficiency_status = "eficiente"
            sign_est = "+" if seasonal_factor_pct > 0 else ""
            efficiency_title = f"¡Consumo Eficiente en {month_label_es}! {pct_saving}% por debajo de la media estacional"
            efficiency_desc = f"Tu gasto (€{user_avg:.2f}/m) bate la media estacional de España para {month_label_es} (€{spain_seasonal_avg:.2f}/m, estacionalidad {sign_est}{seasonal_factor_pct}%). Ahorras aprox. €{abs(diff_amount_seasonal):.2f}/mes respecto al estándar de este periodo."
        else:
            sign_est = "+" if seasonal_factor_pct > 0 else ""
            efficiency_status = "sobrecoste"
            efficiency_title = f"Gasto Superior (+{diff_pct_seasonal}% vs media {month_label_es})"
            efficiency_desc = f"Tu gasto medio (€{user_avg:.2f}/m) supera la media estacional de España en {month_label_es} (€{spain_seasonal_avg:.2f}/m, estacionalidad {sign_est}{seasonal_factor_pct}%) en +€{diff_amount_seasonal:.2f}/mes. Recomendable auditar potencia/término fijo o consumo punta."

        benchmark_data = dict(benchmark)
        benchmark_data["seasonality"] = {
            "month_num": ref_month_num,
            "month_name": month_label_es,
            "factor": current_seasonal_factor,
            "factor_pct": seasonal_factor_pct,
            "explanation": season_info.get("explanation", ""),
            "spain_seasonal_avg": spain_seasonal_avg,
            "spain_annual_avg": spain_annual_avg
        }

        return {
            "success": True,
            "key": key,
            "label": benchmark.get("label", key.capitalize()),
            "icon": benchmark.get("icon", "receipt"),
            "color": benchmark.get("color", "#38bdf8"),
            "benchmark": benchmark_data,
            "metrics": {
                "user_monthly_avg": user_avg,
                "spain_monthly_avg": spain_annual_avg,
                "spain_seasonal_avg": spain_seasonal_avg,
                "seasonal_factor": current_seasonal_factor,
                "seasonal_factor_pct": seasonal_factor_pct,
                "seasonal_month_name": month_label_es,
                "diff_amount": diff_amount,
                "diff_pct": diff_pct,
                "diff_amount_seasonal": diff_amount_seasonal,
                "diff_pct_seasonal": diff_pct_seasonal,
                "is_efficient": is_efficient_seasonal,
                "efficiency_status": efficiency_status,
                "efficiency_title": efficiency_title,
                "efficiency_desc": efficiency_desc,
                "last_amount": last_amount,
                "last_date": last_date,
                "total_receipts_count": len(matched_txs),
                "active_months_count": active_months,
                "total_spent_accumulated": round(total_spent, 2)
            },
            "timeline": timeline,
            "recent_receipts": recent_receipts[:15]
        }

    @classmethod
    def audit_supply_with_ai(cls, supply_key: str, user_message: str, attached_doc_text: Optional[str] = None) -> Dict[str, Any]:
        """
        Ejecuta una auditoría conversacional con la IA local de Aura, focalizada exclusivamente
        en un suministro o partida (Agua, Luz, Gas, etc.), comparando con recibos anteriores y la media nacional.
        """
        detail = cls.get_supply_detail(supply_key)
        metrics = detail.get("metrics", {})
        bench = detail.get("benchmark", {})
        recent = detail.get("recent_receipts", [])[:5]

        # Resumen de facturas previas
        receipts_summary_text = "\n".join([
            f"- Fecha: {r.get('date')} | Importe: €{float(r.get('amount', 0)):.2f} | Concepto: {r.get('description')}"
            for r in recent
        ]) or "No hay recibos anteriores registrados en la base de datos."

        doc_context = ""
        if attached_doc_text:
            doc_context = f"\n\n### DATOS DE LA NUEVA FACTURA / RECIBO ADJUNTO POR EL USUARIO:\n{attached_doc_text[:2500]}\n"

        prompt = (
            f"Actúa como el Perito Forense y Auditor de Suministros y Facturas de Aura Vault en España.\n"
            f"Estás auditando exclusivamente la partida de: **{detail['label']}**.\n\n"
            f"### CONTEXTO DEL HOGAR Y FACTURACIÓN HISTÓRICA DEL USUARIO:\n"
            f"- Suministro: {detail['label']}\n"
            f"- Gasto medio mensual real del usuario: €{metrics.get('user_monthly_avg', 0):.2f} / mes\n"
            f"- Último recibo registrado: €{metrics.get('last_amount', 0):.2f} (Fecha: {metrics.get('last_date', 'N/A')})\n"
            f"- Comparativa Media en España ({bench.get('source', 'INE/CNMC')}): €{bench.get('national_avg_monthly', 0):.2f} / mes anual\n"
            f"- Comparativa Estacional ({metrics.get('seasonal_month_name', 'Mes actual')}): €{metrics.get('spain_seasonal_avg', 0):.2f} / mes (factor estacional: {metrics.get('seasonal_factor', 1.0):.2f}x, {'+' if metrics.get('seasonal_factor_pct', 0) > 0 else ''}{metrics.get('seasonal_factor_pct', 0)}%)\n"
            f"- Estacionalidad en España: {bench.get('seasonality', {}).get('explanation', '')}\n"
            f"- Diagnóstico de eficiencia: {metrics.get('efficiency_title', 'Sin diagnóstico')} ({metrics.get('efficiency_desc', '')})\n"
            f"- Estructura habitual de la tarifa en España: {bench.get('rate_structure', 'N/A')}\n"
            f"- Medidas de ahorro oficiales recomendadas: {'; '.join(bench.get('optimization_tips', []))}\n\n"
            f"### ÚLTIMOS RECIBOS CONTABILIZADOS EN SUS CUENTAS:\n"
            f"{receipts_summary_text}"
            f"{doc_context}\n\n"
            f"### CONSULTA DEL USUARIO:\n"
            f"\"{user_message}\"\n\n"
            f"INSTRUCCIONES DE RESPUESTA:\n"
            f"1. Responde de forma clara, directa, profesional y estructurada (usa negritas y viñetas).\n"
            f"2. Si se adjuntó una nueva factura, compárala punto a punto con los recibos históricos anteriores del usuario (si el importe ha variado, si la subida es por mayor consumo en m³/kWh o por encarecimiento del precio unitario/término fijo, y si hay cobros indebidos).\n"
            f"3. Contrasta las cifras con los precios oficiales y la media española ({bench.get('national_avg_monthly', 0)} €/mes y {bench.get('avg_unit_cost', 0)} {bench.get('unit_metric', '')}).\n"
            f"4. Ofrece siempre 2-3 recomendaciones directas de optimización o reclamación específicas para {detail['label']} en España."
        )

        try:
            from services.ollama_service import ollama_svc
            ai_text = ollama_svc.chat_complete(prompt, persona="contable")
            return {
                "success": True,
                "supply_key": supply_key,
                "supply_label": detail["label"],
                "answer": ai_text.strip(),
                "metrics": metrics
            }
        except Exception as e:
            logger.error(f"Error auditando suministro con IA: {e}")
            return {
                "success": False,
                "error": str(e),
                "fallback_answer": f"No se pudo completar la consulta con el motor de IA local ({str(e)}). Tu gasto medio en {detail['label']} es de €{metrics.get('user_monthly_avg', 0):.2f}/mes frente a la media española de €{bench.get('national_avg_monthly', 0):.2f}/mes."
            }

recurrent_service = RecurrentService()
