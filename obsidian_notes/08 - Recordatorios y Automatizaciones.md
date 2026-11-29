---
title: Recordatorios y Automatizaciones
aliases: [Recordatorios, Notificaciones, Automatización, Windows Toast]
tags: [automatizacion, recordatorios, notificaciones, windows-toast, habitos-financieros]
date: 2026-11-29
---

# ⏰ Recordatorios y Automatizaciones

Volver al [[00 - Índice General (MOC)|Índice General]].

---

## 📅 Automatización del Día a Día en Aura Vault

Aura Vault combina avisos nativos en Windows con automatizaciones en segundo plano para mantener tu contabilidad al día sin esfuerzo:

```mermaid
journey
    title Flujo de Automatizaciones en Aura Vault
    section Al Desbloquear (PIN)
      Warmup silencioso de IA en GPU: 5: Sistema
      Comprobación bancaria PSD2 (si Auto-sync activo): 5: Sistema
      Popup de revisión con IA (si hay movimientos nuevos): 5: Usuario
    section Día 15 y Fin de Mes
      Notificación nativa Windows (AuraVault.Desktop.App): 5: Sistema
      Conciliación y cierre mensual: 4: Usuario
    section En Segundo Plano
      Backup físico diario en SQLite: 5: Sistema
      Aviso toast si la IA termina en otra ventana: 5: Sistema
```

---

## 🔔 Notificaciones Nativas de Windows

- **Identidad Propia (`AuraVault.Desktop.App`):** Implementadas mediante `scripts/windows_notify.ps1` registrando el AUMID de Aura Vault en `HKCU` con el icono propio de la app (`frontend/assets/icon.png`), mostrando notificaciones reales en el Centro de Notificaciones de Windows 10/11 (con fallback a `NotifyIcon`).
- **Configuración desde Ajustes:**
  - **Interruptor general (`Activas`)** y **toggle independiente** para los recordatorios programados (Día 15 y Fin de mes).
  - **Selector de horas** personalizado para el aviso del día 15 (por defecto `10:00`) y el de fin de mes (por defecto `18:00`), con botón **Probar Toast** y **Guardar y Programar**.
- **Avisos de Respuesta IA:** Si lanzas una consulta larga en el Chat IA Local y cambias de pestaña o minimizas la app, Aura Vault muestra un punto indicador en la barra lateral y dispara una notificación nativa cuando la respuesta está lista.

---

## 🔄 Sincronización Bancaria y Backups Automáticos

- **Auto-Sync Bancario al Entrar:** Si está activado en [[09 - Sincronización Bancaria Automática (Enable Banking PSD2)|Ajustes → Sincronización Bancaria]], tras introducir tu PIN la pantalla de carga consulta tus bancos antes de entrar al Dashboard.
- **Auto-Backups Rotativos:** Copia física diaria automática en `database/backups/` al iniciar el servidor (conservando los últimos 7 días y 4 cierres mensuales).

---

Volver al [[00 - Índice General (MOC)|Índice General de Notas]].
