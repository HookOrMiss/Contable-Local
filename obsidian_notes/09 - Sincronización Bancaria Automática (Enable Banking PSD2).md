---
title: Sincronización Bancaria Automática (Enable Banking PSD2)
aliases: [Enable Banking, PSD2, Bank Sync, Sincronización Bancaria]
tags: [bancos, psd2, enable-banking, automatizacion, ia, deduplicacion]
date: 2026-11-29
---

# 🏦 Sincronización Bancaria Automática (Enable Banking PSD2)

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[02 - Cuentas Bancarias y Saldo Mínimo]] y [[07 - Asistente IA Aura y Herramientas Chat]].

---

## 🎯 Propósito

Permitir la actualización automática de saldos reales y movimientos bancarios en España bajo la normativa europea **PSD2 (solo lectura)**, sin depender de servicios en la nube de pago y pasando cada movimiento nuevo por la **IA local** y tu **revisión previa** antes de guardarse en SQLite.

```mermaid
flowchart TD
    PIN["🔐 Desbloqueo con PIN"] --> Check{"¿Auto-sync activo?"}
    Check -->|No| Dash["📊 Entrar al Dashboard"]
    Check -->|Sí| Loader["⏳ Boot Loader 88%: Consultando PSD2..."]
    Loader --> Preview["POST /api/banksync/preview (JWT RS256)"]
    Preview --> Dedup["Doble Barrera Anti-Duplicados"]
    Dedup --> HasChanges{"¿Hay novedades?"}
    HasChanges -->|No| Dash
    HasChanges -->|Sí| Popup["🪟 Abrir Popup de Revisión (#modal-banksync-review)"]
    Popup --> AI["🧠 Pulido automático con Aura 8B (/api/bank/ai-enrich)"]
    AI --> Review["👀 Revisión por Cuenta Destino, Saldos y Conceptos"]
    Review -->|Confirmar| Commit["POST /api/banksync/commit → SQLite + Saldos"]
    Commit --> Dash
```

---

## ⚙️ Arquitectura e Implementación

- **Backend:**
  - `services/enable_banking_service.py`: firma peticiones `RS256` (`PyJWT` + `cryptography`) contra `https://api.enablebanking.com`, gestiona sesiones SCA (válidas 90 días), descarga saldos (`/balances`) y movimientos paginados (`/transactions`).
  - `routes/banksync_routes.py`: expone `/api/banksync/config`, `/api/banksync/banks`, `/api/banksync/auth`, `/api/banksync/callback`, `/api/banksync/connections`, `/api/banksync/preview`, `/api/banksync/commit` y `/api/banksync/sync`.
  - `database/db.py`: tabla `bank_connections` (`session_id`, `valid_until`, `accounts_json`, `account_map_json`, `last_sync_at`) y columna `external_tx_id` con índice único por cuenta en `transactions`.
- **Frontend:**
  - `frontend/js/modules/banksync.js`: gestión de credenciales (`Application ID`, clave privada `.pem`, `Redirect URL`), vinculación de bancos españoles, mapeo `IBAN → Cuenta en Aura Vault` y el modal `#modal-banksync-review`.

---

## 🛡️ Doble Barrera Anti-Duplicados y Separación por Cuentas

> [!IMPORTANT] Cero Duplicados y Cuentas Separadas
> 1. **Barrera 1 (Exacta API):** Cada movimiento importado desde Enable Banking guarda su `external_tx_id` único por cuenta (`idx_tx_external_account`), por lo que jamás se repite en futuras sincronizaciones.
> 2. **Barrera 2 (Cruce con `.xls` antiguos):** Si ya habías importado movimientos manualmente desde Excel/CSV (sin `external_tx_id`), `preview_sync()` compara por `(cuenta + fecha + tipo + importe)` y los marca como **`Posible duplicado (.xls)`** dejándolos **desmarcados por defecto**.
> 3. **Mapeo 1 a 1:** Cada IBAN del banco se asigna explícitamente a su cuenta de Aura Vault en **Ajustes → Sincronización Bancaria**, y el popup te muestra qué actualización recibe cada cuenta antes de confirmar.

> [!NOTE] Limitación PSD2 en Cuentas de Ahorro Puras
> Bajo PSD2, algunos bancos españoles (como ING con la *Cuenta Naranja*) solo exponen las cuentas de pago (*Cuenta Nómina*) en su API Open Banking y no las cuentas de ahorro puras. En esos casos, la cuenta de pago se sincroniza vía Enable Banking y la de ahorro puede mantenerse con traspasos internos o importación `.xls`.
