import sqlite3
import json
from datetime import datetime, date
from typing import Dict, Any, List, Optional
from database.db import get_connection, get_net_worth_summary
from services.report_service import report_service

# Umbral a partir del cual las operaciones requieren autorización explícita del usuario
LARGE_OPERATION_THRESHOLD = 300.0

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
                    "account_id": {"type": "integer", "description": "ID de la cuenta bancaria (opcional, por defecto cuenta principal)"},
                    "type": {"type": "string", "enum": ["expense", "income"], "description": "Tipo: expense (gasto) o income (ingreso)"},
                    "amount": {"type": "number", "description": "Importe exacto en euros"},
                    "category": {"type": "string", "description": "Categoría (ej: Alimentación, Vivienda, Suministros, Transporte, Nómina)"},
                    "description": {"type": "string", "description": "Detalle descriptivo del movimiento"},
                    "date": {"type": "string", "description": "Fecha en formato YYYY-MM-DD (opcional, por defecto hoy)"}
                }
            },
            {
                "id": "dca_buy",
                "name": "Aportación DCA a Inversión",
                "icon": "add_shopping_cart",
                "color": "secondary",
                "description": "Registra una compra periódica o aportación en un activo de tu cartera (VWCE, SMH, EUV, etc.), recalculando el precio medio y descontando la liquidez de tu cuenta.",
                "parameters": {
                    "symbol": {"type": "string", "description": "Ticker del activo (ej: VWCE, SMH, BTC)"},
                    "amount": {"type": "number", "description": "Importe total invertido en euros"},
                    "price": {"type": "number", "description": "Precio unitario de compra (opcional si se pasan unidades)"},
                    "units": {"type": "number", "description": "Títulos comprados (opcional si se pasa precio)"},
                    "account_id": {"type": "integer", "description": "Cuenta de la que descontar el dinero (opcional)"}
                }
            },
            {
                "id": "create_goal",
                "name": "Crear Objetivo de Ahorro",
                "icon": "savings",
                "color": "tertiary",
                "description": "Fija una nueva meta financiera con cantidad objetivo, plazo y verificación de cuota mensual requerida.",
                "parameters": {
                    "title": {"type": "string", "description": "Nombre u objetivo de la meta"},
                    "target_amount": {"type": "number", "description": "Importe objetivo a alcanzar en euros"},
                    "target_date": {"type": "string", "description": "Fecha límite en formato YYYY-MM-DD (ej: 2027-06-30)"},
                    "category": {"type": "string", "description": "Categoría (ej: Viajes, Fondo Emergencia, Inversión, Coche)"}
                }
            },
            {
                "id": "simulate_compound_interest",
                "name": "Simulador de Interés Compuesto",
                "icon": "trending_up",
                "color": "primary",
                "description": "Calcula el crecimiento patrimonial proyectado aportando mes a mes a un rendimiento anual dado, con tabla Markdown limpia.",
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
                "description": "Calcula la tributación exacta en los tramos del ahorro en España (19% a 28%) y compensación de minusvalías previas.",
                "parameters": {
                    "gross_profit": {"type": "number", "description": "Ganancia patrimonial bruta (€)"},
                    "prior_losses": {"type": "number", "description": "Minusvalías de ejercicios anteriores a compensar (€)"}
                }
            },
            {
                "id": "portfolio_rebalancing_audit",
                "name": "Auditoría de Rebalanceo (Regla 5/25)",
                "icon": "balance",
                "color": "secondary",
                "description": "Evalúa las desviaciones de tu cartera respecto a la asignación objetivo usando la regla 5/25 y calcula compras DCA recomendadas sin vender.",
                "parameters": {}
            },
            {
                "id": "audit_cashflow_runrate",
                "name": "Auditoría de Liquidez & Runway",
                "icon": "shield",
                "color": "primary",
                "description": "Diagnostica los meses de autonomía (colchón) frente al gasto real de los últimos meses y genera 3 prioridades de optimización.",
                "parameters": {}
            },
            {
                "id": "generate_monthly_report",
                "name": "Generar Reporte Mensual Forense",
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
        """Ejecuta una función específica de forma segura, verificando datos y pidiendo confirmación en operaciones relevantes."""
        # Normalización de alias de herramientas entre frontend, backend y LLM
        TOOL_ALIASES = {
            "simulate_compound": "simulate_compound_interest",
            "calculate_tax": "calculate_tax_scenario",
            "rebalancing_audit": "portfolio_rebalancing_audit",
            "cashflow_runrate": "audit_cashflow_runrate",
            "generate_report": "generate_monthly_report",
        }
        tool_id = TOOL_ALIASES.get(tool_id, tool_id)

        conn = get_connection()
        cursor = conn.cursor()

        try:
            # -------------------------------------------------------------
            # TOOL 1: REGISTRAR GASTO O INGRESO (create_transaction)
            # -------------------------------------------------------------
            if tool_id == "create_transaction":
                amount = float(params.get("amount", 0.0))
                if amount <= 0:
                    return {"success": False, "error": "El importe debe ser superior a 0,00 €."}

                t_type = params.get("type", "expense")
                if t_type not in ["expense", "income"]:
                    t_type = "expense"

                category = params.get("category", "General").strip() or "General"
                desc = params.get("description", "Movimiento registrado por IA").strip()
                t_date = params.get("date", date.today().isoformat())

                # Verificación de Operación de Alto Importe (> 300 €)
                is_confirmed = bool(params.get("confirmed", False))
                if amount >= LARGE_OPERATION_THRESHOLD and not is_confirmed:
                    return {
                        "success": False,
                        "requires_confirmation": True,
                        "tool": tool_id,
                        "amount": amount,
                        "params": params,
                        "warning_title": "Operación de Importe Relevante",
                        "message": f"Se ha solicitado registrar un { 'gasto' if t_type == 'expense' else 'ingreso' } de {amount:,.2f} € en '{category}' ({desc}). ¿Autorizas la ejecución en tus cuentas?"
                    }

                account_id = params.get("account_id")
                if not account_id:
                    cursor.execute("SELECT id, name, balance FROM accounts WHERE is_active = 1 ORDER BY balance DESC LIMIT 1")
                    row = cursor.fetchone()
                    if row:
                        account_id = row['id']
                        acc_name = row['name']
                        acc_balance = float(row['balance'])
                    else:
                        return {"success": False, "error": "No hay cuentas bancarias activas disponibles en el sistema."}
                else:
                    cursor.execute("SELECT id, name, balance FROM accounts WHERE id = ?", (account_id,))
                    row = cursor.fetchone()
                    if not row:
                        return {"success": False, "error": f"La cuenta bancaria con ID {account_id} no existe."}
                    acc_name = row['name']
                    acc_balance = float(row['balance'])

                delta = amount if t_type == "income" else -amount
                new_balance = acc_balance + delta

                cursor.execute("""
                    INSERT INTO transactions (account_id, type, amount, category, description, date)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (account_id, t_type, amount, category, desc, t_date))
                tx_id = cursor.lastrowid

                # Actualizar saldo de la cuenta
                cursor.execute("UPDATE accounts SET balance = ? WHERE id = ?", (new_balance, account_id))
                conn.commit()

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"{ 'Gasto' if t_type == 'expense' else 'Ingreso' } de {amount:,.2f} € registrado correctamente en {acc_name}.",
                    "details": {
                        "tx_id": tx_id,
                        "account_id": account_id,
                        "account_name": acc_name,
                        "type": t_type,
                        "amount": amount,
                        "category": category,
                        "description": desc,
                        "date": t_date,
                        "new_balance": round(new_balance, 2)
                    }
                }

            # -------------------------------------------------------------
            # TOOL 2: APORTACIÓN DCA A INVERSIÓN (dca_buy)
            # -------------------------------------------------------------
            elif tool_id == "dca_buy":
                symbol = params.get("symbol", "").strip().upper()
                amount = float(params.get("amount", 0.0))
                units = float(params.get("units", 0.0))
                price = float(params.get("price", 0.0))

                if not symbol or amount <= 0:
                    return {"success": False, "error": "Debes especificar un símbolo de activo y un importe mayor a 0 €."}

                # Buscar activo en cartera (o crearlo automáticamente si es nuevo)
                cursor.execute("SELECT * FROM investments WHERE UPPER(symbol) = ?", (symbol,))
                inv = cursor.fetchone()
                if not inv:
                    # Determinar precio base si no vino especificado
                    init_price = price if price > 0 else (round(amount / units, 2) if units > 0 else 100.0)
                    asset_name = params.get("name") or params.get("asset_name") or symbol
                    cursor.execute("""
                        INSERT INTO investments (symbol, name, asset_type, quantity, avg_buy_price, current_price, currency, allocation_target, notes)
                        VALUES (?, ?, 'etf', 0, ?, ?, 'EUR', 0, 'Activo incorporado automáticamente vía DCA')
                    """, (symbol, asset_name, init_price, init_price))
                    cursor.execute("SELECT * FROM investments WHERE id = ?", (cursor.lastrowid,))
                    inv = cursor.fetchone()

                # Completar unidades y precio
                if price <= 0 and float(inv['current_price']) > 0:
                    price = float(inv['current_price'])

                if units <= 0 and price > 0:
                    units = round(amount / price, 4)
                elif price <= 0 and units > 0:
                    price = round(amount / units, 2)

                if units <= 0 or price <= 0:
                    return {"success": False, "error": "No se pudo calcular el número de títulos o precio de cotización para la compra."}

                # Verificación de Operación de Alto Importe (> 300 €)
                is_confirmed = bool(params.get("confirmed", False))
                if amount >= LARGE_OPERATION_THRESHOLD and not is_confirmed:
                    return {
                        "success": False,
                        "requires_confirmation": True,
                        "tool": tool_id,
                        "amount": amount,
                        "params": params,
                        "warning_title": "Aportación de Inversión Relevante",
                        "message": f"Se ha solicitado una aportación DCA de {amount:,.2f} € para adquirir {units} títulos de {symbol} a {price:,.2f} €. ¿Autorizas la compra y el descuento de liquidez de tu cuenta?"
                    }

                # Seleccionar cuenta para descontar los fondos
                account_id = params.get("account_id")
                if not account_id:
                    cursor.execute("SELECT id, name, balance FROM accounts WHERE is_active = 1 ORDER BY balance DESC LIMIT 1")
                    acc_row = cursor.fetchone()
                    if not acc_row:
                        return {"success": False, "error": "No hay cuentas bancarias activas para financiar la compra DCA."}
                else:
                    cursor.execute("SELECT id, name, balance FROM accounts WHERE id = ?", (account_id,))
                    acc_row = cursor.fetchone()
                    if not acc_row:
                        return {"success": False, "error": f"La cuenta con ID {account_id} no existe."}

                acc_id = acc_row['id']
                acc_name = acc_row['name']
                acc_balance = float(acc_row['balance'])

                # Validar liquidez disponible
                if acc_balance < amount:
                    return {
                        "success": False,
                        "error": f"Saldo insuficiente en '{acc_name}' ({acc_balance:,.2f} €) para realizar la compra DCA de {amount:,.2f} €."
                    }

                # 1. Calcular nuevo precio medio de compra (PMC ponderado)
                old_qty = float(inv['quantity'])
                old_avg = float(inv['avg_buy_price'])
                new_qty = round(old_qty + units, 4)
                new_avg = ((old_qty * old_avg) + (units * price)) / new_qty if new_qty > 0 else old_avg

                # 2. Actualizar la posición de inversión
                cursor.execute("""
                    UPDATE investments 
                    SET quantity = ?, avg_buy_price = ?, current_price = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                """, (new_qty, round(new_avg, 4), price, inv['id']))

                # 3. Descontar el saldo de la cuenta bancaria seleccionada
                new_acc_balance = acc_balance - amount
                cursor.execute("UPDATE accounts SET balance = ? WHERE id = ?", (new_acc_balance, acc_id))

                # 4. Registrar movimiento contable en transacciones
                cursor.execute("""
                    INSERT INTO transactions (account_id, type, amount, category, description, date)
                    VALUES (?, 'expense', ?, 'Inversión', ?, ?)
                """, (acc_id, amount, f"Aportación DCA: {units} uds de {symbol} a {price:,.2f}€", date.today().isoformat()))
                tx_id = cursor.lastrowid
                conn.commit()

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Aportación DCA realizada con éxito: {units} uds de {symbol} incorporadas. PMC actualizado de {old_avg:,.2f} € a {new_avg:,.2f} €. Fondos descontados de {acc_name}.",
                    "details": {
                        "tx_id": tx_id,
                        "symbol": symbol,
                        "asset_name": inv['name'],
                        "units_added": units,
                        "purchase_price": price,
                        "amount_invested": amount,
                        "old_avg_price": round(old_avg, 2),
                        "new_avg_price": round(new_avg, 2),
                        "new_total_units": new_qty,
                        "account_name": acc_name,
                        "account_balance_remaining": round(new_acc_balance, 2)
                    }
                }

            # -------------------------------------------------------------
            # TOOL 3: CREAR OBJETIVO DE AHORRO (create_goal)
            # -------------------------------------------------------------
            elif tool_id == "create_goal":
                title = params.get("title") or params.get("name") or "Nuevo Objetivo"
                title = title.strip()
                target_amount = float(params.get("target_amount", 1000.0))
                category = params.get("category", "Ahorro").strip() or "Ahorro"
                target_date_str = params.get("target_date") or params.get("deadline") or ""

                if target_amount <= 0:
                    return {"success": False, "error": "El importe objetivo debe ser superior a 0,00 €."}

                # Verificación de plazo
                today = date.today()
                months_left = 12
                if target_date_str:
                    try:
                        target_dt = datetime.strptime(target_date_str, "%Y-%m-%d").date()
                        if target_dt <= today:
                            return {"success": False, "error": f"La fecha objetivo ({target_date_str}) debe ser posterior al día de hoy ({today.isoformat()})."}
                        months_left = max(1, (target_dt.year - today.year) * 12 + (target_dt.month - today.month))
                    except ValueError:
                        target_date_str = date(today.year + 1, 12, 31).isoformat()
                        months_left = 12
                else:
                    target_date_str = date(today.year + 1, 12, 31).isoformat()
                    months_left = 12

                # Cálculo de la cuota mensual requerida
                monthly_required = target_amount / months_left

                # Comparar con la capacidad de ahorro real del usuario
                summary = get_net_worth_summary()
                monthly_savings_current = float(summary.get("monthly_savings", 0.0))

                feasibility = "viable" if monthly_savings_current >= monthly_required else "ajustada"
                if monthly_savings_current <= 0:
                    feasibility_desc = f"Requiere destinar {monthly_required:,.2f} €/mes. Actualmente tus gastos superan los ingresos este mes, por lo que se recomienda auditar costes variables."
                elif monthly_savings_current >= monthly_required:
                    feasibility_desc = f"¡Totalmente viable! Tu capacidad de ahorro mensual actual ({monthly_savings_current:,.2f} €/mes) cubre la cuota requerida de {monthly_required:,.2f} €/mes."
                else:
                    feasibility_desc = f"Ahorras {monthly_savings_current:,.2f} €/mes. Para cumplir en {months_left} meses necesitas {monthly_required:,.2f} €/mes (déficit de {(monthly_required - monthly_savings_current):,.2f} €/mes o ampliar el plazo)."

                # Insertar en base de datos con los nombres de columna exactos: title, target_amount, current_amount, target_date, category
                cursor.execute("""
                    INSERT INTO goals (title, target_amount, current_amount, target_date, category, icon, color)
                    VALUES (?, ?, 0.0, ?, ?, 'savings', '#4edea3')
                """, (title, target_amount, target_date_str, category))
                goal_id = cursor.lastrowid
                conn.commit()

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Objetivo '{title}' creado con meta de {target_amount:,.2f} € para {target_date_str}. Requiere ahorrar {monthly_required:,.2f} €/mes ({months_left} meses).",
                    "details": {
                        "goal_id": goal_id,
                        "title": title,
                        "target_amount": target_amount,
                        "target_date": target_date_str,
                        "months_left": months_left,
                        "monthly_required": round(monthly_required, 2),
                        "feasibility": feasibility,
                        "feasibility_desc": feasibility_desc
                    }
                }

            # -------------------------------------------------------------
            # TOOL 4: SIMULADOR DE INTERÉS COMPUESTO (simulate_compound_interest)
            # -------------------------------------------------------------
            elif tool_id == "simulate_compound_interest":
                c0 = float(params.get("initial_capital", 5000.0))
                pmt = float(params.get("monthly_contribution", 300.0))
                r = float(params.get("annual_return_pct", 7.0)) / 100.0
                years = int(params.get("years", 10))

                monthly_rate = r / 12.0
                total_months = years * 12

                total_invested = c0 + (pmt * total_months)
                future_value = c0 * ((1 + monthly_rate) ** total_months)
                if monthly_rate > 0:
                    future_value += pmt * (((1 + monthly_rate) ** total_months - 1) / monthly_rate)

                compound_interest = future_value - total_invested
                multiplier = round(future_value / total_invested, 2) if total_invested > 0 else 1.0

                # Tabla de Hitos intermedios limpia en Markdown
                milestones = []
                check_years = [1, 3, 5, 10, 15, 20, 25, 30]
                table_rows = [
                    "| Horizonte | Capital Aportado | Intereses Generados | Patrimonio Total | Multiplicador |",
                    "|:---------:|-----------------:|--------------------:|-----------------:|:-------------:|"
                ]

                for y in check_years:
                    if y <= years:
                        m = y * 12
                        fv = c0 * ((1 + monthly_rate) ** m)
                        if monthly_rate > 0:
                            fv += pmt * (((1 + monthly_rate) ** m - 1) / monthly_rate)
                        inv = c0 + (pmt * m)
                        interest = fv - inv
                        mult = round(fv / inv, 2) if inv > 0 else 1.0
                        milestones.append({
                            "year": y,
                            "invested": round(inv, 2),
                            "interest": round(interest, 2),
                            "total_value": round(fv, 2),
                            "multiplier": mult
                        })
                        table_rows.append(f"| {y} {'año' if y == 1 else 'años'} | {inv:,.2f} € | +{interest:,.2f} € | **{fv:,.2f} €** | {mult}x |")

                markdown_table = "\n".join(table_rows)

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"En {years} años aportando {pmt:,.0f} €/mes al {r*100:.1f}%, acumularás {future_value:,.2f} € (Capital aportado: {total_invested:,.2f} € • Ganancia por interés compuesto: +{compound_interest:,.2f} €). Multiplicador patrimonial: {multiplier}x.",
                    "details": {
                        "initial_capital": c0,
                        "monthly_contribution": pmt,
                        "annual_return_pct": round(r * 100, 2),
                        "years": years,
                        "total_invested": round(total_invested, 2),
                        "future_value": round(future_value, 2),
                        "compound_interest": round(compound_interest, 2),
                        "multiplier": multiplier,
                        "milestones": milestones,
                        "markdown_table": markdown_table
                    }
                }

            # -------------------------------------------------------------
            # TOOL 5: CALCULADORA FISCAL IRPF DEL AHORRO (calculate_tax_scenario)
            # -------------------------------------------------------------
            elif tool_id == "calculate_tax_scenario":
                gross = float(params.get("gross_profit", 10000.0))
                losses = float(params.get("prior_losses", 0.0))

                net_base = max(0.0, gross - losses)
                tax = 0.0

                # Tramos del IRPF para la base liquidable del ahorro en España
                tramos = [
                    (6000.0, 0.19, "Hasta 6.000 €"),
                    (50000.0, 0.21, "De 6.000 € a 50.000 €"),
                    (200000.0, 0.23, "De 50.000 € a 200.000 €"),
                    (300000.0, 0.27, "De 200.000 € a 300.000 €"),
                    (float('inf'), 0.28, "Más de 300.000 €")
                ]

                remaining = net_base
                breakdown = []
                prev_limit = 0.0

                table_rows = [
                    "| Tramo Base del Ahorro | Tipo IRPF | Base Imponible en Tramo | Cuota Impositiva |",
                    "|:----------------------|:---------:|------------------------:|-----------------:|"
                ]

                for limit, rate, label in tramos:
                    bracket_span = limit - prev_limit
                    taxable_in_bracket = min(remaining, bracket_span)
                    if taxable_in_bracket > 0:
                        bracket_tax = taxable_in_bracket * rate
                        tax += bracket_tax
                        breakdown.append({
                            "tramo": label,
                            "tipo": f"{rate*100:.0f}%",
                            "base": round(taxable_in_bracket, 2),
                            "cuota": round(bracket_tax, 2)
                        })
                        table_rows.append(f"| {label} | {rate*100:.0f}% | {taxable_in_bracket:,.2f} € | {bracket_tax:,.2f} € |")
                        remaining -= taxable_in_bracket
                    prev_limit = limit
                    if remaining <= 0:
                        break

                effective_rate = round((tax / gross * 100), 2) if gross > 0 else 0.0
                table_rows.append(f"| **TOTAL LIQUIDACIÓN** | **{effective_rate}% (tipo medio)** | **{net_base:,.2f} €** | **{tax:,.2f} €** |")
                markdown_table = "\n".join(table_rows)

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Plusvalía de {gross:,.2f} € (menos {losses:,.2f} € de pérdidas compensables): Base de {net_base:,.2f} €. Cuota IRPF a pagar: {tax:,.2f} € (tipo efectivo: {effective_rate}%).",
                    "details": {
                        "gross_profit": gross,
                        "losses_compensated": losses,
                        "net_taxable_base": net_base,
                        "tax_due": round(tax, 2),
                        "effective_tax_rate": effective_rate,
                        "bracket_breakdown": breakdown,
                        "markdown_table": markdown_table
                    }
                }

            # -------------------------------------------------------------
            # TOOL 6: AUDITORÍA DE REBALANCEO DE CARTERA - REGLA 5/25 (portfolio_rebalancing_audit)
            # -------------------------------------------------------------
            elif tool_id == "portfolio_rebalancing_audit":
                cursor.execute("""
                    SELECT symbol, name, quantity, current_price, avg_buy_price, 
                           allocation_target, (quantity * current_price) as current_val
                    FROM investments
                """)
                holdings = [dict(r) for r in cursor.fetchall()]

                cursor.execute("SELECT COALESCE(SUM(balance), 0) as cash FROM accounts WHERE is_active = 1")
                cash_row = cursor.fetchone()
                cash_total = float(cash_row['cash']) if cash_row else 0.0

                total_invested = sum(h['current_val'] for h in holdings)
                total_portfolio = total_invested + cash_total

                if total_portfolio <= 0:
                    return {"success": False, "error": "No hay activos ni saldo registrados para auditar la cartera."}

                audit_rows = []
                rebalance_needed = False
                recommendations = []

                table_rows = [
                    "| Activo / Clave | Peso Actual | Peso Objetivo | Desviación Absoluta | Estado Regla 5/25 | Ajuste DCA Recomendado |",
                    "|:---------------|:-----------:|:-------------:|:-------------------:|:-----------------:|:-----------------------:|"
                ]

                for h in holdings:
                    weight_actual = (h['current_val'] / total_portfolio) * 100
                    weight_target = float(h.get('allocation_target') or 0.0)
                    
                    # Si no tiene objetivo configurado, repartir equitativamente
                    if weight_target <= 0:
                        weight_target = round(80.0 / max(1, len(holdings)), 1)

                    abs_drift = weight_actual - weight_target
                    rel_drift = (abs_drift / weight_target * 100) if weight_target > 0 else 0.0

                    # Regla 5/25: se dispara si la desviación absoluta supera 5% O la relativa supera 25%
                    is_deviated = (abs(abs_drift) >= 5.0) or (abs(rel_drift) >= 25.0)
                    if is_deviated:
                        rebalance_needed = True

                    target_eur = (weight_target / 100.0) * total_portfolio
                    diff_eur = target_eur - h['current_val']

                    if is_deviated:
                        status = "⚠️ DESVIADO"
                        if diff_eur > 0:
                            recom = f"Aportar +{diff_eur:,.0f} €"
                            recommendations.append(f"Aportar **{diff_eur:,.0f} €** en **{h['symbol']}** para recuperar el {weight_target:.1f}% objetivo.")
                        else:
                            recom = "Detener compras (sobreponderado)"
                    else:
                        status = "✓ EQUILIBRADO"
                        recom = "Mantener ritmo habitual"

                    audit_rows.append({
                        "symbol": h['symbol'],
                        "name": h['name'],
                        "current_val": round(h['current_val'], 2),
                        "weight_actual": round(weight_actual, 1),
                        "weight_target": round(weight_target, 1),
                        "abs_drift": round(abs_drift, 1),
                        "is_deviated": is_deviated,
                        "diff_eur": round(diff_eur, 2)
                    })
                    table_rows.append(f"| **{h['symbol']}** | {weight_actual:.1f}% | {weight_target:.1f}% | {abs_drift:+.1f}% | {status} | {recom} |")

                # Liquidez
                cash_weight = (cash_total / total_portfolio) * 100
                table_rows.append(f"| **Efectivo / Liquidez** | {cash_weight:.1f}% | 15.0% | {cash_weight - 15.0:+.1f}% | {'✓ ADECUADA' if cash_weight >= 10 else '⚠️ BAJA'} | {'Preservar para DCA' if cash_weight >= 10 else 'Reforzar colchón'} |")
                markdown_table = "\n".join(table_rows)

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Auditoría 5/25 completada: {'Se detectan desviaciones que requieren rebalanceo inteligente mediante DCA' if rebalance_needed else 'Tu cartera está perfectamente equilibrada sin necesidad de ajustes'}.",
                    "details": {
                        "total_portfolio": round(total_portfolio, 2),
                        "total_invested": round(total_invested, 2),
                        "cash_total": round(cash_total, 2),
                        "rebalance_needed": rebalance_needed,
                        "holdings_audit": audit_rows,
                        "recommendations": recommendations,
                        "markdown_table": markdown_table
                    }
                }

            # -------------------------------------------------------------
            # TOOL 7: AUDITORÍA DE LIQUIDEZ Y RUNWAY (audit_cashflow_runrate)
            # -------------------------------------------------------------
            elif tool_id == "audit_cashflow_runrate":
                summary = get_net_worth_summary()
                liquidity = float(summary.get("liquidity", 0.0))

                # Gasto medio mensual basado en los últimos 90 días
                cursor.execute("""
                    SELECT COALESCE(SUM(amount), 0) / 3.0 as avg_monthly_burn
                    FROM transactions
                    WHERE type = 'expense' AND category != 'Transferencia'
                      AND date >= date('now', '-90 days');
                """)
                burn_row = cursor.fetchone()
                avg_burn = float(burn_row['avg_monthly_burn']) if burn_row and burn_row['avg_monthly_burn'] > 0 else float(summary.get("monthly_expense", 1000.0))
                if avg_burn <= 0:
                    avg_burn = 1000.0

                runway_months = round(liquidity / avg_burn, 1)

                # Diagnóstico
                if runway_months >= 6.0:
                    health_status = "Excelente (Colchón Robusto)"
                    health_color = "primary"
                elif runway_months >= 3.0:
                    health_status = "Saludable (Colchón Operativo)"
                    health_color = "secondary"
                elif runway_months >= 1.5:
                    health_status = "Ajustado (Reforzar Reserva)"
                    health_color = "amber"
                else:
                    health_status = "Vulnerable (Caja Crítica)"
                    health_color = "error"

                # 3 Consejos de acción cuantitativos prioritarios
                tips = []
                if runway_months < 3.0:
                    needed = (3.0 * avg_burn) - liquidity
                    tips.append(f"Prioridad 1: Destinar los próximos excedentes a completar {needed:,.2f} € en tu cuenta de ahorro para asegurar un mínimo de 3 meses de gastos fijos ({avg_burn:,.2f} €/mes).")
                else:
                    tips.append(f"Colchón óptimo: Tus {runway_months} meses de autonomía ({liquidity:,.2f} €) te permiten canalizar el 100% de tu nuevo ahorro mensual a inversión indexada (DCA).")

                # Comprobar gastos hormiga o suscripciones
                cursor.execute("""
                    SELECT category, SUM(amount) as cat_total
                    FROM transactions
                    WHERE type = 'expense' AND category != 'Transferencia'
                      AND date >= date('now', '-30 days')
                    GROUP BY category
                    ORDER BY cat_total DESC LIMIT 3;
                """)
                top_cats = cursor.fetchall()
                if top_cats:
                    top_name = top_cats[0]['category']
                    top_amt = float(top_cats[0]['cat_total'])
                    tips.append(f"Categoría de mayor gasto: '{top_name}' ha concentrado {top_amt:,.2f} € en los últimos 30 días. Revisa si hay partidas optimizables.")

                tips.append("Automatiza tu aportación DCA al día siguiente de recibir la nómina ('págate a ti primero') para evitar que la liquidez se diluya en gastos no planificados.")

                return {
                    "success": True,
                    "tool": tool_id,
                    "message": f"Runway de liquidez: dispones de {runway_months} meses de autonomía financiera ({liquidity:,.2f} € frente a un consumo medio de {avg_burn:,.2f} €/mes). Diagnóstico: {health_status}.",
                    "details": {
                        "liquidity": liquidity,
                        "avg_monthly_burn": round(avg_burn, 2),
                        "runway_months": runway_months,
                        "health_status": health_status,
                        "health_color": health_color,
                        "action_tips": tips
                    }
                }

            # -------------------------------------------------------------
            # TOOL 8: GENERAR REPORTE MENSUAL (generate_monthly_report)
            # -------------------------------------------------------------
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
