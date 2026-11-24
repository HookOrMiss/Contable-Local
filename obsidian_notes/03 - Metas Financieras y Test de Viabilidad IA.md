---
title: Metas Financieras y Test de Viabilidad IA
aliases: [Metas, Objetivos de Ahorro, Test de Viabilidad]
tags: [metas, ia, test-estres, ahorro, viabilidad]
date: 2026-11-24
---

# 🎯 Metas Financieras y Test de Viabilidad IA

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[02 - Cuentas Bancarias y Saldo Mínimo]].

---

## 💡 Filosofía: Metas Realistas, Nada de Ilusiones

Fijar un objetivo como *"ahorrar 10.000 € en 6 meses cobrando 1.200 €"* es una receta para la frustración y el estrés financiero. Aura Vault integra un **filtro cuantitativo con IA** antes de permitir crear o alterar una meta.

```mermaid
sequenceDiagram
    autonumber
    actor Usuario
    participant Modal as Formulario de Cuenta
    participant Backend as API de Metas
    participant IA as Aura Finance 8B (Ollama)

    Usuario->>Modal: Elige categoría "Metas / Vacaciones"
    Modal->>Modal: Oculta TAE y Saldo Mínimo; muestra Target y Fecha
    Usuario->>Modal: Introduce Importe y Fecha Límite
    Usuario->>Modal: Clic en "Auditar Viabilidad & Crear Meta"
    Modal->>Backend: Envía propuesta de objetivo
    Backend->>Backend: Cruza ingresos netos reales vs gastos recurrentes
    Backend->>IA: Prompt de Peritaje Forense de Flujo de Caja
    IA-->>Backend: Veredicto (Viable / Inviable / Riesgoso) + Ajustes sugeridos
    Backend-->>Modal: Informe interactivo con botones de ajuste
    alt Inviable
        Usuario->>Modal: Clic en "Aceptar ajuste IA" (ej. +6 meses o -20% meta)
        Modal->>Backend: Confirma creación ajustada
    else Viable
        Usuario->>Modal: Confirma y crea la meta
    end
```

---

## 🔬 El Test de Estrés Financiero

El motor calcula en tiempo real:
1. **Esfuerzo Mensual Requerido:**
   $$\text{Aporte Mensual} = \frac{\text{Importe Objetivo} - \text{Aporte Inicial}}{\text{Meses Restantes}}$$
2. **Capacidad Real de Ahorro:**
   $$\text{Ahorro Disponible} = \text{Ingresos Medios Mensuales} - \text{Gastos Fijos} - \text{Media de Variables}$$
3. **Ratio de Estrés:** Si el esfuerzo mensual supera el 60% del ahorro libre del usuario, se activa una advertencia de riesgo de liquidez.

---

## ⚡ Modificaciones Rápidas con 1 Clic

Cuando el peritaje de la IA detecta que la meta es matemáticamente inalcanzable, ofrece alternativas ejecutables directamente desde la interfaz:
- 📅 **Ampliar Horizonte Temporal:** Calcula cuántos meses adicionales se necesitan para que la cuota mensual baje a un nivel seguro.
- 📉 **Reducir Importe:** Ajusta el objetivo final para que encaje exactamente dentro del flujo de caja del usuario.
- 💰 **Aumentar Aportación Inicial:** Si el usuario dispone de excedente en otra cuenta de ahorro.

---

## 📊 Gráfica Dinámica dentro de la Meta

En la pantalla individual de la meta:
- **Línea Ideal de Progreso Teórico:** Calcula dónde debería estar el saldo acumulado en cada fecha exacta para llegar a tiempo al 100%.
- **Línea Real de Saldo:** Refleja las aportaciones efectivas realizadas.
- **Delta en Tiempo Real:** Indica si vas por delante (*buffer* positivo) o si llevas retraso respecto al plan.

---

Siguiente lectura recomendada: [[04 - Inversiones y Cartera de Activos]].
