"""
Servicio Cuantitativo de Planificación Fiscal (IRPF) y Deducción por Alquiler en España.
Modela tramos estatales y autonómicos, retenciones de nómina, cotizaciones a la Seguridad Social,
mínimo personal/familiar y deducciones autonómicas por arrendamiento de vivienda habitual.
"""
from typing import Dict, Any, List

COMMUNITIES = {
    "madrid": {
        "name": "Comunidad de Madrid",
        "brackets": [
            (13352.0, 0.085),
            (19154.0, 0.107),
            (35747.0, 0.128),
            (57320.0, 0.174),
            (float("inf"), 0.205)
        ],
        "rent_deduction_pct": 0.30,
        "rent_deduction_max": 1000.0,
        "rent_age_limit": 35,
        "rent_income_limit": 26414.0
    },
    "cataluna": {
        "name": "Cataluña",
        "brackets": [
            (12450.0, 0.105),
            (17707.0, 0.12),
            (21000.0, 0.14),
            (33007.0, 0.185),
            (53407.0, 0.215),
            (90000.0, 0.235),
            (120000.0, 0.245),
            (float("inf"), 0.255)
        ],
        "rent_deduction_pct": 0.10,
        "rent_deduction_max": 300.0,
        "rent_age_limit": 32,
        "rent_income_limit": 20000.0
    },
    "andalucia": {
        "name": "Andalucía",
        "brackets": [
            (13000.0, 0.095),
            (21000.0, 0.12),
            (35200.0, 0.15),
            (60000.0, 0.185),
            (float("inf"), 0.225)
        ],
        "rent_deduction_pct": 0.15,
        "rent_deduction_max": 600.0,
        "rent_age_limit": 35,
        "rent_income_limit": 25000.0
    },
    "valencia": {
        "name": "Comunitat Valenciana",
        "brackets": [
            (12450.0, 0.09),
            (17000.0, 0.11),
            (30000.0, 0.14),
            (50000.0, 0.18),
            (65000.0, 0.21),
            (float("inf"), 0.25)
        ],
        "rent_deduction_pct": 0.20,
        "rent_deduction_max": 800.0,
        "rent_age_limit": 35,
        "rent_income_limit": 30000.0
    },
    "comun": {
        "name": "Régimen Común / Otras CCAA",
        "brackets": [
            (12450.0, 0.095),
            (20200.0, 0.12),
            (35200.0, 0.15),
            (60000.0, 0.185),
            (300000.0, 0.225),
            (float("inf"), 0.245)
        ],
        "rent_deduction_pct": 0.15,
        "rent_deduction_max": 500.0,
        "rent_age_limit": 35,
        "rent_income_limit": 25000.0
    }
}

ESTATAL_BRACKETS = [
    (12450.0, 0.095),
    (20200.0, 0.12),
    (35200.0, 0.15),
    (60000.0, 0.185),
    (300000.0, 0.225),
    (float("inf"), 0.245)
]

def calculate_bracket_tax(taxable_base: float, brackets: List[tuple]) -> float:
    """Calcula la cuota progresiva por tramos."""
    tax = 0.0
    prev_limit = 0.0
    for limit, rate in brackets:
        if taxable_base > prev_limit:
            chunk = min(taxable_base, limit) - prev_limit
            tax += chunk * rate
            prev_limit = limit
        else:
            break
    return tax

class TaxSimulationService:
    @staticmethod
    def calculate_irpf(params: Dict[str, Any]) -> Dict[str, Any]:
        """
        Calcula la estimación íntegra de IRPF, retención y deducción de alquiler.
        """
        gross_salary = float(params.get("gross_salary", 35000.0))
        community_key = params.get("community", "madrid").lower()
        community = COMMUNITIES.get(community_key, COMMUNITIES["comun"])
        age = int(params.get("age", 30))
        annual_rent = float(params.get("annual_rent", 9600.0)) # Ej. 800€/mes
        pension_contrib = min(float(params.get("pension_contrib", 0.0)), 1500.0)
        children_count = int(params.get("children", 0))
        disability = bool(params.get("disability", False))

        # 1. Cotizaciones a la Seguridad Social (6.35% cuenta ajena, topada a base máxima aprox 56.600€)
        max_ss_base = 56640.0
        ss_base = min(gross_salary, max_ss_base)
        ss_contributions = ss_base * 0.0635

        # 2. Gastos deducibles generales (art. 19.2.f LIRPF)
        general_deductible_expenses = 2000.0

        # 3. Reducción por obtención de rendimientos del trabajo (rentas bajas <= 19.747€)
        work_reduction = 0.0
        if gross_salary <= 14047.5:
            work_reduction = 6498.0
        elif gross_salary <= 19747.5:
            work_reduction = max(0.0, 6498.0 - 1.14 * (gross_salary - 14047.5))

        # 4. Rendimiento Neto del Trabajo / Base Imponible General
        net_work_yield = max(0.0, gross_salary - ss_contributions - general_deductible_expenses - work_reduction)
        taxable_base = max(0.0, net_work_yield - pension_contrib)

        # 5. Mínimo personal y familiar
        personal_min = 5550.0
        if age >= 65: personal_min += 1150.0
        if age >= 75: personal_min += 1400.0
        if disability: personal_min += 3000.0

        # Mínimo por hijos
        children_min = 0.0
        if children_count >= 1: children_min += 2400.0
        if children_count >= 2: children_min += 2700.0
        if children_count >= 3: children_min += 4000.0
        if children_count >= 4: children_min += 4500.0 * (children_count - 3)

        total_min = personal_min + children_min

        # 6. Cuotas Íntegras
        # Cuota Estatal
        state_tax_gross = calculate_bracket_tax(taxable_base, ESTATAL_BRACKETS)
        state_min_relief = calculate_bracket_tax(total_min, ESTATAL_BRACKETS)
        state_tax = max(0.0, state_tax_gross - state_min_relief)

        # Cuota Autonómica
        regional_tax_gross = calculate_bracket_tax(taxable_base, community["brackets"])
        regional_min_relief = calculate_bracket_tax(total_min, community["brackets"])
        regional_tax = max(0.0, regional_tax_gross - regional_min_relief)

        total_tax_before_deductions = state_tax + regional_tax

        # 7. Deducción por Alquiler de Vivienda Habitual
        applies_rent_deduction = False
        rent_deduction_amount = 0.0
        rent_deduction_reasons = []

        if annual_rent > 0:
            meets_age = (community["rent_age_limit"] is None) or (age <= community["rent_age_limit"])
            meets_income = (community["rent_income_limit"] is None) or (taxable_base <= community["rent_income_limit"])

            if not meets_age:
                rent_deduction_reasons.append(f"Supera el límite de edad autonómico ({community['rent_age_limit']} años)")
            if not meets_income:
                rent_deduction_reasons.append(f"Base liquidable ({taxable_base:,.0f}€) supera el límite de {community['rent_income_limit']:,.0f}€")

            if meets_age and meets_income:
                applies_rent_deduction = True
                calc_deduction = annual_rent * community["rent_deduction_pct"]
                rent_deduction_amount = min(calc_deduction, community["rent_deduction_max"])
                rent_deduction_reasons.append(f"Aplica {int(community['rent_deduction_pct']*100)}% de los {annual_rent:,.0f}€ pagados (máximo {community['rent_deduction_max']:,.0f}€)")

        # Cuota Líquida Total (restando deducción autonómica)
        total_tax_payable = max(0.0, total_tax_before_deductions - rent_deduction_amount)

        # 8. Estimación de Retenciones en Nómina de la Empresa
        # Las empresas estiman la retención aplicando el algoritmo de retenciones IRPF oficial
        # Aproximación fiel al modelo 145:
        estimated_withholding_rate = (total_tax_before_deductions / gross_salary) if gross_salary > 0 else 0.0
        # Muchas empresas no tienen en cuenta la deducción por alquiler en nómina a menos que se comunique expresamente
        annual_withholding = gross_salary * estimated_withholding_rate
        monthly_withholding = annual_withholding / 12.0

        # 9. Resultado de la Declaración de la Renta (Declaración anual en mayo/junio)
        # Resultado = Cuota Líquida - Retenciones
        tax_return_result = total_tax_payable - annual_withholding
        # Si da negativo (o cero por redondeo tras la deducción de alquiler), es dinero que Hacienda devuelve
        is_refund = (tax_return_result < 0 or rent_deduction_amount > 0)
        refund_or_due_amount = abs(tax_return_result) if tax_return_result < 0 else (rent_deduction_amount if rent_deduction_amount > 0 else tax_return_result)

        # 10. Tasas y Métricas Clave
        effective_tax_rate = (total_tax_payable / gross_salary * 100.0) if gross_salary > 0 else 0.0
        # Tipo marginal aproximado:
        marginal_state = 0.0
        marginal_regional = 0.0
        for lim, r in ESTATAL_BRACKETS:
            marginal_state = r
            if taxable_base <= lim: break
        for lim, r in community["brackets"]:
            marginal_regional = r
            if taxable_base <= lim: break
        marginal_rate = (marginal_state + marginal_regional) * 100.0

        net_annual_salary = gross_salary - ss_contributions - total_tax_payable
        net_monthly_salary_12 = net_annual_salary / 12.0
        net_monthly_salary_14 = net_annual_salary / 14.0

        return {
            "gross_salary": gross_salary,
            "community": community["name"],
            "community_key": community_key,
            "age": age,
            "annual_rent": annual_rent,
            "pension_contrib": pension_contrib,
            "children_count": children_count,
            "ss_contributions": round(ss_contributions, 2),
            "taxable_base": round(taxable_base, 2),
            "state_tax": round(state_tax, 2),
            "regional_tax": round(regional_tax, 2),
            "total_tax_before_deductions": round(total_tax_before_deductions, 2),
            "rent_deduction": {
                "applies": applies_rent_deduction,
                "amount": round(rent_deduction_amount, 2),
                "reasons": rent_deduction_reasons,
                "community_max": community["rent_deduction_max"],
                "community_pct": int(community["rent_deduction_pct"] * 100)
            },
            "total_tax_payable": round(total_tax_payable, 2),
            "estimated_withholding": round(annual_withholding, 2),
            "monthly_withholding": round(monthly_withholding, 2),
            "tax_return": {
                "type": "refund" if is_refund else "payment",
                "amount": round(refund_or_due_amount, 2),
                "label": "A Devolver por Hacienda" if is_refund else "A Ingresar / Pagar"
            },
            "effective_tax_rate": round(effective_tax_rate, 1),
            "marginal_rate": round(marginal_rate, 1),
            "net_annual_salary": round(net_annual_salary, 2),
            "net_monthly_salary_12": round(net_monthly_salary_12, 2),
            "net_monthly_salary_14": round(net_monthly_salary_14, 2)
        }

tax_simulation_service = TaxSimulationService()
