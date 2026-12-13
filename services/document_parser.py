import os
import io
import csv
import logging
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

def parse_currency_amount(val_str: str) -> Optional[float]:
    """Convierte cadenas con formatos '1.250,50', '2800.50', '-142,30 €', etc. a float confiable."""
    if not val_str:
        return None
    s = str(val_str).strip().replace("€", "").replace("$", "").replace("£", "").replace(" ", "")
    if not s:
        return None
    # Manejar formatos mixtos de miles y decimales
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
        return float(s)
    except ValueError:
        return None

class DocumentParserService:
    """
    Servicio de extracción y estructuración de documentos financieros:
    Extractos bancarios (PDF, CSV, Excel), balances, recibos, facturas y carteras.
    """

    @staticmethod
    def parse_pdf(file_bytes: bytes, filename: str = "documento.pdf") -> Dict[str, Any]:
        """Extrae texto y estructura de un extracto o informe bancario/fiscal en PDF."""
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
            num_pages = len(reader.pages)
            extracted_pages = []

            for idx, page in enumerate(reader.pages):
                text = page.extract_text() or ""
                # Limpiar saltos de línea caóticos
                lines = [line.strip() for line in text.splitlines() if line.strip()]
                clean_page = "\n".join(lines)
                extracted_pages.append(f"--- [Página {idx + 1} de {num_pages}] ---\n{clean_page}")

            full_text = "\n\n".join(extracted_pages)
            preview = full_text[:400] + ("..." if len(full_text) > 400 else "")

            return {
                "success": True,
                "file_type": "pdf",
                "filename": filename,
                "pages": num_pages,
                "total_chars": len(full_text),
                "chars_extracted": len(full_text),
                "preview": preview,
                "text": full_text,
                "extracted_content": full_text
            }
        except Exception as e:
            logger.error(f"Error parseando PDF {filename}: {e}")
            return {
                "success": False,
                "file_type": "pdf",
                "filename": filename,
                "error": f"No se pudo extraer el texto del PDF: {str(e)}",
                "extracted_content": ""
            }

    @staticmethod
    def parse_csv(file_bytes: bytes, filename: str = "movimientos.csv") -> Dict[str, Any]:
        """
        Detecta delimitador, parsea transacciones y genera una tabla Markdown
        financiera limpia con balance de ingresos, gastos y número de registros.
        """
        try:
            # Probar decodificaciones comunes (utf-8, latin-1 / cp1252 para bancos españoles)
            text = None
            for encoding in ["utf-8-sig", "utf-8", "cp1252", "latin-1"]:
                try:
                    text = file_bytes.decode(encoding)
                    break
                except UnicodeDecodeError:
                    continue

            if text is None:
                text = file_bytes.decode("utf-8", errors="replace")

            # Detectar delimitador (punto y coma suele ser el estándar de bancos en España)
            sample = "\n".join([line for line in text.splitlines()[:10] if line.strip()])
            delimiter = ";"
            if sample.count(",") > sample.count(";"):
                delimiter = ","
            elif sample.count("\t") > sample.count(";"):
                delimiter = "\t"

            reader = csv.reader(io.StringIO(text), delimiter=delimiter)
            rows = [row for row in reader if any(field.strip() for field in row)]

            if not rows:
                return {
                    "success": False,
                    "file_type": "csv",
                    "filename": filename,
                    "error": "El archivo CSV está vacío.",
                    "extracted_content": ""
                }

            headers = [h.strip() for h in rows[0]]
            data_rows = rows[1:]

            # Generar tabla Markdown (máximo 60 filas para no colapsar contexto, pero con resumen)
            md_lines = []
            header_line = "| " + " | ".join(headers) + " |"
            sep_line = "| " + " | ".join(["---"] * len(headers)) + " |"
            md_lines.append(header_line)
            md_lines.append(sep_line)

            total_positive = 0.0
            total_negative = 0.0
            num_rows = len(data_rows)

            limit_rows = min(num_rows, 60)
            for r in data_rows[:limit_rows]:
                clean_cells = [cell.strip().replace("\n", " ").replace("|", "/") for cell in r]
                # rellenar celdas faltantes si la fila es corta
                while len(clean_cells) < len(headers):
                    clean_cells.append("")
                md_lines.append("| " + " | ".join(clean_cells[:len(headers)]) + " |")

            # Intentar buscar columna de importe para métricas
            for r in data_rows:
                for val in r:
                    f_val = parse_currency_amount(val)
                    if f_val is not None and f_val != 0.0:
                        if f_val > 0:
                            total_positive += f_val
                        else:
                            total_negative += f_val
                        break

            table_md = "\n".join(md_lines)
            summary_stats = f"**Resumen de Archivo CSV:** {num_rows} transacciones detectadas. Mostrando las primeras {limit_rows} filas."
            if total_positive > 0 or total_negative < 0:
                neto = total_positive + total_negative
                summary_stats += f" Total Entradas: +{total_positive:,.2f} € | Total Salidas: {total_negative:,.2f} € | Flujo Neto Estimado: {neto:,.2f} €."

            full_extracted = f"### [Datos Estructurados del Documento: {filename}]\n{summary_stats}\n\n{table_md}"
            if num_rows > limit_rows:
                full_extracted += f"\n\n*(Nota: El archivo contiene {num_rows - limit_rows} filas adicionales omitidas por brevedad)*"

            return {
                "success": True,
                "file_type": "csv",
                "filename": filename,
                "total_rows": num_rows,
                "preview": summary_stats,
                "extracted_content": full_extracted
            }
        except Exception as e:
            logger.error(f"Error parseando CSV {filename}: {e}")
            return {
                "success": False,
                "file_type": "csv",
                "filename": filename,
                "error": f"Error al procesar archivo CSV: {str(e)}",
                "extracted_content": ""
            }

    @staticmethod
    def parse_excel(file_bytes: bytes, filename: str = "hoja_calculo.xlsx") -> Dict[str, Any]:
        """Extrae pestañas y tablas de un archivo Microsoft Excel (.xlsx, .xls o HTML/CSV disfrazado)."""
        try:
            from services.bank_import_service import extract_tabular_rows
            clean_rows = extract_tabular_rows(file_bytes, filename)
            
            if not clean_rows:
                return {
                    "success": False,
                    "file_type": "excel",
                    "filename": filename,
                    "error": "No se encontraron datos o filas válidas en la hoja de cálculo.",
                    "extracted_content": ""
                }

            headers = [str(c or "").strip() for c in clean_rows[0]]
            md_table = []
            md_table.append("| " + " | ".join(headers) + " |")
            md_table.append("| " + " | ".join(["---"] * len(headers)) + " |")

            for r in clean_rows[1:60]: # Hasta 60 filas
                cells = [str(c if c is not None else "").replace("\n", " ").replace("|", "/").strip() for c in r]
                while len(cells) < len(headers):
                    cells.append("")
                md_table.append("| " + " | ".join(cells[:len(headers)]) + " |")

            full_text = f"### [Libro / Extracto Excel: {filename}]\n\n" + "\n".join(md_table)
            preview = f"Hoja de cálculo con {len(clean_rows) - 1} fila(s) de datos procesadas con éxito."

            return {
                "success": True,
                "file_type": "excel",
                "filename": filename,
                "sheets": ["Datos"],
                "preview": preview,
                "extracted_content": full_text
            }
        except Exception as e:
            logger.error(f"Error parseando Excel {filename}: {e}")
            return {
                "success": False,
                "file_type": "excel",
                "filename": filename,
                "error": f"Error al procesar Excel: {str(e)}",
                "extracted_content": ""
            }

    @staticmethod
    def parse_text(file_bytes: bytes, filename: str = "documento.txt") -> Dict[str, Any]:
        """Procesa archivos de texto plano o markdown."""
        try:
            for encoding in ["utf-8-sig", "utf-8", "cp1252", "latin-1"]:
                try:
                    text = file_bytes.decode(encoding)
                    break
                except UnicodeDecodeError:
                    continue
            else:
                text = file_bytes.decode("utf-8", errors="replace")

            clean_lines = [l.rstrip() for l in text.splitlines()]
            content = "\n".join(clean_lines[:300]) # Hasta 300 líneas
            return {
                "success": True,
                "file_type": "text",
                "filename": filename,
                "preview": content[:200] + "...",
                "extracted_content": f"### [Documento de Texto: {filename}]\n\n{content}"
            }
        except Exception as e:
            return {
                "success": False,
                "file_type": "text",
                "filename": filename,
                "error": str(e),
                "extracted_content": ""
            }

    @classmethod
    def parse_file(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """Enrutador automático según la extensión del archivo."""
        ext = os.path.splitext(filename)[1].lower()
        if ext == ".pdf":
            return cls.parse_pdf(file_bytes, filename)
        elif ext in [".csv", ".tsv"]:
            return cls.parse_csv(file_bytes, filename)
        elif ext in [".xlsx", ".xls"]:
            return cls.parse_excel(file_bytes, filename)
        elif ext in [".txt", ".json", ".log", ".md"]:
            return cls.parse_text(file_bytes, filename)
        else:
            return {
                "success": False,
                "file_type": "unknown",
                "filename": filename,
                "error": f"Formato no soportado: '{ext}'. Formatos admitidos: PDF, CSV, XLSX, TXT.",
                "extracted_content": ""
            }

document_parser = DocumentParserService()
