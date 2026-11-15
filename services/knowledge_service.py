import os
import glob
from typing import List, Dict, Optional

KNOWLEDGE_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "knowledge")

# Mapeo de identificadores de skills de la UI con los archivos de conocimiento y sus temáticas
SKILL_DOCUMENT_MAPPING = {
    "tax_spain": {
        "file": "fiscalidad_inversiones_espana.md",
        "title": "Fiscalidad de Inversiones y Ahorro en España (IRPF 2026)",
        "priority_keywords": [
            "irpf", "impuesto", "hacienda", "fiscal", "plusvalia", "ganancia", "perdida",
            "compensar", "traspaso", "fondo", "tramos", "tributa", "cripto", "bitcoin", 
            "fifo", "modelo 721", "retencion", "doble imposicion", "pensiones", "deduccion"
        ]
    },
    "math_finance": {
        "file": "estrategia_carteras_broker.md",
        "title": "Matemática Financiera, Bogleheads y Estrategia Cuantitativa",
        "priority_keywords": [
            "inversion", "cartera", "rebalanceo", "bogle", "dca", "etf", "vwce", "sharpe",
            "riesgo", "volatilidad", "acciones", "comision", "rentabilidad", "cagr", "broker",
            "drawdown", "regla del 72", "asset allocation", "ter"
        ]
    },
    "treasury_budget": {
        "file": "gestion_tesoreria_presupuestos.md",
        "title": "Gestión de Tesorería, Presupuesto 50/30/20 y Fondo de Emergencia",
        "priority_keywords": [
            "ahorro", "gasto", "emergencia", "presupuesto", "deposito", "tae", "liquidez",
            "boveda", "50/30/20", "sueldo", "nomina", "recibo", "tesoreria", "runway", "deuda"
        ]
    },
    "fundamental_analysis": {
        "file": "analisis_empresarial_fundamental.md",
        "title": "Análisis Fundamental y Métricas Corporativas",
        "priority_keywords": [
            "per", "ebitda", "fcf", "free cash flow", "roe", "roic", "payout", "dividendo",
            "margen", "deuda neta", "value trap", "analisis fundamental", "balance"
        ]
    }
}

class KnowledgeService:
    def __init__(self, knowledge_dir: str = KNOWLEDGE_DIR):
        self.knowledge_dir = knowledge_dir
        self.documents: Dict[str, str] = {}
        self.reload_documents()

    def reload_documents(self):
        """Carga y almacena en memoria todos los documentos markdown de la base de conocimientos."""
        self.documents = {}
        if not os.path.exists(self.knowledge_dir):
            return

        for filepath in glob.glob(os.path.join(self.knowledge_dir, "*.md")):
            filename = os.path.basename(filepath)
            try:
                with open(filepath, "r", encoding="utf-8") as f:
                    self.documents[filename] = f.read()
            except Exception as e:
                print(f"[KnowledgeService] Error leyendo {filename}: {e}")

    def _extract_relevant_sections(self, content: str, query_lower: str, max_chars: int = 4000) -> str:
        """Divide el documento en secciones por encabezados y extrae las más relevantes a la consulta."""
        raw_sections = content.split("\n## ")
        if len(raw_sections) <= 1:
            return content[:max_chars]

        scored_sections = []
        words = [w for w in query_lower.split() if len(w) > 3]

        for idx, sec in enumerate(raw_sections):
            sec_text = ("## " + sec) if idx > 0 else sec
            score = 0
            sec_lower = sec_text.lower()
            for w in words:
                if w in sec_lower:
                    score += 2
            scored_sections.append((score, idx, sec_text))

        # Si hay secciones con coincidencia directa, seleccionarlas primero
        if any(s[0] > 0 for s in scored_sections):
            scored_sections.sort(key=lambda x: (x[0], -x[1]), reverse=True)
            chosen = []
            cur_len = 0
            for _, _, sec_text in scored_sections:
                if cur_len + len(sec_text) <= max_chars:
                    chosen.append(sec_text)
                    cur_len += len(sec_text)
            if chosen:
                return "\n\n".join(chosen)

        return content[:max_chars]

    def get_relevant_knowledge(
        self, 
        query: str, 
        active_skills: Optional[List[str]] = None, 
        max_chars: int = 6500
    ) -> str:
        """
        Extrae los fragmentos más relevantes y rigurosos de la base de conocimiento local,
        respetando las skills activas en la interfaz y ponderando los términos de la consulta.
        """
        query_lower = query.lower()
        matched_chunks = []

        # Si no se especifican skills o viene vacío, activar las principales por defecto
        if not active_skills:
            active_skills = ["tax_spain", "math_finance", "treasury_budget", "fundamental_analysis"]

        # Filtrar documentos permitidos según las skills activadas por el usuario
        allowed_files = set()
        for skill_key in active_skills:
            skill_info = SKILL_DOCUMENT_MAPPING.get(skill_key)
            if skill_info and skill_info["file"] in self.documents:
                allowed_files.add(skill_info["file"])

        # Si no coincidiera ninguno, permitir todos los disponibles en la carpeta
        if not allowed_files:
            allowed_files = set(self.documents.keys())

        # Puntuación por relevancia en relación con la consulta
        scored_docs = []
        for skill_key, skill_info in SKILL_DOCUMENT_MAPPING.items():
            fname = skill_info["file"]
            if fname not in allowed_files or fname not in self.documents:
                continue

            content = self.documents[fname]
            score = 0
            for kw in skill_info["priority_keywords"]:
                if kw in query_lower:
                    score += 2

            # Bonificación si la skill fue seleccionada explícitamente por el usuario
            if skill_key in active_skills:
                score += 1

            scored_docs.append((score, skill_info["title"], fname, content))

        # Ordenar por mayor puntuación
        scored_docs.sort(key=lambda x: x[0], reverse=True)

        for _, title, fname, content in scored_docs[:2]:
            extracted_sec = self._extract_relevant_sections(content, query_lower, max_chars=3200)
            matched_chunks.append(f"#### [{title}]\n{extracted_sec.strip()}")

        combined = "\n\n---\n\n".join(matched_chunks)
        if len(combined) > max_chars:
            combined = combined[:max_chars] + "\n\n*(Extracto normativo financiero sintetizado para contexto)*"

        return combined

knowledge_service = KnowledgeService()
knowledge_svc = knowledge_service

if __name__ == "__main__":
    ks = KnowledgeService()
    print(f"Cargados {len(ks.documents)} documentos de conocimiento.")
    res = ks.get_relevant_knowledge("¿Cómo compenso pérdidas de acciones con dividendos en IRPF?", active_skills=["tax_spain"])
    print("\n--- Resultado de Búsqueda Fiscal ---")
    print(res[:600])
