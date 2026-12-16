import sqlite3
import os
import json
import hashlib
import secrets
import hmac
from datetime import datetime, date

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "contable.db")
BACKUP_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "backups")

def get_connection():
    conn = sqlite3.connect(DB_PATH, timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 20000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn

def init_db():
    conn = get_connection()
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    cursor = conn.cursor()

    # Cuentas bancarias y depósitos
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL, -- 'checking', 'savings', 'emergency', 'investment', 'crypto'
        balance REAL NOT NULL DEFAULT 0.0,
        currency TEXT NOT NULL DEFAULT 'EUR',
        interest_rate REAL DEFAULT 0.0, -- TAE para cuentas remuneradas
        goal_amount REAL DEFAULT 0.0,   -- Meta de ahorro
        is_active INTEGER DEFAULT 1,
        color TEXT DEFAULT '#4edea3',
        icon TEXT DEFAULT 'account_balance',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Transacciones (Ingresos, Gastos, Transferencias)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER,
        type TEXT NOT NULL, -- 'income', 'expense', 'transfer'
        amount REAL NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        date DATE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (account_id) REFERENCES accounts(id)
    );
    """)

    # Cartera de Inversiones (Acciones, Fondos, ETFs, Cripto)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS investments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        symbol TEXT NOT NULL,
        name TEXT NOT NULL,
        asset_type TEXT NOT NULL, -- 'etf', 'stock', 'crypto', 'bond', 'fund'
        quantity REAL NOT NULL,
        avg_buy_price REAL NOT NULL,
        current_price REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'EUR',
        allocation_target REAL DEFAULT 0.0, -- Porcentaje objetivo (ej. 40.0)
        notes TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Sesiones de Chat con IA
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        persona TEXT NOT NULL DEFAULT 'general', -- 'contable', 'inversiones', 'fiscal', 'general'
        icon TEXT DEFAULT 'smart_toy',
        project TEXT DEFAULT 'General',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Proyectos para agrupar chats
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        folder_path TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Mensajes de Chat
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL, -- 'user', 'assistant', 'system'
        content TEXT NOT NULL,
        tokens INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
    );
    """)

    # Ajustes de usuario y sistema
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    """)

    # Metas y Objetivos Financieros (Financial Goals)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        target_amount REAL NOT NULL,
        current_amount REAL NOT NULL DEFAULT 0.0,
        target_date DATE,
        category TEXT DEFAULT 'Ahorro',
        icon TEXT DEFAULT 'flag',
        color TEXT DEFAULT '#4edea3',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS cashflow_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        amount REAL NOT NULL,
        type TEXT NOT NULL, -- 'income' or 'expense'
        expected_date TEXT NOT NULL, -- 'YYYY-MM-DD'
        recurring TEXT DEFAULT 'none', -- 'none', 'monthly', 'annual'
        category TEXT DEFAULT 'General',
        account_id INTEGER,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS bank_connections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bank_name TEXT NOT NULL,
        country TEXT NOT NULL DEFAULT 'ES',
        session_id TEXT NOT NULL UNIQUE,
        valid_until TEXT,
        accounts_json TEXT DEFAULT '[]',
        account_map_json TEXT DEFAULT '{}',
        last_sync_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS categorization_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pattern TEXT NOT NULL,
        match_type TEXT NOT NULL DEFAULT 'contains', -- 'contains', 'starts_with', 'exact'
        tx_type TEXT NOT NULL DEFAULT 'any', -- 'any', 'expense', 'income'
        category TEXT NOT NULL,
        clean_description TEXT DEFAULT '',
        mark_recurrent INTEGER DEFAULT 0,
        priority INTEGER DEFAULT 10,
        is_active INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Columnas adicionales seguras
    try:
        cursor.execute("ALTER TABLE chat_sessions ADD COLUMN icon TEXT DEFAULT 'smart_toy';")
    except Exception:
        pass
    try:
        cursor.execute("ALTER TABLE chat_sessions ADD COLUMN project TEXT DEFAULT 'General';")
    except Exception:
        pass
    try:
        cursor.execute("ALTER TABLE transactions ADD COLUMN external_tx_id TEXT;")
    except Exception:
        pass
    try:
        cursor.execute("""
            CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_external_account
            ON transactions(account_id, external_tx_id)
            WHERE external_tx_id IS NOT NULL;
        """)
    except Exception:
        pass

    cursor.execute("SELECT COUNT(*) FROM chat_projects;")
    if cursor.fetchone()[0] == 0:
        cursor.execute("INSERT INTO chat_projects (id, name, folder_path) VALUES ('proj_general', 'General', '');")
        cursor.execute("INSERT INTO chat_projects (id, name, folder_path) VALUES ('proj_inversiones', 'Estrategia Inversión', '');")
        cursor.execute("INSERT INTO chat_projects (id, name, folder_path) VALUES ('proj_fiscal', 'Auditoría Fiscal', '');")
        cursor.execute("INSERT INTO chat_projects (id, name, folder_path) VALUES ('proj_reportes', 'Auditoría Mensual', '');")
        cursor.execute("INSERT INTO chat_projects (id, name, folder_path) VALUES ('proj_noticias', 'Noticias & Macro', '');")

    # Migración automática de ajustes heredados de Ollama hacia Strata (18501/v1)
    cursor.execute("""
        UPDATE settings SET value = 'http://127.0.0.1:18501/v1'
        WHERE key = 'ollama_url' AND (value LIKE '%11434%' OR value = '');
    """)
    cursor.execute("""
        UPDATE settings SET value = 'qwen4-35b-a3b-compact'
        WHERE key = 'ollama_model' AND (value IN ('aura-finance:8b', 'qwen3:8b', '') OR value IS NULL);
    """)
    cursor.execute("""
        INSERT OR IGNORE INTO settings (key, value) VALUES ('ai_api_key', 'strata');
    """)

    conn.commit()
    conn.close()

    # Si la base de datos está vacía, sembrar con datos iniciales coherentes solo en primer arranque
    seed_if_empty()

    # Ejecutar copia de seguridad diaria automática en arranque
    try:
        auto_backup_on_startup()
    except Exception:
        pass

def seed_if_empty(force=False):
    conn = get_connection()
    cursor = conn.cursor()

    # Si la bóveda ya fue inicializada o reseteada por el usuario, NUNCA auto-sembrar en arranques sucesivos
    cursor.execute("SELECT value FROM settings WHERE key = 'vault_initialized';")
    row = cursor.fetchone()
    if row and row[0] == '1' and not force:
        conn.close()
        return

    cursor.execute("SELECT COUNT(*) FROM accounts;")
    count_acc = cursor.fetchone()[0]
    if count_acc == 0 or force:
        # Cuentas iniciales (alineadas con los mockups de Aura Vault)
        accounts_data = [
            ("Cuenta Operativa Principal", "checking", 8700.0, "EUR", 0.0, 0.0, 1, "#4edea3", "account_balance"),
            ("Depósito Liquidez Remunerado", "savings", 11200.0, "EUR", 3.25, 15000.0, 1, "#d0bcff", "savings"),
            ("Bóveda Fondo de Contingencia", "emergency", 8500.0, "EUR", 2.5, 8500.0, 1, "#7bd0ff", "shield_with_heart")
        ]
        cursor.executemany("""
            INSERT INTO accounts (name, type, balance, currency, interest_rate, goal_amount, is_active, color, icon)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
        """, accounts_data)

        # Inversiones iniciales
        investments_data = [
            ("VWCE", "Vanguard FTSE All-World UCITS ETF", "etf", 450.0, 102.50, 126.80, "EUR", 45.0, "Core index global"),
            ("AAPL", "Apple Inc.", "stock", 110.0, 165.20, 224.50, "EUR", 20.0, "Tecnología de alta convicción"),
            ("BTC", "Bitcoin Sovereign Cold Storage", "crypto", 0.38, 48200.0, 89400.0, "EUR", 25.0, "Reserva de valor digital"),
            ("AGGH", "iShares Core Global Aggregate Bond", "bond", 280.0, 4.95, 4.88, "EUR", 10.0, "Renta fija amortiguadora")
        ]
        cursor.executemany("""
            INSERT INTO investments (symbol, name, asset_type, quantity, avg_buy_price, current_price, currency, allocation_target, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
        """, investments_data)

        # Transacciones iniciales del mes
        cursor.execute("SELECT id FROM accounts ORDER BY id ASC;")
        acc_ids = [r[0] for r in cursor.fetchall()]
        acc1 = acc_ids[0] if acc_ids else 1
        acc2 = acc_ids[1] if len(acc_ids) > 1 else acc1

        today = date.today().isoformat()
        transactions_data = [
            (acc1, 'income', 5200.0, 'Nómina', 'Ingreso nómina mensual neta', today),
            (acc1, 'expense', 1150.0, 'Vivienda', 'Alquiler / Hipoteca y suministros', today),
            (acc1, 'expense', 420.0, 'Alimentación', 'Supermercado y despensa mensual', today),
            (acc1, 'expense', 210.0, 'Transporte', 'Combustible y transporte público', today),
            (acc1, 'expense', 180.0, 'Ocio', 'Cenas, salidas y ocio', today),
            (acc2, 'income', 30.33, 'Intereses', 'Rendimiento mensual depósito 3.25%', today),
            (acc1, 'expense', 1200.0, 'Inversión', 'Aportación periódica a VWCE', today)
        ]
        cursor.executemany("""
            INSERT INTO transactions (account_id, type, amount, category, description, date)
            VALUES (?, ?, ?, ?, ?, ?);
        """, transactions_data)

        # Ajustes iniciales
        settings_data = [
            ("ollama_url", "http://127.0.0.1:18501/v1"),
            ("ollama_model", "qwen4-35b-a3b-compact"),
            ("ai_api_key", "strata"),
            ("user_name", "Alejandro"),
            ("currency", "EUR"),
            ("emergency_months", "6"),
            ("vault_initialized", "1")
        ]
        cursor.executemany("""
            INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?);
        """, settings_data)

        # Sesión inicial de chat
        cursor.execute("""
            INSERT INTO chat_sessions (id, title, persona)
            VALUES ('welcome_session', 'Diagnóstico Patrimonial Inicial', 'contable');
        """)
        cursor.execute("""
            INSERT INTO chat_messages (session_id, role, content)
            VALUES ('welcome_session', 'assistant', 
            '¡Hola, Alejandro! Bienvenido a tu Bóveda Financiera Soberana (Aura Vault).\n\nHe cargado tu estado patrimonial local: tienes **€28.400,00** en liquidez disponible repartida en 3 cuentas y **€114.450,40** invertidos en activos de renta variable, bonos y criptoactivos.\n\n¿En qué deseas que profundicemos hoy? Puedo ayudarte a auditar gastos, simular aportaciones periódicas, o analizar el rebalanceo de tu cartera.');
        """)

        conn.commit()
    else:
        cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('vault_initialized', '1');")
        conn.commit()

    conn.close()

# --- Funciones de Consulta y Cálculo Patrimonial ---

def get_net_worth_summary():
    conn = get_connection()
    cursor = conn.cursor()

    # Total liquidez en cuentas activas
    cursor.execute("SELECT COALESCE(SUM(balance), 0) FROM accounts WHERE is_active = 1;")
    liquidity = cursor.fetchone()[0]

    # Total invertido valor actual y de coste
    cursor.execute("""
        SELECT 
            COALESCE(SUM(quantity * current_price), 0) as current_val,
            COALESCE(SUM(quantity * avg_buy_price), 0) as cost_basis
        FROM investments;
    """)
    inv_row = cursor.fetchone()
    invested_value = inv_row['current_val']
    invested_cost = inv_row['cost_basis']
    unrealized_profit = invested_value - invested_cost
    profit_pct = (unrealized_profit / invested_cost * 100) if invested_cost > 0 else 0.0

    net_worth = liquidity + invested_value

    # Ingresos y gastos del mes actual (excluyendo transferencias internas)
    cursor.execute("""
        SELECT 
            COALESCE(SUM(CASE WHEN type = 'income' AND category != 'Transferencia' THEN amount ELSE 0 END), 0) as total_income,
            COALESCE(SUM(CASE WHEN type = 'expense' AND category != 'Transferencia' THEN amount ELSE 0 END), 0) as total_expense
        FROM transactions
        WHERE strftime('%Y-%m', date) = strftime('%Y-%m', 'now');
    """)
    month_row = cursor.fetchone()
    monthly_income = month_row['total_income']
    monthly_expense = month_row['total_expense']
    monthly_savings = monthly_income - monthly_expense
    savings_rate = (monthly_savings / monthly_income * 100) if monthly_income > 0 else 0.0

    # Variación porcentual del patrimonio neto frente al cierre del mes anterior
    prev_month_net_worth = (liquidity - monthly_savings) + invested_value
    if prev_month_net_worth > 0:
        net_worth_mom_pct = ((net_worth - prev_month_net_worth) / prev_month_net_worth) * 100
    else:
        net_worth_mom_pct = 0.0

    conn.close()

    return {
        "net_worth": round(net_worth, 2),
        "prev_month_net_worth": round(prev_month_net_worth, 2),
        "net_worth_mom_pct": round(net_worth_mom_pct, 1),
        "liquidity": round(liquidity, 2),
        "invested_value": round(invested_value, 2),
        "invested_cost": round(invested_cost, 2),
        "unrealized_profit": round(unrealized_profit, 2),
        "profit_pct": round(profit_pct, 2),
        "monthly_income": round(monthly_income, 2),
        "monthly_expense": round(monthly_expense, 2),
        "monthly_savings": round(monthly_savings, 2),
        "savings_rate": round(savings_rate, 1)
    }

def get_accounts():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM accounts ORDER BY is_active DESC, balance DESC;")
    accounts = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return accounts

def get_investments():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT *,
               (quantity * current_price) as current_val,
               (quantity * avg_buy_price) as cost_val,
               ((quantity * current_price) - (quantity * avg_buy_price)) as profit,
               CASE WHEN avg_buy_price > 0 THEN (((current_price - avg_buy_price) / avg_buy_price) * 100) ELSE 0 END as return_pct
        FROM investments
        ORDER BY current_val DESC;
    """)
    investments = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return investments

def get_transactions(limit=50):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT t.*, a.name as account_name
        FROM transactions t
        LEFT JOIN accounts a ON t.account_id = a.id
        ORDER BY t.date DESC, t.id DESC
        LIMIT ?;
    """, (limit,))
    transactions = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return transactions

def get_financial_context_for_ai(persona: str = "general"):
    """
    Genera un prompt estructurado con los datos reales de la base de datos
    segmentado por rol/persona para maximizar precisión y reducir tokens.
    """
    from datetime import date as _date
    today_iso = _date.today().isoformat()
    p = (persona or "general").lower()

    include_treasury_details = p in (
        "general", "contable", "quick_dashboard", "quick_cuentas", "quick_recurrentes", "quick_calendario"
    )
    include_investments = p in (
        "general", "inversiones", "fiscal", "trading", "quick_inversiones", "quick_dashboard"
    )

    summary = get_net_worth_summary()
    accounts = get_accounts()
    investments = get_investments() if include_investments else []
    goals = get_goals() if include_treasury_details or p == "fiscal" else []
    cat_expenses = get_expenses_by_category() if include_treasury_details else []
    recent_txs = get_transactions(limit=8) if include_treasury_details else []
    cashflow_events = get_cashflow_events() if include_treasury_details else []

    ctx = [
        f"### CONTEXTO FINANCIERO PRIVADO DEL USUARIO (BASE DE DATOS LOCAL — Fecha actual: {today_iso}):",
        f"- Patrimonio Neto Total: €{summary['net_worth']:,.2f}",
        f"- Liquidez Disponible en Cuentas: €{summary['liquidity']:,.2f}",
        f"- Capital Invertido: €{summary['invested_value']:,.2f} (Coste inicial: €{summary['invested_cost']:,.2f}, Beneficio no realizado: +€{summary['unrealized_profit']:,.2f} / +{summary['profit_pct']}%)",
        f"- Ingresos del mes: €{summary['monthly_income']:,.2f}",
        f"- Gastos del mes: €{summary['monthly_expense']:,.2f}",
        f"- Capacidad de Ahorro este mes: €{summary['monthly_savings']:,.2f} (Tasa de ahorro: {summary['savings_rate']}%)",
    ]

    if accounts and (include_treasury_details or p == "trading"):
        ctx.append("\n#### Cuentas Bancarias y Depósitos:")
        for acc in accounts:
            tae_str = f" (TAE: {acc['interest_rate']}%)" if acc.get('interest_rate') else ""
            meta_str = f" [Meta: €{acc['goal_amount']:,.2f}]" if acc.get('goal_amount') else ""
            ctx.append(f"  * {acc['name']} ({acc['type']}): €{acc['balance']:,.2f}{tae_str}{meta_str}")

    if include_investments:
        ctx.append("\n#### Cartera de Inversiones Actual:")
        if investments:
            for inv in investments:
                ctx.append(f"  * {inv['symbol']} ({inv['name']}): {inv['quantity']} uds @ €{inv['current_price']:,.2f} = €{inv['current_val']:,.2f} (Retorno: {inv['return_pct']:+.1f}%)")
        else:
            ctx.append("  * Sin posiciones activas actualmente.")

    if goals:
        ctx.append("\n#### Objetivos de Ahorro Activos:")
        for g in goals:
            ctx.append(f"  * {g['title']}: {g['current_amount']:,.2f} € / {g['target_amount']:,.2f} € (Meta: {g.get('target_date', 'Sin fecha')})")

    if cat_expenses:
        ctx.append("\n#### Principales Categorías de Gasto Recientes:")
        for c in cat_expenses[:5]:
            ctx.append(f"  * {c['category']}: €{c['total']:,.2f}")

    if recent_txs:
        ctx.append("\n#### Últimos Movimientos Registrados (Máx. 8):")
        for tx in recent_txs:
            sign = "+" if tx.get("type") == "income" else "-"
            acc_label = f" [{tx['account_name']}]" if tx.get("account_name") else ""
            ctx.append(
                f"  * {tx.get('date', '')}{acc_label} {tx.get('category', 'General')}: "
                f"{sign}€{float(tx.get('amount', 0)):,.2f} — {tx.get('description', '')}"
            )

    if cashflow_events:
        ctx.append("\n#### Compromisos / Eventos Programados de Tesorería:")
        for ev in cashflow_events[:8]:
            sign = "+" if ev.get("type") == "income" else "-"
            rec = f" ({ev['recurring']})" if ev.get("recurring") else ""
            ctx.append(
                f"  * {ev.get('expected_date', '')}: {ev.get('title', '')} "
                f"{sign}€{float(ev.get('amount', 0)):,.2f}{rec}"
            )

    ctx.append("\nREGLA DE VERACIDAD ESTRICTA (ANTI-ALUCINACIÓN):")
    ctx.append("Utiliza ÚNICAMENTE estas cifras reales para fundamentar tus análisis, consejos y cálculos. NUNCA inventes números, cuentas o transacciones fuera de este registro.")
    return "\n".join(ctx)

# --- Funciones de Gestión y Bóveda (Ajustes y Transferencias) ---

def clear_all_data():
    """Vacía todos los datos de simulación para empezar desde cero y protege contra re-siembra en reinicio."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM transactions;")
    cursor.execute("DELETE FROM investments;")
    cursor.execute("DELETE FROM accounts;")
    cursor.execute("DELETE FROM goals;")
    cursor.execute("DELETE FROM chat_messages;")
    cursor.execute("DELETE FROM chat_sessions;")
    try:
        cursor.execute("DELETE FROM sqlite_sequence WHERE name IN ('accounts', 'transactions', 'investments', 'goals');")
    except Exception:
        pass
    # Persistir que la bóveda ya fue inicializada y limpiada deliberadamente por el usuario
    cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('vault_initialized', '1');")
    cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('demo_mode', '0');")
    conn.commit()
    conn.close()

def seed_demo_data():
    """Restaura los datos de prueba y simulación SOLO cuando el usuario pulsa explícitamente el botón en Ajustes."""
    clear_all_data()
    seed_if_empty(force=True)

def create_transfer(from_acc_id: int, to_acc_id: int, amount: float, description: str = "", date_val: str = None):
    """Ejecuta una transferencia limpia entre dos cuentas de la bóveda."""
    if not date_val:
        date_val = datetime.now().strftime("%Y-%m-%d")
    
    conn = get_connection()
    cursor = conn.cursor()
    
    # 1. Descontar de cuenta origen
    cursor.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?;", (amount, from_acc_id))
    # 2. Abonar a cuenta destino
    cursor.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?;", (amount, to_acc_id))
    
    # Obtener nombres de las cuentas
    cursor.execute("SELECT name FROM accounts WHERE id = ?;", (from_acc_id,))
    from_name = cursor.fetchone()[0]
    cursor.execute("SELECT name FROM accounts WHERE id = ?;", (to_acc_id,))
    to_name = cursor.fetchone()[0]
    
    desc_out = f"Transferencia enviada a {to_name}: {description}".strip(": ")
    desc_in = f"Transferencia recibida de {from_name}: {description}".strip(": ")
    
    # 3. Registrar los dos movimientos contables vinculados
    cursor.execute("""
        INSERT INTO transactions (account_id, type, amount, category, description, date)
        VALUES (?, 'expense', ?, 'Transferencia', ?, ?);
    """, (from_acc_id, amount, desc_out, date_val))
    
    cursor.execute("""
        INSERT INTO transactions (account_id, type, amount, category, description, date)
        VALUES (?, 'income', ?, 'Transferencia', ?, ?);
    """, (to_acc_id, amount, desc_in, date_val))
    
    conn.commit()
    conn.close()
    return True

def get_expenses_by_category():
    """Devuelve el desglose de gastos agrupados por categoría.
    Intenta obtener el mes actual; si no hay gastos registrados en el mes en curso,
    obtiene automáticamente el mes más reciente con datos o el acumulado general."""
    conn = get_connection()
    cursor = conn.cursor()
    # 1. Comprobar si hay gastos en el mes actual
    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE type = 'expense' AND category != 'Transferencia'
          AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now')
        GROUP BY category
        ORDER BY total DESC;
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    if rows:
        conn.close()
        return rows

    # 2. Si el mes actual no tiene registros, buscar el mes más reciente con gastos
    cursor.execute("""
        SELECT strftime('%Y-%m', date) as m
        FROM transactions
        WHERE type = 'expense' AND category != 'Transferencia'
        ORDER BY date DESC LIMIT 1;
    """)
    latest = cursor.fetchone()
    if latest and latest["m"]:
        cursor.execute("""
            SELECT category, SUM(amount) as total
            FROM transactions
            WHERE type = 'expense' AND category != 'Transferencia'
              AND strftime('%Y-%m', date) = ?
            GROUP BY category
            ORDER BY total DESC;
        """, (latest["m"],))
        rows = [dict(r) for r in cursor.fetchall()]
        conn.close()
        return rows

    # 3. Fallback: todos los gastos agrupados
    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE type = 'expense' AND category != 'Transferencia'
        GROUP BY category
        ORDER BY total DESC;
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

def get_income_by_category():
    """Devuelve el desglose de ingresos agrupados por categoría.
    Intenta obtener el mes actual; si no hay registros, obtiene el mes más reciente o el histórico."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE type = 'income' AND category != 'Transferencia'
          AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now')
        GROUP BY category
        ORDER BY total DESC;
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    if rows:
        conn.close()
        return rows

    cursor.execute("""
        SELECT strftime('%Y-%m', date) as m
        FROM transactions
        WHERE type = 'income' AND category != 'Transferencia'
        ORDER BY date DESC LIMIT 1;
    """)
    latest = cursor.fetchone()
    if latest and latest["m"]:
        cursor.execute("""
            SELECT category, SUM(amount) as total
            FROM transactions
            WHERE type = 'income' AND category != 'Transferencia'
              AND strftime('%Y-%m', date) = ?
            GROUP BY category
            ORDER BY total DESC;
        """, (latest["m"],))
        rows = [dict(r) for r in cursor.fetchall()]
        conn.close()
        return rows

    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE type = 'income' AND category != 'Transferencia'
        GROUP BY category
        ORDER BY total DESC;
    """)
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows

# --- Funciones de Objetivos Financieros (Goals) ---

def get_goals():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM goals ORDER BY (current_amount / target_amount) DESC, id DESC;")
    goals = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return goals

def create_goal(title: str, target_amount: float, current_amount: float = 0.0, target_date: str = None, category: str = "Ahorro", icon: str = "flag", color: str = "#4edea3"):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO goals (title, target_amount, current_amount, target_date, category, icon, color)
        VALUES (?, ?, ?, ?, ?, ?, ?);
    """, (title, target_amount, current_amount, target_date, category, icon, color))
    conn.commit()
    new_id = cursor.lastrowid
    conn.close()
    return new_id

def delete_goal(goal_id: int, cascade: bool = True):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, title, target_amount FROM goals WHERE id = ?;", (goal_id,))
    goal = cursor.fetchone()
    deleted_accounts = 0
    deleted_txs = 0
    if goal:
        goal_title = goal["title"]
        target_amount = float(goal["target_amount"] or 0)

        if cascade:
            # 1. Localizar cuentas exclusivas de ahorro vinculadas a este objetivo y eliminarlas en cascada
            cursor.execute("SELECT id, name FROM accounts WHERE type = 'savings' AND LOWER(TRIM(name)) = LOWER(TRIM(?));", (goal_title,))
            savings_accs = cursor.fetchall()
            for sa in savings_accs:
                cursor.execute("DELETE FROM transactions WHERE account_id = ?;", (sa["id"],))
                deleted_txs += cursor.rowcount
                cursor.execute("DELETE FROM accounts WHERE id = ?;", (sa["id"],))
                deleted_accounts += 1

            # 2. Resetear goal_amount a 0.0 en cualquier cuenta vinculada por meta o nombre
            cursor.execute("""
                UPDATE accounts 
                SET goal_amount = 0.0 
                WHERE (goal_amount = ? AND goal_amount > 0) OR LOWER(TRIM(name)) = LOWER(TRIM(?));
            """, (target_amount, goal_title))

    cursor.execute("DELETE FROM goals WHERE id = ?;", (goal_id,))
    conn.commit()
    conn.close()
    return {"success": True, "deleted_accounts": deleted_accounts, "deleted_transactions": deleted_txs}

def contribute_goal(goal_id: int, amount: float):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE goals SET current_amount = current_amount + ? WHERE id = ?;", (amount, goal_id))
    conn.commit()
    conn.close()
    return True

def get_goal_by_id(goal_id: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM goals WHERE id = ?;", (goal_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def update_goal(goal_id: int, title: str, target_amount: float, current_amount: float, target_date: str = None, category: str = "Ahorro", icon: str = "flag", color: str = "#4edea3"):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE goals
        SET title = ?, target_amount = ?, current_amount = ?, target_date = ?, category = ?, icon = ?, color = ?
        WHERE id = ?;
    """, (title, target_amount, current_amount, target_date, category, icon, color, goal_id))
    conn.commit()
    conn.close()
    return True

def get_historical_timeline(view: str = "daily", account_id: int = None, is_goal: bool = None):
    """
    Genera datos para la gráfica de evolución temporal basados 100% en transacciones REALES y saldos reales.
    - Si es una meta / objetivo (is_goal = True):
        * daily: mes completo (1 al último día del mes) para visualizar el avance mensual hacia la meta.
        * monthly: 12 meses completos (Ene a Dic) para visualizar la proyección anual del objetivo.
        * annual: horizonte completo hasta el año de vencimiento de la meta con proyección futura.
    - Si es cuenta normal o el Dashboard general (is_goal = False):
        * daily: días transcurridos hasta la fecha actual (sin días futuros vacíos).
        * monthly: meses transcurridos hasta el mes actual (sin meses futuros vacíos).
        * annual: años históricos reales hasta el año actual (sin años futuros vacíos).
    """
    conn = get_connection()
    cursor = conn.cursor()

    # Determinar si la cuenta corresponde a un objetivo de ahorro si no viene explicitado
    if is_goal is None:
        if account_id:
            cursor.execute("SELECT name, type, goal_amount FROM accounts WHERE id = ?;", (account_id,))
            acc_check = cursor.fetchone()
            if acc_check:
                cursor.execute("SELECT id FROM goals WHERE LOWER(TRIM(title)) = LOWER(TRIM(?));", (acc_check["name"],))
                if cursor.fetchone():
                    is_goal = True
                elif acc_check["type"] == "savings" and float(acc_check["goal_amount"] or 0) > 0:
                    is_goal = True
                else:
                    is_goal = False
            else:
                is_goal = False
        else:
            is_goal = False

    # 1. Determinar el valor patrimonial actual de referencia
    if account_id:
        cursor.execute("SELECT balance, name FROM accounts WHERE id = ?;", (account_id,))
        acc = cursor.fetchone()
        current_nw = float(acc["balance"]) if acc else 0.0
    else:
        summary = get_net_worth_summary()
        current_nw = float(summary["net_worth"])

    now = datetime.now()
    current_year = now.year
    current_month = now.month
    current_day = now.day

    # 2. Obtener todas las transacciones relevantes reales
    if account_id:
        cursor.execute("""
            SELECT date, type, amount 
            FROM transactions 
            WHERE account_id = ?
            ORDER BY date ASC
        """, (account_id,))
    else:
        cursor.execute("""
            SELECT date, type, amount 
            FROM transactions 
            ORDER BY date ASC
        """)
    all_txs = [dict(r) for r in cursor.fetchall()]

    month_names = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]

    if view == "daily":
        target_month_str = f"{current_year:04d}-{current_month:02d}"

        if is_goal:
            # Para objetivos: mes completo (1 al 28/30/31)
            import calendar
            total_days = calendar.monthrange(current_year, current_month)[1]
            labels = [f"{d:02d}" for d in range(1, total_days + 1)]
            days_range = range(1, total_days + 1)
        else:
            # Para dashboard y cuentas normales: estrictamente hasta hoy (mínimo 14 días para estética de curva)
            max_d = max(current_day, 14)
            labels = [f"{d:02d}" for d in range(1, max_d + 1)]
            days_range = range(1, max_d + 1)

        daily_inc = {d: 0.0 for d in days_range}
        daily_exp = {d: 0.0 for d in days_range}

        for t in all_txs:
            t_date = t['date']
            if t_date and t_date.startswith(target_month_str):
                try:
                    d_num = int(t_date.split('-')[2])
                    if d_num in daily_inc:
                        if t['type'] == 'income':
                            daily_inc[d_num] += float(t['amount'])
                        elif t['type'] == 'expense':
                            daily_exp[d_num] += float(t['amount'])
                except (ValueError, IndexError):
                    pass

        if is_goal:
            inc_curve = [round(daily_inc[d], 2) if d <= current_day else None for d in days_range]
            exp_curve = [round(daily_exp[d], 2) if d <= current_day else None for d in days_range]
            nw_curve = []
            for d in days_range:
                if d > current_day:
                    nw_curve.append(None)
                else:
                    net_after = sum((daily_inc[sub_d] - daily_exp[sub_d]) for sub_d in range(d + 1, current_day + 1))
                    day_nw = round(current_nw - net_after, 2)
                    nw_curve.append(day_nw)
        else:
            inc_curve = [round(daily_inc[d], 2) for d in days_range]
            exp_curve = [round(daily_exp[d], 2) for d in days_range]
            nw_curve = []
            for d in days_range:
                if d > current_day:
                    nw_curve.append(round(current_nw, 2))
                else:
                    net_after = sum((daily_inc[sub_d] - daily_exp[sub_d]) for sub_d in range(d + 1, current_day + 1))
                    day_nw = round(current_nw - net_after, 2)
                    nw_curve.append(day_nw)

        conn.close()
        return {
            "labels": labels,
            "net_worth": nw_curve,
            "income": inc_curve,
            "expense": exp_curve
        }

    elif view == "monthly":
        if is_goal:
            # Para objetivos: año completo (12 meses)
            labels = month_names
            months_range = range(1, 13)
        else:
            # Para dashboard y cuentas normales: meses transcurridos hasta el actual
            labels = month_names[:current_month]
            months_range = range(1, current_month + 1)

        monthly_inc = {m: 0.0 for m in months_range}
        monthly_exp = {m: 0.0 for m in months_range}

        for t in all_txs:
            t_date = t['date']
            if t_date and t_date.startswith(f"{current_year:04d}-"):
                try:
                    m_num = int(t_date.split('-')[1])
                    if m_num in monthly_inc:
                        if t['type'] == 'income':
                            monthly_inc[m_num] += float(t['amount'])
                        elif t['type'] == 'expense':
                            monthly_exp[m_num] += float(t['amount'])
                except (ValueError, IndexError):
                    pass

        if is_goal:
            inc_curve = [round(monthly_inc[m], 2) if m <= current_month else None for m in months_range]
            exp_curve = [round(monthly_exp[m], 2) if m <= current_month else None for m in months_range]
            nw_curve = []
            for m in months_range:
                if m > current_month:
                    nw_curve.append(None)
                else:
                    net_after = sum((monthly_inc[sub_m] - monthly_exp[sub_m]) for sub_m in range(m + 1, current_month + 1))
                    m_nw = round(current_nw - net_after, 2)
                    nw_curve.append(m_nw)
        else:
            inc_curve = [round(monthly_inc[m], 2) for m in months_range]
            exp_curve = [round(monthly_exp[m], 2) for m in months_range]
            nw_curve = []
            for m in months_range:
                net_after = sum((monthly_inc[sub_m] - monthly_exp[sub_m]) for sub_m in range(m + 1, current_month + 1))
                m_nw = round(current_nw - net_after, 2)
                nw_curve.append(m_nw)

        conn.close()
        return {
            "labels": labels,
            "net_worth": nw_curve,
            "income": inc_curve,
            "expense": exp_curve
        }

    else:
        # Visión Anual
        years_set = set()
        for t in all_txs:
            if t['date']:
                try:
                    y = int(t['date'].split('-')[0])
                    if y <= current_year:
                        years_set.add(y)
                except ValueError:
                    pass

        min_year = min(years_set) if years_set else (current_year - 2)
        if min_year > current_year - 2:
            min_year = current_year - 2

        if is_goal:
            # Para objetivos: horizonte futuro según fecha meta
            target_year = current_year + 3
            try:
                if account_id:
                    cursor.execute("SELECT name FROM accounts WHERE id = ?;", (account_id,))
                    acc_row = cursor.fetchone()
                    if acc_row:
                        cursor.execute("SELECT target_date FROM goals WHERE LOWER(TRIM(title)) = LOWER(TRIM(?));", (acc_row["name"],))
                        g_row = cursor.fetchone()
                        if g_row and g_row["target_date"]:
                            ty = int(g_row["target_date"].split("-")[0])
                            target_year = max(target_year, ty)
                else:
                    cursor.execute("SELECT target_date FROM goals WHERE target_date IS NOT NULL;")
                    for r in cursor.fetchall():
                        if r["target_date"]:
                            try:
                                ty = int(r["target_date"].split("-")[0])
                                target_year = max(target_year, ty)
                            except Exception:
                                pass
            except Exception:
                pass
            sorted_years = list(range(min_year, target_year + 1))
        else:
            # Para dashboard y cuentas normales: SOLO años históricos hasta el año actual
            if not years_set:
                years_set = {current_year - 2, current_year - 1, current_year}
            else:
                years_set.add(current_year)
                if len(years_set) < 3:
                    years_set.add(current_year - 1)
                    years_set.add(current_year - 2)
            sorted_years = sorted([y for y in years_set if y <= current_year])

        labels = [str(y) for y in sorted_years]

        yearly_inc = {y: 0.0 for y in sorted_years}
        yearly_exp = {y: 0.0 for y in sorted_years}

        for t in all_txs:
            if t['date']:
                try:
                    y_val = int(t['date'].split('-')[0])
                    if y_val in yearly_inc:
                        if t['type'] == 'income':
                            yearly_inc[y_val] += float(t['amount'])
                        elif t['type'] == 'expense':
                            yearly_exp[y_val] += float(t['amount'])
                except ValueError:
                    pass

        if is_goal:
            inc_curve = [round(yearly_inc[y], 2) if y <= current_year else None for y in sorted_years]
            exp_curve = [round(yearly_exp[y], 2) if y <= current_year else None for y in sorted_years]
            nw_curve = []
            for y in sorted_years:
                if y > current_year:
                    nw_curve.append(None)
                else:
                    net_after = sum((yearly_inc[sub_y] - yearly_exp[sub_y]) for sub_y in sorted_years if current_year >= sub_y > y)
                    y_nw = round(current_nw - net_after, 2)
                    nw_curve.append(y_nw)
        else:
            inc_curve = [round(yearly_inc[y], 2) for y in sorted_years]
            exp_curve = [round(yearly_exp[y], 2) for y in sorted_years]
            nw_curve = []
            for y in sorted_years:
                net_after = sum((yearly_inc[sub_y] - yearly_exp[sub_y]) for sub_y in sorted_years if sub_y > y)
                y_nw = round(current_nw - net_after, 2)
                nw_curve.append(y_nw)

        conn.close()
        return {
            "labels": labels,
            "net_worth": nw_curve,
            "income": inc_curve,
            "expense": exp_curve
        }

def get_account_detail_stats(account_id: int):
    """
    Calcula estadísticas detalladas de una cuenta:
    - Saldo actual
    - Ingresos del mes y mes anterior con variación porcentual
    - Gastos del mes y mes anterior con variación porcentual
    - Desglose de gastos por categoría para esta cuenta
    - Últimos movimientos
    """
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM accounts WHERE id = ?;", (account_id,))
    acc_row = cursor.fetchone()
    if not acc_row:
        conn.close()
        return None
    acc = dict(acc_row)

    # Ingresos y gastos del mes actual (excluyendo transferencias para evitar doble contabilidad)
    cursor.execute("""
        SELECT 
            COALESCE(SUM(CASE WHEN type = 'income' AND category != 'Transferencia' THEN amount ELSE 0 END), 0) as income,
            COALESCE(SUM(CASE WHEN type = 'expense' AND category != 'Transferencia' THEN amount ELSE 0 END), 0) as expense
        FROM transactions
        WHERE account_id = ? AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now');
    """, (account_id,))
    current_m = cursor.fetchone()
    current_income = current_m["income"]
    current_expense = current_m["expense"]

    # Mes anterior
    cursor.execute("""
        SELECT 
            COALESCE(SUM(CASE WHEN type = 'income' AND category != 'Transferencia' THEN amount ELSE 0 END), 0) as income,
            COALESCE(SUM(CASE WHEN type = 'expense' AND category != 'Transferencia' THEN amount ELSE 0 END), 0) as expense
        FROM transactions
        WHERE account_id = ? AND strftime('%Y-%m', date) = strftime('%Y-%m', date('now', '-1 month'));
    """, (account_id,))
    prev_m = cursor.fetchone()
    prev_income = float(prev_m["income"]) if prev_m else 0.0
    prev_expense = float(prev_m["expense"]) if prev_m else 0.0

    inc_pct = round(((current_income - prev_income) / prev_income) * 100, 1) if prev_income > 0 else 0.0
    exp_pct = round(((current_expense - prev_expense) / prev_expense) * 100, 1) if prev_expense > 0 else 0.0

    # Desglose de Gastos por categoría de esta cuenta (Total Histórico y Mes Actual)
    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE account_id = ? AND type = 'expense' AND category != 'Transferencia'
        GROUP BY category
        ORDER BY total DESC;
    """, (account_id,))
    expense_categories_total = [dict(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE account_id = ? AND type = 'expense' AND category != 'Transferencia'
          AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now')
        GROUP BY category
        ORDER BY total DESC;
    """, (account_id,))
    expense_categories_month = [dict(r) for r in cursor.fetchall()]

    # Desglose de Ingresos por categoría de esta cuenta (Total Histórico y Mes Actual)
    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE account_id = ? AND type = 'income' AND category != 'Transferencia'
        GROUP BY category
        ORDER BY total DESC;
    """, (account_id,))
    income_categories_total = [dict(r) for r in cursor.fetchall()]

    cursor.execute("""
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE account_id = ? AND type = 'income' AND category != 'Transferencia'
          AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now')
        GROUP BY category
        ORDER BY total DESC;
    """, (account_id,))
    income_categories_month = [dict(r) for r in cursor.fetchall()]

    # Últimos movimientos
    cursor.execute("""
        SELECT * FROM transactions
        WHERE account_id = ?
        ORDER BY date DESC, id DESC LIMIT 100;
    """, (account_id,))
    txs = [dict(r) for r in cursor.fetchall()]

    conn.close()

    return {
        "account": acc,
        "current_income": current_income,
        "current_expense": current_expense,
        "prev_income": prev_income,
        "prev_expense": prev_expense,
        "income_change_pct": inc_pct,
        "expense_change_pct": exp_pct,
        "monthly_savings": current_income - current_expense,
        "categories": expense_categories_total,
        "expense_categories_total": expense_categories_total,
        "expense_categories_month": expense_categories_month,
        "income_categories_total": income_categories_total,
        "income_categories_month": income_categories_month,
        "transactions": txs
    }

def delete_chat_session(session_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM chat_messages WHERE session_id = ?;", (session_id,))
    cursor.execute("DELETE FROM chat_sessions WHERE id = ?;", (session_id,))
    conn.commit()
    conn.close()
    return True

def update_chat_session(session_id: str, title: str = None, persona: str = None, icon: str = None, project: str = None):
    conn = get_connection()
    cursor = conn.cursor()
    fields = []
    params = []
    if title is not None:
        fields.append("title = ?")
        params.append(title)
    if persona is not None:
        fields.append("persona = ?")
        params.append(persona)
    if icon is not None:
        fields.append("icon = ?")
        params.append(icon)
    if project is not None:
        fields.append("project = ?")
        params.append(project)
    if fields:
        params.append(session_id)
        cursor.execute(f"UPDATE chat_sessions SET {', '.join(fields)}, updated_at = CURRENT_TIMESTAMP WHERE id = ?;", params)
        conn.commit()
    conn.close()
    return True

def get_chat_projects():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM chat_projects ORDER BY created_at ASC;")
    projects = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return projects

def create_chat_project(project_id: str, name: str, folder_path: str = ""):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO chat_projects (id, name, folder_path)
        VALUES (?, ?, ?);
    """, (project_id, name, folder_path))
    conn.commit()
    conn.close()
    return True

def update_chat_project(project_id: str, new_name: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM chat_projects WHERE id = ?;", (project_id,))
    row = cursor.fetchone()
    if row:
        old_name = row["name"]
        cursor.execute("UPDATE chat_projects SET name = ? WHERE id = ?;", (new_name, project_id))
        cursor.execute("UPDATE chat_sessions SET project = ? WHERE project = ?;", (new_name, old_name))
        conn.commit()
    conn.close()
    return True

def delete_chat_project(project_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM chat_projects WHERE id = ?;", (project_id,))
    row = cursor.fetchone()
    if row:
        proj_name = row["name"]
        # Mover las sesiones huérfanas a Chats Individuales (sin proyecto)
        cursor.execute("UPDATE chat_sessions SET project = '' WHERE project = ?;", (proj_name,))
        cursor.execute("DELETE FROM chat_projects WHERE id = ?;", (project_id,))
        conn.commit()
    conn.close()
    return True

def get_all_settings():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT key, value FROM settings WHERE key != 'vault_password_hash';")
    settings = {r["key"]: r["value"] for r in cursor.fetchall()}
    conn.close()
    return settings

def set_setting(key: str, value: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?);", (key, str(value)))
    conn.commit()
    conn.close()

def _hash_vault_password(password: str, salt: str = None) -> str:
    s = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", str(password).encode("utf-8"), s.encode("utf-8"), 100_000)
    return f"{s}:{dk.hex()}"

def ensure_default_vault_password():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT value FROM settings WHERE key = 'vault_password_hash';")
    row = cursor.fetchone()
    if not row:
        default_hash = _hash_vault_password("1409")
        cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('vault_password_hash', ?);", (default_hash,))
        conn.commit()
    conn.close()

def verify_vault_password(password: str) -> bool:
    ensure_default_vault_password()
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT value FROM settings WHERE key = 'vault_password_hash';")
    row = cursor.fetchone()
    conn.close()
    if not row or ":" not in str(row["value"]):
        return False
    salt, stored_hex = str(row["value"]).split(":", 1)
    candidate = _hash_vault_password(password, salt=salt).split(":", 1)[1]
    return hmac.compare_digest(stored_hex, candidate)

def set_vault_password(new_password: str):
    new_hash = _hash_vault_password(new_password)
    set_setting("vault_password_hash", new_hash)

def export_database_json():
    """Exporta toda la base de datos a un diccionario JSON para copias de seguridad."""
    conn = get_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM accounts;")
    accounts = [dict(r) for r in cursor.fetchall()]
    
    cursor.execute("SELECT * FROM investments;")
    investments = [dict(r) for r in cursor.fetchall()]
    
    cursor.execute("SELECT * FROM transactions;")
    transactions = [dict(r) for r in cursor.fetchall()]
    
    cursor.execute("SELECT * FROM goals;")
    goals = [dict(r) for r in cursor.fetchall()]
    
    cursor.execute("SELECT * FROM settings;")
    settings = [dict(r) for r in cursor.fetchall()]
    
    conn.close()
    return {
        "version": "1.0",
        "exported_at": datetime.now().isoformat(),
        "accounts": accounts,
        "investments": investments,
        "transactions": transactions,
        "goals": goals,
        "settings": settings
    }

def import_database_json(data: dict):
    """Restaura una copia de seguridad JSON."""
    clear_all_data()
    conn = get_connection()
    cursor = conn.cursor()
    
    for a in data.get("accounts", []):
        cursor.execute("""
            INSERT INTO accounts (id, name, type, balance, currency, interest_rate, goal_amount, is_active, color, icon)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        """, (a.get('id'), a.get('name'), a.get('type'), a.get('balance', 0), a.get('currency', 'EUR'), a.get('interest_rate', 0), a.get('goal_amount', 0), a.get('is_active', 1), a.get('color', '#4edea3'), a.get('icon', 'account_balance')))
        
    for inv in data.get("investments", []):
        cursor.execute("""
            INSERT INTO investments (id, symbol, name, asset_type, quantity, avg_buy_price, current_price, currency, allocation_target, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        """, (inv.get('id'), inv.get('symbol'), inv.get('name'), inv.get('asset_type'), inv.get('quantity'), inv.get('avg_buy_price'), inv.get('current_price'), inv.get('currency', 'EUR'), inv.get('allocation_target', 0), inv.get('notes', '')))
        
    for t in data.get("transactions", []):
        cursor.execute("""
            INSERT INTO transactions (id, account_id, type, amount, category, description, date)
            VALUES (?, ?, ?, ?, ?, ?, ?);
        """, (t.get('id'), t.get('account_id'), t.get('type'), t.get('amount'), t.get('category'), t.get('description'), t.get('date')))

    for g in data.get("goals", []):
        cursor.execute("""
            INSERT INTO goals (id, title, target_amount, current_amount, target_date, category, icon, color)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?);
        """, (g.get('id'), g.get('title'), g.get('target_amount'), g.get('current_amount', 0), g.get('target_date'), g.get('category', 'Ahorro'), g.get('icon', 'flag'), g.get('color', '#4edea3')))
        
    for s in data.get("settings", []):
        cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?);", (s.get('key'), s.get('value')))
        
    conn.commit()
    conn.close()
    return True

# =========================================================================
# --- SISTEMA DE COPIAS DE SEGURIDAD LOCALES (ROTATIVAS & ON-DEMAND) ---
# =========================================================================

def create_backup(manual: bool = False, note: str = "") -> dict:
    """
    Crea una copia de seguridad física segura utilizando la API nativa de backup de SQLite.
    Guarda en database/backups/ con rotación automática para evitar uso desmedido de disco.
    """
    os.makedirs(BACKUP_DIR, exist_ok=True)
    today_str = datetime.now().strftime("%Y-%m-%d")
    timestamp_str = datetime.now().strftime("%Y%m%d_%H%M%S")

    if manual:
        filename = f"contable_manual_{timestamp_str}.db"
    else:
        filename = f"contable_daily_{today_str}.db"

    dest_path = os.path.join(BACKUP_DIR, filename)

    # Si es backup automático diario y ya existe para hoy, no duplicamos
    if not manual and os.path.exists(dest_path):
        return {
            "success": True,
            "filename": filename,
            "path": dest_path,
            "created": False,
            "message": "Copia diaria de hoy ya existe."
        }

    try:
        src_conn = sqlite3.connect(DB_PATH, timeout=10.0)
        dst_conn = sqlite3.connect(dest_path)
        src_conn.backup(dst_conn)
        dst_conn.close()
        src_conn.close()

        # Ejecutar política de retención rotativa
        rotate_backups()

        file_size = os.path.getsize(dest_path)
        return {
            "success": True,
            "filename": filename,
            "path": dest_path,
            "size_bytes": file_size,
            "size_kb": round(file_size / 1024, 1),
            "created": True,
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

def rotate_backups(keep_daily: int = 7, keep_monthly: int = 4):
    """
    Política de retención: mantiene los últimos 7 días y hasta 4 cierres mensuales,
    eliminando copias intermedias obsoletas.
    """
    if not os.path.exists(BACKUP_DIR):
        return

    files = [f for f in os.listdir(BACKUP_DIR) if f.endswith(".db") and f.startswith("contable_")]
    files.sort(reverse=True)

    daily_files = [f for f in files if "daily_" in f]
    manual_files = [f for f in files if "manual_" in f]

    # Mantener los últimos N días
    for f in daily_files[keep_daily:]:
        # Si es el primer día de mes, guardarlo como mensual
        if "-01.db" not in f:
            try:
                os.remove(os.path.join(BACKUP_DIR, f))
            except Exception:
                pass

    # Mantener máximo 5 manuales más recientes
    for f in manual_files[5:]:
        try:
            os.remove(os.path.join(BACKUP_DIR, f))
        except Exception:
            pass

def list_backups() -> list:
    """Lista las copias de seguridad disponibles ordenadas de más recientes a más antiguas."""
    if not os.path.exists(BACKUP_DIR):
        return []

    files = [f for f in os.listdir(BACKUP_DIR) if f.endswith(".db") and f.startswith("contable_")]
    files.sort(reverse=True)

    result = []
    for f in files:
        p = os.path.join(BACKUP_DIR, f)
        stat = os.stat(p)
        result.append({
            "filename": f,
            "size_bytes": stat.st_size,
            "size_kb": round(stat.st_size / 1024, 1),
            "modified": datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
            "is_manual": "manual_" in f
        })
    return result

def auto_backup_on_startup():
    """Ejecuta la copia diaria de seguridad automática al iniciar."""
    return create_backup(manual=False)

def restore_backup(filename: str) -> dict:
    """
    Restaura una copia de seguridad física específica desde database/backups/.
    Crea primero un backup de seguridad 'pre_restore' de contable.db.
    """
    # Seguridad: evitar path traversal
    safe_name = os.path.basename(filename)
    if not safe_name.endswith(".db") or not safe_name.startswith("contable_"):
        return {"success": False, "error": "Nombre de archivo de copia de seguridad no válido."}

    source_path = os.path.join(BACKUP_DIR, safe_name)
    if not os.path.exists(source_path):
        return {"success": False, "error": f"La copia de seguridad {safe_name} no existe."}

    try:
        # 1. Crear backup de seguridad pre-restauración
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        pre_restore_path = os.path.join(BACKUP_DIR, f"contable_pre_restore_{ts}.db")
        if os.path.exists(DB_PATH):
            curr_conn = sqlite3.connect(DB_PATH, timeout=10.0)
            pre_conn = sqlite3.connect(pre_restore_path)
            curr_conn.backup(pre_conn)
            pre_conn.close()
            curr_conn.close()

        # 2. Restaurar desde source_path a DB_PATH de forma segura
        src_conn = sqlite3.connect(source_path, timeout=10.0)
        dst_conn = sqlite3.connect(DB_PATH, timeout=10.0)
        src_conn.backup(dst_conn)
        dst_conn.close()
        src_conn.close()

        return {
            "success": True,
            "restored_file": safe_name,
            "safety_backup": f"contable_pre_restore_{ts}.db",
            "message": f"Base de datos restaurada con éxito desde {safe_name}."
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

def delete_backup(filename: str) -> dict:
    """Elimina una copia de seguridad específica."""
    safe_name = os.path.basename(filename)
    if not safe_name.endswith(".db") or not safe_name.startswith("contable_"):
        return {"success": False, "error": "Nombre de archivo no válido."}
    target_path = os.path.join(BACKUP_DIR, safe_name)
    if not os.path.exists(target_path):
        return {"success": False, "error": "Archivo no encontrado."}
    try:
        os.remove(target_path)
        return {"success": True, "message": f"Copia {safe_name} eliminada."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# =========================================================================
# CALENDARIO DE TESORERÍA & CASHFLOW PROYECTADO
# =========================================================================

def get_cashflow_events(start_date: str = "", end_date: str = "") -> list:
    """Obtiene eventos programados de tesorería."""
    conn = get_connection()
    cursor = conn.cursor()
    query = "SELECT id, title, amount, type, expected_date, recurring, category, account_id, notes FROM cashflow_events"
    params = []
    if start_date and end_date:
        query += " WHERE expected_date >= ? AND expected_date <= ?"
        params = [start_date, end_date]
    query += " ORDER BY expected_date ASC, id ASC;"
    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()
    return [{
        "id": r[0],
        "title": r[1],
        "amount": float(r[2]),
        "type": r[3],
        "expected_date": r[4],
        "recurring": r[5],
        "category": r[6],
        "account_id": r[7],
        "notes": r[8] or ""
    } for r in rows]

def add_cashflow_event(data: dict) -> dict:
    """Agrega un evento programado al calendario de tesorería."""
    title = data.get("title", "").strip()
    amount = float(data.get("amount", 0.0))
    event_type = data.get("type", "expense")
    expected_date = data.get("expected_date", datetime.now().strftime("%Y-%m-%d"))
    recurring = data.get("recurring", "none")
    category = data.get("category", "General")
    account_id = data.get("account_id")
    notes = data.get("notes", "")

    if not title or amount <= 0:
        return {"success": False, "error": "Título y monto mayor a 0 requeridos."}

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT INTO cashflow_events (title, amount, type, expected_date, recurring, category, account_id, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?);
    """, (title, amount, event_type, expected_date, recurring, category, account_id, notes))
    event_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return {"success": True, "id": event_id, "message": "Evento de tesorería añadido."}

def delete_cashflow_event(event_id: int) -> dict:
    """Elimina un evento programado."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM cashflow_events WHERE id = ?;", (event_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return {"success": deleted}

def get_monthly_cashflow_projection(year: int, month: int) -> dict:
    """
    Calcula la curva de liquidez diaria del mes, detecta el día con menor saldo,
    alerta de riesgo de descubierto y consolida cobros/pagos reales y previstos.
    """
    import calendar
    days_in_month = calendar.monthrange(year, month)[1]
    today = datetime.now()
    is_current_month = (today.year == year and today.month == month)
    today_day = today.day if is_current_month else (days_in_month if (today.year > year or (today.year == year and today.month > month)) else 0)

    # 1. Liquidez total actual en cuentas bancarias
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT SUM(balance) FROM accounts WHERE is_active = 1;")
    curr_liquidity_row = cursor.fetchone()
    current_liquidity = float(curr_liquidity_row[0] or 0.0)

    # 2. Transacciones reales del mes
    start_str = f"{year:04d}-{month:02d}-01"
    end_str = f"{year:04d}-{month:02d}-{days_in_month:02d}"
    cursor.execute("""
    SELECT date, type, amount, description, category
    FROM transactions
    WHERE date >= ? AND date <= ?
    ORDER BY date ASC, id ASC;
    """, (start_str, end_str))
    tx_rows = cursor.fetchall()

    # 3. Gastos e ingresos recurrentes basados en transacciones periódicas reales (excluyendo gastos variables y compras casuales)
    payroll_rec = None
    try:
        # 3.1 Detección inteligente de Nómina Mensual / Salario
        cursor.execute("""
        SELECT strftime('%Y-%m', date) as m, SUM(amount), MAX(CAST(SUBSTR(date, 9, 2) AS INTEGER)) as dom
        FROM transactions
        WHERE type = 'income' AND (category = 'Nómina' OR LOWER(description) LIKE '%nomina%' OR LOWER(description) LIKE '%salario%')
        GROUP BY m
        HAVING SUM(amount) > 100
        ORDER BY m DESC;
        """)
        payroll_history = cursor.fetchall()
        if payroll_history:
            recent_payrolls = [r[1] for r in payroll_history[:3]]
            avg_payroll = round(sum(recent_payrolls) / len(recent_payrolls), 2)
            payroll_day = min(days_in_month, max(r[2] for r in payroll_history[:3]))
            payroll_rec = {
                "amount": avg_payroll,
                "day": payroll_day
            }

        # 3.2 Otros gastos e ingresos periódicos contractuales
        cursor.execute("""
        SELECT description, category, AVG(amount), 
               CAST(ROUND(AVG(CAST(SUBSTR(date, 9, 2) AS INTEGER))) AS INTEGER) as dom, 
               COUNT(*) as cnt, type
        FROM transactions
        WHERE category NOT IN ('Transferencia', 'Alimentación', 'Restaurantes', 'Ocio', 'Hostelería', 'Nómina')
          AND LOWER(description) NOT LIKE '%nomina%'
          AND LOWER(description) NOT LIKE '%salario%'
          AND (
            category IN ('Suministros', 'Vivienda', 'Suscripciones', 'Seguros', 'Préstamos', 'Impuestos')
            OR LOWER(description) LIKE '%recibo%'
            OR LOWER(description) LIKE '%cuota%'
            OR LOWER(description) LIKE '%seguro%'
            OR LOWER(description) LIKE '%alquiler%'
            OR LOWER(description) LIKE '%digi%'
            OR LOWER(description) LIKE '%endesa%'
            OR LOWER(description) LIKE '%vodafone%'
            OR LOWER(description) LIKE '%movistar%'
            OR LOWER(description) LIKE '%orange%'
            OR LOWER(description) LIKE '%netflix%'
            OR LOWER(description) LIKE '%spotify%'
            OR LOWER(description) LIKE '%gimnasio%'
          )
          AND LOWER(description) NOT LIKE '%bizum recibido%'
          AND LOWER(description) NOT LIKE '%bizum enviado%'
          AND LOWER(description) NOT LIKE '%dia %'
          AND LOWER(description) NOT LIKE '%lidl%'
          AND LOWER(description) NOT LIKE '%mercadona%'
          AND LOWER(description) NOT LIKE '%alcampo%'
        GROUP BY description, type
        HAVING cnt >= 2;
        """)
        recurrent_rows = cursor.fetchall()
    except Exception:
        recurrent_rows = []
    conn.close()

    # 4. Eventos futuros programados
    custom_events = get_cashflow_events(start_str, end_str)

    # Agrupar eventos por día
    daily_events = {d: [] for d in range(1, days_in_month + 1)}
    actual_income_by_day = {d: 0.0 for d in range(1, days_in_month + 1)}
    actual_expense_by_day = {d: 0.0 for d in range(1, days_in_month + 1)}
    executed_incomes_desc = set()
    executed_expenses_desc = set()
    has_payroll_this_month = False

    for r in tx_rows:
        try:
            d = int(r[0].split("-")[2])
            if 1 <= d <= days_in_month:
                is_income = (r[1] == "income")
                amt = float(r[2])
                desc_clean = (r[3] or "").strip().lower()
                cat_clean = (r[4] or "").strip().lower()

                if is_income:
                    actual_income_by_day[d] += amt
                    executed_incomes_desc.add(desc_clean)
                    if cat_clean in ("nómina", "nomina") or "nomina" in desc_clean or "salario" in desc_clean:
                        has_payroll_this_month = True
                elif r[4] != "Transferencia":
                    actual_expense_by_day[d] += amt
                    executed_expenses_desc.add(desc_clean)

                daily_events[d].append({
                    "title": r[3] or r[4],
                    "amount": amt,
                    "type": "income" if is_income else "expense",
                    "category": r[4],
                    "is_real": True,
                    "is_projected": False
                })
        except Exception:
            pass

    # 4.1 Proyectar Nómina Mensual a fin de mes si aún no se ha cobrado en el mes en curso
    if payroll_rec and not has_payroll_this_month:
        p_day = payroll_rec["day"]
        if not is_current_month or p_day >= today_day:
            daily_events[p_day].append({
                "title": "Nómina Mensual / Salario",
                "amount": payroll_rec["amount"],
                "type": "income",
                "category": "Nómina",
                "is_real": False,
                "is_projected": True
            })

    # 4.2 Añadir recurrentes SOLO a días futuros (para no duplicar días pasados ni recibos ya cargados)
    for rec in recurrent_rows:
        try:
            dom = min(max(int(rec[3] or 1), 1), days_in_month)
            rec_type = rec[5] or "expense"
            rec_desc = rec[0] or ""
            rec_desc_lower = rec_desc.strip().lower()

            # Omitir nóminas registradas erróneamente como gasto en cuentas personales
            if rec_type == "expense" and ("nomina" in rec_desc_lower or "nómina" in rec_desc_lower):
                continue

            # Si es el mes en curso y el día ya pasó o es hoy, no se proyecta porque ya está computado
            if is_current_month and dom <= today_day:
                continue

            # Si el recibo o gasto ya fue cobrado en el mes en curso, no duplicar
            if is_current_month and rec_type == "expense":
                if any(rec_desc_lower in ex or ex in rec_desc_lower for ex in executed_expenses_desc):
                    continue

            # Si el ingreso ya fue cobrado este mes, no duplicar
            if is_current_month and rec_type == "income":
                if any(rec_desc_lower in inc or inc in rec_desc_lower for inc in executed_incomes_desc):
                    continue

            daily_events[dom].append({
                "title": rec[0],
                "amount": float(rec[2]),
                "type": rec_type,
                "category": rec[1] or ("Ingreso Recurrente" if rec_type == "income" else "Gasto Recurrente"),
                "is_real": False,
                "is_projected": True
            })
        except Exception:
            pass

    # Añadir eventos personalizados programados
    for cev in custom_events:
        try:
            d = int(cev["expected_date"].split("-")[2])
            if 1 <= d <= days_in_month:
                is_past = is_current_month and d <= today_day
                daily_events[d].append({
                    "id": cev["id"],
                    "title": cev["title"],
                    "amount": cev["amount"],
                    "type": cev["type"],
                    "category": cev["category"],
                    "is_real": False,
                    "is_projected": not is_past,
                    "is_custom": True
                })
        except Exception:
            pass

    # 5. Cálculo calibrado y exacto del saldo diario
    # A día de hoy (today_day), el saldo debe ser exactamente current_liquidity.
    daily_balances = {}
    projected_inc_by_day = {d: 0.0 for d in range(1, days_in_month + 1)}
    projected_exp_by_day = {d: 0.0 for d in range(1, days_in_month + 1)}

    for d in range(1, days_in_month + 1):
        for e in daily_events[d]:
            if e.get("is_projected"):
                if e["type"] == "income":
                    projected_inc_by_day[d] += e["amount"]
                else:
                    projected_exp_by_day[d] += e["amount"]

    if is_current_month and 1 <= today_day <= days_in_month:
        daily_balances[today_day] = current_liquidity
        # Calcular hacia atrás para días anteriores a hoy
        for d in range(today_day - 1, 0, -1):
            net_day_ahead = actual_income_by_day[d + 1] - actual_expense_by_day[d + 1]
            daily_balances[d] = daily_balances[d + 1] - net_day_ahead

        # Proyectar hacia adelante desde hoy
        for d in range(today_day + 1, days_in_month + 1):
            net_proj = projected_inc_by_day[d] - projected_exp_by_day[d]
            daily_balances[d] = daily_balances[d - 1] + net_proj

        month_start_balance = daily_balances.get(1, current_liquidity)
        month_end_balance = daily_balances.get(days_in_month, current_liquidity)
    else:
        running = current_liquidity
        for d in range(1, days_in_month + 1):
            inc = actual_income_by_day[d] if today_day >= d else projected_inc_by_day[d]
            exp = actual_expense_by_day[d] if today_day >= d else projected_exp_by_day[d]
            running += (inc - exp)
            daily_balances[d] = running
        month_start_balance = current_liquidity
        month_end_balance = running

    daily_projection = []
    min_balance = daily_balances.get(1, current_liquidity)
    min_balance_day = 1
    total_expected_income = 0.0
    total_expected_expense = 0.0

    for d in range(1, days_in_month + 1):
        evts = daily_events[d]
        if is_current_month and d <= today_day:
            day_inc = actual_income_by_day[d]
            day_exp = actual_expense_by_day[d]
        else:
            day_inc = projected_inc_by_day[d]
            day_exp = projected_exp_by_day[d]

        bal = round(daily_balances.get(d, current_liquidity), 2)
        total_expected_income += day_inc
        total_expected_expense += day_exp

        if bal < min_balance:
            min_balance = bal
            min_balance_day = d

        daily_projection.append({
            "day": d,
            "date": f"{year:04d}-{month:02d}-{d:02d}",
            "balance": bal,
            "income": round(day_inc, 2),
            "expense": round(day_exp, 2),
            "events_count": len(evts),
            "events": evts,
            "is_past": is_current_month and d < today_day,
            "is_today": is_current_month and d == today_day
        })

    overdraft_risk = (min_balance < 0)
    low_balance_warning = (min_balance < 300.0 and not overdraft_risk)

    return {
        "year": year,
        "month": month,
        "days_in_month": days_in_month,
        "today_day": today_day if is_current_month else None,
        "current_liquidity": round(current_liquidity, 2),
        "month_start_balance": round(month_start_balance, 2),
        "month_end_balance": round(month_end_balance, 2),
        "net_cashflow": round(total_expected_income - total_expected_expense, 2),
        "total_income": round(total_expected_income, 2),
        "total_expense": round(total_expected_expense, 2),
        "min_balance": round(min_balance, 2),
        "min_balance_day": min_balance_day,
        "min_balance_date": f"{year:04d}-{month:02d}-{min_balance_day:02d}",
        "overdraft_risk": overdraft_risk,
        "low_balance_warning": low_balance_warning,
        "daily_projection": daily_projection
    }

def get_categorization_rules(active_only: bool = False) -> list:
    """Devuelve las reglas automáticas de categorización ordenadas por prioridad."""
    conn = get_connection()
    try:
        q = "SELECT id, pattern, match_type, tx_type, category, clean_description, mark_recurrent, priority, is_active, created_at FROM categorization_rules"
        if active_only:
            q += " WHERE is_active = 1"
        q += " ORDER BY priority DESC, id ASC;"
        rows = conn.execute(q).fetchall()
        return [
            {
                "id": r["id"],
                "pattern": r["pattern"],
                "match_type": r["match_type"],
                "tx_type": r["tx_type"],
                "category": r["category"],
                "clean_description": r["clean_description"] or "",
                "mark_recurrent": bool(r["mark_recurrent"]),
                "priority": int(r["priority"] or 10),
                "is_active": bool(r["is_active"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    finally:
        conn.close()


def create_categorization_rule(data: dict) -> dict:
    """Crea una regla automática de categorización."""
    pattern = (data.get("pattern") or "").strip()
    category = (data.get("category") or "General").strip() or "General"
    if not pattern:
        raise ValueError("El patrón de búsqueda es obligatorio.")

    match_type = (data.get("match_type") or "contains").strip().lower()
    if match_type not in ("contains", "starts_with", "exact"):
        match_type = "contains"

    tx_type = (data.get("tx_type") or "any").strip().lower()
    if tx_type not in ("any", "expense", "income"):
        tx_type = "any"

    clean_desc = (data.get("clean_description") or "").strip()
    mark_rec = 1 if data.get("mark_recurrent") else 0
    priority = int(data.get("priority") or 10)
    is_active = 1 if data.get("is_active", True) else 0

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO categorization_rules
                (pattern, match_type, tx_type, category, clean_description, mark_recurrent, priority, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (pattern, match_type, tx_type, category, clean_desc, mark_rec, priority, is_active),
        )
        new_id = cur.lastrowid
        conn.commit()
    finally:
        conn.close()

    return {
        "id": new_id,
        "pattern": pattern,
        "match_type": match_type,
        "tx_type": tx_type,
        "category": category,
        "clean_description": clean_desc,
        "mark_recurrent": bool(mark_rec),
        "priority": priority,
        "is_active": bool(is_active),
    }


def update_categorization_rule(rule_id: int, data: dict) -> bool:
    """Actualiza campos de una regla de categorización."""
    allowed = {
        "pattern": lambda v: str(v).strip(),
        "match_type": lambda v: str(v).strip().lower() if str(v).strip().lower() in ("contains", "starts_with", "exact") else "contains",
        "tx_type": lambda v: str(v).strip().lower() if str(v).strip().lower() in ("any", "expense", "income") else "any",
        "category": lambda v: str(v).strip() or "General",
        "clean_description": lambda v: str(v).strip(),
        "mark_recurrent": lambda v: 1 if v else 0,
        "priority": lambda v: int(v),
        "is_active": lambda v: 1 if v else 0,
    }
    sets = []
    vals = []
    for k, fn in allowed.items():
        if k in data:
            sets.append(f"{k} = ?")
            vals.append(fn(data[k]))
    if not sets:
        return False
    vals.append(int(rule_id))
    conn = get_connection()
    try:
        conn.execute(f"UPDATE categorization_rules SET {', '.join(sets)} WHERE id = ?;", vals)
        conn.commit()
    finally:
        conn.close()
    return True


def delete_categorization_rule(rule_id: int) -> bool:
    """Elimina una regla automática de categorización."""
    conn = get_connection()
    try:
        conn.execute("DELETE FROM categorization_rules WHERE id = ?;", (int(rule_id),))
        conn.commit()
    finally:
        conn.close()
    return True


if __name__ == "__main__":
    init_db()
    print("Database initialized successfully.")
    summary = get_net_worth_summary()
    print("Net worth summary:", summary)
    print("\n--- Financial Context Preview ---")
    print(get_financial_context_for_ai())
