# Base de Conocimiento: Estrategia de Inversión y Gestión de Broker

## 1. Filosofía Bogleheads e Indexación Pasiva Global
La metodología creada por John C. Bogle (fundador de Vanguard) se apoya en tres principios empíricos respaldados por décadas de evidencia académica:
1. **Comprar el Mercado Entero:** La diversificación global máxima elimina el riesgo específico de compañías o países individuales sin penalizar la rentabilidad esperada.
2. **Minimizar Costes de Gestión:** El coste total (TER - Total Expense Ratio) es el predictor más fiable del rendimiento neto futuro. Un fondo activo que cobra 1.8% anual destruye más del 40% del capital final a 30 años en comparación con un fondo indexado de réplica física con TER de 0.12% - 0.20%.
3. **Horizonte Temporal y Disciplina Emocional:** El inversor no intenta adivinar el suelo ni el techo del mercado (*market timing*). Mantiene el rumbo durante las recesiones y aprovecha las caídas para comprar más barato.

### Asignación de Activos según Perfil de Riesgo
| Perfil | Renta Variable (RV) | Renta Fija (RF) | Volatilidad Esperada | Horizonte Temporal |
| :--- | :---: | :---: | :---: | :---: |
| **Conservador** | 30% | 70% | Baja (5-7%) | 3 - 5 años |
| **Moderado** | 60% | 40% | Media (9-12%) | 5 - 10 años |
| **Crecimiento / Agresivo** | 80% | 20% | Alta (13-16%) | > 10 años |
| **Joven / Máximo Crecimiento** | 100% | 0% | Muy Alta (>17%) | > 15 años |

---

## 2. Índices Globales de Referencia y Selección de Activos
- **FTSE All-World (ej. Vanguard VWCE):** Cubre **~47-49 países** (tanto desarrollados como emergentes) y más de 3.600 compañías de gran y mediana capitalización a nivel global. El peso de Estados Unidos ronda el **60% - 63%** (no el 70%), seguido de Japón (~5%), Reino Unido (~4%), Francia, Suiza, China, Taiwán e India.
- **MSCI World:** Agrupa únicamente empresas de **23 países desarrollados** (excluye por completo los mercados emergentes). En este índice el peso de EE.UU. sí alcanza el ~70%.
- **Riesgo Divisa Real (ETFs sin cobertura / Unhedged):** Que un ETF cotice en euros (EUR) en una bolsa europea (como Xetra o BME) es únicamente la **divisa de cotización y liquidación**. Si el ETF no tiene cobertura de divisa (es *unhedged*, como VWCE), el inversor asume el riesgo cambiario de las empresas subyacentes (~60-63% en USD). Si el dólar se deprecia frente al euro, el ETF en euros cae proporcionalmente aunque las cotizaciones en Wall Street no varíen.
- **Criptoactivos vs Renta Fija (Distinción Crítica):** Las criptomonedas (Bitcoin, Ethereum) son activos especulativos de volatilidad extrema (>45%-70% anualizada) y drawdowns históricos superiores al -75%. **NUNCA son activos seguros ni equivalentes a la renta fija**. Para reducir la volatilidad de una cartera de renta variable o estabilizarla se utilizan bonos gubernamentales de grado de inversión (ej. AGGH cubierto a EUR), letras del tesoro o fondos monetarios (€STR), jamás criptomonedas.
- **Valoración de Mercado vs Precio Medio de Compra:** Que un inversor particular tenga una plusvalía del +20% o +30% respecto a su precio medio de adquisición es un dato contable personal, NUNCA indica que el mercado o el ETF esté "sobrevalorado". La sobrevaloración o infravaloración objetiva se mide mediante múltiplos fundamentales agregados (PER forward, Shiller CAPE, rentabilidad por dividendo), no por la fecha o precio al que entró un inversor individual.
- **Acumulación (Acc) vs Distribución (Dist):** Para inversores residentes fiscales en España, los fondos y ETFs de **acumulación** son fiscalmente superiores porque los dividendos brutos se reinvierten automáticamente sin liquidar el 19%-28% en el IRPF, maximizando el interés compuesto.
- **Rebalanceo Eficiente de ETFs en España:** Dado que en España los ETFs NO cuentan con régimen de traspaso exento (tributan como acciones al 19%-28%), el rebalanceo de una cartera de ETFs debe realizarse prioritariamente mediante **nuevas aportaciones de ahorro (DCA)** dirigidas a los activos que hayan quedado infraponderados, evitando ventas innecesarias que desencadenen el peaje fiscal de Hacienda.

---

## 3. Metodología Dollar-Cost Averaging (DCA) y Calendario de Aportaciones
- **Regla del Primer Día:** Automatizar la orden de compra recurrente dentro de las primeras 48 horas tras recibir la nómina o ingresos del mes ("págate a ti mismo primero").
- **Eliminación del Sesgo Psicológico:** El inversor nunca se plantea si la bolsa está cara o barata. Si el mercado cae un 20%, su aportación mensual fija de 500 € adquiere más participaciones; si el mercado sube, sus activos existentes se revalorizan.

---

## 4. Protocolo Riguroso de Rebalanceo de Cartera
Con el paso del tiempo, los activos con mayor rendimiento (habitualmente la renta variable) crecen más rápido que los de menor riesgo, desequilibrando el perfil de riesgo deseado.

### Método 1: Rebalanceo Pasivo mediante Nuevas Aportaciones (Fiscalmente Eficiente)
- En lugar de vender activos que han subido (lo cual generaría un hecho imponible y tributación en IRPF o comisiones en broker), las aportaciones mensuales se dirigen exclusivamente a la clase de activo que se encuentre infraponderada respecto a su objetivo hasta restaurar el equilibrio.

### Método 2: Regla de Bandas de Tolerancia 5/25 (Protocolo Swensen)
Se activa una orden de rebalanceo explícito cuando:
1. Una clase de activo se desvía más de **5 puntos porcentuales absolutos** de su objetivo (ej. RV objetivo 80%, pero sube al 86%).
2. O cuando la desviación relativa supera el **25%** del peso objetivo del activo (especialmente útil para asignaciones pequeñas, ej. oro al 5% que caiga por debajo del 3.75%).

---

## 5. Fórmulas y Métricas Cuantitativas de Cartera
- **CAGR (Tasa de Crecimiento Anual Compuesto):**
  $$\text{CAGR} = \left(\frac{V_{\text{final}}}{V_{\text{inicial}}}\right)^{\frac{1}{n}} - 1$$
- **Ratio de Sharpe (Riesgo / Rentabilidad):**
  $$\text{Sharpe} = \frac{R_p - R_f}{\sigma_p}$$
  Donde $R_p$ es la rentabilidad de la cartera, $R_f$ es el tipo libre de riesgo (ej. Letras del Tesoro / Euribor 3M) y $\sigma_p$ es la desviación típica anualizada.
  - $< 1.0$: Rendimiento subóptimo para el riesgo asumido.
  - $1.0 - 1.5$: Cartera balanceada y eficiente.
  - $> 1.5$: Cartera institucional sobresaliente.
- **Regla del 72 (Duplicación de Capital):**
  $$\text{Años para duplicar} \approx \frac{72}{\text{Rentabilidad anual (\%) }}$$
  Ejemplo: Con un 7% anual compuesto neto de inflación en renta variable global, el capital se duplica aproximadamente cada 10,2 años.
- **Maximum Drawdown (MDD):** La mayor caída porcentual histórica desde un pico hasta un valle. Una cartera 100% renta variable debe tolerar caídas históricas de hasta -50% (ej. 2008), mientras que una 60/40 suele contener la caída en el entorno del -20% a -25%.
