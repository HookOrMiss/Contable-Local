import sqlite3
import json
from datetime import datetime, date
from typing import Dict, Any, List
from database.db import get_connection
from services.report_service import report_service

class ToolService:
    """Servicio centralizado de funciones ejecutables (tool calling) para el usuario y la IA."""

    def get_available_tools(self) -> List[Dict[str, Any]]:
        """Devuelve el catálogo de funciones disponibles en el sistema."""
        return [
            {
                "id": "create_transaction",
                "name": "Registrar Gasto o Ingreso",
                "icon": "receipt_long",
                "color": "primary",
                "description": "Añade un movimiento contable (ingreso o gasto) a una de tus cuentas bancarias.",
                "parameters": {
                    "account_id": {"type": "integer", "description": "ID de la cuenta bancaria"},
                    "type": {"type": "string", "enum": ["expense", "income"]},
                    "amount": {"type": "number", "description": "Importe en euros"},
                    "category": {"type": "string", "description": "Categoría (ej: Alimentación, Vivienda, Nómina)"},
                    "description": {"type": "string", "description": "Detalle del movimiento"}
                }
            },
            {
                "id": "dca_buy",
                "name": "Aportación DCA a Inversión",
                "icon": "add_shopping_cart",
                "color": "secondary",
                "description": "Registra una compra periódica o aportación en un activo de tu cartera (VWCE, SMH, EUV, etc.).",
                "parameters": {
                    "symbol": {"type": "string", "description": "Ticker del activo (ej: VWCE, SMH)"},
                    "amount": {"type": "number", "description": "Importe total invertido en euros"},
                    "units": {"type": "number", "description": "Títulos comprados"},
                    "price": {"type": "number", "description": "Precio unitario de compra"}
                }
            },
            {
                "id": "create_goal",
                "name": "Crear Objetivo de Ahorro",
                "icon": "savings",
                "color": "tertiary",
                "description": "Fija una nueva meta financiera con cantidad objetivo y fecha límite.",
                "parameters": {
                    "name": {"type": "string", "description": "Nombre de la meta"},
                    "target_amount": {"type": "number", "description": "Importe objetivo en euros"},
                    "category": {"type": "string", "description": "Categoría (ej: Viajes, Coche, Emergencia)"}
                }
            },
            {
                "id": "simulate_compound_interest",
                "name": "Simulador de Interés Compuesto",
                "icon": "trending_up",
                "color": "primary",
                "description": "Calcula el crecimiento patrimonial proyectado aportando mes a mes a un rendimiento anual.",
                "parameters": {
                    "initial_capital": {"type": "number", "description": "Capital inicial (€)"},
                    "monthly_contribution": {"type": "number", "description": "Aportación mensual (€)"},
                    "annual_return_pct": {"type": "number", "description": "Rentabilidad anual esperada (%)"},
                    "years": {"type": "integer", "description": "Plazo en años"}
                }
            },
            {
                "id": "calculate_tax_scenario",
                "name": "Calculadora Fiscal IRPF (Ahorro)",
                "icon": "account_balance",
                "color": "amber",
                "description": "Calcula la tributación exacta en los tramos del ahorro en España (19% a 28%) y compensaciones.",
                "parameters": {
                    "gross_profit": {"type": "number", "description": "Ganancia patrimonial bruta (€)"},
                    "prior_losses": {"type": "number", "description": "Minusvalías de ejercicios anteriores a compensar (€)"}
                }
            },
            {
                "id": "generate_monthly_report",
                "name": "Generar Reporte Mensual",
                "icon": "assessment",
                "color": "secondary",
                "description": "Compila el informe forense mensual de ingresos, gastos, inversiones y 3 consejos estratégicos.",
                "parameters": {
                    "month": {"type": "integer", "description": "Mes (1-12)"},
                    "year": {"type": "integer", "description": "Año (ej: 2026)"}
                }
            }
        ]

    def execute_tool(self, tool_id: str, params: Dict[str, Any]) -> Dict[str, Any]:
        """Ejecuta una función específica de forma segura."""
        conn = get_connection()
        cursor = conn.cursor()

        try:
            if tool_id == "create_transaction":
                account_id = params.get("account_id")
                # Si no se pasó account_id, coger la primera cuenta activa
                if not account_id:
                    cursor.execute("SELECT id FROM accounts WHERE is_active = 1 LIMIT 1")
                    row = cursor.fetchone()
                    account_id = row['id'] if row else 1

                t_type = params.get("type", "expense")
                amount = float(params.get("amount", 0.0))
                category = params.get("category", "General")
                desc = params.get("description", "Movimiento registrado por IA")
                t_date = params.get("date", date.today().isoformat())

                cursor.execute("""
                    INSERT INTO transactions (account_id, type, amount, category, description, date)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (account_id, t_type, amount, category, desc, t_date))

                # Actualizar saldo
                delta = amount if t_type == "income" else -amount
                cursor.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (delta, account_id))
                conn.commit()

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Transacción de {amount:.2f} € registrada exitosamente como '{category}'.",
                    "details": {"type": t_type, "amount": amount, "category": category, "description": desc}
                }

            elif tool_id == "dca_buy":
                symbol = params.get("symbol", "").strip().upper()
                amount = float(params.get("amount", 0.0))
                units = float(params.get("units", 0.0))
                price = float(params.get("price", 0.0))

                if not symbol or amount <= 0:
                    return {"success": False, "error": "Parámetros inválidos para aportación DCA."}

                if units <= 0 and price > 0:
                    units = round(amount / price, 4)
                elif price <= 0 and units > 0:
                    price = round(amount / units, 2)

                # Buscar activo
                cursor.execute("SELECT * FROM investments WHERE UPPER(symbol) = ?", (symbol,))
                inv = cursor.fetchone()
                if not inv:
                    return {"success": False, "error": f"El activo con ticker '{symbol}' no existe en tu cartera."}

                # Calcular nuevo precio medio ponderado
                old_qty = float(inv['quantity'])
                old_avg = float(inv['avg_buy_price'])
                new_qty = old_qty + units
                new_avg = ((old_qty * old_avg) + (units * price)) / new_qty if new_qty > 0 else old_avg

                cursor.execute("""
                    UPDATE investments 
                    SET quantity = ?, avg_buy_price = ?, current_price = ?
                    WHERE id = ?
                """, (new_qty, new_avg, price, inv['id']))

                # Registrar movimiento en transacciones
                cursor.execute("""
                    INSERT INTO transactions (account_id, type, amount, category, description, date)
                    VALUES ((SELECT id FROM accounts WHERE is_active = 1 LIMIT 1), 'expense', ?, 'Inversión', ?, ?)
                """, (amount, f"Aportación DCA: {units} uds de {symbol} a {price:.2f}€", date.today().isoformat()))
                conn.commit()

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Aportación DCA completada: {units} títulos de {symbol} añadidos. Nueva posición: {new_qty} uds a PMC de {new_avg:.2f} €.",
                    "details": {"symbol": symbol, "units_added": units, "price": price, "new_total_units": new_qty, "new_avg_price": round(new_avg, 2)}
                }

            elif tool_id == "create_goal":
                name = params.get("name", "Nuevo Objetivo")
                target = float(params.get("target_amount", 1000.0))
                category = params.get("category", "General")
                deadline = params.get("deadline", "2027-12-31")

                cursor.execute("""
                    INSERT INTO goals (name, target_amount, current_amount, deadline, category)
                    VALUES (?, ?, 0.0, ?, ?)
                """, (name, target, deadline, category))
                conn.commit()

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Objetivo de ahorro '{name}' creado con meta de {target:,.2f} €.",
                    "details": {"name": name, "target_amount": target, "deadline": deadline}
                }

            elif tool_id == "simulate_compound_interest":
                c0 = float(params.get("initial_capital", 10000.0))
                pmt = float(params.get("monthly_contribution", 500.0))
                r = float(params.get("annual_return_pct", 7.0)) / 100.0
                years = int(params.get("years", 10))

                monthly_rate = r / 12.0
                total_months = years * 12

                total_invested = c0 + (pmt * total_months)
                future_value = c0 * ((1 + monthly_rate) ** total_months)
                if monthly_rate > 0:
                    future_value += pmt * (((1 + monthly_rate) ** total_months - 1) / monthly_rate)

                compound_interest = future_value - total_invested

                # Hitos intermedios
                milestones = []
                for y in [1, 3, 5, 10, 15, 20]:
                    if y <= years:
                        m = y * 12
                        fv = c0 * ((1 + monthly_rate) ** m)
                        if monthly_rate > 0:
                            fv += pmt * (((1 + monthly_rate) ** m - 1) / monthly_rate)
                        inv = c0 + (pmt * m)
                        milestones.append({"year": y, "invested": round(inv, 2), "total_value": round(fv, 2), "interest": round(fv - inv, 2)})

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"En {years} años, aportando {pmt:,.0f} €/mes al {r*100:.1f}%, acumularás {future_value:,.2f} € (Capital aportado: {total_invested:,.2f} € • Ganancia por interés compuesto: +{compound_interest:,.2f} €).",
                    "details": {
                        "initial_capital": c0,
                        "monthly_contribution": pmt,
                        "annual_return_pct": r * 100,
                        "years": years,
                        "total_invested": round(total_invested, 2),
                        "future_value": round(future_value, 2),
                        "compound_interest": round(compound_interest, 2),
                        "milestones": milestones
                    }
                }

            elif tool_id == "calculate_tax_scenario":
                gross = float(params.get("gross_profit", 10000.0))
                losses = float(params.get("prior_losses", 0.0))

                net_base = max(0.0, gross - losses)
                tax = 0.0

                # Tramos del IRPF para la base del ahorro en España
                tramos = [
                    (6000.0, 0.19),
                    (44000.0, 0.21),
                    (150000.0, 0.23),
                    (100000.0, 0.27),
                    (float('inf'), 0.28)
                ]

                remaining = net_base
                breakdown = []
                prev_limit = 0.0

                for limit, rate in tramos:
                    bracket_span = limit - prev_limit
                    taxable_in_bracket = min(remaining, bracket_span)
                    if taxable_in_bracket > 0:
                        bracket_tax = taxable_in_bracket * rate
                        tax += bracket_tax
                        breakdown.append({
                            "tramo": f"{prev_limit:,.0f} € a {limit:,.0f} €" if limit != float('inf') else f"> {prev_limit:,.0f} €",
                            "tipo": f"{rate*100:.0f}%",
                            "base": round(taxable_in_bracket, 2),
                            "cuota": round(bracket_tax, 2)
                        })
                        remaining -= taxable_in_bracket
                    prev_limit = limit
                    if remaining <= 0:
                        break

                effective_rate = round((tax / gross * 100), 2) if gross > 0 else 0.0

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Para una plusvalía bruta de {gross:,.2f} € (compensando {losses:,.2f} € de minusvalías), la cuota IRPF es de {tax:,.2f} € (tipo efectivo: {effective_rate}%).",
                    "details": {
                        "gross_profit": gross,
                        "losses_compensated": losses,
                        "net_taxable_base": net_base,
                        "tax_due": round(tax, 2),
                        "effective_tax_rate": effective_rate,
                        "bracket_breakdown": breakdown
                    }
                }

            elif tool_id == "generate_monthly_report":
                m = params.get("month")
                y = params.get("year")
                report = report_service.get_monthly_report(y, m)
                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Reporte forense del mes {report['month_label']} generado con éxito.",
                    "details": report
                }

            else:
                return {"success": False, "error": f"Herramienta '{tool_id}' no reconocida."}

        except Exception as e:
            return {"success": False, "error": str(e)}
        finally:
            conn.close()

tool_service = ToolService()
