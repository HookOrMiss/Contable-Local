---
title: Cuentas Bancarias y Saldo Mínimo
aliases: [Cuentas, Depósitos, Saldo Mínimo]
tags: [cuentas, tesoreria, alertas, saldo-minimo]
date: 2026-11-24
---

# 💳 Cuentas Bancarias y Saldo Mínimo

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[03 - Metas Financieras y Test de Viabilidad IA]].

---

## 🎯 Concepto: Separar Cuentas Operativas de Metas

En Aura Vault, cada cuenta bancaria o depósito tiene una función específica para evitar mezclar el dinero del día a día con el colchón de seguridad o los fondos de inversión:

1. **Operativa (Día a día / Nómina):** Cuenta corriente principal para cobro de salarios y pago de recibos inmediatos.
2. **Colchón de Emergencia / Ahorro:** Fondos de alta liquidez destinados a imprevistos (3 a 6 meses de gastos).
3. **Metas / Vacaciones / Proyectos:** Fondos con un horizonte temporal concreto (ver [[03 - Metas Financieras y Test de Viabilidad IA]]).
4. **Cuenta Broker / Inversión:** Cuentas puente hacia activos financieros (ver [[04 - Inversiones y Cartera de Activos]]).
5. **Monedero Cripto / Hardware:** Custodia propia o exchanges.

---

## 🛡️ La Funcionalidad de "Saldo Mínimo"

> [!NOTE] Diferencia Clave: Saldo Mínimo vs Meta de Ahorro
> - En versiones iniciales, existía confusión al llamar "Meta" al colchón que se deseaba mantener en una cuenta corriente.
> - **Saldo Mínimo (€):** Es la línea de flotación o suelo de seguridad que el usuario no quiere perforar bajo ningún concepto. Funciona como una alerta temprana contra descubiertos.

### Comportamiento en la Interfaz:
1. **Modal de Creación y Edición:**
   - Si la categoría es estándar (Operativa, Emergencia, Inversión), el formulario muestra **TAE Interés (%)** y **Saldo Mínimo (€)** con la aclaración `alerta / target`.
   - Si la categoría elegida es **Metas**, estos campos se ocultan y dan paso al configurador de objetivo financiero.
2. **Tarjetas de Resumen de Cuentas:**
   - La tarjeta de cada cuenta muestra un badge discreto con el mínimo configurado (`Mín: €X`).
3. **Indicador de Estado en Saldo Actual:**
   - Muestra si la cuenta está actualmente por encima o por debajo de su umbral de seguridad:
     - 🟢 *Por encima del mínimo (+€X)*
     - 🔴 *Por debajo del umbral de alerta (-€Y)*
4. **Gráfica de Evolución de la Cuenta:**
   - Se dibuja una línea horizontal discontinua de referencia de color ámbar/gris que delimita el suelo establecido, permitiendo verificar visualmente si en algún mes hubo riesgo de perforación.

---

## 📋 Estructura de Datos en Base de Datos (SQLite)

```sql
CREATE TABLE accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,           -- 'checking', 'emergency', 'savings', 'investment', 'crypto'
    balance REAL DEFAULT 0.0,
    currency TEXT DEFAULT 'EUR',
    tae REAL DEFAULT 0.0,
    min_balance REAL DEFAULT 0.0,  -- Umbral de alerta de Saldo Mínimo
    goal_amount REAL,             -- Solo para metas (savings)
    goal_target_date TEXT,        -- Fecha estimada (YYYY-MM-DD)
    icon TEXT,
    color TEXT
);
```

---

Siguiente lectura recomendada: [[03 - Metas Financieras y Test de Viabilidad IA]].
