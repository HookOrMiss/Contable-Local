---
title: Inversiones y Cartera de Activos
aliases: [Inversiones, Cartera, Activos, Broker]
tags: [inversiones, etfs, acciones, cartera, tradingview, yahoo-finance]
date: 2026-11-24
---

# 📈 Inversiones y Cartera de Activos

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[06 - Simulador de Inversión DCA e Interés Compuesto]].

---

## 🧭 Visión y Filosofía

Aura Vault permite llevar un control consolidado de la cartera de inversión sin intermediarios ni conexión forzada a APIs bancarias de terceros. Soporta:
- **ETFs Indexados:** MSCI World, S&P 500, Emerging Markets, Renta Fija Global.
- **Acciones Individuales:** Cotizadas en mercados europeos, estadounidenses y globales.
- **Fondos Monetarios / Letras del Tesoro:** Activos defensivos y liquidez remunerada.
- **Criptoactivos:** Bitcoin, Ethereum y otros activos bajo custodia.

---

## ⚡ Alta Simplificada y Automatizada de Activos

> [!TIP] Alta en 1 Clic con Autocompletado de Símbolos
> En iteraciones previas, dar de alta un activo requería rellenar múltiples campos técnicos (ISIN, ticker, mercado, divisa, comisión). Ahora el modal cuenta con autocompletado y resolución de símbolos compatibles:
> - Basta con escribir el nombre o ticker (ej. `VUAA`, `VWCE`, `AAPL`, `BTC`).
> - El sistema resuelve automáticamente el símbolo estandarizado para cotizaciones en vivo y widgets de TradingView (`BME:`, `NASDAQ:`, `XETRA:`, `BINANCE:`).

---

## 📊 Métricas de Cartera en Tiempo Real

Para cada activo y para el conjunto de la cartera se calculan:
1. **Precio Medio de Compra (PMC):** Ponderado por volumen de todas las compras y ventas históricas.
2. **Valoración Actual de Mercado:** `Títulos en Cartera × Precio de Mercado en Vivo`.
3. **Plusvalía Latente:** Ganancia o pérdida no realizada tanto en euros (€) como en porcentaje (%).
4. **Desglose de Asignación de Activos (Asset Allocation):**
   - Distribución porcentual entre Renta Variable, Renta Fija, Oro/Commodities, Cripto y Liquidez.
   - Comparación visual frente a la cartera objetivo (ej. Cartera Boglehead 80/20 o Cartera Permanente).

---

## 🔗 Conexión con el Simulador de Inversión
Los activos de la cartera pueden trasladarse directamente al [[06 - Simulador de Inversión DCA e Interés Compuesto|Simulador DCA]] para proyectar el crecimiento del patrimonio a 10, 20 o 30 años basándose en la tasa de ahorro y aportación mensual actual.

---

Siguiente lectura recomendada: [[05 - Gastos Recurrentes y Benchmarks España]].
