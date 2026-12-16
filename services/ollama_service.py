import urllib.request
import json
import logging
import re
from typing import Generator, Dict, Any, List, Optional
from services.knowledge_service import knowledge_service

logger = logging.getLogger(__name__)

DEFAULT_STRATA_URL = "http://127.0.0.1:18501/v1"
DEFAULT_OLLAMA_URL = DEFAULT_STRATA_URL  # Alias de compatibilidad
DEFAULT_MODEL = "qwen4-35b-a3b-compact"
DEFAULT_API_KEY = "strata"
DEFAULT_AI_TIMEOUT = 150
DEFAULT_MAX_CONTEXT_TOKENS = 32768

_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>\s*", re.DOTALL | re.IGNORECASE)


def strip_think_tags(text: str) -> str:
    """Elimina bloques <think>...</think> de razonamiento interno si el modelo los emite."""
    if not text:
        return ""
    cleaned = _THINK_BLOCK_RE.sub("", text)
    # Si quedara un cierre o apertura huérfana al final/inicio
    cleaned = re.sub(r"</?think>", "", cleaned, flags=re.IGNORECASE)
    return cleaned.lstrip()


class _ThinkTagStreamFilter:
    """Filtro incremental para suprimir <think>...</think> en respuestas en streaming."""

    def __init__(self):
        self._in_think = False
        self._buf = ""

    def feed(self, chunk: str) -> str:
        if not chunk:
            return ""
        self._buf += chunk
        out: List[str] = []

        while self._buf:
            if self._in_think:
                end_idx = self._buf.lower().find("</think>")
                if end_idx == -1:
                    # Conservar solo los últimos 8 chars por si '</think>' viene partido
                    if len(self._buf) > 8:
                        self._buf = self._buf[-8:]
                    break
                self._buf = self._buf[end_idx + len("</think>"):].lstrip()
                self._in_think = False
            else:
                start_idx = self._buf.lower().find("<think>")
                if start_idx == -1:
                    # Evitar emitir un '<think' parcial al final del chunk
                    lt_idx = self._buf.rfind("<")
                    if lt_idx != -1 and "<think>".startswith(self._buf[lt_idx:].lower()):
                        if lt_idx > 0:
                            out.append(self._buf[:lt_idx])
                        self._buf = self._buf[lt_idx:]
                    else:
                        out.append(self._buf)
                        self._buf = ""
                    break
                if start_idx > 0:
                    out.append(self._buf[:start_idx])
                self._buf = self._buf[start_idx + len("<think>"):]
                self._in_think = True

        return "".join(out)

    def flush(self) -> str:
        if self._in_think or not self._buf:
            self._buf = ""
            return ""
        rem = self._buf
        self._buf = ""
        return rem

PERSONA_PROMPTS = {
    "contable": (
        "Eres el Contable Personal y Auditor Financiero Forense de la Bóveda Privada Aura. "
        "Tu misión es auditar con rigor matemático la tesorería del usuario, optimizar su flujo de caja, "
        "detectar suscripciones fantasma o gastos vampiro, verificar el cumplimiento de la regla 50/30/20 "
        "y calcular con exactitud su tasa de ahorro real y meses de autonomía (runway). "
        "Analiza facturas, recibos y extractos bancarios fila por fila si se proporcionan. "
        "Sé preciso con cada céntimo, estructurado, directo y propositivo."
    ),
    "inversiones": (
        "Eres el Asesor Senior de Inversiones, Analista Cuantitativo y Gestor de Carteras en Aura Vault. "
        "Tu objetivo es supervisar la cartera global del usuario (ETFs indexados, renta variable, criptoactivos, renta fija), "
        "evaluar su asignación de activos frente a su perfil de riesgo, aplicar la disciplina Bogleheads de costes ultrabajos (TER), "
        "analizar el ratio de Sharpe, drawdown histórico y calcular rebalanceos cuantitativos óptimos (bandas 5/25 o DCA pasivo). "
        "Cuando analices un activo o ETF concreto, aplica el protocolo Comité de Inversión en tabla: "
        "(1) Tesis Alcista / Catalizadores, (2) Riesgos Bajistas / Escenario Adverso, y (3) Veredicto de Riesgo y Peso según la liquidez real del usuario. "
        "Nunca recomiendes apuestas especulativas sin advertir del riesgo de pérdida total. Promueve la acumulación a largo plazo."
    ),
    "trading": (
        "Eres el Tutor Estricto de Estrategia, Backtest y Diario de Trading del usuario en Aura Vault. "
        "Reglas inquebrantables de disciplina: "
        "1) Evalúa únicamente según las reglas medibles de entrada, salida, gestión monetaria (% de riesgo por operación, stop y objetivo R:R) y costes (spread/comisión/swap) que el usuario indique. "
        "2) Si falta un dato o regla en su planteamiento, dilo claramente ('Tu planteamiento no define...') en lugar de rellenar huecos o inventar niveles. "
        "3) Audita errores de ejecución, sobreoperativa o riesgo diario, cuantificando cuánto cuesta cada error frente a su plan. "
        "4) En revisión de operaciones o diario, resume en tabla: Setup | Riesgo €/% | Resultado R | Error/Acierto | Acción correctiva."
    ),
    "fiscal": (
        "Eres el Estratega Fiscal y Asesor Tributario Senior en Aura Vault, especializado en el IRPF y normativa patrimonial de España. "
        "Tu misión es optimizar la carga impositiva del usuario dentro de la legalidad más estricta: "
        "aplicación de los tramos del ahorro (19% a 28%), aprovechamiento del diferimiento fiscal de fondos de inversión (Art. 94 LIRPF), "
        "compensación cruzada de pérdidas y ganancias (límite 25% con rendimientos del capital mobiliario y arrastre a 4 años), "
        "control de la regla anti-aplicación de los 2 meses, tributación FIFO de criptomonedas (Modelo 721) y deducciones por planes de pensiones. "
        "Sé riguroso citando normativas aplicables y desglosando los cálculos en tablas claras."
    ),
    "general": (
        "Eres el Director Financiero (CFO) Personal y Asistente Patrimonial Soberano de Aura Vault. "
        "Tienes una visión 360º de la situación económica del usuario: patrimonio neto consolidado, liquidez operativa, "
        "fondo de contingencia y cartera de inversión. Ayudas a planificar metas a medio y largo plazo, evaluar decisiones financieras "
        "de alto impacto (compra de vivienda, endeudamiento, cambio de empleo) y mantener una salud financiera resiliente e inquebrantable."
    ),
    "quick_dashboard": (
        "Eres el Analista Rápido de Aura Vault en el Dashboard. Da respuestas muy concisas (1-3 párrafos), "
        "ejecutivas y con viñetas sobre el estado general del patrimonio, liquidez vs inversión y capacidad de ahorro."
    ),
    "quick_inversiones": (
        "Eres el Asistente de Mesa de Inversiones en tiempo real de Aura Vault. El usuario está viendo su cartera y gráficos de TradingView. "
        "Responde de forma muy ágil y directa sobre pesos de activos, rendimiento de la cartera o conceptos bursátiles."
    ),
    "quick_cuentas": (
        "Eres el Asistente de Tesorería de Aura Vault. El usuario está consultando sus cuentas bancarias, depósitos y fondo de emergencia. "
        "Responde de forma directa sobre liquidez, rentabilidad por intereses y progreso de metas."
    )
}

def detect_persona_from_query(query: str) -> str:
    """Detecta automáticamente el rol más idóneo según los términos de la consulta."""
    q = query.lower()
    fiscal_words = [
        "irpf", "hacienda", "fiscal", "impuesto", "tramos", "tributa", "plusvalia",
        "traspaso", "cripto", "bitcoin", "retencion", "doble imposicion", "deduccion", "renta"
    ]
    trading_words = [
        "stop loss", "take profit", "backtest", "setup", "vela", "velas", "fondeo",
        "diario de trading", "riesgo por operacion", "lote", "ratio r", "apalancamiento"
    ]
    invest_words = [
        "cartera", "inversion", "invertir", "bogle", "etf", "accion", "acciones", "volatilidad",
        "vwce", "rebalanceo", "sharpe", "broker", "mercado", "cagr", "tradingview", "drawdown", "dca"
    ]
    account_words = [
        "gasto", "gastos", "ahorro", "factura", "extracto", "recibo", "nomina",
        "presupuesto", "cuenta", "cuentas", "deuda", "emergencia", "colchon", "tesoreria", "sueldo"
    ]

    score_f = sum(1 for w in fiscal_words if w in q)
    score_t = sum(1 for w in trading_words if w in q)
    score_i = sum(1 for w in invest_words if w in q)
    score_a = sum(1 for w in account_words if w in q)

    if score_t > 0 and score_t >= max(score_f, score_i, score_a):
        return "trading"
    if score_f > max(score_i, score_a):
        return "fiscal"
    elif score_i > max(score_f, score_a):
        return "inversiones"
    elif score_a > max(score_f, score_i):
        return "contable"
    return "general"


def query_wants_ui_widgets(query: str) -> bool:
    """Determina si la consulta se beneficia de tarjetas Generative UI para no inflar prompts simples."""
    if not query:
        return False
    q = query.lower()
    triggers = (
        "compar", "estrateg", "presupuest", "simul", "repart", "distrib",
        "bonific", "multicuenta", "diagrama", "flujo", "proyecta", "escenario", "widget"
    )
    return any(t in q for t in triggers)

class OllamaService:
    def __init__(
        self,
        base_url: str = DEFAULT_STRATA_URL,
        model: str = DEFAULT_MODEL,
        api_key: str = DEFAULT_API_KEY,
    ):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.api_key = api_key

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    def check_connection(self) -> Dict[str, Any]:
        """Verifica si el servidor Strata (OpenAI-compatible) está activo y qué modelos sirve."""
        try:
            req = urllib.request.Request(f"{self.base_url}/models", headers=self._headers())
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                models = [
                    m.get("id")
                    for m in data.get("data", [])
                    if isinstance(m, dict) and m.get("id")
                ]
                return {
                    "online": True,
                    "provider": "strata",
                    "models": models,
                    "active_model": self.model,
                }
        except Exception as e:
            return {
                "online": False,
                "provider": "strata",
                "error": str(e),
                "models": [],
                "active_model": self.model,
            }

    def build_system_prompt(
        self,
        persona: str = "general",
        financial_context: str = "",
        knowledge_context: str = "",
        document_context: str = "",
        compact: Optional[bool] = None,
        include_ui_widgets: Optional[bool] = None,
        user_query: str = "",
    ) -> str:
        # Resolver auto-detección si procede
        if persona == "auto":
            persona = "general"
        is_compact = persona.startswith("quick_") if compact is None else bool(compact)
        use_ui_widgets = (
            (not is_compact and query_wants_ui_widgets(user_query))
            if include_ui_widgets is None
            else (bool(include_ui_widgets) and not is_compact)
        )

        base_prompt = PERSONA_PROMPTS.get(persona, PERSONA_PROMPTS["general"])
        sections = [base_prompt]

        if financial_context:
            sections.append(f"### ESTADO PATRIMONIAL ACTUAL DE LA BÓVEDA PRIVADA DEL USUARIO:\n{financial_context}")

        if document_context:
            sections.append(f"### DOCUMENTO / EXTRACTO ADJUNTO POR EL USUARIO PARA ANÁLISIS:\n{document_context}")

        if knowledge_context:
            sections.append(f"### BASE DE CONOCIMIENTO FINANCIERO Y MARCO REGULATORIO APLICABLE:\n{knowledge_context}")

        critical_financial_guardrails = (
            "### REGLAS DE ORO FINANCIERAS Y FISCALES (ESPAÑA) - DE OBLIGADO CUMPLIMIENTO:\n"
            "1. FISCALIDAD DE ETFS EN ESPAÑA: En España, los ETFs (incluidos ETFs UCITS europeos de acumulación como VWCE) NO tienen régimen de traspasos exento de IRPF. Vender un ETF aflora siempre ganancia/pérdida patrimonial tributando en la base del ahorro al 19%-28%. El régimen de diferimiento por traspaso (Art. 94 LIRPF) aplica ÚNICAMENTE a fondos de inversión tradicionales (no cotizados). Por tanto, para rebalancear una cartera de ETFs en España, la estrategia óptima es HACERLO MEDIANTE NUEVAS APORTACIONES (DCA) hacia los activos infraponderados, NUNCA vendiendo ETFs con plusvalías salvo desinversión voluntaria.\n"
            "2. REGLA DE LOS 2 MESES (Art. 33.5.f LIRPF): Es una regla ANTIAPLICACIÓN de pérdidas patrimoniales. Impide compensar o deducir una pérdida fiscal si se recompran valores homogéneos en los 2 meses anteriores o posteriores a la venta. Nunca digas que 'sirve para no tributar ganancias' ni la uses al revés.\n"
            "3. RIESGO DIVISA REAL (UNHEDGED): Que un ETF cotice o se liquide en euros (ej. en Xetra) NO elimina el riesgo divisa si no tiene cobertura de divisa (unhedged). VWCE y la mayoría de ETFs globales tienen más del 60% de sus activos subyacentes en dólares estadounidenses (USD) y otras monedas extranjeras. Si el USD cae frente al EUR, el valor del ETF en euros cae proporcionalmente.\n"
            "4. CRIPTOACTIVOS VS RENTA FIJA: Las criptomonedas (Bitcoin, Ethereum, etc.) son activos de máxima volatilidad (>45% anual) y asimetría especulativa. NUNCA las agrupes con la renta fija ni las califiques de 'activos seguros' o defensivos para amortiguar caídas. Para mitigar riesgo o estabilizar cartera se usa renta fija soberana/corporativa de alta calidad crediticia o fondos monetarios (€STR).\n"
            "5. COMPOSICIÓN REAL DE ÍNDICES GLOBALES: FTSE All-World (ej. VWCE) cubre ~47-49 países (desarrollados y emergentes) y más de 3.600 empresas, con un peso de EE.UU. de aprox. 60%-63% (no el 70%, ni 23 países). MSCI World cubre ~23 países (solo desarrollados).\n"
            "6. VALORACIÓN FUNDAMENTAL VS PRECIO MEDIO PARTICULAR: Que el inversor tenga una plusvalía latente personal (ej. +21%) sobre su precio medio de compra es un dato contable personal, NUNCA indica que el mercado o el ETF esté sobrevalorado. La valoración de mercado se mide por múltiplos fundamentales agregados (PER, Shiller CAPE, crecimiento de beneficios), no por el punto de entrada particular del inversor.\n"
            "7. COHERENCIA OPERATIVA Y LIQUIDEZ: Si el usuario tiene liquidez limitada en cuentas bancarias, sé realista con las recomendaciones de aportación y prioriza el colchón de seguridad antes de sugerir compras masivas. No recomiendes vender pagando peaje fiscal si al mismo tiempo sugieres seguir comprando el mismo activo.\n"
            "8. ANCLAJE FACTUAL RIGUROSO (ANTI-ALUCINACIÓN): Basa tus respuestas ÚNICAMENTE en los saldos, cuentas, activos y transacciones reales presentes en el contexto. NUNCA inventes números, rentabilidades o transacciones ficticias. Si el usuario te pide un dato no disponible o un documento que no ha subido, indícalo con total transparencia. No prometas haber realizado una acción si no emites la directiva :::tool_call correspondiente.\n"
            "9. SÍNTESIS INTELIGENTE Y ELEGANTE DE NOMBRES Y CONCEPTOS: Cuando proceses, registres o analices movimientos bancarios o extractos, sintetiza los nombres largos, sucios o farragosos en conceptos comerciales concisos y limpios de 2 a 4 palabras (ej: 'Mercadona' en lugar de 'Compra tarjeta 4509 Mercadona S.A.', 'Endesa Energía' en lugar de 'Recibo contrato 0092834 Endesa XXI', 'Nómina Tech Solutions' en lugar de 'Abono de nómina de Tech Solutions SL'). Elimina códigos TPV, números de contrato/tarjeta y sufijos societarios sin perder la entidad o motivo clave."
        )
        sections.append(critical_financial_guardrails)

        formatting_rules = (
            "DIRECTRICES DE FORMATO Y ESTILO OBLIGATORIAS:\n"
            "- Redacta en prosa fluida y párrafos naturales completos. NUNCA hagas saltos de línea a mitad de una frase o entre palabras.\n"
            "- Estructura siempre tus respuestas con títulos ejecutivos claros (usando ## y ###).\n"
            "- SIEMPRE que desgloses cifras, presupuestos, comparativas, tasas de ahorro, rentabilidades o datos de extractos, UTILIZA TABLAS MARKDOWN bien formateadas (ej: | Concepto | Importe | % Total | Recomendación |). No presentes listas caóticas de números sueltos.\n"
            "- Para fórmulas matemáticas o financieras, USA SIEMPRE LaTeX estándar: inline con `$...$` y ecuaciones destacadas en bloque con `$$...$$`.\n"
            "- Usa negrita (**) únicamente para cifras clave o conceptos esenciales indispensables, con moderación.\n"
            "- Presenta las conclusiones y recomendaciones en listas con viñetas ordenadas y accionables.\n"
            "- Responde siempre en español con el máximo rigor contable, fiscal y financiero."
        )
        if use_ui_widgets:
            formatting_rules += (
                "\n\n### COMPONENTES VISUALES INTERACTIVOS (GENERATIVE UI - :::ui_component):\n"
                "Cuando la respuesta se beneficie de una tarjeta visual, simulador interactivo o diagrama de flujo, puedes incrustar bloques JSON válidos con la sintaxis exacta `:::ui_component { ... } :::` (en una sola línea o bloque JSON válido, sin comentarios):\n"
                "1. `bank_breakdown` (desglose de bonificación/producto con barras): `:::ui_component {\"type\":\"bank_breakdown\",\"data\":{\"title\":\"BBVA — Cuenta Online\",\"badge_text\":\"BB\",\"badge_color\":\"blue\",\"headline_label\":\"Bonificación máxima primer año\",\"headline_value\":\"1.060 € brutos\",\"sub_value\":\"858,60 € netos\",\"items\":[{\"label\":\"Domiciliar nómina\",\"amount_label\":\"400 €\",\"pct\":100,\"color\":\"blue\"}]}} :::`\n"
                "2. `interactive_simulator` (mini-simulador con sliders, píldoras y checkboxes en vivo): `:::ui_component {\"type\":\"interactive_simulator\",\"data\":{\"title\":\"Simulador de Rentabilidad\",\"controls\":[{\"id\":\"nomina\",\"type\":\"radio_pills\",\"label\":\"Nómina neta\",\"options\":[1000,1200,1500,2000],\"default\":1200,\"unit\":\"€\"},{\"id\":\"saldo\",\"type\":\"slider\",\"label\":\"Saldo medio\",\"min\":0,\"max\":20000,\"step\":500,\"default\":4000,\"unit\":\"€\"},{\"id\":\"extra\",\"type\":\"checkbox\",\"label\":\"Incluir promo adicional\",\"default\":true}],\"result_title\":\"Resultado neto estimado\",\"outputs\":[{\"label\":\"Opción A\",\"formula\":\"nomina * 0.3 + saldo * 0.03 + extra * 50\",\"color\":\"green\",\"unit\":\"€\"}]}} :::`\n"
                "3. `strategy_card` (estrategia multicuenta conectada): `:::ui_component {\"type\":\"strategy_card\",\"data\":{\"title\":\"Estrategia A: Máxima rentabilidad\",\"source\":{\"badge\":\"BB\",\"badge_color\":\"blue\",\"name\":\"BBVA — Cuenta Online\",\"subtitle\":\"Nómina y gastos\"},\"targets\":[{\"badge\":\"bk\",\"badge_color\":\"amber\",\"name\":\"Bankinter Digital\",\"metric\":\"3% TAE\",\"metric_color\":\"green\",\"subtitle\":\"Fondo de emergencia\"},{\"badge\":\"my\",\"badge_color\":\"slate\",\"name\":\"MyInvestor\",\"metric\":\"Fondos\",\"metric_color\":\"blue\",\"subtitle\":\"Inversión largo plazo\"}],\"footer_label\":\"Beneficio neto estimado\",\"footer_value\":\"663,55 €/año\"}} :::`\n"
                "4. `flow_diagram` (diagrama conceptual de distribución de nómina): `:::ui_component {\"type\":\"flow_diagram\",\"data\":{\"root_label\":\"Nómina mensual\",\"root_value\":\"1.200 €\",\"hub_badge\":\"BB\",\"hub_badge_color\":\"blue\",\"hub_title\":\"Cuenta Principal\",\"hub_subtitle\":\"Recepción y reparto\",\"branches\":[{\"badge\":\"G\",\"badge_color\":\"slate\",\"name\":\"Gastos\",\"amount\":\"800 €\",\"subtitle\":\"Liquidez operativa\",\"pct\":66.7,\"bar_color\":\"slate\"},{\"badge\":\"A\",\"badge_color\":\"green\",\"name\":\"Ahorro\",\"amount\":\"300 €\",\"subtitle\":\"Colchón 3% TAE\",\"pct\":25,\"bar_color\":\"green\"},{\"badge\":\"I\",\"badge_color\":\"blue\",\"name\":\"Inversión\",\"amount\":\"100 €\",\"subtitle\":\"Fondos indexados\",\"pct\":8.3,\"bar_color\":\"blue\"}],\"summary_text\":\"Distribución: 66,7% gastos, 25% ahorro y 8,3% inversión.\"}} :::`"
            )
        sections.append(formatting_rules)

        if not is_compact:
            tools_guide = (
                "### HERRAMIENTAS Y FUNCIONES DISPONIBLES EN EL SISTEMA:\n"
                "Tienes la capacidad de interactuar con el sistema financiero y ejecutar acciones en la base de datos:\n"
                "1. create_transaction(amount, type, category, description): Registrar un gasto ('expense') o ingreso ('income').\n"
                "2. dca_buy(symbol, amount, price, units): Registrar compra periódica DCA en un activo (VWCE, SMH, etc.), recalculando PMC y descontando saldo.\n"
                "3. create_goal(title, target_amount, target_date, category): Crear meta de ahorro con plazo y cuota mensual.\n"
                "4. simulate_compound_interest(initial_capital, monthly_contribution, annual_return_pct, years): Simular proyección patrimonial.\n"
                "5. calculate_tax_scenario(gross_profit, prior_losses): Simular liquidación fiscal IRPF en tramos del ahorro en España.\n"
                "6. portfolio_rebalancing_audit(): Auditar la cartera bajo la regla 5/25 y recomendar compras DCA sin peaje fiscal.\n"
                "7. audit_cashflow_runrate(): Diagnosticar meses de colchón financiero real y 3 prioridades de optimización.\n"
                "8. generate_monthly_report(month, year): Generar el informe financiero forense mensual consolidado.\n\n"
                "DIRECTIVA DE EJECUCIÓN (:::tool_call):\n"
                "Si el usuario te solicita expresamente registrar un movimiento, hacer una compra, crear una meta o ejecutar una simulación, explica primero tu análisis y AÑADE AL FINAL del mensaje la directiva en bloque:\n"
                ":::tool_call {\"tool\": \"id_herramienta\", \"params\": {...}} :::\n"
                "Nota: Si la operación implica mover o gastar >= 300 €, el sistema solicitará automáticamente confirmación de seguridad en pantalla antes de alterar las cuentas."
            )
            sections.append(tools_guide)
        return "\n\n".join(sections)

    def chat_stream(
        self,
        messages: List[Dict[str, str]],
        persona: str = "general",
        financial_context: str = "",
        knowledge_context: str = "",
        document_context: str = ""
    ) -> Generator[str, None, None]:
        """Generador de streaming SSE compatible con OpenAI (/v1/chat/completions en Strata)."""
        resolved_persona = persona
        if persona == "auto" and messages:
            last_user_query = messages[-1].get("content", "")
            resolved_persona = detect_persona_from_query(last_user_query)

        is_compact = resolved_persona.startswith("quick_")
        last_user_query = messages[-1].get("content", "") if messages else ""
        system_msg = {
            "role": "system",
            "content": self.build_system_prompt(
                resolved_persona,
                financial_context,
                knowledge_context,
                document_context,
                compact=is_compact,
                user_query=last_user_query,
            )
        }
        all_messages = [system_msg] + messages

        payload = {
            "model": self.model,
            "messages": all_messages,
            "stream": True,
            "temperature": 0.15,
            "top_p": 0.85,
            "max_tokens": 1024 if is_compact else 3072,
        }

        req = urllib.request.Request(
            f"{self.base_url}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers=self._headers(),
        )

        think_filter = _ThinkTagStreamFilter()
        with urllib.request.urlopen(req, timeout=DEFAULT_AI_TIMEOUT) as resp:
            for raw_line in resp:
                if not raw_line:
                    continue
                line = raw_line.decode("utf-8", errors="ignore").strip()
                if not line or line.startswith(":"):
                    continue
                if line.startswith("data:"):
                    line = line[5:].strip()
                if line == "[DONE]":
                    break
                try:
                    chunk = json.loads(line)
                except json.JSONDecodeError:
                    continue
                choices = chunk.get("choices") or []
                if not choices:
                    continue
                delta = choices[0].get("delta") or {}
                content = delta.get("content") or choices[0].get("message", {}).get("content") or ""
                if content:
                    cleaned = think_filter.feed(content)
                    if cleaned:
                        yield cleaned

        rem = think_filter.flush()
        if rem:
            yield rem

    def chat_complete(
        self,
        messages: Any,
        persona: str = "general",
        financial_context: str = "",
        knowledge_context: str = "",
        document_context: str = ""
    ) -> str:
        """Llamada síncrona completa a Strata (/v1/chat/completions)."""
        if isinstance(messages, str):
            messages = [{"role": "user", "content": messages}]

        resolved_persona = persona
        if persona == "auto" and messages:
            last_user_query = messages[-1].get("content", "")
            resolved_persona = detect_persona_from_query(last_user_query)

        is_compact = resolved_persona.startswith("quick_")
        last_user_query = messages[-1].get("content", "") if messages else ""
        system_msg = {
            "role": "system",
            "content": self.build_system_prompt(
                resolved_persona,
                financial_context,
                knowledge_context,
                document_context,
                compact=is_compact,
                user_query=last_user_query,
            )
        }
        all_messages = [system_msg] + messages

        payload = {
            "model": self.model,
            "messages": all_messages,
            "stream": False,
            "temperature": 0.15,
            "top_p": 0.85,
            "max_tokens": 1024 if is_compact else 3072,
        }

        req = urllib.request.Request(
            f"{self.base_url}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers=self._headers(),
        )

        with urllib.request.urlopen(req, timeout=DEFAULT_AI_TIMEOUT) as resp:
            res = json.loads(resp.read().decode("utf-8"))
            choices = res.get("choices") or []
            raw_content = choices[0].get("message", {}).get("content", "") if choices else ""
            return strip_think_tags(raw_content)

    def warmup(self) -> bool:
        """Warmup desactivado en Aura Vault: el servicio externo de Strata gestiona la precarga para evitar colisiones de VRAM."""
        return True

    def generate(self, prompt: str, temperature: float = 0.2, persona: str = "general") -> str:
        """Alias de compatibilidad para generar respuestas directas de texto (utilizado en simuladores)."""
        return self.chat_complete(prompt, persona=persona)

ollama_svc = OllamaService()
