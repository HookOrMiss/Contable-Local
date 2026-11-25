---
title: Simulador de Inversión DCA e Interés Compuesto
aliases: [Simulador DCA, Interés Compuesto, Simulador de Inversión]
tags: [inversiones, dca, interes-compuesto, simulador, irpf, regla-4-porciento]
date: 2026-11-24
---

# 🚀 Simulador de Inversión DCA e Interés Compuesto

Volver al [[00 - Índice General (MOC)|Índice General]] o consultar [[04 - Inversiones y Cartera de Activos]].

---

## 🧮 Motor Matemático Financiero

El simulador implementa la fórmula exacta de **capitalización periódica compuesta mensual** (*Dollar Cost Averaging - DCA*), modelando la aportación periódica a principio de mes:

Para un bloque de inversión con aportación inicial $C_0$, aportación mensual $M$, tasa nominal anual $r$ y horizonte temporal de $t$ años ($n = 12 \times t$ meses, con tasa periódica mensual $r_m = \frac{r}{12}$):

$$\text{Valor}(t) = C_0 \times (1 + r_m)^n + M \times \frac{(1 + r_m)^n - 1}{r_m}$$

Si $r_m = 0$ (rentabilidad nula):
$$\text{Valor}(t) = C_0 + (M \times n)$$

El **Capital Total Aportado** se computa acumulando el principal:
$$\text{Capital}(t) = C_0 + M \times 12 \times t$$

---

## 🎛️ Experiencia de Usuario y Diseño del Popup

> [!TIP] Optimización Ergonómica
> Diseñado para visualizar el gráfico y los controles **en una vista amplia y equilibrada (`max-w-5xl`) de alta densidad sin scrollbar interior** (horizontal ni vertical):
> - **Inputs Editables a Mano:** Puedes arrastrar los sliders o hacer clic sobre el número y escribir directamente con el teclado (ej. poner 1.500 € o 8.5% directamente). Ambos controles permanecen sincronizados bidireccionalmente.
> - **Activar / Desactivar Bloques (Toggle):** Puedes apagar la Renta Fija o la Renta Variable para simular carteras 100% agresivas o 100% conservadoras con un solo clic. El bloque inactivo se atenúa y su serie desaparece de la gráfica.
> - **3 KPIs Clave:**
>   1. **Capital Aportado:** Total de tu propio dinero ahorrado e invertido.
>   2. **Interés Compuesto Generado:** Dinero generado exclusivamente por los rendimientos (con multiplicador `x1.8`, `x3.2`, etc.).
>   3. **Valor Final Estimado:** Patrimonio neto total acumulado (destacado en verde neón).

---

## ⚖️ Fiscalidad Española y Regla del 4%

El simulador calcula en tiempo real dos métricas fundamentales para la planificación a largo plazo:

### 1. Estimación de IRPF del Ahorro en España
Calcula el peaje fiscal de Hacienda si decidieras liquidar las ganancias en el año de destino, aplicando los tramos oficiales vigentes de la base liquidable del ahorro:
- Hasta 6.000 €: **19%**
- De 6.000 € a 50.000 €: **21%**
- De 50.000 € a 200.000 €: **23%**
- De 200.000 € a 300.000 €: **27%**
- Más de 300.000 €: **28%**

Muestra el **Valor Neto en Mano** tras liquidar el impuesto.

### 2. Regla del 4% (Retiro Seguro / Libertad Financiera)
Basada en el *Trinity Study*, calcula la renta pasiva mensual y anual que podrías retirar indefinidamente de tu cartera sin agotar el capital:
$$\text{Renta Pasiva Anual} = \text{Valor Final} \times 0.04 \quad \longrightarrow \quad \text{Renta Mensual} = \frac{\text{Renta Anual}}{12}$$

---

## 🧠 Calibración Realista de Mercado con IA

En la pestaña **Calibración IA**, el modelo local compara tus expectativas de rentabilidad frente al comportamiento histórico real de los índices mundiales:
- **S&P 500:** Histórico ~10% nominal (~7% real deflactado).
- **MSCI World:** Histórico ~8% nominal.
- **Drag de Comisiones (TER) e Inflación:** Advierte si estás proyectando un 14% continuo poco realista y ofrece un botón de **"Aplicar Calibración en Sliders"** para ajustar las tasas a valores empíricamente sostenibles.

---

Siguiente lectura recomendada: [[07 - Asistente IA Aura y Herramientas Chat]].
