import os
import io
import csv
import re
import json
import logging
from datetime import datetime, date, timedelta
from typing import List, Dict, Any, Optional

from database.db import get_connection

logger = logging.getLogger(__name__)

# Reglas de auto-categorización basadas en comercios y conceptos frecuentes en España
CATEGORY_RULES = [
    {
        "category": "Alimentación",
        "keywords": ["mercadona", "carrefour", "lidl", "dia", "alcampo", "eroski", "consum", "supermercado", "hipercor", "bonpreu", "alimerka", "froiz", "fruteria", "panaderia", "carniceria", "aldi", "spar", "covirán"]
    },
    {
        "category": "Vivienda",
        "keywords": [
            "alquiler", "hipoteca", "comunidad", "arrendamiento", "idealista", "fotocasa", 
            "renta vivienda", "administracion fincas", "transferencia emitida periodica", 
            "transferencia periodica", "transferencia periódica", "trf periodica", 
            "trf. periodica", "trf emitida periodica", "trf.emitida periodica", "cuota comunidad"
        ]
    },
    {
        "category": "Suministros",
        "keywords": ["endesa", "iberdrola", "naturgy", "totalenergies", "aqualia", "canal de isabel", "telefonica", "movistar", "vodafone", "orange", "masmovil", "digi", "yoigo", "fibra", "recibo luz", "recibo agua", "recibo gas", "holaluz", "repsol luz"]
    },
    {
        "category": "Transporte",
        "keywords": ["repsol", "cepsa", "bp", "galp", "gasolinera", "combustible", "renfe", "metro", "emt", "uber", "cabify", "bolt", "peaje", "ap-", "tussam", "autobus", "itv", "parking", "bicing", "avlo", "ouigo", "iryo"]
    },
    {
        "category": "Restauración / Ocio",
        "keywords": ["restaurante", "bar ", "cafeteria", "cerveceria", "burger", "mcdonald", "kfc", "telepizza", "domino", "starbucks", "uber eats", "just eat", "glovo", "cine", "teatro", "concierto", "entradas", "cerveza", "tapas"]
    },
    {
        "category": "Suscripciones",
        "keywords": ["netflix", "spotify", "amazon prime", "disney", "apple.com/bill", "google storage", "youtube", "hbo", "max", "dazn", "chatgpt", "openai", "github", "icloud", "playstation", "xbox", "nintendo"]
    },
    {
        "category": "Salud / Farmacia",
        "keywords": ["farmacia", "sanitas", "adeslas", "asisa", "dental", "optica", "clinica", "hospital", "fisioterapia", "quironsalud"]
    },
    {
        "category": "Nómina / Ingreso",
        "keywords": ["nomina", "nómina", "salario", "sueldo", "transferencia a su favor", "abono nomina", "pension", "pensión", "ingreso", "honorarios", "factura cobrada", "bizum a favor"]
    },
    {
        "category": "Inversión",
        "keywords": ["myinvestor", "degiro", "trade republic", "interactive brokers", "xtb", "vanguard", "amundi", "indexa", "kraken", "binance", "coinbase", "bit2me", "revolut", "ing direct"]
    }
]

def apply_user_categorization_rules(description: str, tx_type: str = "expense") -> Optional[Dict[str, Any]]:
    """Evalúa las reglas deterministas del usuario antes de la heurística o la IA."""
    from database.db import get_categorization_rules

    desc_l = (description or "").strip().lower()
    if not desc_l:
        return None

    for rule in get_categorization_rules(active_only=True):
        r_type = rule.get("tx_type", "any")
        if r_type != "any" and r_type != tx_type:
            continue
        pat = (rule.get("pattern") or "").strip().lower()
        if not pat:
            continue
        mtype = rule.get("match_type", "contains")
        matched = (
            (mtype == "exact" and desc_l == pat)
            or (mtype == "starts_with" and desc_l.startswith(pat))
            or (mtype == "contains" and pat in desc_l)
        )
        if matched:
            return rule
    return None


def auto_detect_category(description: str, tx_type: str) -> str:
    """Clasifica el gasto o ingreso según el comercio o concepto bancario."""
    d = description.lower()
    if tx_type == "income":
        for kw in ["nomina", "nómina", "salario", "sueldo", "abono", "ingreso", "transferencia recibida", "pension", "pensión"]:
            if kw in d:
                return "Nómina"
        return "Ingresos Varios"

    for rule in CATEGORY_RULES:
        for kw in rule["keywords"]:
            if kw in d:
                return rule["category"]

    return "General"

def parse_currency_amount(val: Any) -> Optional[float]:
    """
    Convierte importes numéricos o texto bancario a float estándar.
    Maneja formatos europeos (1.250,50), anglosajones (1,250.50),
    signos contables entre paréntesis '(150,00)', y signo menos al final '150,00-'.
    """
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)):
        return float(val)

    s = str(val).strip()
    if not s:
        return None

    # Detectar si es negativo contable: (150,50) o 150,50-
    is_neg = False
    if s.startswith("(") and s.endswith(")"):
        is_neg = True
        s = s[1:-1].strip()
    elif s.endswith("-"):
        is_neg = True
        s = s[:-1].strip()
    elif s.startswith("-"):
        is_neg = True
        s = s[1:].strip()
    elif s.startswith("+"):
        s = s[1:].strip()

    # Eliminar símbolos monetarios, códigos de divisa y espacios
    s = re.sub(r"[€$£¥\s]|eur|usd|gbp", "", s, flags=re.IGNORECASE)
    if not s:
        return None

    # Normalizar decimales y miles
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            # Formato europeo: 1.250,50 -> 1250.50
            s = s.replace(".", "").replace(",", ".")
        else:
            # Formato anglosajón: 1,250.50 -> 1250.50
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")

    try:
        amt = float(s)
        return -amt if is_neg else amt
    except ValueError:
        return None

def parse_date_flexible(val: Any) -> str:
    """
    Convierte múltiples formatos de fecha (datetime, timestamp, DD/MM/YYYY, YYYY-MM-DD, números de serie Excel)
    a formato estándar YYYY-MM-DD.
    """
    if val is None or val == "":
        return datetime.now().strftime("%Y-%m-%d")

    # Si ya es un objeto datetime o date
    if isinstance(val, (datetime, date)):
        return val.strftime("%Y-%m-%d")

    # Si es un número de serie de Excel (días desde 1899-12-30)
    if isinstance(val, (int, float)):
        if 30000 < val < 60000:
            try:
                dt = date(1899, 12, 30) + timedelta(days=int(val))
                return dt.strftime("%Y-%m-%d")
            except Exception:
                pass

    s = str(val).strip()
    # Eliminar posible hora: '14/11/2026 18:30:00' -> '14/11/2026'
    s = re.sub(r"\s+\d{1,2}:\d{2}(:\d{2})?.*$", "", s).strip()

    patterns = [
        ("%d/%m/%Y", r"^\d{1,2}/\d{1,2}/\d{4}$"),
        ("%d-%m-%Y", r"^\d{1,2}-\d{1,2}-\d{4}$"),
        ("%d.%m.%Y", r"^\d{1,2}\.\d{1,2}\.\d{4}$"),
        ("%Y-%m-%d", r"^\d{4}-\d{1,2}-\d{1,2}$"),
        ("%Y/%m/%d", r"^\d{4}/\d{1,2}/\d{1,2}$"),
        ("%d/%m/%y", r"^\d{1,2}/\d{1,2}/\d{2}$"),
        ("%d-%m-%y", r"^\d{1,2}-\d{1,2}-\d{2}$"),
        ("%d.%m.%y", r"^\d{1,2}\.\d{1,2}\.\d{2}$"),
    ]

    for fmt_str, regex in patterns:
        if re.match(regex, s):
            try:
                dt = datetime.strptime(s, fmt_str)
                if dt.year < 2000:
                    dt = dt.replace(year=dt.year + 100)
                return dt.strftime("%Y-%m-%d")
            except ValueError:
                continue

    return datetime.now().strftime("%Y-%m-%d")

def extract_tabular_rows(file_bytes: bytes, filename: str = "") -> List[List[Any]]:
    """
    Motor universal de lectura de hojas y extractos bancarios.
    Soporta con auto-detección y tolerancia total a fallos:
    1. Archivos OpenXML (.xlsx) auténticos (ZIP)
    2. Archivos binarios legacy Excel 97-2003 (.xls BIFF8 OLE2)
    3. Tablas HTML disfrazadas de .xls/.xlsx (típicas de BBVA, Santander, CaixaBank, Sabadell)
    4. XML Spreadsheet 2003 (SpreadsheetML)
    5. Archivos de texto delimitado CSV/TSV
    6. Documentos PDF con texto tabular
    """
    rows: List[List[Any]] = []

    # 1. ¿Es un ZIP auténtico? (OpenXML .xlsx)
    if file_bytes.startswith(b"PK\x03\x04"):
        try:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
            # Buscar la primera hoja que contenga datos
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                sheet_rows = list(ws.iter_rows(values_only=True))
                clean = [[c for c in r] for r in sheet_rows if any(c is not None and str(c).strip() != "" for c in r)]
                if clean:
                    rows = clean
                    break
            if rows:
                return rows
        except Exception as e:
            logger.warning(f"Intento openpyxl falló: {e}. Probando motores alternativos.")

    # 2. ¿Es un archivo OLE2 compuesto? (.xls BIFF8 binario)
    if file_bytes.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1") or filename.lower().endswith(".xls"):
        try:
            import xlrd
            wb = xlrd.open_workbook(file_contents=file_bytes)
            for sheet_idx in range(wb.nsheets):
                sheet = wb.sheet_by_index(sheet_idx)
                if sheet.nrows == 0:
                    continue
                sheet_rows = []
                for r in range(sheet.nrows):
                    row_vals = []
                    for c in range(sheet.ncols):
                        cell = sheet.cell(r, c)
                        if cell.ctype == xlrd.XL_CELL_DATE:
                            try:
                                dt_tuple = xlrd.xldate_as_tuple(cell.value, wb.datemode)
                                row_vals.append(f"{dt_tuple[0]:04d}-{dt_tuple[1]:02d}-{dt_tuple[2]:02d}")
                            except Exception:
                                row_vals.append(cell.value)
                        else:
                            row_vals.append(cell.value)
                    if any(c is not None and str(c).strip() != "" for c in row_vals):
                        sheet_rows.append(row_vals)
                if sheet_rows:
                    rows = sheet_rows
                    return rows
        except Exception as e:
            logger.warning(f"Intento xlrd falló: {e}. Probando analizador de texto/HTML.")

    # 3. ¿Es texto plano o HTML/XML disfrazado de Excel?
    text = None
    for enc in ["utf-8-sig", "utf-8", "cp1252", "latin-1", "iso-8859-15"]:
        try:
            text = file_bytes.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if not text:
        text = file_bytes.decode("utf-8", errors="replace")

    text_lower = text.lower()

    # 3A. Tabla HTML (formato muy extendido de exportación bancaria en España)
    if "<table" in text_lower or "<tr" in text_lower or "<html" in text_lower:
        try:
            from bs4 import BeautifulSoup
            soup = BeautifulSoup(text, "html.parser")
            for tr in soup.find_all("tr"):
                cells = [td.get_text(separator=" ", strip=True) for td in tr.find_all(["td", "th"])]
                if any(c for c in cells):
                    rows.append(cells)
            if rows:
                return rows
        except Exception as e:
            logger.warning(f"Intento BeautifulSoup HTML falló: {e}")

    # 3B. XML SpreadsheetML 2003 (<Workbook>, <Row>, <Cell>, <Data>)
    if "<workbook" in text_lower and "<row" in text_lower:
        try:
            from bs4 import BeautifulSoup
            soup = BeautifulSoup(text, "html.parser")
            for tr in soup.find_all("row"):
                cells = [td.get_text(separator=" ", strip=True) for td in tr.find_all(["data", "cell"])]
                if any(c for c in cells):
                    rows.append(cells)
            if rows:
                return rows
        except Exception as e:
            logger.warning(f"Intento XML Spreadsheet falló: {e}")

    # 3C. CSV / TSV delimitado
    if "\n" in text or "\r" in text:
        delimiter = ";" if text.count(";") > text.count(",") else ","
        if text.count("\t") > max(text.count(";"), text.count(",")):
            delimiter = "\t"
        elif text.count("|") > max(text.count(";"), text.count(","), text.count("\t")):
            delimiter = "|"

        try:
            reader = csv.reader(io.StringIO(text), delimiter=delimiter)
            csv_rows = [r for r in reader if any(str(c).strip() for c in r)]
            if csv_rows:
                return csv_rows
        except Exception as e:
            logger.warning(f"Intento CSV falló: {e}")

    # 4. Si es un PDF de extracto bancario
    if file_bytes.startswith(b"%PDF") or filename.lower().endswith(".pdf"):
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
            for page in reader.pages:
                page_text = page.extract_text() or ""
                for line in page_text.splitlines():
                    parts = [p.strip() for p in re.split(r"\s{2,}|\t", line) if p.strip()]
                    if parts:
                        rows.append(parts)
            if rows:
                return rows
        except Exception as e:
            logger.warning(f"Intento PDF falló: {e}")

    return rows

def extract_transactions_from_rows(raw_rows: List[List[Any]]) -> List[Dict[str, Any]]:
    """
    Localiza la cabecera real del extracto (saltando metadatos del banco)
    e infiere columnas de Fecha, Concepto, e Importe (o Cargo/Abono separados).
    """
    if not raw_rows:
        return []

    # 1. Buscar la fila de cabecera en las primeras 25 filas
    header_row_idx = -1
    best_score = 0
    date_keywords = ["fecha", "date", "f. operacion", "f.operacion", "f. operaci", "f. valor", "f.valor", "f.contable", "dia", "día"]
    desc_keywords = ["concepto", "descripcion", "descripción", "detalle", "movimiento", "beneficiario", "texto", "referencia", "observaciones", "operacion", "operación"]
    amount_keywords = ["importe", "amount", "cargo", "abono", "adeudo", "haber", "debe", "cantidad", "saldo", "euros", "eur"]

    for idx, r in enumerate(raw_rows[:25]):
        row_str = " ".join(str(c or "").lower() for c in r)
        score = 0
        if any(k in row_str for k in date_keywords):
            score += 2
        if any(k in row_str for k in desc_keywords):
            score += 2
        if any(k in row_str for k in amount_keywords):
            score += 2
        if score > best_score:
            best_score = score
            header_row_idx = idx

    # Si encontramos una cabecera con suficiente confianza (score >= 4)
    date_col = -1
    desc_col = -1
    extra_desc_col = -1
    amount_col = -1
    debit_col = -1
    credit_col = -1
    sign_col = -1
    balance_col = -1

    if header_row_idx != -1 and best_score >= 4:
        headers = [str(c or "").strip().lower() for c in raw_rows[header_row_idx]]
        for idx, h in enumerate(headers):
            # Fecha (priorizar f. operacion sobre f. valor)
            if any(k in h for k in ["fecha operacion", "fecha operación", "f. operacion", "f.operacion", "fecha mov", "f. mov"]):
                date_col = idx
            elif date_col == -1 and any(k in h for k in ["fecha", "date", "f. valor", "f.valor", "dia"]):
                date_col = idx

            # Concepto / Descripción
            if any(k in h for k in ["concepto", "descripcion", "descripción", "detalle", "movimiento", "beneficiario"]):
                if desc_col == -1:
                    desc_col = idx
                elif extra_desc_col == -1:
                    extra_desc_col = idx

            # Importe / Cargos / Abonos
            if any(k in h for k in ["cargo", "adeudo", "debe", "disposicion", "disposición", "pagos", "salidas"]):
                debit_col = idx
            elif any(k in h for k in ["abono", "ingreso", "haber", "cobros", "entradas"]):
                credit_col = idx
            elif any(k in h for k in ["importe", "amount", "cantidad", "movimiento"]):
                if amount_col == -1 and "saldo" not in h:
                    amount_col = idx

            # Saldo / Balance
            if any(k in h for k in ["saldo", "balance"]):
                if balance_col == -1:
                    balance_col = idx

            # Signo / D-H
            if any(k in h for k in ["signo", "d/h", "tipo"]):
                sign_col = idx

        start_row = header_row_idx + 1
    else:
        # Fallback heurístico: buscar por el tipo de datos en las columnas
        start_row = 0
        date_col = 0
        desc_col = 1
        amount_col = 2
        balance_col = -1
        if raw_rows and len(raw_rows[0]) > 2:
            amount_col = min(2, len(raw_rows[0]) - 1)
        if raw_rows and len(raw_rows[0]) > 3:
            balance_col = 3

    transactions: List[Dict[str, Any]] = []

    for r in raw_rows[start_row:]:
        if not r or not any(c is not None and str(c).strip() != "" for c in r):
            continue

        # Evitar filas de resumen o pie de extracto en el listado de movimientos
        row_joined = " ".join(str(c or "").lower() for c in r)
        if any(term in row_joined for term in ["total cargos", "total abonos", "fin del extracto"]):
            continue

        # 1. Extraer Importe
        amt_val = None

        # Si el banco tiene columnas separadas de Cargo y Abono
        if debit_col != -1 and debit_col < len(r):
            d_val = parse_currency_amount(r[debit_col])
            if d_val is not None and d_val != 0:
                amt_val = -abs(d_val)

        if credit_col != -1 and credit_col < len(r) and (amt_val is None or amt_val == 0):
            c_val = parse_currency_amount(r[credit_col])
            if c_val is not None and c_val != 0:
                amt_val = abs(c_val)

        # Si tiene columna única de Importe
        if amt_val is None and amount_col != -1 and amount_col < len(r):
            amt_val = parse_currency_amount(r[amount_col])
            if amt_val is not None and sign_col != -1 and sign_col < len(r):
                sign_val = str(r[sign_col]).strip().upper()
                if sign_val in ["D", "DEBE", "-"] and amt_val > 0:
                    amt_val = -amt_val

        # Si aún no tenemos importe, buscar en cualquier columna numérica válida
        if amt_val is None or amt_val == 0:
            for c_idx, cell in enumerate(r):
                if c_idx != date_col and c_idx != balance_col:
                    pot_amt = parse_currency_amount(cell)
                    if pot_amt is not None and pot_amt != 0:
                        amt_val = pot_amt
                        break

        if amt_val is None or amt_val == 0:
            continue

        # 2. Extraer Fecha
        raw_date = r[date_col] if (date_col != -1 and date_col < len(r)) else None
        d_val = parse_date_flexible(raw_date)

        # 3. Extraer Descripción
        desc_parts = []
        if desc_col != -1 and desc_col < len(r) and r[desc_col] is not None:
            desc_parts.append(str(r[desc_col]).strip())
        if extra_desc_col != -1 and extra_desc_col < len(r) and r[extra_desc_col] is not None:
            extra = str(r[extra_desc_col]).strip()
            if extra and (not desc_parts or extra != desc_parts[0]):
                desc_parts.append(extra)

        clean_desc = " - ".join(desc_parts) if desc_parts else "Movimiento bancario"
        clean_desc = re.sub(r"\s+", " ", clean_desc).strip()

        # 4. Extraer Saldo de fila si existe columna de saldo
        row_balance = None
        if balance_col != -1 and balance_col < len(r):
            row_balance = parse_currency_amount(r[balance_col])

        transactions.append({
            "date": d_val,
            "description": clean_desc or "Movimiento bancario",
            "amount": amt_val,
            "balance": row_balance
        })

    return transactions, balance_col

def detect_statement_balance(raw_rows: List[List[Any]], balance_col: int = -1, transactions: List[Dict[str, Any]] = None) -> Optional[float]:
    """
    Localiza el saldo final o actual de la cuenta bancaria presente en el extracto.
    1. Celdas de metadatos o cabecera/pie ('Saldo actual', 'Saldo final', 'Saldo disponible', etc.).
    2. Columna de 'Saldo' en la tabla, tomando el valor del movimiento más reciente.
    """
    if not raw_rows and not transactions:
        return None

    keywords_priority = [
        "saldo actual", "saldo final", "saldo disponible", "saldo contable",
        "saldo nuevo", "nuevo saldo", "saldo en cuenta", "saldo al", "saldo a fecha", "saldo:"
    ]

    # 1. Búsqueda en celdas de metadatos
    for r in raw_rows:
        for c_idx, cell in enumerate(r):
            if cell is None:
                continue
            cell_str = str(cell).strip()
            cell_lower = cell_str.lower()

            for kw in keywords_priority:
                if kw in cell_lower:
                    idx_kw = cell_lower.find(kw)
                    sub = cell_str[idx_kw + len(kw):]
                    # Limpiar posibles fechas intermedias (ej. 'al 03/09/2026') para no confundirlas con un importe
                    sub_no_dates = re.sub(r"\b\d{1,2}[/\-\.]\d{1,2}[/\-\.]\d{2,4}\b", "", sub)
                    m = re.search(r"[-+]?\s*\d[\d\.\,]*\s*(?:€|eur)?", sub_no_dates, re.IGNORECASE)
                    if m:
                        val = parse_currency_amount(m.group(0))
                        if val is not None:
                            return round(val, 2)

                    # Si no estaba en la misma celda, buscar en celdas contiguas de la misma fila
                    for next_cell in r[c_idx + 1: c_idx + 4]:
                        if next_cell is not None and str(next_cell).strip() != "":
                            val = parse_currency_amount(next_cell)
                            if val is not None:
                                return round(val, 2)
                            break

    # 2. Celdas con valor exacto "Saldo" o "Saldo EUR"
    for r in raw_rows:
        for c_idx, cell in enumerate(r):
            if cell is None:
                continue
            cell_str = str(cell).strip().lower()
            if cell_str in ["saldo", "saldo eur", "saldo (€)", "saldo(€)"]:
                for next_cell in r[c_idx + 1: c_idx + 3]:
                    if next_cell is not None and str(next_cell).strip() != "":
                        val = parse_currency_amount(next_cell)
                        if val is not None:
                            return round(val, 2)
                        break

    # 3. Columna de saldo en las transacciones
    if transactions:
        txs_with_bal = [t for t in transactions if t.get("balance") is not None]
        if txs_with_bal:
            # En extractos bancarios la fila superior o con fecha más reciente tiene el saldo final
            txs_sorted = sorted(txs_with_bal, key=lambda t: t["date"], reverse=True)
            return round(txs_sorted[0]["balance"], 2)

    return None

class BankImportService:
    @staticmethod
    def parse_statement_file(file_bytes: bytes, filename: str, target_account_id: int) -> Dict[str, Any]:
        """
        Lee el archivo de extracto bancario con tolerancia multiformato (.xlsx, .xls, HTML, XML, CSV, PDF),
        extrae transacciones normalizadas, auto-categoriza y detecta posibles duplicados.
        """
        raw_rows = extract_tabular_rows(file_bytes, filename)
        rows_data, balance_col = extract_transactions_from_rows(raw_rows)
        detected_balance = detect_statement_balance(raw_rows, balance_col, rows_data)

        if not rows_data:
            return {
                "success": False,
                "error": "No se encontraron movimientos válidos en el archivo. Asegúrate de que contiene columnas de fecha, concepto e importe.",
                "total_found": 0,
                "items": []
            }

        # Comprobar duplicados existentes en la base de datos para esta cuenta
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT date, amount, description, type FROM transactions
            WHERE account_id = ?;
        """, (target_account_id,))
        existing_rows = cursor.fetchall()
        conn.close()

        # Índices de duplicados existentes (exactos y semánticos)
        existing_signatures = set()
        for r in existing_rows:
            d_val = r["date"]
            a_val = round(abs(r["amount"]), 2)
            t_val = r["type"] if r["type"] else "expense"
            r_desc = (r["description"] or "").strip().lower()
            canon_k = BankImportService.extract_canonical_merchant_key(r_desc)
            
            existing_signatures.add((d_val, a_val, r_desc[:30]))
            existing_signatures.add((d_val, a_val, canon_k))
            existing_signatures.add((d_val, a_val, t_val)) # Mismo día, importe y tipo

        analyzed_items = []
        total_income = 0.0
        total_expense = 0.0

        for idx, item in enumerate(rows_data):
            amt = item["amount"]
            tx_type = "income" if amt > 0 else "expense"
            abs_amount = round(abs(amt), 2)
            raw_desc = item["description"]

            user_rule = apply_user_categorization_rules(raw_desc, tx_type)
            if user_rule:
                category = user_rule["category"]
                final_desc = user_rule["clean_description"] or raw_desc
                rule_matched = True
                rule_rec = bool(user_rule.get("mark_recurrent"))
            else:
                category = auto_detect_category(raw_desc, tx_type)
                final_desc = raw_desc
                rule_matched = False
                rule_rec = False

            canon_item_k = BankImportService.extract_canonical_merchant_key(raw_desc)
            sig_exact = (item["date"], abs_amount, raw_desc[:30].lower())
            sig_canon = (item["date"], abs_amount, canon_item_k)
            sig_amount_type = (item["date"], abs_amount, tx_type)

            # Se considera duplicado si coincide exactamente, semánticamente o en importe/fecha/tipo existente
            is_duplicate = (sig_exact in existing_signatures or sig_canon in existing_signatures or sig_amount_type in existing_signatures)

            # Detección heurística inicial de recurrencia
            desc_l = raw_desc.lower()
            is_recurring = rule_rec or any(kw in desc_l for kw in ["alquiler", "hipoteca", "comunidad", "nomina", "nómina", "sueldo", "endesa", "iberdrola", "naturgy", "netflix", "spotify", "gimnasio", "basic-fit", "fibra", "vodafone", "movistar", "orange"])

            if tx_type == "income":
                total_income += abs_amount
            else:
                total_expense += abs_amount

            analyzed_items.append({
                "id": idx,
                "date": item["date"],
                "description": final_desc,
                "original_description": raw_desc,
                "amount": abs_amount,
                "type": tx_type,
                "category": category,
                "is_duplicate": is_duplicate,
                "is_recurring": is_recurring,
                "rule_matched": rule_matched,
                "ai_enriched": False,
                "selected": not is_duplicate
            })

        return {
            "success": True,
            "filename": filename,
            "target_account_id": target_account_id,
            "total_found": len(analyzed_items),
            "duplicates_detected": sum(1 for i in analyzed_items if i["is_duplicate"]),
            "recurrent_detected": sum(1 for i in analyzed_items if i.get("is_recurring")),
            "total_income": round(total_income, 2),
            "total_expense": round(total_expense, 2),
            "detected_balance": detected_balance,
            "items": analyzed_items
        }

    @staticmethod
    def extract_canonical_merchant_key(desc: str) -> str:
        """
        Fase 1: Extracción Léxica y Normalización Semántica de Comercios.
        Transforma cadenas bancarias sucias o repetitivas en una clave canónica única.
        Ejemplos:
          'COMPRA DIA RETAIL S.A. 28014 MADRID' -> 'DIA RETAIL'
          'COMPRA DIA RETAIL S.A. 28001 MADRID' -> 'DIA RETAIL'
          'Traspaso interno recibido Alquiler de Septiembre' -> 'ALQUILER'
          'Traspaso interno recibido Alquiler de Octubre' -> 'ALQUILER'
          'Traspaso interno recibido Paga Septiembre' -> 'PAGA'
          'Transferencia emitida periódica' -> 'TRANSFERENCIA PERIODICA'
        """
        if not desc:
            return "GENERAL"

        # Quitar acentos para uniformidad léxica
        d = desc
        replacements = (
            ("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u"),
            ("Á", "A"), ("É", "E"), ("Í", "I"), ("Ó", "O"), ("Ú", "U")
        )
        for a, b in replacements:
            d = d.replace(a, b)
        d = d.upper().strip()

        # Detección inmediata de transferencias periódicas
        if any(k in d for k in ["TRANSFERENCIA EMITIDA PERIODICA", "TRANSFERENCIA PERIODICA", "TRF PERIODICA", "TRANSFERENCIA RECURRENTE"]):
            return "TRANSFERENCIA PERIODICA"

        # Prefijos bancarios comunes
        prefixes = [
            r"^COMPRA\s+(EN\s+|CON\s+TARJETA\s+)?",
            r"^PAGO\s+(EN\s+|CON\s+TARJETA\s+|TPV\s+|COMERCIO\s+)?",
            r"^RECIBO\s+(DE\s+|DOMICILIADO\s+)?",
            r"^ADEUDO\s+(DOMICILIADO\s+)?",
            r"^TRASPASO\s+INTERNO\s+(RECIBIDO\s+|EMITIDO\s+)?",
            r"^TRASPASO\s+(EMITIDO\s+A\s+|RECIBIDO\s+DE\s+|EMITIDO\s+|RECIBIDO\s+)?",
            r"^TRANSFERENCIA\s+(EMITIDA\s+|RECIBIDA\s+)?",
            r"^BIZUM\s+(RECIBIDO\s+DE\s+|EMITIDO\s+A\s+|PAGO\s+)?"
        ]
        for p in prefixes:
            d = re.sub(p, "", d, flags=re.IGNORECASE).strip()

        # Deduplicar meses y años para unificar gastos mensuales recurrentes
        # (ej. 'Alquiler Septiembre' y 'Alquiler Octubre' se unifican en 'ALQUILER')
        d = re.sub(r"\b(DE\s+)?(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\b", "", d, flags=re.IGNORECASE).strip()
        d = re.sub(r"\b(202[0-9]|19[0-9]{2})\b", "", d).strip()

        # Formas societarias (S.A., S.L., etc.)
        d = re.sub(r"\b(S\.?A\.?U?|S\.?L\.?U?|SOCIEDAD ANONIMA|SOCIEDAD LIMITADA|SL|SA)\b", "", d, flags=re.IGNORECASE).strip()

        # Ciudades y regiones frecuentes al final del texto TPV
        d = re.sub(r"\b(MADRID|BARCELONA|VALENCIA|SEVILLA|MALAGA|BILBAO|ZARAGOZA|ESP|ESPANA|ES)\b", "", d, flags=re.IGNORECASE).strip()

        # Códigos postales, números largos y códigos de terminal
        d = re.sub(r"\b\d{4,}\b", "", d).strip()
        d = re.sub(r"[*#]\w+", "", d).strip()

        # Puntuación y espacios residuales
        d = re.sub(r"[.,;:\-_/\\]+$", "", d).strip()
        d = re.sub(r"^[.,;:\-_/\\]+", "", d).strip()
        d = re.sub(r"\s+", " ", d).strip()

        return d if d else "GENERAL"

    @staticmethod
    def synthesize_clean_title(desc: str) -> str:
        """
        Sintetiza de forma inteligente conceptos bancarios largos, caóticos o farragosos,
        extrayendo el nombre comercial limpio o motivo principal en 2-4 palabras concisas.
        Ejemplos:
          'COMPRA CON TARJETA 4509 23/11 MERCADONA S.A. TICKET 98234' -> 'Mercadona'
          'RECIBO ENDESA ENERGIA XXI SLU CONTRATO 0092837492' -> 'Endesa Energía'
          'PAGO EN TPV 92837 SPOTIFY AB STOCKHOLM' -> 'Spotify'
          'TRANSFERENCIA EMITIDA ALQUILER PISO NOVIEMBRE 2026' -> 'Alquiler Vivienda'
          'ABONO NOMINA TECH SOLUTIONS IBERIA SL' -> 'Nómina Tech Solutions'
        """
        if not desc:
            return "Movimiento"

        d = desc.strip()
        d_lower = d.lower()

        # Detecciones rápidas de comercios y marcas frecuentes
        if "mercadona" in d_lower:
            return "Mercadona"
        if "carrefour" in d_lower:
            return "Carrefour"
        if "lidl" in d_lower:
            return "Lidl"
        if "alcampo" in d_lower:
            return "Alcampo"
        if "consum" in d_lower:
            return "Consum"
        if any(k in d_lower for k in ["dia %", "supermercados dia", "dia supermercado"]) or d_lower.startswith("dia "):
            return "Supermercados Dia"
        if "netflix" in d_lower:
            return "Netflix"
        if "spotify" in d_lower:
            return "Spotify"
        if any(k in d_lower for k in ["prime video", "amazon prime"]):
            return "Amazon Prime"
        if "amazon" in d_lower:
            return "Amazon"
        if "endesa" in d_lower:
            return "Endesa Energía"
        if "iberdrola" in d_lower:
            return "Iberdrola"
        if "naturgy" in d_lower:
            return "Naturgy"
        if "digi" in d_lower:
            return "Digi Mobil"
        if "movistar" in d_lower or "telefonica" in d_lower:
            return "Movistar"
        if "vodafone" in d_lower:
            return "Vodafone"
        if "orange" in d_lower:
            return "Orange"

        # 1. Eliminar prefijos bancarios típicos
        prefixes = [
            r"^(?:COMPRA\s+(?:EN\s+|CON\s+TARJETA\s+)?|PAGO\s+(?:EN\s+|CON\s+TARJETA\s+|TPV\s+|COMERCIO\s+)?|RECIBO\s+(?:DE\s+|DOMICILIADO\s+)?|ADEUDO\s+(?:DOMICILIADO\s+)?|TRASPASO\s+(?:INTERNO\s+|EMITIDO\s+A\s+|RECIBIDO\s+DE\s+|EMITIDO\s+|RECIBIDO\s+)?|TRANSFERENCIA\s+(?:EMITIDA\s+|RECIBIDA\s+)?|BIZUM\s+(?:RECIBIDO\s+DE\s+|EMITIDO\s+A\s+|PAGO\s+)?|CARGO\s+POR\s+|ABONO\s+(?:DE\s+|POR\s+)?|TRF\.?\s+|OPR\.?\s+)",
        ]
        for p in prefixes:
            d = re.sub(p, "", d, flags=re.IGNORECASE).strip()

        # 2. Eliminar referencias de tarjeta, TPV, autorización, contrato y ticket
        d = re.sub(r"\b(?:TARJETA|TARJ|TPV|AUT|AUTORIZACION|REF|TICKET|FRA|CONTRATO|DOC)\b[:\s#\d]*", "", d, flags=re.IGNORECASE).strip()

        # 3. Eliminar fechas (ej. 23/11/2026, 23-11, 23.11.26)
        d = re.sub(r"\b\d{1,2}[/\-\.]\d{1,2}(?:[/\-\.]\d{2,4})?\b", "", d).strip()

        # 4. Eliminar números largos (> 3 dígitos) o códigos con asteriscos
        d = re.sub(r"\b\d{4,}\b", "", d).strip()
        d = re.sub(r"[*#]\w+", "", d).strip()

        # 5. Formas societarias (S.A., S.L., etc.)
        d = re.sub(r"\b(?:S\.?A\.?U?|S\.?L\.?U?|SOCIEDAD ANONIMA|SOCIEDAD LIMITADA)\b", "", d, flags=re.IGNORECASE).strip()

        # 6. Ciudades frecuentes al final de strings bancarios
        d = re.sub(r"\b(?:MADRID|BARCELONA|VALENCIA|SEVILLA|MALAGA|BILBAO|ZARAGOZA|ESP|ESPANA|ES)\b", "", d, flags=re.IGNORECASE).strip()

        # 7. Puntuación y espacios
        d = re.sub(r"[.,;:\-_/\\#]+$", "", d).strip()
        d = re.sub(r"^[.,;:\-_/\\#]+", "", d).strip()
        d = re.sub(r"\s+", " ", d).strip()

        # 8. Casos semánticos: Nómina y Alquiler
        d_lower_cleaned = d.lower()
        if "nomina" in d_lower_cleaned or "nómina" in d_lower_cleaned:
            cleaned_entity = re.sub(r"\b(?:de\s+)?(?:la\s+)?(?:nomina|nómina)\b", "", d, flags=re.IGNORECASE).strip()
            d = f"Nómina {cleaned_entity}".strip() if cleaned_entity else "Nómina Salario"
        elif "alquiler" in d_lower_cleaned:
            cleaned_loc = re.sub(r"\b(?:de\s+)?(?:el\s+)?alquiler\b", "", d, flags=re.IGNORECASE).strip()
            d = f"Alquiler {cleaned_loc}".strip() if cleaned_loc else "Alquiler Vivienda"

        # 9. Limitar a un título sintético de 3-4 palabras máximo
        words = d.split()
        if len(words) > 4:
            d = " ".join(words[:4])

        # Eliminar preposiciones o artículos sueltos residuales al final
        d = re.sub(r"\b(?:de|del|en|la|el|los|las|y)\s*$", "", d, flags=re.IGNORECASE).strip()

        # 10. Formato Title Case si contiene palabras en MAYÚSCULAS
        # Convertir a Title Case conservando acentos
        if any(w.isupper() and len(w) > 1 for w in words):
            d = d.title()

        return d if d and len(d) > 1 else (desc[:30] if desc else "Movimiento")

    @staticmethod
    def ai_enrich_transactions(items: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Clasificación Inteligente Acelerada mediante Deduplicación Semántica Previa:
        1. Extrae los comercios y conceptos únicos (~15-20 en un extracto de 100 movimientos).
        2. Realiza 1 ÚNICA llamada a Ollama (aura-finance:8b) clasificando en lote todos los comercios únicos en ~3 segundos.
        3. Realiza el mapeo inverso instantáneo en memoria a los 100 movimientos.
        4. Detecta duplicados en milisegundos y aplica reglas heurísticas de refuerzo.
        """
        if not items:
            return {"success": True, "items": [], "summary": "No hay movimientos para analizar.", "recurrent_count": 0}

        # Asegurar ID y preservar descripción original
        for idx, it in enumerate(items):
            if "id" not in it:
                it["id"] = idx
            if "original_description" not in it:
                it["original_description"] = it.get("description", "")

        valid_categories = [
            "Vivienda", "Alimentación", "Suministros", "Transporte",
            "Restauración / Ocio", "Suscripciones", "Salud / Farmacia",
            "Nómina", "Ingresos Varios", "Inversión", "General"
        ]

        # FASE 1: EXTRACCIÓN LÉXICA Y DEDUPLICACIÓN DE COMERCIOS
        # En 100 movimientos, 80 son compras repetidas (ej. 15 compras Dia, 4 Endesa, 3 Alquiler)
        merchants_dict: Dict[str, Dict[str, Any]] = {}
        rule_resolved_count = 0
        for it in items:
            raw_desc = it.get("original_description") or it.get("description", "")
            user_rule = apply_user_categorization_rules(raw_desc, it.get("type", "expense"))
            if user_rule:
                it["category"] = user_rule["category"]
                if user_rule.get("clean_description"):
                    it["description"] = user_rule["clean_description"]
                if user_rule.get("mark_recurrent"):
                    it["is_recurring"] = True
                it["rule_matched"] = True
                it["ai_enriched"] = False
                rule_resolved_count += 1
                continue

            canon_key = BankImportService.extract_canonical_merchant_key(raw_desc)
            it["canonical_key"] = canon_key

            if canon_key not in merchants_dict:
                merchants_dict[canon_key] = {
                    "key": canon_key,
                    "sample_raw": raw_desc,
                    "type": it.get("type", "expense"),
                    "amounts": [float(it.get("amount", 0.0))],
                    "count": 1
                }
            else:
                merchants_dict[canon_key]["count"] += 1
                merchants_dict[canon_key]["amounts"].append(float(it.get("amount", 0.0)))

        unique_merchants = list(merchants_dict.values())
        logger.info(
            f"Deduplicación semántica: {len(items)} movs -> {rule_resolved_count} resueltos por reglas, {len(unique_merchants)} comercios únicos para IA"
        )
        if not unique_merchants:
            return {
                "success": True,
                "items": items,
                "summary": f"{rule_resolved_count} movimiento(s) clasificados instantáneamente por tus reglas automáticas.",
                "recurrent_count": sum(1 for x in items if x.get("is_recurring")),
            }

        # FASE 2: BATCH PROMPTING A LA IA (Strata OpenAI-compatible)
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT value FROM settings WHERE key = 'ollama_url';")
        r_url = cursor.fetchone()
        ai_url = (r_url[0] if r_url else "http://127.0.0.1:18501/v1").rstrip("/")
        cursor.execute("SELECT value FROM settings WHERE key = 'ollama_model';")
        r_mod = cursor.fetchone()
        ai_model = r_mod[0] if r_mod else "qwen4-35b-a3b-compact"
        cursor.execute("SELECT value FROM settings WHERE key = 'ai_api_key';")
        r_key = cursor.fetchone()
        ai_api_key = r_key[0] if r_key and r_key[0] else "strata"
        conn.close()

        # Migración al vuelo si la BD aún conservaba los valores antiguos de Ollama
        if "11434" in ai_url:
            ai_url = "http://127.0.0.1:18501/v1"
        elif not ai_url.endswith("/v1"):
            ai_url = f"{ai_url}/v1"
        if ai_model in ("aura-finance:8b", "qwen3:8b"):
            ai_model = "qwen4-35b-a3b-compact"

        resolved_merchants_map: Dict[str, Dict[str, Any]] = {}
        ai_summary = ""

        # Preparar payload compacto de comercios únicos (15-20 elementos)
        prompt_merchants = []
        for idx, m in enumerate(unique_merchants):
            avg_amt = round(sum(m["amounts"]) / max(1, len(m["amounts"])), 2)
            prompt_merchants.append({
                "id": idx,
                "key": m["key"],
                "sample": m["sample_raw"][:50],
                "type": m["type"],
                "count": m["count"],
                "avg_amount": avg_amt
            })

        prompt_user = (
            f"Sintetiza y clasifica estos {len(prompt_merchants)} conceptos y comercios bancarios de un extracto en España:\n"
            f"{json.dumps(prompt_merchants, ensure_ascii=False)}\n\n"
            "Para cada elemento, genera:\n"
            "1. 'clean_title': Nombre comercial o concepto SINTÉTICO, LIMPIO y CONCISO (2-4 palabras máximo). Elimina prefijos bancarios ('Compra tarjeta', 'Recibo de', 'Adeudo', 'Trf'), códigos TPV, números de contrato/factura y formas societarias ('S.L.', 'S.A.', 'S.L.U.').\n"
            "   Ejemplos de síntesis:\n"
            "   - 'COMPRA CON TARJETA 4509 23/11 MERCADONA S.A. TICKET 98234' -> 'Mercadona'\n"
            "   - 'RECIBO ENDESA ENERGIA XXI SLU CONTRATO 0092837492' -> 'Endesa Energía'\n"
            "   - 'TRANSF. EMITIDA ALQUILER PISO JULIO JAVIER PEREZ' -> 'Alquiler Vivienda'\n"
            "   - 'ABONO NOMINA TECH SOLUTIONS IBERIA SL' -> 'Nómina Tech Solutions'\n"
            "   - 'PAGO EN TPV 92837 SPOTIFY AB STOCKHOLM SE' -> 'Spotify'\n"
            "   - 'RESTAURANTE EL BARRIL DE LAS LETRAS MADRID' -> 'Restaurante El Barril'\n"
            "2. 'category': Elige estrictamente una de: Vivienda, Alimentación, Suministros, Transporte, Restauración / Ocio, Suscripciones, Salud / Farmacia, Nómina, Ingresos Varios, Inversión, General.\n"
            "3. 'is_recurring': true si es un gasto o ingreso periódico mensual (alquiler, nómina, luz, agua, fibra, suscripciones). false si es compra puntual.\n"
            "4. 'reason': Justificación de 2 a 4 palabras.\n\n"
            "Devuelve EXCLUSIVAMENTE este formato JSON:\n"
            "{\n"
            '  "merchants": [\n'
            '    {"id": 0, "clean_title": "Mercadona", "category": "Alimentación", "is_recurring": false, "reason": "Supermercado"}\n'
            "  ],\n"
            '  "summary": "Resumen en 1 frase de los gastos fijos mensuales detectados."\n'
            "}"
        )

        payload = {
            "model": ai_model,
            "messages": [
                {
                    "role": "system",
                    "content": "Eres el Auditor Contable Forense y Clasificador Experto en Banca de España de Aura Vault. Devuelve inmediatamente el objeto JSON exacto, sin preámbulos ni reflexiones."
                },
                {
                    "role": "user",
                    "content": prompt_user
                }
            ],
            "stream": False,
            "temperature": 0.1,
            "top_p": 0.9,
            "max_tokens": 2048,
        }

        try:
            import urllib.request
            from services.ollama_service import strip_think_tags

            req = urllib.request.Request(
                f"{ai_url}/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {ai_api_key}",
                    "Content-Type": "application/json",
                }
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                resp_data = json.loads(resp.read().decode("utf-8"))
                choices = resp_data.get("choices") or []
                content_str = choices[0].get("message", {}).get("content", "") if choices else ""
                content_str = strip_think_tags(content_str).strip()
                if "```" in content_str:
                    m_json = re.search(r"```(?:json)?\s*([\s\S]*?)```", content_str)
                    if m_json:
                        content_str = m_json.group(1).strip()
                if not content_str.startswith("{"):
                    first_brace = content_str.find("{")
                    last_brace = content_str.rfind("}")
                    if first_brace != -1 and last_brace > first_brace:
                        content_str = content_str[first_brace:last_brace + 1]
                parsed = json.loads(content_str)

                raw_summary = parsed.get("summary")
                if isinstance(raw_summary, str):
                    ai_summary = raw_summary.strip()
                elif isinstance(raw_summary, dict):
                    # Si la IA devolvió un objeto estructurado en lugar de un string, extraer el texto
                    parts = []
                    for k in ["description", "overview", "summary", "analisis", "analysis", "text", "mensaje", "message", "diagnostico", "detalle"]:
                        v = raw_summary.get(k)
                        if isinstance(v, str) and v.strip():
                            parts.append(v.strip())
                    if parts:
                        ai_summary = " ".join(parts)
                    else:
                        str_vals = [f"{k}: {v}" for k, v in raw_summary.items() if isinstance(v, (str, int, float))]
                        ai_summary = " • ".join(str_vals) if str_vals else ""
                elif isinstance(raw_summary, list):
                    ai_summary = " ".join(str(x) for x in raw_summary if x)
                else:
                    ai_summary = str(raw_summary).strip() if raw_summary else ""

                for entry in parsed.get("merchants", []):
                    mid = entry.get("id")
                    if mid is not None and 0 <= int(mid) < len(prompt_merchants):
                        k = prompt_merchants[int(mid)]["key"]
                        resolved_merchants_map[k] = entry
        except Exception as e:
            logger.warning(f"Error o timeout llamando a Ollama ({e}). Aplicando motor de reglas de refuerzo.")

        # FASE 3: MAPEO INVERSO EN SERVIDOR A LAS 100 TRANSACCIONES (EN MEMORIA <1ms)
        updated_count = 0
        recurrent_count = 0

        # Rastrear posibles duplicados por (fecha, importe, naturaleza, concepto_limpio)
        seen_keys = set()

        for it in items:
            c_key = it.get("canonical_key", "")
            ai_data = resolved_merchants_map.get(c_key)

            if ai_data:
                c_title = ai_data.get("clean_title")
                cat = ai_data.get("category")
                rec = ai_data.get("is_recurring", False)
                reason = ai_data.get("reason", "")

                # Aplicar la síntesis inteligente de la IA
                if c_title and len(c_title.strip()) > 1:
                    it["description"] = c_title.strip()
                else:
                    it["description"] = BankImportService.synthesize_clean_title(it.get("original_description") or it.get("description", ""))

                if cat and cat in valid_categories:
                    it["category"] = cat
                it["is_recurring"] = bool(rec)
                it["ai_enriched"] = True
                it["ai_reason"] = reason
                updated_count += 1
            else:
                # Reglas heurísticas de refuerzo: síntesis algorítmica de título limpio
                it["description"] = BankImportService.synthesize_clean_title(it.get("original_description") or it.get("description", ""))

                raw_l = (it.get("original_description") or it.get("description", "")).lower()
                if any(k in raw_l for k in ["alquiler", "periodica", "periódica", "comunidad", "hipoteca", "renta"]):
                    it["category"] = "Vivienda"
                    it["is_recurring"] = True
                elif any(k in raw_l for k in ["nomina", "nómina", "salario", "sueldo", "paga"]):
                    it["category"] = "Nómina"
                    it["is_recurring"] = True
                elif any(k in raw_l for k in ["gas y luz", "luz y gas", "endesa", "iberdrola", "naturgy", "agua", "digi", "movistar", "vodafone", "orange", "fibra"]):
                    it["category"] = "Suministros"
                    it["is_recurring"] = True
                elif any(k in raw_l for k in ["dia", "mercadona", "carrefour", "lidl", "alcampo", "consum", "supermercado", "comida"]):
                    it["category"] = "Alimentación"
                    it["is_recurring"] = False
                elif any(k in raw_l for k in ["autocares", "renfe", "metro", "bus", "gasolinera", "repsol", "cepsa"]):
                    it["category"] = "Transporte"
                    it["is_recurring"] = False
                elif any(k in raw_l for k in ["netflix", "spotify", "gym", "basic-fit", "gimnasio"]):
                    it["category"] = "Suscripciones"
                    it["is_recurring"] = True

                it["ai_enriched"] = True
                updated_count += 1

            if it.get("is_recurring"):
                recurrent_count += 1

            # Detección de posibles cobros duplicados idénticos en la misma fecha o importe
            dup_fingerprint = (it.get("date"), round(float(it.get("amount", 0)), 2), it.get("type"), it.get("description"))
            if dup_fingerprint in seen_keys:
                it["duplicate_warning"] = True
                it["is_duplicate"] = True
                it["selected"] = False
            else:
                seen_keys.add(dup_fingerprint)

        if not ai_summary or not isinstance(ai_summary, str) or not ai_summary.strip() or ai_summary.strip() in ("{}", "[]", "None", "[object Object]", "[object object]"):
            final_summary = (
                f"Se han categorizado y enriquecido con éxito {len(items)} movimientos mediante deduplicación semántica ({len(unique_merchants)} conceptos únicos analizados), detectando {recurrent_count} gasto(s) e ingreso(s) recurrentes."
            )
        else:
            final_summary = ai_summary.strip()
            if final_summary in ("[object Object]", "[object object]"):
                final_summary = (
                    f"Se han categorizado y enriquecido con éxito {len(items)} movimientos mediante deduplicación semántica ({len(unique_merchants)} conceptos únicos analizados), detectando {recurrent_count} gasto(s) e ingreso(s) recurrentes."
                )

        return {
            "success": True,
            "items": items,
            "summary": final_summary,
            "recurrent_count": recurrent_count,
            "updated_count": updated_count,
            "unique_merchants_count": len(unique_merchants)
        }

    @staticmethod
    def commit_import(account_id: int, items: List[Dict[str, Any]], set_balance: Optional[float] = None) -> Dict[str, Any]:
        """Inserta definitivamente las transacciones seleccionadas y actualiza el saldo de la cuenta."""
        if not items:
            return {"success": False, "error": "No hay transacciones para importar"}

        conn = get_connection()
        cursor = conn.cursor()

        imported_count = 0
        balance_delta = 0.0

        for item in items:
            tx_type = item.get("type", "expense")
            amount = float(item.get("amount", 0.0))
            category = item.get("category", "General")
            description = item.get("description", "Movimiento importado")
            date_val = item.get("date", datetime.now().strftime("%Y-%m-%d"))

            cursor.execute("""
                INSERT INTO transactions (account_id, type, amount, category, description, date)
                VALUES (?, ?, ?, ?, ?, ?);
            """, (account_id, tx_type, amount, category, description, date_val))

            if tx_type == "income":
                balance_delta += amount
            else:
                balance_delta -= amount

            imported_count += 1

        # Si se solicita ajustar el saldo al saldo exacto detectado en el extracto bancario
        if set_balance is not None:
            cursor.execute("UPDATE accounts SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;", (float(set_balance), account_id))
        else:
            # Actualizar saldo acumulado sumando el balance_delta de las transacciones
            cursor.execute("UPDATE accounts SET balance = balance + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;", (balance_delta, account_id))

        conn.commit()
        conn.close()

        return {
            "success": True,
            "imported_count": imported_count,
            "balance_delta": round(balance_delta, 2),
            "updated_balance": round(set_balance, 2) if set_balance is not None else None
        }

bank_importer = BankImportService()
