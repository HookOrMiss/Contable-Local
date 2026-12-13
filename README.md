<div align="center">
  <img src="frontend/assets/icon.png" width="115" alt="Aura Vault Logo" />
  <h1>AURA VAULT</h1>
  <p><strong>Suite Soberana de Finanzas Personales, Tesorería, Inversión y Peritaje IA 100 % Local</strong></p>
  <p>
    <a href="https://github.com/HookOrMiss/Contable-Local"><img src="https://img.shields.io/badge/Versi%C3%B3n-v2.3%20%28Pre--Strata%29-10b981?style=for-the-badge" alt="Versión v2.3" /></a>
    <a href="https://github.com/HookOrMiss/Contable-Local/commits/main"><img src="https://img.shields.io/badge/%C3%9Altima%20Actualizaci%C3%B3n-Diciembre%202026-06b6d4?style=for-the-badge" alt="Última Actualización" /></a>
    <a href="requirements.txt"><img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.11+" /></a>
    <a href="#arquitectura-y-estructura-del-proyecto"><img src="https://img.shields.io/badge/Backend-aiohttp%20%2B%20SQLite%20WAL-0f172a?style=for-the-badge" alt="Backend aiohttp + SQLite" /></a>
    <a href="#instalación-y-puesta-en-marcha"><img src="https://img.shields.io/badge/Desktop-PyWebView%20%28Edge%20WebView2%29-38bdf8?style=for-the-badge" alt="Desktop PyWebView" /></a>
    <a href="#roadmap--lo-que-está-por-venir"><img src="https://img.shields.io/badge/IA%20Local-Ollama%20%E2%86%92%20Strata-a855f7?style=for-the-badge" alt="IA Local Ollama a Strata" /></a>
    <a href="#tests-y-verificación"><img src="https://img.shields.io/badge/Tests-25%20Unit%20%26%20API%20Tests-22c55e?style=for-the-badge" alt="25 Tests" /></a>
  </p>
  <p><em>Cero nube · Cero telemetría · Tus extractos, cartera y consultas fiscales nunca salen de tu PC.</em></p>
  <p>
    <a href="#funcionalidades-principales">Explorar Módulos</a> ·
    <a href="#requisitos-de-hardware-y-motor-de-ia">Requisitos de Hardware</a> ·
    <a href="#comparativa-de-motores-de-ia-ollama-vs-strata">Ollama vs Strata</a> ·
    <a href="#instalación-y-puesta-en-marcha">Instalación</a>
  </p>
</div>

---

## Índice

1. [¿Qué es Aura Vault y en qué versión estamos?](#qué-es-aura-vault-y-en-qué-versión-estamos)
2. [Funcionalidades Principales](#funcionalidades-principales)
3. [Evolución Reciente (Hitos Implementados)](#evolución-reciente-hitos-implementados)
4. [Roadmap · Lo que está por venir](#roadmap--lo-que-está-por-venir)
5. [Requisitos de Hardware y Motor de IA](#requisitos-de-hardware-y-motor-de-ia)
6. [Comparativa de Motores de IA: Ollama vs Strata](#comparativa-de-motores-de-ia-ollama-vs-strata)
7. [Arquitectura y Estructura del Proyecto](#arquitectura-y-estructura-del-proyecto)
8. [Instalación y Puesta en Marcha](#instalación-y-puesta-en-marcha)
9. [Tests y Verificación](#tests-y-verificación)
10. [Conexiones y Recursos](#conexiones-y-recursos)

---

## ¿Qué es Aura Vault y en qué versión estamos?

**Aura Vault** ([`Contable-Local`](https://github.com/HookOrMiss/Contable-Local)) es una aplicación de escritorio y web local diseñada para controlar patrimonio neto, tesorería bancaria real, cartera de inversión, fiscalidad española (IRPF) e independencia financiera (FIRE), combinando **motores matemáticos deterministas en Python** con un **asistente de IA local** para auditoría e interpretación.

### Versión actual: `v2.3 (Feature Complete · Pre-Strata)`

> En la interfaz base aparece el indicador de generación `v2.0`, sobre el que ya se han completado las integraciones de **Enable Banking PSD2**, el **Planificador IRPF España**, y las **3 Fases de Inteligencia Financiera** (optimización IA + tutor de trading, motor de reglas estilo *Firefly III*, calculadora FIRE estilo *Maybe Finance* y analítica cuantitativa estilo *Ghostfolio*).  
> El proyecto se encuentra funcionalmente muy maduro a las puertas del siguiente gran salto: **la migración del motor de IA hacia Strata + `Qwen4-35B-A3B`**.

---

## Funcionalidades Principales

### 1. Bóveda Segura y Arranque Nativo (`PyWebView`)
- **Acceso protegido con PIN/contraseña** y cifrado local en SQLite (modo `WAL` en [`database/db.py`](database/db.py)) con **copias de seguridad automáticas rotativas** cada 12 horas y restauración desde la app.
- **Arranque progresivo (0–100 %)** con animación continua mientras el servidor sincroniza cuentas bancarias reales y detecta movimientos nuevos al desbloquear.
- Ventana de escritorio nativa con icono propio ([`app.py`](app.py), [`iniciar.bat`](iniciar.bat), [`iniciar_silencioso.vbs`](iniciar_silencioso.vbs)) o acceso local directo en `http://127.0.0.1:5892`.

### 2. Dashboard y Salud Patrimonial 360°
- Resumen consolidado de **Patrimonio Neto Total**, liquidez operativa, fondo de emergencia, capital invertido y ahorro mensual con variaciones MoM.
- Perfil financiero completo ([`services/profile_service.py`](services/profile_service.py)) con análisis de autonomía (*runway*), regla `50/30/20`, metas de ahorro ([`frontend/js/modules/goals.js`](frontend/js/modules/goals.js)) y métricas patrimoniales.

### 3. Cuentas, Bancos PSD2, Reglas Automáticas e Importación
- **Sincronización Bancaria Real vía Enable Banking PSD2** ([`services/enable_banking_service.py`](services/enable_banking_service.py)):
  - Autenticación mediante firma JWT `RS256` con clave privada `.pem` local, gestión de sesiones bancarias y ajuste automático ante desfases horarios.
  - Revisión previa en *popup* enriquecida con IA y **deduplicación automática** frente a movimientos ya importados manualmente.
- **Importador Inteligente de Extractos `.xls` / `.xlsx` / `.csv`** ([`services/bank_import_service.py`](services/bank_import_service.py)):
  - Detección automática de columnas, divisas y saldos bancarios, con enriquecimiento por lotes con IA sobre comercios únicos.
- **Motor de Reglas Automáticas (estilo *Firefly III*)** ([`frontend/js/modules/rules.js`](frontend/js/modules/rules.js)):
  - Tabla `categorization_rules` con prioridad configurable y coincidencia `contains`, `starts_with` y `exact`.
  - Se evalúa de forma determinista **antes** de la heurística y **antes** de consultar a la IA, ahorrando inferencia y permitiendo crear reglas en 1 clic (`+ Regla`) desde las tablas de importación.
- **Gastos Recurrentes, Suministros y Calendario de Flujo de Caja**:
  - Auditoría de facturas PDF de suministros ([`services/document_parser.py`](services/document_parser.py)) y proyección diaria de saldo con alertas de descubierto ([`services/recurrent_service.py`](services/recurrent_service.py)) + recordatorios locales en Windows ([`services/reminder_service.py`](services/reminder_service.py)).

### 4. Inversiones y Analítica Cuantitativa (estilo *Ghostfolio*)
- Panel de posiciones con cotizaciones y gráficos interactivos de **TradingView** ([`frontend/js/modules/investments.js`](frontend/js/modules/investments.js)), buscador de catálogo y calculadora/registro **DCA**.
- **Métricas Cuantitativas Reales** ([`services/portfolio_analytics_service.py`](services/portfolio_analytics_service.py)):
  - **TWR** (*Time-Weighted Return*) y **XIRR** (*Money-Weighted Return* calculado por Newton-Raphson sobre flujos fechados).
  - **Dividendo Anual Estimado**, *Portfolio Yield* y *Yield on Cost* (YoC).
  - **Índice de Concentración HHI**, peso del *Top Holding*, distribución por clase de activo y **Ratio de Sharpe estimado** según volatilidad ponderada.

### 5. Hub de Simulaciones Financieras + Dictámenes IA en PDF
Cinco calculadoras previas más la nueva calculadora FIRE ([`frontend/js/modules/simulators_hub.js`](frontend/js/modules/simulators_hub.js)), cada una con gráfica en tiempo real, chat pericial lateral y propuestas aplicables en 1 clic (`sim_proposal`):
- **Comprar vs Alquilar Vivienda** (desembolso real de caja, ITP autonómico, intereses y mantenimiento).
- **Comprar Coche vs Renting** (financiación con entrada, cuota *balloon* y gastos de tenencia).
- **Viajes & Grandes Proyectos** (viabilidad mensual y creación directa de metas).
- **Inversión Indexada (DCA)** comparativa a largo plazo.
- **Planificador Fiscal IRPF España** ([`services/tax_simulation_service.py`](services/tax_simulation_service.py)): tramos estatales y autonómicos, retención estimada, planes de pensiones y deducción autonómica de alquiler.
- **Calculadora FIRE (estilo *Maybe Finance*)** ([`services/fire_simulation_service.py`](services/fire_simulation_service.py)): pre-carga con tus datos reales, modos *Lean / Regular (25x) / Fat FIRE*, *Coast FIRE*, sensibilidad de ahorro/SWR y trayectoria ajustada a inflación.
- **Exportación a Informe PDF Ejecutivo**: previsualización integrada y renderizado PDF nativo con Edge *headless*.

### 6. Asistente IA Local Especializado + Generative UI
- **Enrutamiento automático de roles** ([`services/ollama_service.py`](services/ollama_service.py)):
  - `general` (CFO Patrimonial), `contable` (Auditor de Tesorería), `inversiones` (Gestor Bogleheads/Comité), `trading` (Tutor estricto de Backtest y Diario), `fiscal` (Estratega LIRPF España) y modos rápidos (`Alt+Q`) según la pestaña activa.
- **Tool Calling Determinista** ([`services/tool_service.py`](services/tool_service.py)): consultas en vivo a la base de datos local SQLite (`[[TOOL:...]]`) sin inventar saldos ni movimientos.
- **Generative UI + Matemáticas + Documentos** ([`frontend/js/modules/chat_widgets.js`](frontend/js/modules/chat_widgets.js)): renderizado Markdown enriquecido, fórmulas KaTeX, simuladores/tarjetas interactivas `:::ui_component` inline y lectura directa de adjuntos PDF, CSV, Excel y TXT.

---

## Evolución Reciente (Hitos Implementados)

| Hito | Descripción | Referencia |
| :--- | :--- | :--- |
| **Fase 3 · FIRE & Ghostfolio** | Nueva pestaña *Libertad FIRE* en Simulaciones + panel cuantitativo real en Inversiones (TWR, XIRR, Dividendos, HHI, Sharpe) | [`984599e`](https://github.com/HookOrMiss/Contable-Local/commit/984599e) |
| **Fase 2 · Reglas Automáticas** | Tabla SQLite `categorization_rules`, motor determinista previo a la IA en extractos y Enable Banking, API REST y UI `+ Regla` | [`5b5dda7`](https://github.com/HookOrMiss/Contable-Local/commit/5b5dda7) |
| **Fase 1 · Cirugía IA & Trading** | Streaming real token a token, contexto por rol, reducción de tokens/`think=false`, ajuste para 8 GB VRAM y rol *Tutor de Trading* | [`71c19e9`](https://github.com/HookOrMiss/Contable-Local/commit/71c19e9) |
| **Enable Banking PSD2** | Conexión bancaria real con JWT RS256, deduplicación frente a Excel/CSV y detección en pantalla de arranque | [`d392738`](https://github.com/HookOrMiss/Contable-Local/commit/d392738) · [`d615e52`](https://github.com/HookOrMiss/Contable-Local/commit/d615e52) |
| **Pull / Push Estabilidad** | Correcciones locales de PDF en suministros, preview/exportación PDF y chat IA en Simulaciones, scroll al final en chats, scope ES module en importador y tolerancia a desfase de reloj en JWT | *En árbol de trabajo* |

---

## Roadmap · Lo que está por venir

El foco principal de la próxima iteración (**`v3.0 — Strata Edition`**) es la migración del motor de inferencia local para aprovechar modelos MoE de última generación sin colisiones de memoria:

- [ ] **Migración de Ollama (`11434`) a Strata (`127.0.0.1:18500/v1`)**:
  - Sustitución de llamadas nativas `/api/chat` por esquema estándar compatible con OpenAI (`/v1/chat/completions` con streaming `choices[0].delta.content` y timeouts >= 120 s para carga en frío).
  - Autenticación dinámica mediante lectura del archivo más reciente `%LOCALAPPDATA%\Strata\runtime\*.ready.json` (`Bearer <api_key>`).
  - Desactivación de `_run_ollama_warmup()` al arrancar [`server.py`](server.py) para delegar la precarga al vigilante externo de Strata y evitar competencia por la VRAM en GPUs de 8 GB.
  - Migración simultánea de la clasificación en lote de [`services/bank_import_service.py`](services/bank_import_service.py) hacia el mismo endpoint de Strata.
- [ ] **Salto a `Qwen4-35B-A3B` (MoE · ~3B activos)**: mayor comprensión de PDFs extensos, fiscalidad española y análisis multi-paso hasta 32K de contexto.
- [ ] **Presupuestos Mensuales por Categoría (opcional)**: topes de gasto mensual con barras de alerta en *Cuentas & Gastos* (estilo *Firefly III* / *Actual Budget*).

---

## Requisitos de Hardware y Motor de IA

Aura Vault por sí sola (Python + `aiohttp` + SQLite + PyWebView) consume muy pocos recursos (**< 300 MB de RAM**). El requisito hardware real depende del **modelo de IA local** que ejecutes junto a la app:

| Nivel de Equipo | CPU | RAM Sistema | GPU / VRAM | Motor Recomendado | Modelo Sugerido | Experiencia Esperada |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Sin IA / Uso Contable Puro** | Dual-core moderno | 4 GB | Integrada (iGPU) | *Ninguno* | Reglas + cálculos Python | Todo el dashboard, PSD2, reglas, IRPF, FIRE y Ghostfolio funcionan al 100 %. |
| **Mínimo IA Fluida** | 6 núcleos (Ryzen 5 / Core i5) | 16 GB | **4 GB VRAM** (GTX 1650 / RTX 3050 4G) | **Ollama** | Modelos 3B–4B (`qwen3:4b`) | Respuestas rápidas; menor profundidad en documentos largos. |
| **Recomendado (Punto Dulce)** | 6+ núcleos | 16–32 GB | **8 GB VRAM** (RTX 4060 / **RTX 5060**) | **Ollama** | **`aura-finance:8b` (`qwen3:8b`, Q4)** | **100 % en VRAM (~5.2 GB)**, respuestas casi instantáneas y JSON/tools muy estables. |
| **Híbrido Alta Calidad (Tu PC)** | Ryzen 5 7600X+ (DDR5) | **32 GB RAM** *(crítico)* | **8 GB VRAM** (RTX 5060) | **Strata** | **`Qwen4-35B-A3B` (MoE)** | Gran salto en análisis fiscal y PDFs largos (32K) haciendo *offload* a DDR5, con menor velocidad por token (~8–15 t/s). |
| **Entusiasta / Máximo** | 8+ núcleos | 32–64 GB | **16–24 GB VRAM** (RTX 4080 / 4090 / 5090) | **Ollama o Strata** | `Qwen4-35B-A3B` / `14B–32B` densos | Máxima calidad y alta velocidad sin cuellos de botella en RAM. |

---

## Comparativa de Motores de IA: Ollama vs Strata

¿Qué conviene usar en Aura Vault según tus prioridades con una GPU de **8 GB VRAM** + **32 GB RAM DDR5**?

| Criterio | **Ollama (`qwen3:8b` / `aura-finance:8b`)** | **Strata (`Qwen4-35B-A3B`)** |
| :--- | :--- | :--- |
| **Alojamiento en memoria** | **100 % en VRAM** (~5.2 GB de 8 GB) | **Mixto VRAM + RAM DDR5** (solo ~3B activos/token, pero tablas y pesos desbordan 8 GB) |
| **Velocidad en chat y `Alt+Q`** | **Excelente** (inferencia pura en GPU) | **Moderada** (dependiente del ancho de banda DDR5 en capas en RAM) |
| **Arranque en frío** | Muy rápido (segundos) | Más lento (requiere precarga en frío o timeout de ~60–120 s) |
| **Calidad en PDFs y fiscalidad** | Muy buena dentro de la gama 8B | **Superior** (razonamiento 35B MoE y ventana útil de hasta 32K) |
| **Compatibilidad actual** | **Nativa** en el proyecto actual ([`Modelfile`](Modelfile)) | Pendiente de migración a API OpenAI + Bearer dinámico (`.ready.json`) |
| **¿Cuándo elegirlo?** | Si priorizas **inmediatez** en consultas rápidas y clasificación masiva | Si priorizas **profundidad analítica** y quieres unificar servidor con Open WebUI |

> **Regla de oro en 8 GB VRAM:** nunca mantengas ambos modelos precargados a la vez en GPU. Si migras a Strata, desactiva el *warmup* de Ollama en [`server.py`](server.py).

---

## Arquitectura y Estructura del Proyecto

```text
Contable/
├── app.py                          # Lanzador nativo PyWebView (127.0.0.1:5892) y ciclo de servidor
├── server.py                       # App aiohttp, CORS, workers de backup, recordatorios y warmup IA
├── Modelfile                       # Definición de aura-finance:8b sobre qwen3:8b (Ollama)
├── requirements.txt                # Dependencias Python exactas
├── database/
│   └── db.py                       # SQLite WAL, cuentas, tx, inversiones, metas, reglas y backups
├── routes/
│   ├── accounts_routes.py          # Cuentas, movimientos, importación bancaria y API /api/rules
│   ├── ai_routes.py                # Chat SSE streaming, herramientas IA, adjuntos y sesiones
│   ├── banksync_routes.py          # Endpoints PSD2 Enable Banking y popup de revisión
│   ├── cashflow_routes.py          # Recurrentes, suministros PDF, calendario y recordatorios
│   ├── investments_routes.py       # Cartera, DCA, objetivos y /api/investments/analytics
│   ├── simulations_routes.py       # Hub simulaciones, IRPF, FIRE y generación/descarga PDF
│   └── system_routes.py            # Autenticación bóveda, perfil, noticias y ajustes
├── services/
│   ├── ollama_service.py           # Orquestación IA, roles especializados y streaming
│   ├── tool_service.py             # Ejecución determinista de [[TOOL:...]] sobre SQLite
│   ├── bank_import_service.py      # Parser XLS/CSV, motor de reglas y enriquecimiento por lotes
│   ├── enable_banking_service.py   # Cliente PSD2 RS256 JWT y deduplicación bancaria
│   ├── portfolio_analytics_service.py # TWR, XIRR, dividendos, HHI y Sharpe (Ghostfolio)
│   ├── fire_simulation_service.py  # Calculadora FIRE, Coast FIRE y sensibilidad (Maybe Finance)
│   ├── tax_simulation_service.py   # Motor IRPF España estatal/autonómico + deducción alquiler
│   ├── simulation_hub_service.py   # Auditoría IA pericial de simulaciones y propuestas JSON
│   ├── document_parser.py          # Extracción de texto y tablas (PDF, CSV, XLSX)
│   ├── recurrent_service.py        # Detección de gastos fijos/hormiga y cashflow
│   ├── profile_service.py          # Métricas patrimoniales 360°
│   ├── news_service.py & report_service.py & reminder_service.py & knowledge_service.py
├── frontend/
│   ├── index.html                  # Interfaz SPA + Tailwind + Chart.js + TradingView + KaTeX
│   ├── assets/icon.png             # Icono oficial de Aura Vault
│   └── js/modules/                 # Módulos ES: ai_chat, bank_import, banksync, rules, investments, simulators_hub...
└── tests/                          # Suite unittest + AioHTTPTestCase
```

---

## Instalación y Puesta en Marcha

### Requisitos previos
- **Python 3.11+** instalado en el sistema (con **Microsoft Edge / WebView2** en Windows para la ventana nativa y la exportación de informes PDF).
- **Ollama** (motor actual por defecto) o **Strata** (para la futura configuración `Qwen4-35B-A3B`).

### 1. Clonar e instalar dependencias
```powershell
git clone https://github.com/HookOrMiss/Contable-Local.git
cd Contable-Local
pip install -r requirements.txt
```

### 2. Preparar el modelo IA local (Ollama por defecto)
```powershell
ollama pull qwen3:8b
ollama create aura-finance:8b -f Modelfile
```

### 3. Iniciar Aura Vault
- **Ventana de escritorio con consola:** ejecuta `iniciar.bat` o `python app.py`
- **Modo silencioso (sin consola):** doble clic en `iniciar_silencioso.vbs`
- **Acceso web directo:** abre `http://127.0.0.1:5892/` tras arrancar el servidor.

---

## Tests y Verificación

El proyecto cuenta con **25 tests automáticos** (`unittest` y `AioHTTPTestCase`) sobre bases de datos temporales aisladas en [`tests/`](tests/):

```powershell
python -m unittest discover -s tests -v
```

| Archivo de Test | Cobertura |
| :--- | :--- |
| [`tests/test_db_and_api.py`](tests/test_db_and_api.py) | Esquema SQLite, cabeceras estáticas, endpoints core y flujo de PIN/autenticación |
| [`tests/test_ai_and_tools.py`](tests/test_ai_and_tools.py) | Contexto financiero, enrutamiento de roles IA, *Think-tag stripping* y herramientas |
| [`tests/test_banksync.py`](tests/test_banksync.py) | Enable Banking JWT, sincronización de saldos y deduplicación frente a `.xls` |
| [`tests/test_rules.py`](tests/test_rules.py) | Reglas de categorización (*Firefly III*), prioridades, tipos de match y salto de IA |
| [`tests/test_phase3_analytics.py`](tests/test_phase3_analytics.py) | Calculadora FIRE (*Lean/Regular/Fat/Coast*) y analítica *Ghostfolio* (TWR, XIRR, HHI, Yield) |
| [`tests/test_financial_services.py`](tests/test_financial_services.py) | Motor IRPF España, parser de divisas/fechas e inferencia de gastos recurrentes |

---

## Conexiones y Recursos

- **Repositorio GitHub:** [HookOrMiss/Contable-Local](https://github.com/HookOrMiss/Contable-Local)
- **Open Banking Europeo (PSD2):** [Enable Banking](https://enablebanking.com/)
- **Referentes Open-Source integrados en diseño/fórmulas:** [Firefly III](https://www.firefly-iii.org/) (reglas automáticas) · [Maybe Finance](https://maybefinance.com/) (FIRE) · [Ghostfolio](https://ghostfol.io/) (analítica de cartera)
- **Gráficos de mercado integrados:** [TradingView Widgets](https://www.tradingview.com/widget/)

<div align="center">
  <sub>Hecho para mantener el 100 % de soberanía financiera en local · <strong>Aura Vault</strong></sub>
</div>
