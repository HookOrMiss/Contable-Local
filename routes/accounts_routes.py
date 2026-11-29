import asyncio
import os
import json
import logging
import uuid
import webbrowser
import threading
from aiohttp import web
from datetime import datetime, date, timedelta

from database.db import (
    get_connection,
    get_net_worth_summary,
    get_accounts,
    get_investments,
    get_transactions,
    get_financial_context_for_ai,
    clear_all_data,
    seed_demo_data,
    create_transfer,
    get_expenses_by_category,
    get_income_by_category,
    get_all_settings,
    set_setting,
    export_database_json,
    import_database_json,
    get_categorization_rules,
    create_categorization_rule,
    update_categorization_rule,
    delete_categorization_rule,
    get_goals,
    get_goal_by_id,
    create_goal,
    update_goal,
    delete_goal,
    contribute_goal,
    get_historical_timeline,
    get_account_detail_stats,
    delete_chat_session,
    update_chat_session,
    get_chat_projects,
    create_chat_project,
    update_chat_project,
    delete_chat_project,
    create_backup,
    list_backups,
    restore_backup,
    delete_backup,
    get_cashflow_events,
    add_cashflow_event,
    delete_cashflow_event,
    get_monthly_cashflow_projection,
    BACKUP_DIR,
)
from services.knowledge_service import knowledge_service
from services.document_parser import document_parser
from services.profile_service import calculate_profile_data
from services.bank_import_service import bank_importer
from services.report_service import report_service
from services.news_service import news_service
from services.tool_service import tool_service
from services.recurrent_service import recurrent_service
from services.reminder_service import reminder_service
from services.investment_simulation_service import investment_simulation_service, SIMULATION_PRESETS
from services.simulation_hub_service import simulation_hub_service
from services.tax_simulation_service import tax_simulation_service
from routes.shared import ollama_svc, logger

async def handle_summary(request):
    summary = get_net_worth_summary()
    return web.json_response(summary)

async def handle_get_accounts(request):
    accounts = get_accounts()
    return web.json_response(accounts)

async def handle_create_account(request):
    data = await request.json()
    name = data.get("name")
    acc_type = data.get("type", "checking")
    balance = float(data.get("balance", 0.0))
    interest_rate = float(data.get("interest_rate", 0.0))
    goal_amount = float(data.get("goal_amount", 0.0))
    color = data.get("color", "#4edea3")
    icon = data.get("icon", "account_balance")

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO accounts (name, type, balance, currency, interest_rate, goal_amount, is_active, color, icon)
        VALUES (?, ?, ?, 'EUR', ?, ?, 1, ?, ?);
    """, (name, acc_type, balance, interest_rate, goal_amount, color, icon))
    conn.commit()
    new_id = cursor.lastrowid
    conn.close()
    return web.json_response({"success": True, "id": new_id})


async def handle_get_transactions(request):
    limit = int(request.query.get("limit", 50))
    txs = get_transactions(limit=limit)
    return web.json_response(txs)

async def handle_create_transaction(request):
    data = await request.json()
    account_id = data.get("account_id")
    tx_type = data.get("type", "expense") # 'income', 'expense'
    amount = float(data.get("amount", 0))
    category = data.get("category", "General")
    description = data.get("description", "")
    date_val = data.get("date", datetime.now().strftime("%Y-%m-%d"))

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO transactions (account_id, type, amount, category, description, date)
        VALUES (?, ?, ?, ?, ?, ?);
    """, (account_id, tx_type, amount, category, description, date_val))

    # Actualizar balance de la cuenta si está asociada
    if account_id:
        delta = amount if tx_type == "income" else -amount
        cursor.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?;", (delta, account_id))

    conn.commit()
    new_id = cursor.lastrowid
    conn.close()
    return web.json_response({"success": True, "id": new_id})


async def handle_delete_transaction(request):
    tx_id = request.match_info.get("id")
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT account_id, type, amount FROM transactions WHERE id = ?", (tx_id,))
    tx = cursor.fetchone()
    if tx:
        acc_id = tx["account_id"]
        t_type = tx["type"]
        amt = float(tx["amount"])
        # Revertir saldo: si era gasto (-amt), sumamos +amt; si era ingreso (+amt), restamos -amt
        delta = amt if t_type == "expense" else -amt
        cursor.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (delta, acc_id))
        cursor.execute("DELETE FROM transactions WHERE id = ?", (tx_id,))
        conn.commit()
    conn.close()
    return web.json_response({"success": True})


async def handle_update_account(request):
    acc_id = request.match_info.get("id")
    try:
        acc_id = int(acc_id)
    except (ValueError, TypeError):
        return web.json_response({"success": False, "error": "ID de cuenta inválido"}, status=400)

    data = await request.json()
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM accounts WHERE id = ?;", (acc_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return web.json_response({"success": False, "error": "Cuenta no encontrada"}, status=404)

    curr = dict(row)
    name = str(data.get("name", curr["name"])).strip()
    acc_type = str(data.get("type", curr["type"])).strip()
    color = str(data.get("color", curr.get("color", "#4edea3"))).strip()
    icon = str(data.get("icon", curr.get("icon", "account_balance"))).strip()

    try:
        interest_rate = float(data.get("interest_rate", curr.get("interest_rate", 0.0) or 0.0))
    except (ValueError, TypeError):
        interest_rate = 0.0

    try:
        goal_amount = float(data.get("goal_amount", curr.get("goal_amount", 0.0) or 0.0))
    except (ValueError, TypeError):
        goal_amount = 0.0

    if "balance" in data and data["balance"] is not None and data["balance"] != "":
        try:
            balance = float(data["balance"])
            cursor.execute("""
                UPDATE accounts
                SET name = ?, type = ?, color = ?, icon = ?, interest_rate = ?, goal_amount = ?, balance = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?;
            """, (name, acc_type, color, icon, interest_rate, goal_amount, balance, acc_id))
        except (ValueError, TypeError):
            cursor.execute("""
                UPDATE accounts
                SET name = ?, type = ?, color = ?, icon = ?, interest_rate = ?, goal_amount = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?;
            """, (name, acc_type, color, icon, interest_rate, goal_amount, acc_id))
    else:
        cursor.execute("""
            UPDATE accounts
            SET name = ?, type = ?, color = ?, icon = ?, interest_rate = ?, goal_amount = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?;
        """, (name, acc_type, color, icon, interest_rate, goal_amount, acc_id))

    conn.commit()
    conn.close()
    return web.json_response({"success": True, "id": acc_id})

async def handle_delete_account(request):
    acc_id = request.match_info.get("id")
    try:
        acc_id = int(acc_id)
    except (ValueError, TypeError):
        return web.json_response({"error": "ID de cuenta inválido"}, status=400)

    conn = get_connection()
    cursor = conn.cursor()
    # Eliminar primero todas las transacciones vinculadas a esta cuenta para no dejar restos
    cursor.execute("DELETE FROM transactions WHERE account_id = ?", (acc_id,))
    deleted_txs = cursor.rowcount
    # Eliminar la cuenta
    cursor.execute("DELETE FROM accounts WHERE id = ?", (acc_id,))
    conn.commit()
    conn.close()

    logger.info(f"Cuenta {acc_id} eliminada junto a {deleted_txs} movimientos asociados.")
    return web.json_response({"success": True, "deleted_transactions": deleted_txs})

async def handle_create_transfer(request):
    data = await request.json()
    from_acc_id = int(data.get("from_account_id"))
    to_acc_id = int(data.get("to_account_id"))
    amount = float(data.get("amount", 0))
    desc = data.get("description", "")
    date_val = data.get("date")

    if from_acc_id == to_acc_id:
        return web.json_response({"error": "La cuenta origen y destino no pueden ser la misma"}, status=400)
    if amount <= 0:
        return web.json_response({"error": "El importe debe ser superior a 0"}, status=400)

    success = create_transfer(from_acc_id, to_acc_id, amount, desc, date_val)
    return web.json_response({"success": success})

async def handle_expenses_by_category(request):
    expenses = get_expenses_by_category()
    return web.json_response(expenses)

async def handle_income_by_category(request):
    incomes = get_income_by_category()
    return web.json_response(incomes)


async def handle_timeline(request):
    view = request.query.get("view", "daily")
    acc_id = request.query.get("account_id")
    account_id = int(acc_id) if acc_id else None
    is_goal_param = request.query.get("is_goal")
    is_goal = None
    if is_goal_param is not None:
        is_goal = is_goal_param.lower() in ("true", "1", "yes")
    data = get_historical_timeline(view, account_id, is_goal=is_goal)
    return web.json_response(data)

async def handle_account_detail_stats(request):
    acc_id = int(request.match_info.get("id"))
    data = get_account_detail_stats(acc_id)
    if not data:
        return web.json_response({"error": "Account not found"}, status=404)
    return web.json_response(data)

async def handle_account_ai_analysis(request):
    account_id_str = request.match_info.get("id", "").strip()
    try:
        account_id = int(account_id_str)
    except (ValueError, TypeError):
        return web.json_response({"success": False, "error": "ID de cuenta inválido"}, status=400)

    stats = get_account_detail_stats(account_id)
    if not stats or not stats.get("account"):
        return web.json_response({"success": False, "error": f"Cuenta con ID {account_id} no encontrada"}, status=404)

    acc = stats["account"]
    current_income = float(stats.get("current_income", 0.0))
    current_expense = float(stats.get("current_expense", 0.0))
    monthly_savings = float(stats.get("monthly_savings", 0.0))
    income_pct = float(stats.get("income_change_pct", 0.0))
    expense_pct = float(stats.get("expense_change_pct", 0.0))
    categories = stats.get("categories", [])
    recent_txs = stats.get("transactions", [])[:20]

    summary = get_net_worth_summary()
    total_liquidity = float(summary.get("liquidity", 0.0))
    net_worth = float(summary.get("net_worth", 0.0))

    balance = float(acc.get("balance", 0.0))
    acc_type = acc.get("type", "checking")
    acc_category = acc.get("category", "operativa")
    acc_name = acc.get("name", "Cuenta")

    # Ratio de liquidez y burn rate
    weight_liquidity = round((balance / total_liquidity * 100), 1) if total_liquidity > 0 else 0.0
    weight_networth = round((balance / net_worth * 100), 1) if net_worth > 0 else 0.0

    if current_expense > 0:
        months_runway = balance / current_expense
        runway_desc = f"{months_runway:.1f} meses de cobertura al ritmo de gasto actual de esta cuenta"
    else:
        runway_desc = "Sin gastos registrados este mes (cobertura ilimitada sin salidas)"

    top_categories_str = "\n".join([f"  - {c.get('category', 'Otros')}: €{float(c.get('total', 0)):,.2f}" for c in categories[:5]]) or "  - Sin categorías registradas"

    tx_summary_lines = []
    for tx in recent_txs[:10]:
        sign = "+" if tx.get("type") == "income" else "-"
        tx_summary_lines.append(f"  - {tx.get('date')}: {sign}€{float(tx.get('amount', 0)):,.2f} | {tx.get('category', '')} | {tx.get('description', '')}")
    tx_summary_str = "\n".join(tx_summary_lines) or "  - Sin movimientos recientes"

    knowledge_context = knowledge_service.get_relevant_knowledge(
        f"gestión de tesorería colchón de emergencia flujo de caja cuentas bancarias {acc_name} {acc_type} ahorro e inversión",
        active_skills=["personal_finance_spain", "tax_spain", "math_finance"]
    )

    financial_context = f"""
DATOS DE LA CUENTA AUDITADA:
- Nombre: {acc_name}
- Tipo: {acc_type.upper()}
- Propósito / Categoría de uso: {acc_category}
- Saldo Actual Disponible: €{balance:,.2f}
- Ingresos de este mes: €{current_income:,.2f} ({income_pct:+.1f}% vs mes anterior)
- Gastos de este mes: €{current_expense:,.2f} ({expense_pct:+.1f}% vs mes anterior)
- Flujo neto mensual (Ahorro/Desahorro): €{monthly_savings:+,.2f}
- Cobertura estimada (Runway): {runway_desc}
- Peso de esta cuenta en la liquidez total del usuario: {weight_liquidity}% (Liquidez global: €{total_liquidity:,.2f})
- Peso sobre el patrimonio neto total: {weight_networth}% (Patrimonio neto global: €{net_worth:,.2f})

TOP GASTOS POR CATEGORÍA EN ESTA CUENTA:
{top_categories_str}

ÚLTIMOS MOVIMIENTOS RECIENTES EN ESTA CUENTA:
{tx_summary_str}
"""

    prompt = f"""
Actúa como Auditor Contable Forense y Asesor Financiero Personal Senior experto en finanzas de particulares en España.
Realiza un informe de auditoría, diagnóstico y optimización financiera para la cuenta '{acc_name}' ({acc_type}, propósito: {acc_category}).

Estructura tu respuesta exactamente en estas 4 secciones en Markdown claro, usando párrafos fluidos y directos al grano:

### 1. Diagnóstico de Salud & Flujo de Caja
- Evalúa la solvencia actual de la cuenta: saldo disponible (€{balance:,.2f}) frente a los ingresos (€{current_income:,.2f}) y gastos (€{current_expense:,.2f}) de este mes.
- Analiza si la cuenta genera superávit neto (€{monthly_savings:+,.2f}) o si sufre sangrado de capital, y calcula la sostenibilidad de la cobertura ({runway_desc}).

### 2. Auditoría de Gastos & Fugas de Capital
- Analiza las principales categorías de gasto registradas en esta cuenta.
- Identifica posibles consumos innecesarios, gastos fijos desproporcionados o cargos que deberían optimizarse o renegociarse.

### 3. Idoneidad del Rol & Arquitectura de Cuentas
- Evalúa si el saldo actual y su operativa se corresponden con su función declarada ({acc_category} / {acc_type}):
  * Si es Operativa/Nómina: ¿mantiene un colchón sano de 1 a 2 meses de gastos sin acumular exceso de liquidez ociosa castigada por la inflación?
  * Si es Colchón de Emergencia/Ahorro: ¿es suficiente para 3 a 6 meses de gastos esenciales o está subdimensionada/sobredimensionada? Recomienda si conviene mover excedentes a fondos monetarios o cuentas remuneradas.
  * Si es Meta/Proyecto/Inversión: ¿mantiene el ritmo de fondeo necesario?

### 4. 3 Recomendaciones Estratégicas Accionables
Proporciona exactamente 3 consejos concretos, realistas y matemáticamente fundamentados para ejecutar inmediatamente sobre esta cuenta.

REGLA CRÍTICA: No inventes movimientos no listados. Todos los números deben coincidir estrictamente con los datos reales suministrados. Redacta párrafos continuos y limpios sin saltos de línea arbitrarios entre palabras.
"""

    try:
        loop = asyncio.get_event_loop()
        analysis_text = await loop.run_in_executor(
            None,
            lambda: ollama_svc.chat_complete(
                prompt,
                persona="contable",
                financial_context=financial_context,
                knowledge_context=knowledge_context
            )
        )
    except Exception as e:
        logger.error(f"Error generando análisis IA de cuenta {account_id}: {e}")
        analysis_text = f"No se pudo completar el análisis en tiempo real debido a: {str(e)}"

    return web.json_response({
        "success": True,
        "account": acc,
        "analysis": analysis_text
    })


async def handle_parse_bank_statement(request):
    try:
        reader = await request.multipart()
        field = await reader.next()
        if not field:
            return web.json_response({"success": False, "error": "No se recibió archivo"}, status=400)
        
        filename = field.filename or "extracto.csv"
        file_bytes = await field.read()
        
        account_id_param = request.query.get("account_id")
        account_id = int(account_id_param) if account_id_param else 1

        result = bank_importer.parse_statement_file(file_bytes, filename, account_id)
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error procesando extracto bancario: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_commit_bank_import(request):
    try:
        data = await request.json()
        account_id = int(data.get("account_id", 1))
        items = data.get("items", [])
        raw_set_balance = data.get("set_balance")
        set_balance = None
        if raw_set_balance is not None and raw_set_balance != "":
            try:
                set_balance = float(raw_set_balance)
            except (ValueError, TypeError):
                set_balance = None

        result = bank_importer.commit_import(account_id, items, set_balance=set_balance)
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error importando transacciones: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_ai_enrich_statement(request):
    try:
        data = await request.json()
        items = data.get("items", [])
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, lambda: bank_importer.ai_enrich_transactions(items))
        return web.json_response(result)
    except Exception as e:
        logger.error(f"Error enriqueciendo movimientos con IA: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)



async def handle_get_rules(request):
    try:
        return web.json_response({"rules": get_categorization_rules(active_only=False)})
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)


async def handle_create_rule(request):
    try:
        data = await request.json()
        rule = create_categorization_rule(data)
        return web.json_response({"success": True, "rule": rule})
    except ValueError as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=500)


async def handle_update_rule(request):
    try:
        rule_id = int(request.match_info["id"])
        data = await request.json()
        update_categorization_rule(rule_id, data)
        return web.json_response({"success": True})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)


async def handle_delete_rule(request):
    try:
        rule_id = int(request.match_info["id"])
        delete_categorization_rule(rule_id)
        return web.json_response({"success": True})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)}, status=400)


def register_routes(app):
    app.router.add_get("/api/rules", handle_get_rules)
    app.router.add_post("/api/rules", handle_create_rule)
    app.router.add_patch("/api/rules/{id}", handle_update_rule)
    app.router.add_delete("/api/rules/{id}", handle_delete_rule)
    app.router.add_get("/api/summary", handle_summary)
    app.router.add_get("/api/accounts", handle_get_accounts)
    app.router.add_post("/api/accounts", handle_create_account)
    app.router.add_patch("/api/accounts/{id}", handle_update_account)
    app.router.add_put("/api/accounts/{id}", handle_update_account)
    app.router.add_delete("/api/accounts/{id}", handle_delete_account)
    app.router.add_get("/api/accounts/{id}/detail-stats", handle_account_detail_stats)
    app.router.add_post("/api/accounts/{id}/ai-analysis", handle_account_ai_analysis)
    app.router.add_post("/api/transfers", handle_create_transfer)
    app.router.add_get("/api/expenses/by-category", handle_expenses_by_category)
    app.router.add_get("/api/income/by-category", handle_income_by_category)
    app.router.add_get("/api/transactions", handle_get_transactions)
    app.router.add_post("/api/transactions", handle_create_transaction)
    app.router.add_delete("/api/transactions/{id}", handle_delete_transaction)
    app.router.add_get("/api/timeline", handle_timeline)
    app.router.add_post("/api/bank/parse-statement", handle_parse_bank_statement)
    app.router.add_post("/api/bank/ai-enrich", handle_ai_enrich_statement)
    app.router.add_post("/api/bank/commit-import", handle_commit_bank_import)
