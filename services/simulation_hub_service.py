import logging
import json
import re
from typing import Dict, Any, List, Optional
from services.ollama_service import ollama_svc
from database.db import get_net_worth_summary, get_transactions

logger = logging.getLogger(__name__)

class SimulationHubService:
    """
    Servicio de inteligencia financiera y cálculo para el Hub de Simulaciones:
    - Compra de Vivienda vs Alquiler (Enfoque en Desembolso Real de Caja y Coste a Fondo Perdido, sin carteras de inversión abstractas)
    - Compra de Coche Nuevo vs Renting (Financiación realista con Entrada, Cuotas, Última Cuota/Balloon y Gastos de Tenencia)
    - Viajes y Grandes Proyectos (Viabilidad y cuota de ahorro)
    - Inversión DCA a Largo Plazo
    - Generación de propuestas cuantitativas estructuradas (sim_proposal)
    """

    def audit_simulation_with_ai(self, sim_type: str, params: Dict[str, Any], user_prompt: Optional[str] = None) -> Dict[str, Any]:
        """
        Ejecuta un análisis pericial o responde a una consulta con Aura-Finance 8B sobre la simulación activa.
        """
        if sim_type == "housing":
            res = self._audit_housing(params, user_prompt)
        elif sim_type == "car":
            res = self._audit_car(params, user_prompt)
        elif sim_type == "travel":
            res = self._audit_travel(params, user_prompt)
        elif sim_type == "invest":
            res = self._audit_invest(params, user_prompt)
        elif sim_type == "irpf":
            res = self._audit_irpf(params, user_prompt)
        elif sim_type == "fire":
            res = self._audit_fire(params, user_prompt)
        else:
            return {
                "success": False,
                "error": f"Tipo de simulación desconocido: {sim_type}"
            }

        # Extraer propuesta estructurada si el modelo la incluyó
        proposal = self._extract_proposal(res.get("analysis", ""))
        if proposal:
            res["proposal"] = proposal

        return res

    def _extract_proposal(self, text: str) -> Optional[Dict[str, Any]]:
        """Busca un bloque ```sim_proposal ... ``` en la respuesta del modelo."""
        try:
            match = re.search(r"```sim_proposal\s*([\s\S]*?)\s*```", text)
            if match:
                raw_json = match.group(1).strip()
                return json.loads(raw_json)
        except Exception as e:
            logger.warning(f"No se pudo parsear bloque sim_proposal: {e}")
        return None

    def _audit_housing(self, p: Dict[str, Any], user_prompt: Optional[str]) -> Dict[str, Any]:
        mode = str(p.get("mode", "both")) # both | buy | rent
        home_price = float(p.get("home_price", 220000))
        down_payment = float(p.get("down_payment", 50000))
        mortgage_rate = float(p.get("mortgage_rate", 2.9))
        years = int(p.get("years", 30))
        monthly_rent = float(p.get("monthly_rent", 850))
        region = str(p.get("region", "Común (ITP 8%)"))

        # Gastos iniciales compra (ITP + Notaría/Registro/Gestoría ~2.5%)
        itp_rate = 0.08
        if "Madrid" in region or "6" in region: itp_rate = 0.06
        elif "Cataluña" in region or "Valencia" in region or "10" in region: itp_rate = 0.10
        elif "Andalucía" in region or "7" in region: itp_rate = 0.07

        initial_expenses = home_price * (itp_rate + 0.025)
        total_initial_cash = down_payment + initial_expenses

        # Cuota hipotecaria mensual
        loan_amount = max(0, home_price - down_payment)
        r_monthly = (mortgage_rate / 100.0) / 12.0
        n_months = years * 12
        if r_monthly > 0:
            mortgage_monthly = loan_amount * (r_monthly * ((1 + r_monthly) ** n_months)) / (((1 + r_monthly) ** n_months) - 1)
        else:
            mortgage_monthly = loan_amount / n_months if n_months > 0 else 0

        # Costes fijos propiedad anuales (IBI + Comunidad + Seguro + Mantenimiento ~1.2% precio)
        property_costs_monthly = (home_price * 0.012) / 12.0
        total_buy_monthly = mortgage_monthly + property_costs_monthly

        total_mortgage_paid = mortgage_monthly * n_months
        total_interests = max(0, total_mortgage_paid - loan_amount)
        total_buy_cost_30y = total_initial_cash + (total_buy_monthly * n_months) - down_payment

        prompt = f"""
Actúa como un Asesor Financiero e Hipotecario Senior especializado en el mercado inmobiliario de España.
El usuario está analizando los COSTES REALES de desembolso entre comprar y alquilar en España (sin carteras de inversión abstractas, sino dinero real que sale del bolsillo).

DATOS DE LA OPERACIÓN:
- Modalidad: {'Comparativa Compra vs Alquiler' if mode=='both' else 'Exclusivamente Compra' if mode=='buy' else 'Exclusivamente Alquiler'}
- Precio Vivienda: €{home_price:,.2f}
- Entrada aportada: €{down_payment:,.2f} ({down_payment/home_price*100:.1f}%)
- Impuestos y gastos a fondo perdido (ITP {itp_rate*100:.1f}%, Notaría, Registro): €{initial_expenses:,.2f}
- Desembolso inicial de caja: €{total_initial_cash:,.2f}
- Hipoteca: €{loan_amount:,.2f} a {years} años al {mortgage_rate:.2f}% (Cuota: €{mortgage_monthly:,.2f}/mes)
- Intereses totales pagados al banco en {years} años: €{total_interests:,.2f}
- Mantenimiento, IBI y comunidad: ~€{property_costs_monthly:,.2f}/mes
- Desembolso mensual total propietario: €{total_buy_monthly:,.2f}/mes
- Alquiler mensual alternativo: €{monthly_rent:,.2f}/mes

CONSULTA DEL USUARIO:
"{user_prompt or 'Realiza un dictamen de coste real de caja: compara el dinero que sale del bolsillo mes a mes y a largo plazo. ¿A partir de qué año se amortizan los gastos de entrada e ITP frente al alquiler?'}"

INSTRUCCIONES DE RESPUESTA:
1. Responde de forma concisa, profesional y en Markdown.
2. Céntrate en costes reales: entrada + ITP + intereses bancarios vs alquiler acumulado con IPC.
3. Si el usuario te pide calibrar los datos o sugieres valores más realistas, incluye al final un bloque ```sim_proposal:

```sim_proposal
{{
  "title": "Ajuste Realista de Parámetros",
  "explanation": "Motivo del ajuste...",
  "changes": {{
    "home_price": 240000,
    "down_payment": 48000,
    "mortgage_rate": 2.75,
    "years": 25,
    "monthly_rent": 900
  }}
}}
```
"""
        ans = ollama_svc.generate(prompt, temperature=0.2)
        return {
            "success": True,
            "analysis": ans,
            "calculated": {
                "initial_expenses": initial_expenses,
                "total_initial_cash": total_initial_cash,
                "mortgage_monthly": mortgage_monthly,
                "property_costs_monthly": property_costs_monthly,
                "total_buy_monthly": total_buy_monthly,
                "total_interests": total_interests,
                "loan_amount": loan_amount
            }
        }

    def _audit_car(self, p: Dict[str, Any], user_prompt: Optional[str]) -> Dict[str, Any]:
        mode = str(p.get("mode", "both")) # both | buy | rent
        price = float(p.get("car_price", 30000))
        down_payment = float(p.get("down_payment", 6000))
        years = int(p.get("years", 4))
        rate = float(p.get("interest_rate", 7.5))
        balloon = float(p.get("balloon", 10000))
        km_year = int(p.get("km_year", 15000))
        renting_fee = float(p.get("renting_fee", 430))

        loan_amount = max(0, price - down_payment)
        # Cuota financiación: si hay balloon, se financia amortizando (loan - balloon) y pagando interés sobre el total
        n_months = years * 12
        r_month = (rate / 100.0) / 12.0
        if r_month > 0:
            if balloon > 0 and balloon < loan_amount:
                amort_part = loan_amount - (balloon / ((1 + r_month) ** n_months))
                finance_monthly = (amort_part * r_month * ((1 + r_month) ** n_months)) / (((1 + r_month) ** n_months) - 1)
            else:
                finance_monthly = (loan_amount * r_month * ((1 + r_month) ** n_months)) / (((1 + r_month) ** n_months) - 1)
        else:
            finance_monthly = (loan_amount - balloon) / n_months if n_months > 0 else 0

        # Costes de tenencia anuales
        annual_insurance = 650
        annual_maint = 350
        annual_tax = 130
        fuel_cost_km = 0.085 # 8.5 céntimos/km
        annual_fuel = kmYear = km_year * fuel_cost_km
        annual_ownership_upkeep = annual_insurance + annual_maint + annual_tax + annual_fuel
        monthly_ownership_upkeep = annual_ownership_upkeep / 12.0

        total_monthly_buy_during_loan = finance_monthly + monthly_ownership_upkeep
        total_monthly_buy_after_loan = monthly_ownership_upkeep # ¡Coche pagado!
        total_monthly_renting = renting_fee + (annual_fuel / 12.0)

        prompt = f"""
Actúa como un Auditor Financiero de Automoción y Presupuesto Personal.
El usuario está evaluando la compra de un VEHÍCULO NUEVO frente a la opción de RENTING TODO INCLUIDO en España:

DATOS DE LA OPERACIÓN:
- Modo: {'Comparativa Compra vs Renting' if mode=='both' else 'Exclusivamente Compra' if mode=='buy' else 'Exclusivamente Renting'}
- Precio Vehículo Nuevo: €{price:,.2f}
- Entrada inicial: €{down_payment:,.2f}
- Financiación: €{loan_amount:,.2f} a {years} años al {rate:.1f}% TIN
- Cuota mensual de financiación: €{finance_monthly:,.2f}/mes
- Última cuota final / Valor Futuro Garantizado (Balloon): €{balloon:,.2f} al final de los {years} años
- Gastos de tenencia propietario (Seguro, Mantenimiento, ITV/IVTM, Combustible): ~€{monthly_ownership_upkeep:,.2f}/mes (€{annual_ownership_upkeep:,.2f}/año)
- Coste mensual del comprador durante el préstamo: €{total_monthly_buy_during_loan:,.2f}/mes
- Coste mensual del comprador tras pagar el coche: €{total_monthly_buy_after_loan:,.2f}/mes
- Cuota Renting Todo Incluido (Seguro, revisiones, impuestos, averías): €{renting_fee:,.2f}/mes (+ combustible: €{total_monthly_renting:,.2f}/mes)
- Kilometraje previsto: {km_year:,} km/año

CONSULTA DEL USUARIO:
"{user_prompt or 'Evalúa financieramente la compra frente al renting: analiza el desembolso mensual y la evolución del coste año a año, teniendo en cuenta la entrada, cuotas y el ahorro tras terminar de pagar el préstamo.'}"

INSTRUCCIONES DE RESPUESTA:
1. Responde de forma directa al grano, con desglose numérico claro.
2. Explica qué ocurre en los años 1-{years} vs los años posteriores cuando el coche está pagado.
3. Si recomiendas un ajuste de cifras, incluye al final un bloque ```sim_proposal:

```sim_proposal
{{
  "title": "Ajuste Óptimo de Compra vs Renting",
  "explanation": "Motivo...",
  "changes": {{
    "car_price": 28000,
    "down_payment": 5000,
    "years": 4,
    "interest_rate": 7.0,
    "balloon": 9000,
    "renting_fee": 410,
    "km_year": 15000
  }}
}}
```
"""
        ans = ollama_svc.generate(prompt, temperature=0.2)
        return {
            "success": True,
            "analysis": ans,
            "calculated": {
                "finance_monthly": finance_monthly,
                "monthly_ownership_upkeep": monthly_ownership_upkeep,
                "total_monthly_buy_during_loan": total_monthly_buy_during_loan,
                "total_monthly_buy_after_loan": total_monthly_buy_after_loan,
                "total_monthly_renting": total_monthly_renting
            }
        }

    def _audit_travel(self, p: Dict[str, Any], user_prompt: Optional[str]) -> Dict[str, Any]:
        target_budget = float(p.get("target_budget", 3500))
        months = max(1, int(p.get("months", 8)))
        current_saved = float(p.get("current_saved", 500))
        project_name = str(p.get("project_name", "Viaje / Gran Proyecto"))

        pending = max(0, target_budget - current_saved)
        monthly_needed = pending / months

        summary = get_net_worth_summary()
        current_liquidity = float(summary.get("liquidity", 0.0))

        prompt = f"""
Actúa como un Planificador Financiero Personal.
El usuario quiere presupuestar un gran proyecto o viaje: "{project_name}".

DATOS:
- Presupuesto total: €{target_budget:,.2f}
- Ya reservado: €{current_saved:,.2f} (Pendiente: €{pending:,.2f})
- Plazo objetivo: {months} meses
- Esfuerzo de ahorro mensual requerido: €{monthly_needed:,.2f}/mes
- Liquidez total actual en cuentas de su bóveda: €{current_liquidity:,.2f}

CONSULTA DEL USUARIO:
"{user_prompt or 'Evalúa la viabilidad de este desembolso sin poner en peligro el fondo de emergencia y cómo integrarlo en el presupuesto.'}"

INSTRUCCIONES:
Si recomiendas calibrar los plazos o el presupuesto, incluye al final:
```sim_proposal
{{
  "title": "Calibración de Meta Financiera",
  "explanation": "Ajuste de meses o presupuesto...",
  "changes": {{
    "target_budget": 3200,
    "months": 10,
    "current_saved": 500
  }}
}}
```
"""
        ans = ollama_svc.generate(prompt, temperature=0.2)
        return {
            "success": True,
            "analysis": ans,
            "calculated": {
                "pending": pending,
                "monthly_needed": monthly_needed
            }
        }

    def _audit_invest(self, p: Dict[str, Any], user_prompt: Optional[str]) -> Dict[str, Any]:
        initial_a = float(p.get("initial_a", 1600))
        initial_b = float(p.get("initial_b", 400))
        monthly_a = float(p.get("monthly_a", 240))
        monthly_b = float(p.get("monthly_b", 60))
        rate_a = float(p.get("rate_a", 8.0))
        rate_b = float(p.get("rate_b", 3.2))
        years = int(p.get("years", 20))
        inflation = float(p.get("inflation", 2.0))

        prompt = f"""
Actúa como un Gestor Cuantitativo de Carteras y Experto en Estrategia Bogleheads.
El usuario simula una cartera indexada dual:

PARÁMETROS:
- Bloque A (Renta Variable): €{initial_a:,.2f} inicial, €{monthly_a:,.2f}/mes, {rate_a:.1f}% anual esperado.
- Bloque B (Renta Fija / Monetario): €{initial_b:,.2f} inicial, €{monthly_b:,.2f}/mes, {rate_b:.1f}% anual esperado.
- Horizonte: {years} años | Inflación esperada: {inflation:.1f}%.

CONSULTA DEL USUARIO:
"{user_prompt or 'Realiza un dictamen pericial sobre la robustez de esta cartera, el impacto real de la inflación y recomendaciones de rebalanceo.'}"

INSTRUCCIONES:
Si sugieres optimizar la distribución o aportación periódica, añade al final:
```sim_proposal
{{
  "title": "Ajuste de Distribución de Cartera",
  "explanation": "Explicación del balance...",
  "changes": {{
    "monthly_a": 250,
    "monthly_b": 50,
    "rate_a": 7.5,
    "rate_b": 3.0,
    "years": 20
  }}
}}
```
"""
        ans = ollama_svc.generate(prompt, temperature=0.2)
        return {
            "success": True,
            "analysis": ans
        }

    def _audit_irpf(self, p: Dict[str, Any], user_prompt: Optional[str]) -> Dict[str, Any]:
        gross = float(p.get("gross_salary", 35000))
        community = str(p.get("community_name", "Comunidad de Madrid"))
        age = int(p.get("age", 30))
        rent = float(p.get("annual_rent", 9600))
        pension = float(p.get("pension_contrib", 0))
        children = int(p.get("children", 0))
        total_tax = float(p.get("total_tax_payable", 6500))
        effective_rate = float(p.get("effective_tax_rate", 18.5))
        rent_deduction = float(p.get("rent_deduction_amount", 1000))
        refund_or_due = str(p.get("tax_return_label", "A Devolver por Hacienda"))
        refund_amount = float(p.get("tax_return_amount", 1000))

        prompt = f"""
Actúa como un Asesor Fiscal Senior especializado en IRPF, tributación autonómica y optimización fiscal en España.
El usuario está planificando su declaración de la Renta e IRPF:

DATOS FISCALES:
- Salario Bruto Anual: €{gross:,.2f}
- Comunidad Autónoma: {community}
- Edad: {age} años | Hijos: {children}
- Gasto en Alquiler de Vivienda Habitual: €{rent:,.2f}/año (€{rent/12:,.2f}/mes)
- Aportación a Planes de Pensiones: €{pension:,.2f}/año
- Cuota IRPF Estimada: €{total_tax:,.2f} (Tipo Efectivo: {effective_rate:.1f}%)
- Deducción por Alquiler Aplicada: €{rent_deduction:,.2f}
- Resultado Estimado de la Declaración: {refund_or_due} €{refund_amount:,.2f}

CONSULTA DEL USUARIO:
"{user_prompt or 'Realiza un dictamen fiscal experto sobre esta declaración: explica si cumple los requisitos para deducir el alquiler en su CCAA, el impacto de su tipo marginal y cómo podría optimizar su factura fiscal legalmente.'}"

INSTRUCCIONES:
1. Responde de forma clara y directa con estructura profesional.
2. Si recomiendas cambios en cifras (ej. aportar más a plan de pensiones, revisar alquiler), incluye al final:
```sim_proposal
{{
  "title": "Optimización Fiscal IRPF",
  "explanation": "Ajuste propuesto...",
  "changes": {{
    "gross_salary": {gross},
    "pension_contrib": 1500,
    "annual_rent": {rent}
  }}
}}
```
"""
        ans = ollama_svc.generate(prompt, temperature=0.2)
        return {
            "success": True,
            "analysis": ans
        }

    def _audit_fire(self, p: Dict[str, Any], user_prompt: Optional[str]) -> Dict[str, Any]:
        nw = float(p.get("current_net_worth", 0))
        age = int(p.get("current_age", 28))
        exp = float(p.get("monthly_expenses", 1200))
        sav = float(p.get("monthly_savings", 500))
        ret = float(p.get("expected_return", 7.0))
        inf = float(p.get("inflation_rate", 2.5))
        swr = float(p.get("swr", 4.0))
        fire_num = float(p.get("fire_number", 360000))
        years_to_fire = p.get("years_to_fire")

        prompt = f"""
Actúa como un Planificador Patrimonial Senior especializado en Independencia Financiera (FIRE) en España.
Analiza el escenario FIRE actual del usuario:

DATOS FIRE:
- Patrimonio Neto Actual: €{nw:,.2f} (Edad: {age} años)
- Gasto Mensual Objetivo: €{exp:,.2f}/mes (€{exp*12:,.2f}/año)
- Ahorro Mensual Invertido: €{sav:,.2f}/mes
- Rentabilidad Nominal: {ret:.1f}% | Inflación: {inf:.1f}% | SWR (Tasa Retiro): {swr:.1f}%
- Número FIRE Objetivo: €{fire_num:,.2f}
- Años estimados hasta FIRE: {years_to_fire if years_to_fire is not None else 'No alcanzable en 70 años'}

CONSULTA DEL USUARIO:
"{user_prompt or 'Evalúa la viabilidad de este plan FIRE, el riesgo de secuencia de retornos con este SWR en España y qué palanca (ahorro, gasto o rentabilidad) acelera más el objetivo.'}"

INSTRUCCIONES:
1. Responde de forma concisa y accionable con cifras reales.
2. Si propones ajustar ahorro mensual o SWR, incluye al final:
```sim_proposal
{{
  "title": "Plan de Aceleración FIRE",
  "explanation": "Ajuste sugerido...",
  "changes": {{
    "monthly_savings": {round(sav * 1.15, 2)},
    "swr": {swr}
  }}
}}
```
"""
        ans = ollama_svc.generate(prompt, temperature=0.2)
        return {"success": True, "analysis": ans}

simulation_hub_service = SimulationHubService()
