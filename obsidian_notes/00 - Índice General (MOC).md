---
title: Índice General - Aura Vault (Contable Local)
aliases: [MOC, Home, Dashboard Documentación]
tags: [moc, aura-vault, finanzas, arquitectura, resumen]
date: 2026-11-24
status: completado
---

# 🏦 Aura Vault • Sistema Contable y Financiero Personal Local

> [!ABSTRACT] Resumen Ejecutivo
> **Aura Vault** es una plataforma integral de gestión financiera personal, peritaje contable forense y simulación de inversiones, diseñada bajo una filosofía **100% privada, soberana y offline**. Los datos residen exclusivamente en local (SQLite) y las auditorías cognitivas se ejecutan mediante un modelo financiero local (Aura Finance / Ollama), sin enviar información bancaria ni confidencial a la nube.

```mermaid
graph TD
    MOC["[[00 - Índice General (MOC)]]"]
    
    MOC --> ARCH["[[01 - Arquitectura y Stack Tecnológico]]"]
    MOC --> ACC["[[02 - Cuentas Bancarias y Saldo Mínimo]]"]
    MOC --> GOAL["[[03 - Metas Financieras y Test de Viabilidad IA]]"]
    MOC --> INV["[[04 - Inversiones y Cartera de Activos]]"]
    MOC --> REC["[[05 - Gastos Recurrentes y Benchmarks España]]"]
    MOC --> SIM["[[06 - Simulador de Inversión DCA e Interés Compuesto]]"]
    MOC --> CHAT["[[07 - Asistente IA Aura y Herramientas Chat]]"]
    MOC --> NOTIF["[[08 - Recordatorios y Automatizaciones]]"]

    ACC -.-> GOAL
    REC -.-> GOAL
    INV -.-> SIM
    REC -.-> CHAT
```

---

## 🗺️ Mapa de Contenidos (MOC)

| Nota / Módulo | Descripción Clave | Tecnologías & Enfoque |
| :--- | :--- | :--- |
| **[[01 - Arquitectura y Stack Tecnológico]]** | Visión del backend FastAPI/Python, frontend responsivo Tailwind/JS y motor Ollama local. | Python, SQLite, Tailwind, Chart.js, Ollama |
| **[[02 - Cuentas Bancarias y Saldo Mínimo]]** | Gestión de cuentas, categoría por propósito, target de "Saldo Mínimo" y visualización en gráficas. | Alertas de saldo, evolución patrimonial |
| **[[03 - Metas Financieras y Test de Viabilidad IA]]** | Creación de objetivos con Test de Estrés financiero con IA y ajustes automáticos con 1 clic. | Auditoría de viabilidad, flujo de caja real |
| **[[04 - Inversiones y Cartera de Activos]]** | Alta ágil y automatizada de activos, cotizaciones TradingView/Yahoo Finance y métricas de cartera. | Multi-activo, ETFs, acciones, renta fija |
| **[[05 - Gastos Recurrentes y Benchmarks España]]** | Comparador de gastos frente a medias de España (INE, CNMC, MITMA, AEAS), estacionalidad y mini-chat. | Benchmarking oficial, peritaje de facturas |
| **[[06 - Simulador de Inversión DCA e Interés Compuesto]]** | Simulador interactivo sin scroll, doble bloque (RV / RF), sliders sincronizados con inputs manuales y calibración IA. | Capitalización compuesta, IRPF España, 4% Rule |
| **[[07 - Asistente IA Aura y Herramientas Chat]]** | Asistente forense y herramientas interactivas guiadas para consultas financieras profundas. | LLM local (Aura Finance 8B), prompts forenses |
| **[[08 - Recordatorios y Automatizaciones]]** | Avisos quincenales (días 15 y fin de mes) para mantener la contabilidad siempre al día. | Tareas en segundo plano, alertas de salud |

---

## 🚀 Puntos Fuertes del Sistema

> [!TIP] Soberanía y Privacidad Total
> - **Cero fuga de datos:** Sin APIs de terceros para datos privados. Todo el procesamiento de extractos bancarios ocurre en tu máquina.
> - **Datos Oficiales Contrastados:** Benchmarks contrastados con el INE, la CNMC, el MITMA y AEAS para saber con precisión milimétrica si estás pagando de más en luz, alquiler, agua, gas o telefonía.
> - **IA con Criterio Cuantitativo:** La inteligencia artificial local actúa como un perito estricto, evaluando la viabilidad matemática de tus planes antes de dejártelos fijar.
