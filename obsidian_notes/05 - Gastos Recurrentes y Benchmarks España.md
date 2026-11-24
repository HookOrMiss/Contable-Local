---
title: Gastos Recurrentes y Benchmarks España
aliases: [Recurrentes, Suministros, Benchmarks España, Auditoría Recibos]
tags: [recurrentes, suministros, benchmark-espana, ine, cnmc, facturas, estacionalidad]
date: 2026-11-24
---

# 💡 Gastos Recurrentes y Benchmarks España

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[07 - Asistente IA Aura y Herramientas Chat]].

---

## 🏛️ Comparativa con Fuentes Oficiales Contrastadas

Una de las joyas del sistema contable es el contraste matemático y estadístico contra **fuentes públicas y reguladores oficiales de España** (INE, CNMC, MITMA, AEAS, Sedigas). Permite responder a la pregunta: *¿Estoy pagando de más por mis suministros o mi alquiler?*

```mermaid
graph LR
    subgraph Fuentes ["📚 Organismos Oficiales"]
        MITMA["MITMA / INE<br/>Alquiler"]
        CNMC_E["CNMC / REE<br/>Electricidad"]
        AEAS["AEAS / INE<br/>Agua"]
        SEDI["Sedigas / CNMC<br/>Gas"]
        CNMC_T["CNMC Telecom<br/>Wifi & Fibra"]
        INE_EPF["INE EPF<br/>Cesta Compra"]
    end

    subgraph Modulo ["🔍 Auditor de Recurrentes (Aura Vault)"]
        Match["Motor de Clasificación y Lectura de Extractos"]
        Estacional["Pesos de Estacionalidad Mensual (12 Meses)"]
        Forense["Peritaje Forense + Mini-Chat IA"]
    end

    Fuentes --> Modulo
    Match --> Forense
    Estacional --> Forense
```

---

## 📊 Tabla Maestra de Benchmarks Oficiales

| Partida / Suministro | Media Nacional Mensual | Fuente Oficial | Dinámica & Estacionalidad en España |
| :--- | :---: | :--- | :--- |
| **Alquiler / Vivienda** | **780,00 €** | **MITMA / INE** *(Sistema Estatal de Precios)* | Renta según LAU (ciudades medianas ~450-550 €; capitales ~850-1.300 €). Regla Banco de España: <35% de ingresos netos. |
| **Luz & Electricidad** | **62,50 €** | **CNMC / Red Eléctrica (REE)** | Consumo medio ~272 kWh/mes (4 kW). Picos bimodales en invierno (+18%) y verano (+18% por aire acondicionado). |
| **Agua & Saneamiento** | **19,80 €** | **INE / AEAS** *(Estudio Tarifas)* | ~133 litros/persona/día (~2,07 €/m³). Repunta un +10% a +22% en verano por altas temperaturas y riego. |
| **Gas & Calefacción** | **45,00 €** | **Sedigas / CNMC Panel de Hogares** | Máxima estacionalidad: entre 70-110 €/m en invierno (calefacción) frente a 18-22 €/m en verano (solo agua caliente). |
| **Wifi, Fibra & Móvil** | **44,50 €** | **CNMC** *(Panel de Hogares)* | Paquete convergente fibra + móvil (Low-cost Digi/O2: 25-33 €/m vs Tradicionales: 55-75 €/m). Tarifa plana fija. |
| **Alimentación & Despensa** | **444,00 €** | **INE** *(Presupuestos Familiares)* | Hogar medio de 2,4 personas (~190-210 €/persona/mes). Pico en diciembre (+25%) por festividades navideñas. |

---

## 📈 Estacionalidad Mensual Dinámica

El gasto de un hogar en España varía según la época del año. Aura Vault aplica una matriz de 12 factores ponderados:
- **Enero:** La "cuesta de enero" reduce el consumo en alimentación (0.92x), pero la calefacción por gas se dispara a su pico anual (1.65x).
- **Julio y Agosto:** La electricidad alcanza su segundo pico por climatización (1.18x) y el agua sube un +22% (1.22x).
- **Septiembre y Octubre:** Meses valle en energía con facturas mínimas antes de la llegada del frío.
- **Diciembre:** Disparo en compras de supermercado (+25%) y encendido pleno de calefacción.

---

## 🔍 Desglose Individual y Detección Automática

Al hacer clic en cualquier gasto recurrente de la lista:
1. **Detección sin Errores:**
   - **Alquiler:** Reconoce transferencias con conceptos como `Alquiler / Vivienda`, `Renta`, `Arrendamiento` o cuentas de categoría `Vivienda` (evitando caer erróneamente en Agua).
   - **Wifi & Telefonía:** Reconoce de forma robusta recibos de cualquier operador nacional (`DIGI SPAIN`, `VODAFONE`, `ORANGE`, `MOVISTAR`, `O2`, `PEPEPHONE`, `YOIGO`, etc.), leyendo el historial completo de pagos.
2. **Historial de Recibos:** Lista los últimos cobros bancarios con su variación respecto al mes previo (en verde si ha bajado, en rojo si ha subido).
3. **Mini-Chat IA & Comparador de Facturas:** Permite adjuntar el PDF o foto de una factura reciente para que Aura extraiga la potencia contratada, el consumo en kWh o m³ y compare punto a punto con tu historial previo.
4. **Cierre Cómodo (Backdrop Click):** Puedes cerrar el popup haciendo clic en cualquier parte fuera de la tarjeta modal.

---

Siguiente lectura recomendada: [[06 - Simulador de Inversión DCA e Interés Compuesto]].
