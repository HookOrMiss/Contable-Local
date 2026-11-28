import sqlite3
from datetime import datetime, date
from typing import Dict, Any, List, Optional
from database.db import get_connection

class ReportService:
    def get_monthly_report(self, year: Optional[int] = None, month: Optional[int] = None) -> Dict[str, Any]:
        """Genera un reporte financiero forense mensual completo con métricas reales y 3 consejos estratégicos."""
        today = date.today()
        # Por defecto, el reporte mensual consolidado evalúa el mes anterior cerrado
        if year is None and month is None:
            if today.month == 1:
                target_month = 12
                target_year = today.year - 1
            else:
                target_month = today.month - 1
                target_year = today.year
        else:
            target_year = year or today.year
            target_month = month or today.month

        # Fechas de inicio y fin del mes
        month_str = f"{target_year:04d}-{target_month:02d}"
        
        # Calcular mes anterior
        prev_month = 12 if target_month == 1 else target_month - 1
        prev_year = target_year - 1 if target_month == 1 else target_year
        prev_month_str = f"{prev_year:04d}-{prev_month:02d}"

        conn = get_connection()
        cursor = conn.cursor()

        # 1. Transacciones del mes actual
        cursor.execute("""
            SELECT type, amount, category, description, date 
            FROM transactions 
            WHERE strftime('%Y-%m', date) = ?
        """, (month_str,))
        current_txs = cursor.fetchall()

        # Si el mes actual no tiene transacciones (ej: inicio de mes), buscar el último mes con datos o usar todos
        if not current_txs:
            cursor.execute("SELECT DISTINCT strftime('%Y-%m', date) FROM transactions ORDER BY date DESC LIMIT 1")
            latest_month_row = cursor.fetchone()
            if latest_month_row and latest_month_row[0]:
                month_str = latest_month_row[0]
                target_year, target_month = map(int, month_str.split('-'))
                prev_month = 12 if target_month == 1 else target_month - 1
                prev_year = target_year - 1 if target_month == 1 else target_year
                prev_month_str = f"{prev_year:04d}-{prev_month:02d}"
                cursor.execute("""
                    SELECT type, amount, category, description, date 
                    FROM transactions 
                    WHERE strftime('%Y-%m', date) = ?
                """, (month_str,))
                current_txs = cursor.fetchall()

        # 2. Transacciones del mes anterior (para comparativas)
        cursor.execute("""
            SELECT type, amount, category 
            FROM transactions 
            WHERE strftime('%Y-%m', date) = ?
        """, (prev_month_str,))
        prev_txs = cursor.fetchall()

        # 3. Métricas de Cuentas y Liquidez
        cursor.execute("SELECT id, name, type, balance, interest_rate FROM accounts WHERE is_active = 1")
        accounts = cursor.fetchall()
        total_liquidity = sum(float(a['balance']) for a in accounts)

        # 4. Métricas de Inversiones
        cursor.execute("""
            SELECT symbol, name, asset_type, quantity, avg_buy_price, current_price,
                   (quantity * current_price) as current_val,
                   (quantity * avg_buy_price) as cost_val
            FROM investments
        """)
        investments = cursor.fetchall()
        total_invested_val = sum(float(i['current_val']) for i in investments)
        total_invested_cost = sum(float(i['cost_val']) for i in investments)
        unrealized_profit = total_invested_val - total_invested_cost
        portfolio_return_pct = round((unrealized_profit / total_invested_cost * 100), 2) if total_invested_cost > 0 else 0.0

        conn.close()

        # Cálculo de ingresos y gastos del mes
        income = sum(float(t['amount']) for t in current_txs if t['type'] == 'income')
        expenses = sum(float(t['amount']) for t in current_txs if t['type'] == 'expense')
        net_savings = income - expenses
        savings_rate = round((net_savings / income * 100), 1) if income > 0 else 0.0

        # Mes anterior
        prev_income = sum(float(t['amount']) for t in prev_txs if t['type'] == 'income')
        prev_expenses = sum(float(t['amount']) for t in prev_txs if t['type'] == 'expense')
        expense_growth_pct = round(((expenses - prev_expenses) / prev_expenses * 100), 1) if prev_expenses > 0 else 0.0

        # Desglose de gastos por categoría
        categories = {}
        for t in current_txs:
            if t['type'] == 'expense':
                cat = t['category'] or 'Otros'
                categories[cat] = categories.get(cat, 0.0) + float(t['amount'])

        sorted_cats = sorted(categories.items(), key=lambda x: x[1], reverse=True)
        top_category = sorted_cats[0][0] if sorted_cats else "General"
        top_cat_amount = sorted_cats[0][1] if sorted_cats else 0.0

        # Runway del fondo de emergencia (meses de cobertura con la liquidez actual)
        monthly_burn = expenses if expenses > 0 else 1800.0
        runway_months = round(total_liquidity / monthly_burn, 1)

        # Nombre legible del mes en español
        meses_es = ["", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
        month_label = f"{meses_es[target_month]} {target_year}"

        # 5. Generación de los 3 Consejos Estratégicos Personalizados
        # Consejo 1: Presupuesto & Ahorro
        if savings_rate >= 30:
            tip_budget = {
                "title": "Excelente Disciplina de Ahorro",
                "tag": "Presupuesto",
                "priority": "Óptimo",
                "text": f"Has alcanzado una tasa de ahorro del {savings_rate}%, superando holgadamente el objetivo estándar del 20%. Tu partida mayor fue {top_category} ({top_cat_amount:,.2f} €). Puedes destinar el excedente de este mes a consolidar objetivos patrimoniales o DCA."
            }
        elif savings_rate >= 15:
            tip_budget = {
                "title": "Tasa de Ahorro en Rango Saludable",
                "tag": "Presupuesto",
                "priority": "Favorable",
                "text": f"Tu tasa de ahorro mensual se sitúa en el {savings_rate}%. La partida que más presión ejerció fue '{top_category}' ({top_cat_amount:,.2f} €). Revisa si hay margen para optimizar suministros o gastos recurrentes no esenciales para acercarte al 25%."
            }
        else:
            tip_budget = {
                "title": "Alerta de Gasto en {top_category}",
                "tag": "Presupuesto",
                "priority": "Atención",
                "text": f"Tu tasa de ahorro mensual cayó al {savings_rate}%. El gasto en '{top_category}' absorbió {top_cat_amount:,.2f} €. Se recomienda establecer un tope presupuestario para la segunda mitad del mes y auditar suscripciones fantasma."
            }

        # Consejo 2: Inversión & DCA
        # Calcular aportación DCA recomendada (ej: 40% del ahorro neto mensual o cuota estándar)
        suggested_dca = max(200.0, round(net_savings * 0.45, -1)) if net_savings > 300 else 250.0
        holdings_symbols = [i['symbol'] for i in investments]
        
        has_vwce = 'VWCE' in holdings_symbols
        has_bonds = any(s in ['AGGH', 'BND', 'VAGF'] for s in holdings_symbols)

        if has_vwce and has_bonds:
            tip_invest = {
                "title": "Rebalanceo Pasivo mediante DCA Inteligente",
                "tag": "Cartera & DCA",
                "priority": "Estratégico",
                "text": f"Dispones de {total_liquidity:,.2f} € en tesorería. Para mantener el equilibrio sin peaje fiscal en España, canaliza tu aportación mensual (~{suggested_dca:,.0f} €) preferentemente hacia el activo más infraponderado (ej. VWCE o AGGH según tu perfil) sin vender participaciones con plusvalía."
            }
        else:
            tip_invest = {
                "title": "Estructuración de Cartera Núcleo (Core)",
                "tag": "Cartera & DCA",
                "priority": "Estratégico",
                "text": f"Con {total_invested_val:,.2f} € invertidos y una rentabilidad acumulada del +{portfolio_return_pct}%, prioriza aportaciones periódicas en ETFs globales diversificados de acumulación (como VWCE) y mantén semiconductores (SMH/EUV/DRAM) como satélites controlados (<15-20% del total)."
            }

        # Consejo 3: Seguridad Fiscal y Fondo de Emergencia
        if runway_months >= 6.0:
            tip_security = {
                "title": "Fondo de Emergencia Blindado & Eficiencia Fiscal",
                "tag": "Fiscal & Seguridad",
                "priority": "Seguridad",
                "text": f"Tu colchón de liquidez cubre {runway_months} meses de gastos (nivel institucional seguro). Cualquier excedente por encima de 6 meses rinde mejor en fondos monetarios (€STR) o inversión productiva. A nivel fiscal, recuerda que en España las plusvalías de ETFs y acciones no tributan hasta que no se ejecute la venta; mantén la estrategia 'comprar y mantener'."
            }
        else:
            tip_security = {
                "title": "Fortalecer Colchón de Liquidez Operativo",
                "tag": "Fiscal & Seguridad",
                "priority": "Prioridad",
                "text": f"Tu tesorería cubre actualmente {runway_months} meses de gastos. Antes de incrementar drásticamente aportaciones de riesgo en bolsa o cripto, eleva tu fondo de emergencia hasta cubrir un mínimo de 4 a 6 meses de coste de vida fijo."
            }

        tips = [tip_budget, tip_invest, tip_security]

        # Resumen ejecutivo en Markdown
        report_markdown = f"""## Reporte Forense Mensual • {month_label}

### 1. Resumen Ejecutivo de Tesorería
| Métrica | Importe / Ratio | Comparativa |
| :--- | :--- | :--- |
| **Ingresos Totales** | €{income:,.2f} | Base del mes |
| **Gastos Consolidados** | €{expenses:,.2f} | Variación {expense_growth_pct:+.1f}% |
| **Ahorro Neto Generado** | €{net_savings:,.2f} | Flujo de caja libre |
| **Tasa de Ahorro Real** | **{savings_rate}%** | Objetivo óptimo: >20% |
| **Autonomía Runway** | **{runway_months} meses** | Cobertura en cuenta |

### 2. Estado de la Cartera de Inversiones
- **Valor de Mercado Cartera:** €{total_invested_val:,.2f} (Coste base: €{total_invested_cost:,.2f})
- **Plusvalía Neta Latente:** +€{unrealized_profit:,.2f} (+{portfolio_return_pct}%)
- **Activos en Seguimiento:** {len(investments)} posiciones ({', '.join(holdings_symbols)})

### 3. Consejos Estratégicos para el Mes
1. **{tip_budget['title']} ({tip_budget['tag']})**: {tip_budget['text']}
2. **{tip_invest['title']} ({tip_invest['tag']})**: {tip_invest['text']}
3. **{tip_security['title']} ({tip_security['tag']})**: {tip_security['text']}
"""

        return {
            "month_str": month_str,
            "month_label": month_label,
            "income": income,
            "expenses": expenses,
            "net_savings": net_savings,
            "savings_rate": savings_rate,
            "prev_income": prev_income,
            "prev_expenses": prev_expenses,
            "expense_growth_pct": expense_growth_pct,
            "total_liquidity": total_liquidity,
            "total_invested_val": total_invested_val,
            "total_invested_cost": total_invested_cost,
            "unrealized_profit": unrealized_profit,
            "portfolio_return_pct": portfolio_return_pct,
            "runway_months": runway_months,
            "categories": [{"category": c[0], "amount": c[1], "pct": round(c[1]/expenses*100, 1) if expenses > 0 else 0} for c in sorted_cats],
            "tips": tips,
            "markdown": report_markdown
        }

report_service = ReportService()
