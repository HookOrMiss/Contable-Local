---
title: Arquitectura y Stack Tecnológico
aliases: [Arquitectura, Stack, Infraestructura]
tags: [arquitectura, backend, frontend, base-de-datos, ollama, python]
date: 2026-11-24
---

# 🏗️ Arquitectura y Stack Tecnológico

Volver al [[00 - Índice General (MOC)|Índice General]].

---

## 🏛️ Visión General del Sistema

Aura Vault está estructurado como una aplicación monolítica ligera con desacoplamiento claro entre el servidor de API local, el cliente web embebido y el motor de inferencia local.

```mermaid
flowchart TD
    subgraph Cliente ["🖥️ Navegador (Frontend Local)"]
        UI["HTML5 + Tailwind CSS"]
        JS["Vanilla JS SPA (app.js)"]
        Charts["Chart.js (Evolución, DCA, Recurrentes)"]
    end

    subgraph Servidor ["⚙️ Servidor Python (Backend)"]
        API["Servidor HTTP / Endpoints REST"]
        SvcRec["RecurrentService"]
        SvcSim["InvestmentSimulationService"]
        SvcOll["OllamaService"]
    end

    subgraph Persistencia ["💾 Persistencia Local"]
        DB[("SQLite Database (contable.db)")]
    end

    subgraph MotorIA ["🧠 Inteligencia Artificial Soberana"]
        Ollama["Ollama Daemon (Localhost:11434)"]
        Model["Aura Finance 8B (Q4_K_M)"]
    end

    UI --> JS
    JS --> Charts
    JS <-->|JSON / Fetch| API
    API --> DB
    API --> SvcRec
    API --> SvcSim
    API --> SvcOll
    SvcOll <-->|HTTP POST /api/chat| Ollama
    Ollama --> Model
```

---

## 🛠️ Stack Tecnológico

### 1. Backend
- **Lenguaje:** Python 3.10+
- **Servidor:** HTTP Server nativo / Framework WSGI liviano con rutas REST (`/api/accounts`, `/api/transactions`, `/api/investments`, `/api/recurrent`).
- **Base de Datos:** SQLite 3 integrado con claves foráneas activadas y modo WAL (Write-Ahead Logging) para operaciones concurrentes seguras y de alto rendimiento.
- **Servicios Clave:**
  - `services/recurrent_service.py`: Predicción de gastos, series temporales y comparativas oficiales con España.
  - `services/investment_simulation_service.py`: Motor matemático financiero de interés compuesto con capitalización mensual y peritaje con IA.
  - `services/ollama_service.py`: Interfaz de chat y llamadas de peritaje con Ollama en local.

### 2. Frontend
- **Estructura:** Single Page Application (SPA) basada en Vanilla JavaScript modular y componentes dinámicos en el DOM.
- **Estilos:** Tailwind CSS con paleta temática oscura fintech (`surface-container`, `primary: #4edea3`, `secondary: #38bdf8`, `amber: #fbbf24`).
- **Gráficos:** `Chart.js` para renderizar en canvas interpolaciones suaves de líneas, áreas con gradientes semitransparentes y series comparativas discontinuas.
- **Tipografía e Iconos:** Google Fonts (*Plus Jakarta Sans*, *Fira Code* para números monoespaciados) y *Material Symbols Outlined*.

### 3. Inteligencia Artificial Local (Aura Finance)
- **Motor:** [Ollama](https://ollama.ai) ejecutado como proceso daemon en segundo plano (`localhost:11434`).
- **Modelo:** `Aura Finance 8B` (basado en cuantizaciones Q4/Q5 de Llama 3 / Mistral especializadas con Modelfile de sistema contable).
- **Zero-Cloud:** Ninguna llamada de IA sale de la red local. Si el daemon de Ollama no está encendido, el sistema provee fallbacks deterministas matemáticos sin interrumpir la operativa.

---

## 🔐 Principios de Seguridad y Resiliencia
> [!IMPORTANT] Soberanía y Protección de Datos
> 1. **Almacenamiento Local:** La base de datos SQLite reside en la carpeta raíz del proyecto (`database/contable.db`).
> 2. **Modo WAL y Alta Concurrencia:** Configurado con `PRAGMA journal_mode = WAL;` y `PRAGMA foreign_keys = ON;`, asegurando lecturas no bloqueantes y transacciones ACID fiables.
> 3. **Auto-Backups Físicos Rotativos:** En cada arranque del servidor se ejecuta un respaldo físico automático online en `database/backups/contable_daily_YYYY-MM-DD.db` con política de retención (últimos 7 días y últimos 4 cierres mensuales). También se pueden generar copias manuales bajo demanda desde Ajustes o mediante el endpoint `/api/system/backup`.
> 4. **Sin Telemetría:** Cero fugas de datos y cero llamadas a servidores en la nube.

---

Siguiente lectura recomendada: [[02 - Cuentas Bancarias y Saldo Mínimo]].
