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
from services.portfolio_analytics_service import portfolio_analytics_service
from routes.shared import ollama_svc, logger

async def handle_get_investments(request):
    investments = get_investments()
    return web.json_response(investments)

POPULAR_ASSETS_CATALOG = {
    "VWCE": {"name": "Vanguard FTSE All-World UCITS ETF (Acc)", "asset_type": "etf", "price": 132.50},
    "SMH": {"name": "VanEck Semiconductor ETF", "asset_type": "etf", "price": 248.80},
    "DRAM": {"name": "Defiance Memory & Storage ETF", "asset_type": "etf", "price": 29.40},
    "EUV": {"name": "Defiance Lithography & Semi Equip ETF", "asset_type": "etf", "price": 34.20},
    "SPY": {"name": "SPDR S&P 500 ETF Trust", "asset_type": "etf", "price": 585.10},
    "QQQ": {"name": "Invesco QQQ Trust (Nasdaq 100)", "asset_type": "etf", "price": 508.30},
    "VUAA": {"name": "Vanguard S&P 500 UCITS ETF (Acc)", "asset_type": "etf", "price": 104.20},
    "EQAC": {"name": "Amundi Nasdaq 100 UCITS ETF", "asset_type": "etf", "price": 45.60},
    "AGGH": {"name": "iShares Global Aggregate Bond (EUR Hedged)", "asset_type": "bond", "price": 4.85},
    "IWDA": {"name": "iShares Core MSCI World UCITS ETF", "asset_type": "etf", "price": 98.40},
    "EMIM": {"name": "iShares Core MSCI Emerging Markets IMI", "asset_type": "etf", "price": 34.10},
    "QDVE": {"name": "iShares S&P 500 Information Technology Sector", "asset_type": "etf", "price": 28.50},
    "VVSM": {"name": "VanEck Semiconductor UCITS ETF EUR", "asset_type": "etf", "price": 44.20},
    "IBEX": {"name": "IBEX 35 TR ETF", "asset_type": "etf", "price": 11600.00},
    "BTC": {"name": "Bitcoin (Spot / MiCA)", "asset_type": "crypto", "price": 89500.00},
    "ETH": {"name": "Ethereum (Spot / MiCA)", "asset_type": "crypto", "price": 3150.00},
    "SOL": {"name": "Solana (Spot / MiCA)", "asset_type": "crypto", "price": 215.00},
    "NVDA": {"name": "NVIDIA Corporation", "asset_type": "stock", "price": 138.25},
    "AAPL": {"name": "Apple Inc.", "asset_type": "stock", "price": 210.50},
    "MSFT": {"name": "Microsoft Corporation", "asset_type": "stock", "price": 395.00},
    "GOOGL": {"name": "Alphabet Inc. (Google)", "asset_type": "stock", "price": 165.40},
    "AMZN": {"name": "Amazon.com Inc.", "asset_type": "stock", "price": 192.10},
    "META": {"name": "Meta Platforms Inc.", "asset_type": "stock", "price": 545.00},
    "TSLA": {"name": "Tesla Inc.", "asset_type": "stock", "price": 295.00},
    "ASML": {"name": "ASML Holding N.V.", "asset_type": "stock", "price": 680.00},
    "TSM": {"name": "Taiwan Semiconductor Manufacturing Co.", "asset_type": "stock", "price": 175.00},
    "SAN": {"name": "Banco Santander S.A.", "asset_type": "stock", "price": 4.45},
    "BBVA": {"name": "Banco Bilbao Vizcaya Argentaria S.A.", "asset_type": "stock", "price": 9.20},
    "ITX": {"name": "Inditex S.A. (Zara)", "asset_type": "stock", "price": 51.50},
    "IBE": {"name": "Iberdrola S.A.", "asset_type": "stock", "price": 13.80}
}

async def handle_get_investments_catalog(request):
    """Devuelve el catálogo de activos de referencia enriquecido con los precios de la cartera del usuario."""
    catalog = dict(POPULAR_ASSETS_CATALOG)
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT symbol, name, asset_type, current_price, avg_buy_price FROM investments;")
    for row in cursor.fetchall():
        sym = row["symbol"].upper()
        catalog[sym] = {
            "name": row["name"],
            "asset_type": row["asset_type"],
            "price": float(row["current_price"] or row["avg_buy_price"] or 100.0)
        }
    conn.close()
    return web.json_response(catalog)

async def handle_create_investment(request):
    data = await request.json()
    symbol = data.get("symbol", "").strip().upper()
    name = data.get("name", "").strip() or symbol
    asset_type = data.get("asset_type", "stock")
    quantity = float(data.get("quantity", 0))
    avg_buy_price = float(data.get("avg_buy_price", 0))
    current_price = float(data.get("current_price", avg_buy_price))
    allocation_target = float(data.get("allocation_target", 0))
    notes = data.get("notes", "")
    account_id = data.get("account_id")
    purchase_date = data.get("purchase_date") or datetime.now().strftime("%Y-%m-%d")

    if not symbol or quantity <= 0 or avg_buy_price <= 0:
        return web.json_response({"success": False, "error": "Datos incompletos: introduce símbolo, cantidad y precio válidos"}, status=400)

    conn = get_connection()
    cursor = conn.cursor()

    # Si el activo ya existe en cartera, promediar la posición de forma inteligente
    cursor.execute("SELECT * FROM investments WHERE UPPER(symbol) = UPPER(?)", (symbol,))
    existing = cursor.fetchone()

    if existing:
        inv = dict(existing)
        old_qty = float(inv["quantity"])
        old_avg = float(inv["avg_buy_price"])
        new_qty = round(old_qty + quantity, 6)
        new_avg = round(((old_qty * old_avg) + (quantity * avg_buy_price)) / new_qty, 4) if new_qty > 0 else avg_buy_price
        target = allocation_target if allocation_target > 0 else float(inv.get("allocation_target") or 0)
        
        cursor.execute("""
            UPDATE investments
            SET quantity = ?, avg_buy_price = ?, current_price = ?, allocation_target = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (new_qty, new_avg, current_price, target, notes or inv.get("notes", ""), inv["id"]))
        inv_id = inv["id"]
        is_update = True
    else:
        cursor.execute("""
            INSERT INTO investments (symbol, name, asset_type, quantity, avg_buy_price, current_price, currency, allocation_target, notes)
            VALUES (?, ?, ?, ?, ?, ?, 'EUR', ?, ?);
        """, (symbol, name, asset_type, quantity, avg_buy_price, current_price, allocation_target, notes))
        inv_id = cursor.lastrowid
        is_update = False

    # Si se seleccionó una cuenta de cargo, descontar fondos y asentar transacción contable
    total_spent = round(quantity * avg_buy_price, 2)
    if account_id and total_spent > 0:
        cursor.execute("SELECT id, name FROM accounts WHERE id = ?", (account_id,))
        acc = cursor.fetchone()
        if acc:
            cursor.execute("""
                INSERT INTO transactions (account_id, amount, type, category, description, date)
                VALUES (?, ?, 'expense', 'Inversión', ?, ?);
            """, (account_id, total_spent, f"Compra {quantity} {symbol} a {avg_buy_price} €", purchase_date))
            cursor.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?;", (total_spent, account_id))

    conn.commit()
    conn.close()
    return web.json_response({
        "success": True,
        "id": inv_id,
        "symbol": symbol,
        "is_update": is_update,
        "total_spent": total_spent
    })


async def handle_delete_investment(request):
    inv_id = request.match_info.get("id")
    conn = get_connection()
    conn.execute("DELETE FROM investments WHERE id = ?", (inv_id,))
    conn.commit()
    conn.close()
    return web.json_response({"success": True})

async def handle_investment_ai_analysis(request):
    symbol = request.match_info.get("symbol", "").strip()
    if not symbol:
        return web.json_response({"success": False, "error": "Símbolo no especificado"}, status=400)
    
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT *,
               (quantity * current_price) as current_val,
               (quantity * avg_buy_price) as cost_val,
               ((quantity * current_price) - (quantity * avg_buy_price)) as profit,
               CASE WHEN avg_buy_price > 0 THEN (((current_price - avg_buy_price) / avg_buy_price) * 100) ELSE 0 END as return_pct
        FROM investments
        WHERE UPPER(symbol) = UPPER(?)
    """, (symbol,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        inv = {
            "symbol": symbol.upper(),
            "name": symbol.upper(),
            "asset_type": "etf" if any(k in symbol.upper() for k in ["VWCE", "SMH", "EUV", "DRAM", "SPY", "QQQ", "IBEX", "AGGH"]) else "stock",
            "quantity": 0,
            "avg_buy_price": 0.0,
            "current_price": 100.0,
            "current_val": 0.0,
            "cost_val": 0.0,
            "profit": 0.0,
            "return_pct": 0.0
        }
    else:
        inv = dict(row)

    summary = get_net_worth_summary()
    total_invested = summary.get("invested_value", 0.0)
    net_worth = summary.get("net_worth", 0.0)
    
    weight_portfolio = round((inv["current_val"] / total_invested * 100), 1) if total_invested > 0 else 0.0
    weight_networth = round((inv["current_val"] / net_worth * 100), 1) if net_worth > 0 else 0.0
    
    knowledge_context = knowledge_service.get_relevant_knowledge(
        f"estrategia broker {inv['name']} {inv['symbol']} fiscalidad dca rebalanceo acciones etf bogleheads",
        active_skills=["tax_spain", "math_finance"]
    )
    
    financial_context = f"""
DATOS DEL ACTIVO AUDITADO:
- Ticker: {inv['symbol']} ({inv['name']})
- Tipo: {inv['asset_type'].upper()}
- Cantidad en cartera: {inv['quantity']} títulos
- Precio medio de adquisición: €{inv['avg_buy_price']:,.2f}
- Cotización de mercado actual: €{inv['current_price']:,.2f}
- Valor total posición: €{inv['current_val']:,.2f}
- Coste base desembolsado: €{inv['cost_val']:,.2f}
- Plusvalía / Minusvalía latente: €{inv['profit']:+,.2f} ({inv['return_pct']:+.2f}%)
- Peso en cartera de inversión: {weight_portfolio}%
- Peso sobre patrimonio neto total: {weight_networth}%
- Patrimonio neto global del usuario: €{net_worth:,.2f}
- Liquidez total en cuentas bancarias: €{summary.get('liquid_cash', 0.0):,.2f}
"""
    
    prompt = f"""
Actúa como Gestor Cuantitativo Senior y Asesor Financiero experto en fiscalidad española.
Realiza un informe de diagnóstico y recomendación táctica para la posición en {inv['symbol']} ({inv['name']}).

Estructura tu respuesta exactamente en estas 4 secciones en Markdown claro, redactando párrafos fluidos y profesionales:

### 1. Diagnóstico Cuantitativo de la Posición
- Análisis de rentabilidad: evalúa la plusvalía/minusvalía de €{inv['profit']:+,.2f} ({inv['return_pct']:+.2f}%) y el margen entre el precio medio de compra (€{inv['avg_buy_price']:,.2f}) y el precio de mercado actual (€{inv['current_price']:,.2f}).
- Concentración y diversificación: evalúa si el peso del {weight_portfolio}% en la cartera y {weight_networth}% en el patrimonio neto es prudente o representa un riesgo de concentración.

### 2. Factores Clave & Puntos de Inflexión
- Puntos de inflexión técnica (niveles de soporte y resistencia relevantes para el activo).
- Factores macro y fundamentales específicos: volatilidad del activo ({inv['asset_type']}), riesgo divisa si cotiza fuera de EUR, y correlación con el ciclo económico.

### 3. Operaciones Recomendadas & Justificación (¿Qué hacer y por qué?)
- Define la estrategia óptima: ¿Aportación periódica (DCA) para acumular y promediar precio a la baja?, ¿Mantener (Hold) sin tocar?, o ¿Rebalancear con nuevas aportaciones?
- Justificación matemática: explica cómo beneficia promediar a la baja si está en corrección o consolidar plusvalías si excede su peso objetivo.
- Justificación fiscal (España - OBLIGATORIO): REGLA ESTRICTA: En España los ETFs (como VWCE, SMH, EUV, etc.) NO cuentan con régimen de traspaso exento (Art. 94 LIRPF no aplica a ETFs); cualquier venta tributa en el IRPF al 19%-28%. Por ello, la estrategia de rebalanceo óptima es aportar nuevo ahorro a activos rezagados, EVITANDO vender ETFs con plusvalías. Si se generaran minusvalías, recuerda que la regla de los 2 meses (Art. 33.5.f) impide compensar pérdidas si se recompra el mismo valor en los 2 meses anteriores o posteriores. NUNCA califiques las criptomonedas como activos defensivos ni digas que un ETF unhedged carece de riesgo divisa porque cotice en EUR.

### 4. Veredicto Táctico
**VEREDICTO: [ZONA DCA COMPRA] / [MANTENER (HOLD)] / [REBALANCEO TÁCTICO]**
Resumen de 1-2 líneas concluyentes para el inversor.

REGLA CRÍTICA: Escribe párrafos continuos y limpios sin saltos de línea arbitrarios entre palabras.
"""
    
    try:
        loop = asyncio.get_event_loop()
        analysis_text = await loop.run_in_executor(
            None, 
            lambda: ollama_svc.chat_complete(
                prompt, 
                persona="inversiones", 
                financial_context=financial_context, 
                knowledge_context=knowledge_context
            )
        )
    except Exception as e:
        logging.error(f"Error generando análisis IA de activo: {e}")
        analysis_text = f"No se pudo completar el análisis en tiempo real debido a: {str(e)}"
    
    # Extraer veredicto
    verdict = "MANTENER (HOLD)"
    up = analysis_text.upper()
    if "ZONA DCA COMPRA" in up or "COMPRA" in up or "DCA" in up:
        verdict = "ZONA DCA COMPRA"
    elif "REBALANCEO" in up:
        verdict = "REBALANCEO TÁCTICO"
    elif "MANTENER" in up or "HOLD" in up:
        verdict = "MANTENER (HOLD)"
        
    return web.json_response({
        "success": True,
        "symbol": inv["symbol"],
        "name": inv["name"],
        "verdict": verdict,
        "analysis": analysis_text,
        "metrics": {
            "weight_portfolio": weight_portfolio,
            "weight_networth": weight_networth,
            "current_val": inv["current_val"],
            "cost_val": inv["cost_val"],
            "profit": inv["profit"],
            "return_pct": inv["return_pct"]
        }
    })

async def handle_investment_dca_buy(request):
    symbol = request.match_info.get("symbol", "").strip()
    try:
        data = await request.json()
        add_qty = float(data.get("quantity", 0))
        buy_price = float(data.get("buy_price", 0))
        account_id = data.get("account_id")
    except Exception:
        return web.json_response({"success": False, "error": "Datos inválidos"}, status=400)
    
    if add_qty <= 0 or buy_price <= 0:
        return web.json_response({"success": False, "error": "Cantidad y precio deben ser positivos"}, status=400)
    
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM investments WHERE UPPER(symbol) = UPPER(?)", (symbol,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return web.json_response({"success": False, "error": "Activo no encontrado"}, status=404)
        
    inv = dict(row)
    old_qty = float(inv["quantity"])
    old_avg = float(inv["avg_buy_price"])
    
    new_qty = round(old_qty + add_qty, 6)
    new_avg = round(((old_qty * old_avg) + (add_qty * buy_price)) / new_qty, 4)
    total_cost = round(add_qty * buy_price, 2)
    
    cursor.execute("""
        UPDATE investments
        SET quantity = ?, avg_buy_price = ?, current_price = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    """, (new_qty, new_avg, buy_price, inv["id"]))
    
    if account_id:
        cursor.execute("SELECT balance, name FROM accounts WHERE id = ?", (account_id,))
        acc_row = cursor.fetchone()
        if acc_row:
            cursor.execute("""
                INSERT INTO transactions (account_id, amount, type, category, description, date)
                VALUES (?, ?, 'expense', 'Inversión', ?, CURRENT_DATE)
            """, (account_id, total_cost, f"Aportación DCA en {inv['symbol']} ({add_qty} títulos @ €{buy_price:,.2f})"))
            cursor.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?", (total_cost, account_id))
            
    conn.commit()
    conn.close()
    
    return web.json_response({
        "success": True, 
        "symbol": inv["symbol"],
        "new_quantity": new_qty, 
        "new_avg_price": new_avg,
        "total_cost": total_cost
    })


async def handle_get_goals(request):
    goals = get_goals()
    return web.json_response(goals)

async def handle_create_goal(request):
    data = await request.json()
    title = data.get("title")
    target_amount = float(data.get("target_amount", 0))
    current_amount = float(data.get("current_amount", 0))
    target_date = data.get("target_date")
    category = data.get("category", "Ahorro")
    icon = data.get("icon", "flag")
    color = data.get("color", "#4edea3")

    goal_id = create_goal(title, target_amount, current_amount, target_date, category, icon, color)
    return web.json_response({"success": True, "id": goal_id})

async def handle_delete_goal(request):
    goal_id = int(request.match_info.get("id"))
    res = delete_goal(goal_id, cascade=True)
    return web.json_response(res if isinstance(res, dict) else {"success": True})

async def handle_contribute_goal(request):
    goal_id = int(request.match_info.get("id"))
    data = await request.json()
    amount = float(data.get("amount", 0))
    contribute_goal(goal_id, amount)
    return web.json_response({"success": True})

def calculate_user_cashflow_stats():
    """Calcula ingresos medios mensuales, gastos medios y capacidad neta de ahorro real."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT type, SUM(amount) as total
        FROM transactions
        WHERE date >= date('now', '-90 days')
        GROUP BY type;
    """)
    rows = cursor.fetchall()
    income_90 = 0.0
    expense_90 = 0.0
    for r in rows:
        if r["type"] == "income":
            income_90 = float(r["total"] or 0)
        elif r["type"] == "expense":
            expense_90 = float(r["total"] or 0)
    
    if income_90 > 0 or expense_90 > 0:
        avg_income = round(income_90 / 3.0, 2)
        avg_expense = round(expense_90 / 3.0, 2)
    else:
        cursor.execute("SELECT type, SUM(amount) as total, COUNT(DISTINCT strftime('%Y-%m', date)) as months FROM transactions GROUP BY type;")
        all_rows = cursor.fetchall()
        tot_inc = 0.0
        tot_exp = 0.0
        months_cnt = 1
        for r in all_rows:
            m_cnt = r["months"] or 1
            if m_cnt > months_cnt:
                months_cnt = m_cnt
            if r["type"] == "income":
                tot_inc = float(r["total"] or 0)
            elif r["type"] == "expense":
                tot_exp = float(r["total"] or 0)
        avg_income = round(tot_inc / max(1, months_cnt), 2)
        avg_expense = round(tot_exp / max(1, months_cnt), 2)
    
    conn.close()
    net_savings = round(max(0.0, avg_income - avg_expense), 2)
    return avg_income, avg_expense, net_savings

async def handle_update_goal(request):
    try:
        goal_id = int(request.match_info.get("id"))
        data = await request.json()
        existing = get_goal_by_id(goal_id)
        if not existing:
            return web.json_response({"success": False, "error": "Meta no encontrada"}, status=404)

        title = data.get("title", existing.get("title", "")).strip() if data.get("title") else existing.get("title", "")
        target_amount = float(data.get("target_amount") or existing.get("target_amount", 0))
        current_amount = float(data.get("current_amount") if data.get("current_amount") is not None else existing.get("current_amount", 0))
        target_date = data.get("target_date") if "target_date" in data else existing.get("target_date")
        category = data.get("category", existing.get("category", "Ahorro"))
        icon = data.get("icon", existing.get("icon", "flag"))
        color = data.get("color", existing.get("color", "#4edea3"))

        if not title or target_amount <= 0:
            return web.json_response({"success": False, "error": "Datos inválidos para la meta"}, status=400)

        update_goal(goal_id, title, target_amount, current_amount, target_date, category, icon, color)
        return web.json_response({"success": True, "id": goal_id})
    except Exception as e:
        logger.error(f"Error actualizando meta: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_goal_ai_feasibility_test(request):
    """
    Test de estrés y viabilidad con IA para un objetivo nuevo o en edición.
    Comprueba si el esfuerzo mensual requerido es matemáticamente realista
    frente a los ingresos, gastos y ahorro real del usuario.
    """
    try:
        data = await request.json()
        title = data.get("title", "Objetivo de Ahorro").strip()
        target_amount = float(data.get("target_amount") or 0.0)
        current_amount = float(data.get("current_amount") or 0.0)
        target_date_str = data.get("target_date")
        category = data.get("category", "Ahorro")
        
        if not title or target_amount <= 0:
            return web.json_response({"success": False, "error": "Introduce un título e importe meta mayor a 0."}, status=400)

        today = date.today()
        if target_date_str:
            try:
                target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
                diff_days = (target_date - today).days
                months_left = max(0.5, round(diff_days / 30.44, 1))
            except Exception:
                months_left = 12.0
                target_date_str = (today + timedelta(days=365)).strftime("%Y-%m-%d")
        else:
            months_left = 12.0
            target_date_str = (today + timedelta(days=365)).strftime("%Y-%m-%d")

        remaining = max(0.0, target_amount - current_amount)
        monthly_needed = round(remaining / max(0.5, months_left), 2)

        avg_income, avg_expense, net_savings = calculate_user_cashflow_stats()
        summary = get_net_worth_summary()
        total_liquidity = float(summary.get("liquidity", 0.0))

        # Diagnóstico determinista de estrés
        if avg_income > 0 and monthly_needed > avg_income:
            verdict_badge = "🔴 CRÍTICO / DISPARATADO"
            verdict_summary = f"Inviable: El ahorro exigido (€{monthly_needed:,.2f}/mes) supera tus ingresos mensuales totales (€{avg_income:,.2f}/mes)."
            verdict_code = "impossible"
        elif net_savings <= 0:
            verdict_badge = "🔴 INVIABLE / DÉFICIT DE CAJA"
            verdict_summary = f"Actualmente tus gastos medios (€{avg_expense:,.2f}/mes) consumen el 100% de tus ingresos, por lo que no hay flujo libre sin recortar partidas primero."
            verdict_code = "deficit"
        elif monthly_needed > net_savings:
            ratio = (monthly_needed / net_savings) * 100
            verdict_badge = "🔴 INVIABLE / SUPERA CAPACIDAD"
            verdict_summary = f"Requiere €{monthly_needed:,.2f}/mes pero tu ahorro neto real es de €{net_savings:,.2f}/mes (absorbe el {ratio:.0f}% de tu ahorro libre)."
            verdict_code = "exceeds"
        elif monthly_needed > (net_savings * 0.70):
            ratio = (monthly_needed / net_savings) * 100
            verdict_badge = "🟡 EXIGENTE / ALTO COMPROMISO"
            verdict_summary = f"Viable pero muy ajustado: Absorbe el {ratio:.0f}% de tu capacidad neta de ahorro mensual, dejando poco margen para imprevistos."
            verdict_code = "tight"
        else:
            ratio = (monthly_needed / max(1.0, net_savings)) * 100
            verdict_badge = "🟢 100% REALISTA Y VIABLE"
            verdict_summary = f"Totalmente factible: Solo absorbe el {ratio:.0f}% de tu capacidad de ahorro neto mensual (€{net_savings:,.2f}/mes), preservando tu colchón."
            verdict_code = "viable"

        # Propuesta de calibración automática
        target_monthly_sustainable = round(max(30.0, net_savings * 0.50) if net_savings > 60 else 50.0, 2)
        rec_months = max(1, int(round(remaining / target_monthly_sustainable))) if remaining > 0 else int(months_left)
        rec_date = (today + timedelta(days=rec_months * 30)).strftime("%Y-%m-%d")
        rec_target = round(current_amount + (target_monthly_sustainable * max(1.0, months_left)), 2)

        financial_context = get_financial_context_for_ai()
        knowledge_context = knowledge_service.get_relevant_knowledge(f"meta ahorro {title} {category}")

        prompt = f"""
Actúa como un Auditor Forense y Planificador Financiero de Élite.
Realiza un TEST DE ESTRÉS Y REALISMO sobre la siguiente meta de ahorro que el usuario desea fijar:

OBJETIVO PROPUESTO:
- Nombre: {title}
- Categoría: {category}
- Meta Total: €{target_amount:,.2f}
- Ahorro Inicial ya aportado: €{current_amount:,.2f}
- Capital restante por ahorrar: €{remaining:,.2f}
- Fecha Límite: {target_date_str} (~{months_left:.1f} meses)
- Esfuerzo Mensual Requerido: €{monthly_needed:,.2f} / mes

SITUACIÓN REAL DE LAS CUENTAS DEL USUARIO:
- Liquidez total en cuentas bancarias: €{total_liquidity:,.2f}
- Ingreso medio mensual real: €{avg_income:,.2f} / mes
- Gasto medio mensual real: €{avg_expense:,.2f} / mes
- Capacidad neta real de ahorro mensual: €{net_savings:,.2f} / mes
- Dictamen algorítmico preliminar: {verdict_badge} ({verdict_summary})

INSTRUCCIONES DE AUDITORÍA:
1. Emite un dictamen tajante, profesional y sin rodeos. Si la meta es disparatada (ej: ahorrar más de lo que se cobra o más del ahorro libre), señálalo con total firmeza para proteger al usuario de frustraciones.
2. Si es viable, valida cómo encaja en la regla 50/30/20 y qué precauciones tomar con su colchón de emergencia.
3. Estructura tu respuesta exactamente en estas 4 secciones en Markdown limpio:

### 🚦 Veredicto del Test de Realismo
{verdict_badge}
(Párrafo explicativo con el dictamen de viabilidad).

### 🔍 Diagnóstico Cuantitativo del Esfuerzo
- Desglose exacto: Ahorro exigido de €{monthly_needed:,.2f}/mes frente a los €{net_savings:,.2f}/mes de capacidad real libre.
- Impacto en la tesorería diaria y en el colchón de seguridad.

### ⚙️ Propuesta de Calibración Realista
- Si el objetivo actual es forzado o inviable: Sugiere ampliar el plazo a ~{rec_months} meses ({rec_date}) con una cuota cómoda de ~€{target_monthly_sustainable:,.2f}/mes.
- Si el plazo es inamovible: Explica cuánto capital inicial transferir desde cuentas líquidas o qué meta intermedia fijar.

### 💡 3 Medidas Prácticas para Cumplirla con Éxito
1. Primera medida directa (recorte o automatización de transferencia).
2. Segunda medida (fijación de cuenta dedicada o remunerada para aislar los fondos).
3. Tercera medida (regla de contingencia si surge un gasto imprevisto).

REGLA CRÍTICA: Basa todo en los números reales suministrados. Redacta de forma limpia y directa.
"""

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

        return web.json_response({
            "success": True,
            "verdict_code": verdict_code,
            "verdict_badge": verdict_badge,
            "verdict_summary": verdict_summary,
            "monthly_needed": monthly_needed,
            "net_savings": net_savings,
            "avg_income": avg_income,
            "avg_expense": avg_expense,
            "months_left": months_left,
            "recommended_months": rec_months,
            "recommended_date": rec_date,
            "recommended_monthly": target_monthly_sustainable,
            "recommended_target": rec_target,
            "analysis": analysis_text
        })
    except Exception as e:
        logger.error(f"Error en test de viabilidad de meta: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)

async def handle_goal_ai_audit(request):
    """
    Auditoría en curso de una meta existente:
    analiza el ritmo de progreso, si va adelantada o retrasada según el tiempo transcurrido
    y da recomendaciones para reajustarla o acelerarla.
    """
    try:
        goal_id = int(request.match_info.get("id"))
        goal = get_goal_by_id(goal_id)
        if not goal:
            return web.json_response({"success": False, "error": "Meta no encontrada"}, status=404)

        today = date.today()
        target_amount = float(goal.get("target_amount") or 0.0)
        current_amount = float(goal.get("current_amount") or 0.0)
        created_at_str = str(goal.get("created_at") or today.strftime("%Y-%m-%d"))[:10]
        target_date_str = str(goal.get("target_date") or "")

        try:
            created_date = datetime.strptime(created_at_str, "%Y-%m-%d").date()
        except Exception:
            created_date = today

        if target_date_str:
            try:
                target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
            except Exception:
                target_date = today + timedelta(days=365)
        else:
            target_date = today + timedelta(days=365)

        total_days = max(1, (target_date - created_date).days)
        elapsed_days = max(0, (today - created_date).days)
        remaining_days = max(0, (target_date - today).days)

        time_pct = min(100.0, round((elapsed_days / total_days) * 100, 1))
        progress_pct = min(100.0, round((current_amount / max(1.0, target_amount)) * 100, 1))

        remaining_amount = max(0.0, target_amount - current_amount)
        months_left = max(0.5, round(remaining_days / 30.44, 1))
        monthly_needed = round(remaining_amount / max(0.5, months_left), 2)

        # Diagnóstico de ritmo (Pacing)
        diff_pct = progress_pct - time_pct
        if progress_pct >= 100:
            pace_badge = "🏆 OBJETIVO CUMPLIDO AL 100%"
            pace_desc = "¡Meta completada con éxito! Ya dispones de la totalidad del capital fijado."
        elif diff_pct >= 5.0:
            pace_badge = "🟢 ADELANTADO SOBRE EL RITMO PREVISTO"
            pace_desc = f"Vas un {diff_pct:.1f}% por encima del cronograma temporal teórico. ¡Excelente ritmo!"
        elif diff_pct >= -7.0:
            pace_badge = "🟡 AL DÍA / EN FECHA"
            pace_desc = "El progreso de ahorro acompaña de forma equilibrada el tiempo transcurrido."
        else:
            pace_badge = "🔴 RETRASADO RESPECTO AL PLAZO"
            pace_desc = f"Llevas un desvío de {abs(diff_pct):.1f}% respecto al tiempo transcurrido. Requiere aceleración o ajuste de fecha."

        avg_income, avg_expense, net_savings = calculate_user_cashflow_stats()
        summary = get_net_worth_summary()
        total_liquidity = float(summary.get("liquidity", 0.0))

        # Propuestas de calibración automática
        target_monthly_sustainable = round(max(30.0, net_savings * 0.50) if net_savings > 60 else 50.0, 2)
        rec_months = max(1, int(round(remaining_amount / target_monthly_sustainable))) if remaining_amount > 0 else int(months_left)
        rec_date = (today + timedelta(days=rec_months * 30)).strftime("%Y-%m-%d")
        rec_target = round(current_amount + (target_monthly_sustainable * max(1.0, months_left)), 2)

        financial_context = get_financial_context_for_ai()
        knowledge_context = knowledge_service.get_relevant_knowledge(f"auditoria meta {goal['title']} {goal.get('category', '')}")

        prompt = f"""
Actúa como Auditor Financiero Personal Forense. Realiza una AUDITORÍA EN CURSO del siguiente objetivo de ahorro:

METAS Y PROGRESO:
- Título: {goal['title']} ({goal.get('category', 'Ahorro')})
- Meta Objetivo: €{target_amount:,.2f}
- Ahorro Acumulado: €{current_amount:,.2f} ({progress_pct:.1f}%)
- Capital Restante: €{remaining_amount:,.2f}
- Cronograma: Inicio {created_at_str} -> Límite {target_date_str} (Tiempo consumido: {time_pct:.1f}%, quedan ~{months_left:.1f} meses)
- Ritmo de Cumplimiento: {pace_badge} ({pace_desc})
- Esfuerzo Requerido Actual: €{monthly_needed:,.2f} / mes para llegar a tiempo

ESTADO DE CUENTAS DEL USUARIO:
- Liquidez en cuentas: €{total_liquidity:,.2f}
- Capacidad de ahorro mensual neto medio: €{net_savings:,.2f} / mes (Ingresos: €{avg_income:,.2f} - Gastos: €{avg_expense:,.2f})

INSTRUCCIONES DE AUDITORÍA:
1. Evalúa el estado del objetivo con rigor y objetividad.
2. Estructura el informe en Markdown limpio con estas secciones:

### 🚦 Estado de Cumplimiento & Ritmo
{pace_badge}
(Diagnóstico forense del desvío temporal o sobrecumplimiento).

### 📊 Análisis de Sostenibilidad
- Ritmo mensual necesario (€{monthly_needed:,.2f}/mes) frente al ahorro neto real (€{net_savings:,.2f}/mes).
- Diagnóstico de viabilidad de alcanzar la meta en la fecha objetivo ({target_date_str}).

### ⚙️ Opciones de Calibración
(Indica si conviene mantener el rumbo, inyectar un extra puntual desde la liquidez o extender el plazo X meses si hay retraso).

### 💡 3 Acciones Inmediatas
(Tres medidas accionables para optimizar esta meta hoy).
"""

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

        return web.json_response({
            "success": True,
            "goal": goal,
            "pace_badge": pace_badge,
            "pace_desc": pace_desc,
            "progress_pct": progress_pct,
            "time_pct": time_pct,
            "monthly_needed": monthly_needed,
            "months_left": months_left,
            "net_savings": net_savings,
            "recommended_months": rec_months,
            "recommended_date": rec_date,
            "recommended_monthly": target_monthly_sustainable,
            "recommended_target": rec_target,
            "analysis": analysis_text
        })
    except Exception as e:
        logger.error(f"Error auditando meta con IA: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)



async def handle_get_portfolio_analytics(request):
    """Devuelve métricas cuantitativas de cartera estilo Ghostfolio (TWR, XIRR, Yield, HHI, Sharpe)."""
    try:
        analytics = portfolio_analytics_service.compute_portfolio_analytics()
        return web.json_response(analytics)
    except Exception as e:
        logger.error(f"Error calculando analytics de cartera: {e}")
        return web.json_response({"success": False, "error": str(e)}, status=500)


def register_routes(app):
    app.router.add_get("/api/investments", handle_get_investments)
    app.router.add_get("/api/investments/analytics", handle_get_portfolio_analytics)
    app.router.add_get("/api/investments/catalog", handle_get_investments_catalog)
    app.router.add_post("/api/investments", handle_create_investment)
    app.router.add_delete("/api/investments/{id}", handle_delete_investment)
    app.router.add_post("/api/investments/{id}/ai-analysis", handle_investment_ai_analysis)
    app.router.add_post("/api/investments/dca-buy", handle_investment_dca_buy)
    app.router.add_get("/api/goals", handle_get_goals)
    app.router.add_post("/api/goals", handle_create_goal)
    app.router.add_delete("/api/goals/{id}", handle_delete_goal)
    app.router.add_patch("/api/goals/{id}", handle_update_goal)
    app.router.add_put("/api/goals/{id}", handle_update_goal)
    app.router.add_post("/api/goals/{id}/contribute", handle_contribute_goal)
    app.router.add_post("/api/goals/ai-feasibility-test", handle_goal_ai_feasibility_test)
    app.router.add_post("/api/goals/{id}/ai-audit", handle_goal_ai_audit)
