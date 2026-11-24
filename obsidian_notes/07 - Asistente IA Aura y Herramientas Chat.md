---
title: Asistente IA Aura y Herramientas Chat
aliases: [Chat IA, Asistente Contable, Herramientas Chat, Aura Finance]
tags: [ia, chat, herramientas, prompts, contable-forense]
date: 2026-11-24
---

# 🤖 Asistente IA Aura y Herramientas Chat

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[05 - Gastos Recurrentes y Benchmarks España]].

---

## 🎙️ El Asistente Contable Forense Local

El chat con IA de Aura Vault no es un bot genérico; está configurado como un **perito contable senior especializado en finanzas personales y fiscalidad española**. Se apoya en el modelo cuantizado `Aura Finance 8B` servido por Ollama en local.

```mermaid
flowchart TD
    User["Usuario en el Chat"] --> Router["Selector de Intenciones & Contexto"]
    Router --> Mode1["Peritaje Forense General"]
    Router --> Mode2["Herramientas / Acciones Rápidas"]
    Router --> Mode3["Auditoría de Recibo / Suministro"]
    
    Mode1 --> DB[("Contexto SQLite (Saldos, Movimientos)")]
    Mode2 --> Form["Secuencia Guiada de Creación"]
    Mode3 --> Extractor["Parseo de Texto / OCR Factura"]
    
    DB --> LLM["Aura Finance 8B (Local)"]
    Form --> LLM
    Extractor --> LLM
    
    LLM --> Response["Respuesta Estructurada con Citas y Acciones"]
```

---

## 🛠️ Herramientas y Acciones Rápidas Guiadas

> [!NOTE] Experiencia Guiada vs Movimientos Sueltos
> Anteriormente, pulsar en las acciones rápidas del chat introducía prompts que a menudo eran interpretados como un nuevo gasto o movimiento genérico. Ahora las herramientas están organizadas en un flujo conversacional con propósito claro:
> - **Auditar Salud Financiera:** Evalúa la regla del 50/30/20 sobre tus ingresos y gastos reales.
> - **Planificar Estrategia de Inversión:** Pregunta por tu horizonte y perfil de riesgo para sugerir una asignación de activos que se traslada al [[06 - Simulador de Inversión DCA e Interés Compuesto|Simulador DCA]].
> - **Test de Resistencia de Ahorro:** Simula qué ocurriría si tus ingresos cayeran a cero mañana y cuántos meses sobrevivirías con tu colchón de emergencia actual.
> - **Optimizar Recibos Recurrentes:** Analiza tus contratos de luz, agua, gas y wifi comparándolos con los [[05 - Gastos Recurrentes y Benchmarks España|Benchmarks de España]].

---

## 🔄 Continuidad de Contexto ("Hablar en Chat")

Al auditar cualquier sección (como una meta de ahorro o un gasto recurrente), el botón **"Hablar en Chat"** no vuelve a preguntar lo mismo desde cero:
- Traslada el dictamen técnico previo como contexto inicial.
- Permite hacer preguntas de seguimiento como: *"¿Cómo puedo renegociar esto?"* o *"Explícame cómo solicitar el Bono Social Eléctrico paso a paso"*.

---

Siguiente lectura recomendada: [[08 - Recordatorios y Automatizaciones]].
