---
title: Asistente IA Aura y Herramientas Chat
aliases: [Chat IA, Asistente Contable, Herramientas Chat, Aura Finance]
tags: [ia, chat, herramientas, prompts, generative-ui, katex]
date: 2026-11-29
---

# 🤖 Asistente IA Aura y Herramientas Chat

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[09 - Sincronización Bancaria Automática (Enable Banking PSD2)]].

---

## 🎙️ El Asistente Contable Forense Local

El chat con IA de Aura Vault actúa como un **perito contable senior especializado en finanzas personales y fiscalidad española**. Se ejecuta 100% en local mediante `aura-finance:8b` (basado en Qwen3 8B) sobre Ollama.

```mermaid
flowchart TD
    User["Usuario (Chat Central o Quick AI Alt+Q)"] --> Router["Auto-detección de Persona & Skills"]
    Router --> Context["Contexto SQLite Real (Fecha actual, Saldos, Últimos 8 movs, Cashflow)"]
    Router --> Knowledge["Base de Conocimiento Fiscal/Financiera (knowledge/*.md)"]
    
    Context --> Service["OllamaService (keep_alive 30m, think=False)"]
    Knowledge --> Service
    
    Service -->|SSE Streaming + AbortController| UI["Renderizado Rico (Markdown + Tablas + KaTeX + :::ui_component)"]
    UI -->|Directiva :::tool_call| Tools["ToolService (Confirmación si >= 300 €)"]
```

---

## ⚡ Optimizaciones de Velocidad y Precisión

1. **Precarga en GPU al entrar (`Warmup`):**
   - Al arrancar el servidor (`server.py`) y al desbloquear la bóveda (`POST /api/ai/warmup`), el modelo se carga en VRAM con `keep_alive: "30m"` para eliminar el retraso del primer mensaje.
2. **Respuesta inmediata (`think=False` + filtro `<think>`):**
   - Desactivado el razonamiento interno oculto (`"think": False`) y añadido un filtro de streaming (`_ThinkTagStreamFilter`) para que los tokens empiecen a mostrarse desde el primer segundo sin quedarse atascados.
3. **Modo Compacto en Quick AI (`compact=True`):**
   - Las consultas rápidas (`Alt+Q` y auditorías cortas) omiten los esquemas extensos de `:::ui_component` y `:::tool_call` y usan `num_ctx: 4096` / `num_predict: 768` para reducir latencia.
4. **Anclaje Factual Real:**
   - `get_financial_context_for_ai()` inyecta la **fecha actual exacta**, el patrimonio, las cuentas, la cartera, las metas, los **últimos 8 movimientos** y los **eventos de cashflow programados**.

---

## 🎨 Generative UI, Ecuaciones y Control del Usuario

- **Componentes Interactivos (`:::ui_component`):** La IA puede renderizar tarjetas visuales dentro del chat (`bank_breakdown`, `interactive_simulator` con sliders en vivo, `strategy_card` y `flow_diagram`).
- **Matemáticas Nativas:** Renderizado offline de fórmulas financieras con **KaTeX** (`$...$` y `$$...$$`).
- **Chips de Envío Directo:** Al hacer clic en cualquier chip rápido sugerido, la pregunta se envía automáticamente sin tener que pulsar *Enviar*.
- **Botón Cancelar Respuesta:** Mientras la IA está generando, el botón de envío cambia a **Detener (`#btn-chat-cancel`)** usando `AbortController` para abortar el stream en cualquier momento conservando el texto parcial.
- **Refinado Inteligente de Movimientos:** El endpoint `/api/bank/ai-enrich` conecta la IA local tanto al importador manual `.xls` como al [[09 - Sincronización Bancaria Automática (Enable Banking PSD2)|popup de sincronización bancaria automática]] para limpiar nombres largos del banco y ajustar categorías.

---

Siguiente lectura recomendada: [[08 - Recordatorios y Automatizaciones]].
