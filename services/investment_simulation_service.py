import logging
from typing import Dict, Any, List, Optional
from services.ollama_service import ollama_svc

logger = logging.getLogger(__name__)

# Presets y Estrategias Canónicas de Inversión a Largo Plazo
SIMULATION_PRESETS: Dict[str, Dict[str, Any]] = {
    "boglehead_80_20": {
        "id": "boglehead_80_20",
        "name": "Boglehead Equilibrada (80% RV / 20% RF)",
        "badge": "Estándar Global",
        "description": "80% Renta Variable Global (VWCE / MSCI World) y 20% Renta Fija (Bonos Agregados / Monetario). La referencia para inversores indexados a largo plazo.",
        "initial_a": 1600.0,
        "initial_b": 400.0,
        "monthly_a": 240.0,
        "monthly_b": 60.0,
        "rate_a": 8.0,
        "rate_b": 3.2,
        "years": 20,
        "inflation": 2.0,
        "color_a": "#38bdf8",
        "color_b": "#fbbf24"
    },
    "aggressive_100": {
        "id": "aggressive_100",
        "name": "100% Indexado Agresivo (S&P 500 / Tech)",
        "badge": "Máximo Crecimiento",
        "description": "Exposición total a renta variable para inversores jóvenes con horizonte de más de 15 años que toleran volatilidad a cambio de máximo interés compuesto.",
        "initial_a": 2000.0,
        "initial_b": 0.0,
        "monthly_a": 350.0,
        "monthly_b": 0.0,
        "rate_a": 10.0,
        "rate_b": 0.0,
        "years": 25,
        "inflation": 2.0,
        "color_a": "#4edea3",
        "color_b": "#8e9099"
    },
    "all_weather": {
        "id": "all_weather",
        "name": "Cartera Permanente / All-Weather (Dalio)",
        "badge": "Defensiva",
        "description": "Estrategia todoterreno diseñada para resistir recesiones, inflación desbocada o tipos de interés volátiles, con drawdowns muy acotados.",
        "initial_a": 1000.0,
        "initial_b": 1500.0,
        "monthly_a": 150.0,
        "monthly_b": 200.0,
        "rate_a": 7.0,
        "rate_b": 4.0,
        "years": 15,
        "inflation": 2.0,
        "color_a": "#38bdf8",
        "color_b": "#fbbf24"
    },
    "fire_movement": {
        "id": "fire_movement",
        "name": "Ruta FIRE (Independencia Financiera)",
        "badge": "Retiro Temprano",
        "description": "Aportación agresiva mensual enfocada en la Regla del 4% para alcanzar la libertad financiera y vivir de rendimientos pasivos.",
        "initial_a": 3000.0,
        "initial_b": 1000.0,
        "monthly_a": 500.0,
        "monthly_b": 150.0,
        "rate_a": 8.5,
        "rate_b": 3.5,
        "years": 18,
        "inflation": 2.0,
        "color_a": "#a78bfa",
        "color_b": "#38bdf8"
    },
    "conservative_capital": {
        "id": "conservative_capital",
        "name": "Preservación & Renta Fija (30% RV / 70% RF)",
        "badge": "Bajo Riesgo",
        "description": "Prioridad en proteger el capital frente a la inflación con fondos monetarios y bonos a corto plazo, complementado con un toque de renta variable.",
        "initial_a": 500.0,
        "initial_b": 2000.0,
        "monthly_a": 75.0,
        "monthly_b": 175.0,
        "rate_a": 6.0,
        "rate_b": 3.4,
        "years": 8,
        "inflation": 2.0,
        "color_a": "#38bdf8",
        "color_b": "#4edea3"
    }
}

class InvestmentSimulationService:
    """
    Servicio de cálculo y calibración de simulaciones financieras DCA
    (Dollar Cost Averaging) + Interés Compuesto con periodicidad mensual.
    """

    @staticmethod
    def calculate_compound_dca(
        initial_a: float,
        initial_b: float,
        monthly_a: float,
        monthly_b: float,
        rate_a: float,
        rate_b: float,
        years: int,
        inflation_rate: float = 2.0
    ) -> Dict[str, Any]:
        """
        Calcula la serie matemática exacta año a año de capitalización mensual compuesta:
        r_mensual = (tasa_anual / 100) / 12
        Valor(t) = Inicial * (1 + r)^m + Mensual * (((1 + r)^m - 1) / r)
        """
        years = max(1, min(50, int(years)))
        initial_a = max(0.0, float(initial_a))
        initial_b = max(0.0, float(initial_b))
        monthly_a = max(0.0, float(monthly_a))
        monthly_b = max(0.0, float(monthly_b))
        rate_a = max(0.0, float(rate_a))
        rate_b = max(0.0, float(rate_b))
        inflation_rate = max(0.0, float(inflation_rate))

        r_m_a = (rate_a / 100.0) / 12.0
        r_m_b = (rate_b / 100.0) / 12.0

        series = []

        for t in range(years + 1):
            m = t * 12

            # Bloque A
            if r_m_a > 0:
                compound_growth_a = (1.0 + r_m_a) ** m
                val_a = initial_a * compound_growth_a + monthly_a * ((compound_growth_a - 1.0) / r_m_a)
            else:
                val_a = initial_a + (monthly_a * m)

            # Bloque B
            if r_m_b > 0:
                compound_growth_b = (1.0 + r_m_b) ** m
                val_b = initial_b * compound_growth_b + monthly_b * ((compound_growth_b - 1.0) / r_m_b)
            else:
                val_b = initial_b + (monthly_b * m)

            val_total = val_a + val_b
            capital_a = initial_a + (monthly_a * m)
            capital_b = initial_b + (monthly_b * m)
            capital_total = capital_a + capital_b
            interes_generado = max(0.0, val_total - capital_total)

            # Ajuste de poder adquisitivo por inflación
            infl_factor = ((1.0 + (inflation_rate / 100.0)) ** t) if inflation_rate > 0 else 1.0
            val_real_inflacion = val_total / infl_factor

            series.append({
                "year": t,
                "label": f"Año {t}" if t > 0 else "Inicio",
                "val_total": round(val_total, 2),
                "val_a": round(val_a, 2),
                "val_b": round(val_b, 2),
                "capital_total": round(capital_total, 2),
                "capital_a": round(capital_a, 2),
                "capital_b": round(capital_b, 2),
                "interes_generado": round(interes_generado, 2),
                "val_real_inflacion": round(val_real_inflacion, 2)
            })

        final_item = series[-1]
        capital_aportado_final = final_item["capital_total"]
        valor_final_total = final_item["val_total"]
        beneficio_interes = final_item["interes_generado"]

        multiplier = round(valor_final_total / capital_aportado_final, 2) if capital_aportado_final > 0 else 1.0
        profit_pct = round((beneficio_interes / capital_aportado_final) * 100.0, 1) if capital_aportado_final > 0 else 0.0

        # Regla del 4% (Tasa de Retiro Seguro / FIRE)
        annual_swr_4pct = round(valor_final_total * 0.04, 2)
        monthly_passive_income = round(annual_swr_4pct / 12.0, 2)

        # Estimación de fiscalidad de plusvalías en España (IRPF del Ahorro)
        # Tramos: hasta 6k -> 19%, 6k-50k -> 21%, 50k-200k -> 23%, 200k-300k -> 27%, >300k -> 28%
        plusvalia = beneficio_interes
        irpf_estimado = 0.0
        if plusvalia > 0:
            tramo1 = min(plusvalia, 6000.0)
            irpf_estimado += tramo1 * 0.19
            if plusvalia > 6000.0:
                tramo2 = min(plusvalia - 6000.0, 44000.0)
                irpf_estimado += tramo2 * 0.21
            if plusvalia > 50000.0:
                tramo3 = min(plusvalia - 50000.0, 150000.0)
                irpf_estimado += tramo3 * 0.23
            if plusvalia > 200000.0:
                tramo4 = min(plusvalia - 200000.0, 100000.0)
                irpf_estimado += tramo4 * 0.27
            if plusvalia > 300000.0:
                tramo5 = plusvalia - 300000.0
                irpf_estimado += tramo5 * 0.28

        irpf_estimado = round(irpf_estimado, 2)
        valor_final_neto_hacienda = round(valor_final_total - irpf_estimado, 2)

        return {
            "success": True,
            "params": {
                "initial_a": initial_a,
                "initial_b": initial_b,
                "monthly_a": monthly_a,
                "monthly_b": monthly_b,
                "rate_a": rate_a,
                "rate_b": rate_b,
                "years": years,
                "inflation_rate": inflation_rate
            },
            "kpis": {
                "capital_aportado_total": capital_aportado_final,
                "valor_final_total": valor_final_total,
                "beneficio_interes_compuesto": beneficio_interes,
                "multiplicador_capital": multiplier,
                "rentabilidad_total_pct": profit_pct,
                "valor_final_a": final_item["val_a"],
                "valor_final_b": final_item["val_b"],
                "valor_real_con_inflacion": final_item["val_real_inflacion"],
                "ingreso_pasivo_mensual_4pct": monthly_passive_income,
                "ingreso_pasivo_anual_4pct": annual_swr_4pct,
                "impuestos_estimados_irpf": irpf_estimado,
                "valor_final_neto_hacienda": valor_final_neto_hacienda
            },
            "series": series
        }

    @classmethod
    def audit_simulation_with_ai(
        cls,
        initial_a: float,
        initial_b: float,
        monthly_a: float,
        monthly_b: float,
        rate_a: float,
        rate_b: float,
        years: int,
        inflation_rate: float = 2.0,
        strategy_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Ejecuta una auditoría de viabilidad y calibración realista con la IA local de Aura.
        Contrasta los parámetros elegidos con la realidad empírica de mercado (S&P 500, MSCI World,
        Euribor, Letras del Tesoro, IRPF de España e impacto de comisiones TER).
        """
        sim = cls.calculate_compound_dca(
            initial_a, initial_b, monthly_a, monthly_b, rate_a, rate_b, years, inflation_rate
        )
        kpis = sim["kpis"]
        strategy = strategy_name or "Estrategia Personalizada"

        prompt = f"""Actúa como el Analista Cuantitativo y Asesor Financiero Senior de Aura Vault especializado en carteras de inversión a largo plazo y fiscalidad en España.
Estás auditando una simulación matemática de inversión DCA (Dollar Cost Averaging) + Interés Compuesto.

### PARÁMETROS DE LA SIMULACIÓN:
- Estrategia / Activo: {strategy}
- Horizonte Temporal: {years} años
- Bloque A (Renta Variable / Acciones / ETFs): Inicial €{initial_a:.2f} | Aportación €{monthly_a:.2f}/mes | Retorno esperado: {rate_a:.1f}% anual
- Bloque B (Renta Fija / Bonos / Monetario): Inicial €{initial_b:.2f} | Aportación €{monthly_b:.2f}/mes | Retorno esperado: {rate_b:.1f}% anual
- Inflación esperada estimada: {inflation_rate:.1f}% anual

### RESULTADOS MATEMÁTICOS DE LA PROYECCIÓN:
- Capital Total Aportado: €{kpis['capital_aportado_total']:,.2f}
- Valor Final Proyectado Bruto: €{kpis['valor_final_total']:,.2f}
- Beneficio generado por Interés Compuesto: €{kpis['beneficio_interes_compuesto']:,.2f} (Multiplicador x{kpis['multiplicador_capital']} / +{kpis['rentabilidad_total_pct']}%)
- Valor Real Ajustado a Inflación ({inflation_rate}%): €{kpis['valor_real_con_inflacion']:,.2f}
- Retención IRPF del Ahorro estimada en España (19%-28%): €{kpis['impuestos_estimados_irpf']:,.2f}
- Valor Final Neto tras Impuestos: €{kpis['valor_final_neto_hacienda']:,.2f}
- Ingreso Pasivo Estimado (Regla 4% SWR): €{kpis['ingreso_pasivo_mensual_4pct']:,.2f} / mes (€{kpis['ingreso_pasivo_anual_4pct']:,.2f} / año)

### OBJETIVO DEL DICTAMEN DE LA IA:
Genera un informe pericial financiero riguroso, pedagógico y directo estructurado en las siguientes secciones (usa markdown limpio, negritas y viñetas):

1. **Veredicto y Calibración de Rentabilidades frente a la Historia Real**:
   - Evalúa si el {rate_a}% en Renta Variable y el {rate_b}% en Renta Fija son realistas contrastando con datos históricos contrastados (S&P 500 histórico ~10% nominal / ~7% real; MSCI World ~8.5% nominal / ~6.3% real; Bonos y Monetarios BCE actuales ~2.8%-3.5%).
   - Indica si hay sesgo de optimismo o si la combinación es prudente.
2. **Impacto de la Inflación Real y Costes Ocultos (TER)**:
   - Explica la diferencia entre el patrimonio nominal (€{kpis['valor_final_total']:,.2f}) y el poder adquisitivo real con dinero de hoy (€{kpis['valor_real_con_inflacion']:,.2f}).
   - Alerta sobre la importancia de elegir vehículos indexados con costes de gestión (TER) inferiores al 0.20% (fondos indexados Vanguard/iShares o ETFs como VWCE/SPY) frente al 1.5-2.0% de la banca tradicional.
3. **Optimización Fiscal en España**:
   - Recomienda la ventaja legal del régimen de traspasos exentos en Fondos de Inversión en España frente a ETFs o acciones individuales, retrasando el peaje fiscal del IRPF (de hasta el 28%) hasta el rescate final.
4. **Análisis de Volatilidad y Factor Psicológico**:
   - Advierte sobre los 'drawdowns' históricos (caídas temporales del -20% al -40% que sufrirá en los {years} años) y cómo el DCA sistemático convierte la volatilidad en una ventaja matemática.
5. **Calibración Óptima Recomendada**:
   - Propón dos tasas anuales calibradas con máxima robustez estadística (`Tasa RV Recomendada` y `Tasa RF Recomendada`)."""

        try:
            ai_text = ollama_svc.chat_complete(prompt, persona="inversor")
            
            # Calibración recomendada heurística fundamentada
            # RV global histórica neta: ~7.5% - 8.5%
            calibrated_rate_a = min(rate_a, 8.0) if rate_a > 8.0 else max(rate_a, 7.0)
            # RF europea actual neta: ~3.0% - 3.5%
            calibrated_rate_b = min(rate_b, 3.5) if rate_b > 3.5 else max(rate_b, 2.5)

            return {
                "success": True,
                "strategy": strategy,
                "analysis": ai_text.strip(),
                "simulation": sim,
                "recommendation": {
                    "calibrated_rate_a": calibrated_rate_a,
                    "calibrated_rate_b": calibrated_rate_b,
                    "rationale": "Rentabilidades netas de inflación histórica y comisiones reducidas (TER < 0.20%)."
                }
            }
        except Exception as e:
            logger.error(f"Error generando auditoría de simulación con IA: {e}")
            return {
                "success": False,
                "error": str(e),
                "simulation": sim
            }

investment_simulation_service = InvestmentSimulationService()
