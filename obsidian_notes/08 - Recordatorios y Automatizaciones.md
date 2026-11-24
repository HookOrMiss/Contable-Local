---
title: Recordatorios y Automatizaciones
aliases: [Recordatorios, Notificaciones, Automatización]
tags: [automatizacion, recordatorios, notificaciones, habitos-financieros]
date: 2026-11-24
---

# ⏰ Recordatorios y Automatizaciones

Volver al [[00 - Índice General (MOC)|Índice General]].

---

## 📅 El Hábito de la Contabilidad al Día

El mayor enemigo de la salud financiera no son los gastos imprevistos, sino la falta de constancia al registrar y verificar los extractos bancarios. 

Aura Vault implementa un esquema quincenal de revisión programada:

```mermaid
journey
    title Ritmo Financiero Mensual en Aura Vault
    section Día 15 del Mes
      Recordatorio de mitad de mes: 5: Usuario
      Revisión de recibos cargados: 4: Usuario
      Auditoría de gasto en alimentación: 4: Sistema
    section Último Día del Mes
      Recordatorio de cierre mensual: 5: Usuario
      Conciliación nómina vs gastos: 5: Usuario
      Aportación automática a Metas / DCA: 5: Sistema
      Informe de salud financiera y tasa de ahorro: 4: Aura Finance
```

---

## 🔔 Pautas de Notificación Quincenal

1. **Día 15 de cada mes (Corte de Mitad de Mes):**
   - **Objetivo:** Verificar que no se hayan producido cargos duplicados en la primera quincena y comprobar si la cesta de la compra y los suministros van en línea con la previsión mensual.
   - **Aviso:** Recordatorio en el panel de notificaciones para descargar y revisar los movimientos recientes.

2. **Último día de cada mes (Cierre Mensual & Conciliación):**
   - **Objetivo:** Registrar el cobro de la nómina, verificar los recibos fijos ([[05 - Gastos Recurrentes y Benchmarks España|Alquiler, Wifi, Suministros]]) y calcular el ahorro neto real antes de iniciar las aportaciones al [[06 - Simulador de Inversión DCA e Interés Compuesto|Simulador / Cartera de Inversión]].
   - **Aviso:** Notificación de cierre con balance de mes e invitación a ejecutar la previsión predictiva de gastos del mes siguiente.

---

## 🛡️ Principio de Cero Molestias
- Los recordatorios no son intrusivos.
- Se muestran en el centro de avisos y notificaciones de la aplicación y pueden integrarse en el panel del sistema operativo.
- No dependen de servicios de correo ni servidores en la nube externos.

---

Volver al [[00 - Índice General (MOC)|Índice General de Notas]].
