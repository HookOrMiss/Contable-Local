---
title: Índice General - Aura Vault (Contable Local)
aliases: [MOC, Home, Dashboard Documentación]
tags: [moc, aura-vault, finanzas, arquitectura, resumen]
date: 2026-11-29
status: completado
---

# 🏦 Aura Vault • Sistema Contable y Financiero Personal Local

> [!ABSTRACT] Resumen Ejecutivo
> **Aura Vault** es una aplicación de escritorio de gestión financiera personal, peritaje contable forense, sincronización bancaria PSD2 y simulación de inversiones, diseñada bajo una filosofía **100% privada, soberana y offline-first**. Todos los datos residen en local (SQLite WAL) protegidos por PIN, y las auditorías cognitivas se ejecutan en tu GPU mediante **Aura Finance 8B (Ollama)** sin enviar información confidencial a la nube.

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
    MOC --> BANK["[[09 - Sincronización Bancaria Automática (Enable Banking PSD2)]]"]

    ACC -.-> GOAL
    BANK -.-> ACC
    BANK -.-> CHAT
    REC -.-> GOAL
    INV -.-> SIM
    REC -.-> CHAT
```

---

## 🗺️ Mapa de Contenidos (MOC)

| Nota / Módulo | Descripción Clave | Tecnologías & Enfoque |
| :--- | :--- | :--- |
| **[[01 - Arquitectura y Stack Tecnológico]]** | Backend modular `aiohttp`, frontend ES Modules + Tailwind/KaTeX offline, pantalla completa PyWebView y seguridad por PIN. | Python, aiohttp, SQLite WAL, PyWebView, Ollama |
| **[[02 - Cuentas Bancarias y Saldo Mínimo]]** | Gestión de cuentas, categoría por propósito, target de "Saldo Mínimo", gráficas violeta/menta y tabla adaptativa sin scroll. | Alertas de saldo, evolución patrimonial |
| **[[03 - Metas Financieras y Test de Viabilidad IA]]** | Creación de objetivos con Test de Estrés financiero con IA y ajustes automáticos con 1 clic. | Auditoría de viabilidad, flujo de caja real |
| **[[04 - Inversiones y Cartera de Activos]]** | Alta ágil y automatizada de activos, cotizaciones TradingView/Yahoo Finance y métricas de cartera. | Multi-activo, ETFs, acciones, renta fija |
| **[[05 - Gastos Recurrentes y Benchmarks España]]** | Comparador de gastos frente a medias de España (INE, CNMC, MITMA, AEAS), estacionalidad y mini-chat. | Benchmarking oficial, peritaje de facturas |
| **[[06 - Simulador de Inversión DCA e Interés Compuesto]]** | Simulador interactivo sin scroll, doble bloque (RV / RF), IRPF España, hipoteca, viajes y calibración IA. | Capitalización compuesta, IRPF España, 4% Rule |
| **[[07 - Asistente IA Aura y Herramientas Chat]]** | Asistente forense en streaming, Generative UI (`:::ui_component`), KaTeX, warmup GPU, botón cancelar y chips de envío directo. | Aura Finance 8B, `think=false`, KaTeX |
| **[[08 - Recordatorios y Automatizaciones]]** | Notificaciones nativas en Windows (`AuraVault.Desktop.App`), horas configurables y avisos de IA en segundo plano. | Windows Toast PS1, tareas en segundo plano |
| **[[09 - Sincronización Bancaria Automática (Enable Banking PSD2)]]** | Conexión directa PSD2 de solo lectura, doble anti-duplicados (API + `.xls`), pulido IA local y popup de revisión al entrar. | Enable Banking, JWT RS256, `ai-enrich` |

---

## 🚀 Puntos Fuertes del Sistema

> [!TIP] Soberanía, Diseño y Privacidad Total
> - **Cero fuga de datos:** Base de datos SQLite local protegida por contraseña/PIN (`PBKDF2-SHA256`), bloqueo rápido `Alt+W` y auto-bloqueo tras 5 minutos de inactividad.
> - **App de Escritorio Completa:** Modo pantalla completa sin bordes (`fullscreen`), barra de carga continua `0% → 100%`, librerías locales offline (`/vendor/`) y foto de perfil almacenada en local.
> - **IA con Criterio Cuantitativo y Rápida:** Precarga automática en VRAM al arrancar y desbloquear, respuestas sin bloque oculto `<think>` y contexto financiero real contrastado con tu fecha y últimos movimientos.
