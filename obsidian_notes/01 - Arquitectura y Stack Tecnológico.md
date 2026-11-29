---
title: Arquitectura y Stack Tecnológico
aliases: [Arquitectura, Stack, Infraestructura]
tags: [arquitectura, backend, frontend, base-de-datos, ollama, python, seguridad]
date: 2026-11-29
---

# 🏗️ Arquitectura y Stack Tecnológico

Volver al [[00 - Índice General (MOC)|Índice General]].

---

## 🏛️ Visión General del Sistema

Aura Vault está estructurado como una aplicación de escritorio local (`PyWebView` en pantalla completa) conectada a un servidor asíncrono `aiohttp` modular por dominios y a un motor de inferencia local en GPU.

```mermaid
flowchart TD
    subgraph Cliente ["🖥️ Escritorio Fullscreen (PyWebView + ES Modules)"]
        Lock["🔐 Lock Screen (PIN + Alt+W + 5m Auto-Lock)"]
        Loader["⏳ Boot Loader rAF (0% → 100%)"]
        UI["HTML5 + Tailwind Offline + KaTeX"]
        JS["ES Modules (app.js + frontend/js/modules/*)"]
        Charts["Chart.js Offline"]
    end

    subgraph Servidor ["⚙️ Servidor aiohttp Modular (127.0.0.1:5892)"]
        Routes["routes/* (accounts, investments, simulations, cashflow, ai, system, banksync)"]
        Services["services/* (Ollama, Tools, EnableBanking, BankImport, Recurrent, Tax, Reports)"]
        Workers["Background Workers (Backups, Recordatorios, Warmup GPU)"]
    end

    subgraph Persistencia ["💾 Persistencia Local"]
        DB[("SQLite WAL (contable.db)")]
    end

    subgraph Externo ["🏦 Opcional Solo Lectura"]
        EB["Enable Banking PSD2 (JWT RS256)"]
    end

    subgraph MotorIA ["🧠 Inteligencia Artificial Soberana"]
        Ollama["Ollama Daemon (localhost:11434)"]
        Model["aura-finance:8b (Qwen3 8B Q4_K_M)"]
    end

    Lock --> Loader --> UI --> JS --> Charts
    JS <-->|JSON / SSE| Routes
    Routes --> Services
    Services --> DB
    Services <-->|Opcional PSD2| EB
    Services <-->|HTTP /api/chat| Ollama
    Ollama --> Model
```

---

## 🛠️ Stack Tecnológico

### 1. Backend Modular (`routes/` y `services/`)
- **Lenguaje y Servidor:** Python 3.11+ con `aiohttp` (`server.py` + `routes/__init__.py`).
- **Rutas por dominio (`routes/`):**
  - `accounts_routes.py`: cuentas, transacciones, metas y enriquecimiento/importación `.xls`.
  - `investments_routes.py`: cartera, DCA y cotizaciones.
  - `simulations_routes.py`: simuladores financieros, IRPF España, hipoteca, viajes.
  - `cashflow_routes.py`: calendario de tesorería, notificaciones Windows y recordatorios.
  - `ai_routes.py`: streaming SSE `/api/chat/stream`, sesiones, proyectos, Quick AI y `/api/ai/warmup`.
  - `banksync_routes.py`: integración PSD2 con Enable Banking (`/api/banksync/*`).
  - `system_routes.py`: autenticación por PIN, ajustes, copias `.db`, perfil local y cierre limpio `/api/system/exit`.
- **Base de Datos:** SQLite 3 en modo WAL (`PRAGMA journal_mode = WAL;`, `busy_timeout = 20000`, `foreign_keys = ON`).

### 2. Frontend Offline & Modular (`frontend/`)
- **Arquitectura:** ES Modules sin bundler (`frontend/js/app.js` + `frontend/js/modules/` con `accounts.js`, `ai_chat.js`, `bank_import.js`, `banksync.js`, `cashflow.js`, `chat_tools.js`, `chat_widgets.js`, `goals.js`, `investments.js`, `news.js`, `recurrents.js`, `reports.js`, `simulator.js`, `simulators_hub.js`, `utils.js`).
- **Librerías 100% Offline (`frontend/vendor/`):** Tailwind CSS, Chart.js, Marked.js y KaTeX empaquetados en local.
- **Identidad Visual:** Paleta oscura fintech alineada con el escudo de Aura Vault (**menta `#4edea3`** para ingresos/acciones positivas y **lavanda `#d0bcff`** para patrimonio/saldos), transiciones fluidas entre pestañas (`tabReveal`) y halos difuminados en KPIs del Dashboard.
- **Ventana Nativa:** `app.py` arranca en pantalla completa (`fullscreen=True`) con icono propio (`icon.ico` / `frontend/assets/icon.png`) y botón **Salir** en la barra lateral.

### 3. Inteligencia Artificial Local (`aura-finance:8b`)
- **Motor:** Ollama en `localhost:11434` acelerado en GPU (RTX 5060 8GB VRAM).
- **Optimizaciones:** `keep_alive: "30m"`, warmup automático en segundo plano al iniciar servidor y al desbloquear, `"think": False` para respuesta instantánea sin bloqueo silencioso, `compact=True` en Quick AI y `num_ctx` calibrado (`4096` / `6144`).

---

## 🔐 Seguridad, Privacidad y Resiliencia
> [!IMPORTANT] Bóveda Protegida y Backups
> 1. **Bloqueo por Contraseña / PIN:** Pantalla previa obligatoria (`PBKDF2-SHA256` con salt aleatorio en SQLite, PIN inicial `1409` cambiable en Ajustes), bloqueo instantáneo con **`Alt+W`** y auto-bloqueo tras **5 minutos** de inactividad.
> 2. **Foto de Perfil Local:** Avatar configurable subiendo cualquier imagen del PC (redimensionada a `256×256` WebP dentro de `settings` en SQLite) o inicial limpia por defecto.
> 3. **Auto-Backups Físicos Rotativos:** Copias diarias en `database/backups/` + exportación/importación JSON manual.

---

Siguiente lectura recomendada: [[02 - Cuentas Bancarias y Saldo Mínimo]].
