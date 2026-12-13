// =========================================================================
// MÓDULO: Hub de Simulaciones Financieras e Inteligencia Predictiva (ES Module)
// Layout: 2 Columnas (Izquierda: Datos + Gráfica | Derecha: Chat Conversacional IA)
// Enfoque: Desembolso Real de Caja y Coste a Fondo Perdido (Sin carteras abstractas)
// =========================================================================

import { fmt, escapeHtml, renderEnhancedMarkdown, showToast } from "./utils.js";

export let currentSimSubTab = 'housing'; // 'housing' | 'car' | 'travel' | 'invest'
export let housingMode = 'both'; // 'both' | 'buy' | 'rent'
export let carMode = 'both'; // 'both' | 'buy' | 'rent'
export let carScaleMode = 'annual'; // 'annual' (Evolución Años 1..8) | 'monthly' (Coste Mensual)

// Historial conversacional interactivo para cada simulador
export const simChatMessages = {
  housing: [
    {
      role: 'assistant',
      text: '👋 **Asesor Hipotecario e Inmobiliario IA (Aura-Finance 8B)** activo.\n\nEsta simulación calcula el **desembolso real de caja** (dinero que sale del bolsillo) entre comprar y alquilar en España, desglosando la entrada, el ITP autonómico, los intereses bancarios y el mantenimiento.\n\nPuedes alternar entre **Solo Compra**, **Solo Alquiler** o **Ambos**, o pedirme que calibre las cifras según tu sueldo y comunidad.'
    }
  ],
  car: [
    {
      role: 'assistant',
      text: '👋 **Auditor de Automoción & Financiación IA** listo.\n\nCompara la **compra de vehículo nuevo financiado** (con entrada, cuota mensual, última cuota / balloon y gastos de tenencia) frente al **renting todo incluido**.\n\nPuedes alternar entre la **Evolución por Años** (para ver el punto de inflexión cuando el coche queda pagado) y la **Comparativa Mensual**.'
    }
  ],
  travel: [
    {
      role: 'assistant',
      text: '👋 **Planificador Financiero de Proyectos & Metas** listo.\n\nDefine el presupuesto de tu viaje o gran proyecto y los meses previstos. Te calcularé el esfuerzo mensual de ahorro necesario y la viabilidad sin comprometer tu colchón de liquidez.'
    }
  ],
  invest: [
    {
      role: 'assistant',
      text: '👋 **Analista Cuantitativo de Inversión Indexada (DCA)** activo.\n\nProyecta tu cartera a largo plazo visualizando el efecto exponencial del interés compuesto frente al capital aportado de tu bolsillo.'
    }
  ],
  irpf: [
    {
      role: 'assistant',
      text: '👋 **Asesor Fiscal IRPF & Deducción por Alquiler IA (Aura-Finance 8B)** activo.\n\nCalculo tu cuota de IRPF estatal y autonómica, las retenciones esperadas en nómina y si tienes derecho a la **deducción autonómica por alquiler de vivienda habitual**.\n\nPregúntame cualquier duda sobre tramos, límites de edad, optimización con planes de pensiones o deducciones familiares.'
    }
  ],
  fire: [
    {
      role: 'assistant',
      text: '🔥 **Estratega de Independencia Financiera (FIRE)** activo.\n\nCalcula tu **Número FIRE** (regla del 4% / 25x tus gastos anuales), tu **Coast FIRE** y los años exactos hasta la libertad financiera ajustados a inflación.\n\nPulsa **"Usar datos reales"** para cargar tu patrimonio y ahorro medio desde Aura Vault.'
    }
  ]
};

// =========================================================================
// 1. NAVEGACIÓN Y SELECCIÓN DE SUB-SIMULADORES
// =========================================================================

export function switchSimSubTab(tab) {
  currentSimSubTab = tab;

  // Actualizar botones de selector
  ['housing', 'car', 'travel', 'invest', 'irpf', 'fire'].forEach(t => {
    const btn = document.getElementById(`sim-subtab-btn-${t}`);
    const view = document.getElementById(`sim-subview-${t}`);
    if (btn) {
      if (t === tab) {
        btn.className = "px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-primary text-on-primary shadow-sm flex items-center gap-2 transition-all cursor-pointer";
      } else {
        btn.className = "px-3.5 py-1.5 rounded-xl text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-all flex items-center gap-2 cursor-pointer";
      }
    }
    if (view) {
      view.classList.toggle('hidden', t !== tab);
    }
  });

  // Renderizar chat y gráfica de la pestaña activa
  renderSimChat(tab);
  if (tab === 'housing') updateHousingSimulation();
  else if (tab === 'car') updateCarSimulation();
  else if (tab === 'travel') updateTravelSimulation();
  else if (tab === 'invest') updateInvestHubSimulation();
  else if (tab === 'irpf') updateIrpfSimulation();
  else if (tab === 'fire') {
    if (!fireDefaultsLoaded) loadFireDefaults(false);
    else updateFireSimulation();
  }
}

// =========================================================================
// 2. MODOS DE VIVIENDA Y COCHE
// =========================================================================

export function setHousingMode(mode) {
  housingMode = mode;
  ['both', 'buy', 'rent'].forEach(m => {
    const btn = document.getElementById(`btn-housing-mode-${m}`);
    if (btn) {
      if (m === mode) {
        btn.className = "px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary/20 text-primary border border-primary/40 transition-all cursor-pointer";
      } else {
        btn.className = "px-2.5 py-1 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface transition-all cursor-pointer";
      }
    }
  });

  // Mostrar/ocultar inputs según modo
  const buyFields = document.querySelectorAll('.housing-field-buy');
  const rentFields = document.querySelectorAll('.housing-field-rent');
  buyFields.forEach(el => el.classList.toggle('hidden', mode === 'rent'));
  rentFields.forEach(el => el.classList.toggle('hidden', mode === 'buy'));

  updateHousingSimulation();
}

export function setCarMode(mode) {
  carMode = mode;
  ['both', 'buy', 'rent'].forEach(m => {
    const btn = document.getElementById(`btn-car-mode-${m}`);
    if (btn) {
      if (m === mode) {
        btn.className = "px-2.5 py-1 rounded-lg text-xs font-semibold bg-secondary/20 text-secondary border border-secondary/40 transition-all cursor-pointer";
      } else {
        btn.className = "px-2.5 py-1 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface transition-all cursor-pointer";
      }
    }
  });

  const buyFields = document.querySelectorAll('.car-field-buy');
  const rentFields = document.querySelectorAll('.car-field-rent');
  buyFields.forEach(el => el.classList.toggle('hidden', mode === 'rent'));
  rentFields.forEach(el => el.classList.toggle('hidden', mode === 'buy'));

  updateCarSimulation();
}

export function setCarScaleMode(scale) {
  carScaleMode = scale;
  const btnAnnual = document.getElementById('btn-car-scale-annual');
  const btnMonthly = document.getElementById('btn-car-scale-monthly');
  if (btnAnnual) {
    btnAnnual.className = scale === 'annual' 
      ? "px-2 py-0.5 rounded-md text-[10px] font-semibold bg-secondary/20 text-secondary border border-secondary/40 transition-all cursor-pointer"
      : "px-2 py-0.5 rounded-md text-[10px] font-medium text-on-surface-variant hover:text-on-surface transition-all cursor-pointer";
  }
  if (btnMonthly) {
    btnMonthly.className = scale === 'monthly'
      ? "px-2 py-0.5 rounded-md text-[10px] font-semibold bg-secondary/20 text-secondary border border-secondary/40 transition-all cursor-pointer"
      : "px-2 py-0.5 rounded-md text-[10px] font-medium text-on-surface-variant hover:text-on-surface transition-all cursor-pointer";
  }
  updateCarSimulation();
}

// =========================================================================
// 3. MATEMÁTICA Y GRÁFICAS (DATOS ARRIBA, GRÁFICA ABAJO)
// =========================================================================

// --- VIVIENDA (ENFOQUE DESEMBOLSO REAL DE CAJA) ---
export function updateHousingSimulation() {
  const priceInput = document.getElementById('sim-housing-price');
  const downPaymentInput = document.getElementById('sim-housing-downpayment');
  const rateInput = document.getElementById('sim-housing-rate');
  const yearsInput = document.getElementById('sim-housing-years');
  const rentInput = document.getElementById('sim-housing-rent');
  const regionSelect = document.getElementById('sim-housing-region');

  if (!priceInput) return;

  const price = parseFloat(priceInput.value) || 220000;
  const downPayment = parseFloat(downPaymentInput?.value) || 50000;
  const rate = parseFloat(rateInput?.value) || 2.9;
  const years = parseInt(yearsInput?.value) || 30;
  const rent = parseFloat(rentInput?.value) || 850;
  const region = regionSelect?.value || '8';

  // Sincronizar etiquetas numéricas
  const lblPrice = document.getElementById('sim-housing-price-val');
  const lblDown = document.getElementById('sim-housing-downpayment-val');
  const lblRate = document.getElementById('sim-housing-rate-val');
  const lblYears = document.getElementById('sim-housing-years-val');
  const lblRent = document.getElementById('sim-housing-rent-val');

  if (lblPrice) lblPrice.textContent = fmt(price);
  if (lblDown) lblDown.textContent = `${fmt(downPayment)} (${Math.round((downPayment / price) * 100)}%)`;
  if (lblRate) lblRate.textContent = `${rate.toFixed(1)}%`;
  if (lblYears) lblYears.textContent = `${years} años`;
  if (lblRent) lblRent.textContent = `${fmt(rent)}/mes`;

  // Cálculos hipotecarios (España)
  const itpRate = parseFloat(region) / 100.0;
  const notaryRegistry = price * 0.025; // 2.5% notaría, registro, gestoría, tasación
  const itpAmount = price * itpRate;
  const initialExpenses = itpAmount + notaryRegistry;
  const totalInitialCash = downPayment + initialExpenses;

  const loan = Math.max(0, price - downPayment);
  const rMonth = (rate / 100.0) / 12.0;
  const nMonths = years * 12;
  const mortgageMonthly = rMonth > 0 ? (loan * rMonth * Math.pow(1 + rMonth, nMonths)) / (Math.pow(1 + rMonth, nMonths) - 1) : (loan / nMonths);
  const propertyCostsMonthly = (price * 0.012) / 12.0; // IBI + Comunidad + Seguro + Mantenimiento (~1.2% anual)
  const totalBuyMonthly = mortgageMonthly + propertyCostsMonthly;
  const monthlyDiff = totalBuyMonthly - rent;

  // Intereses totales
  const totalPaidMortgage = mortgageMonthly * nMonths;
  const totalInterests = Math.max(0, totalPaidMortgage - loan);

  // Actualizar KPIs compactos
  const horizonMonths = parseInt(document.getElementById('sim-housing-horizon')?.value) || 24;
  const monthlySavingsGoal = Math.round(totalInitialCash / horizonMonths);

  const kpiInitial = document.getElementById('kpi-housing-initial');
  const kpiMonthly = document.getElementById('kpi-housing-monthly');
  const kpiVerdict = document.getElementById('kpi-housing-verdict');

  if (kpiInitial) kpiInitial.textContent = fmt(totalInitialCash);
  if (kpiMonthly) {
    if (housingMode === 'rent') {
      kpiMonthly.textContent = `${fmt(rent)}/m`;
    } else {
      kpiMonthly.textContent = `${fmt(monthlySavingsGoal)}/m`;
    }
  }
  if (kpiVerdict) {
    if (housingMode === 'buy') {
      kpiVerdict.textContent = `Cuota: ${fmt(mortgageMonthly)}/m`;
      kpiVerdict.className = "text-[11px] font-mono text-primary font-semibold truncate";
    } else if (housingMode === 'rent') {
      kpiVerdict.textContent = `Renta: ${fmt(rent)}/m`;
      kpiVerdict.className = "text-[11px] font-mono text-secondary font-semibold truncate";
    } else {
      kpiVerdict.textContent = `Hipoteca ${fmt(mortgageMonthly)}/m`;
      kpiVerdict.className = "text-[11px] font-mono text-secondary font-semibold truncate";
    }
  }

  // Curvas de Desembolso Real de Caja (Dinero salido del bolsillo)
  // Alquiler: se suma la renta año a año con actualización IPC del 2% anual
  // Compra: Año 0 (Entrada + ITP + Notaría), luego año a año cuotas + mantenimiento. A los 30 años la hipoteca acaba.
  const labels = [];
  const buyCashOut = [];
  const rentCashOut = [];
  const buySunkCost = []; // Gastos a fondo perdido (ITP + Intereses pagados + IBI)

  const ipcRate = 0.02; // 2% anual subida alquiler
  let cumRent = 0;
  let currentRentMonthly = rent;

  for (let y = 0; y <= Math.min(years, 35); y += (years > 20 ? 3 : 2)) {
    labels.push(`Año ${y}`);

    if (y === 0) {
      buyCashOut.push(Math.round(totalInitialCash));
      buySunkCost.push(Math.round(initialExpenses));
      rentCashOut.push(0);
    } else {
      // Alquiler acumulado
      const stepYears = y - (buyCashOut.length > 1 ? (y - (years > 20 ? 3 : 2)) : 0);
      for (let s = 0; s < stepYears; s++) {
        cumRent += currentRentMonthly * 12;
        currentRentMonthly *= (1 + ipcRate);
      }
      rentCashOut.push(Math.round(cumRent));

      // Compra: Dinero total salido de caja
      const activeMortgageYears = Math.min(y, years);
      const mortgagePaidSoFar = mortgageMonthly * 12 * activeMortgageYears;
      const upkeepPaidSoFar = propertyCostsMonthly * 12 * y;
      const totalBuyOut = totalInitialCash + mortgagePaidSoFar + upkeepPaidSoFar;
      buyCashOut.push(Math.round(totalBuyOut));

      // Coste a fondo perdido compra (lo que NO se recupera: ITP + intereses devengados + mantenimiento)
      const m = activeMortgageYears * 12;
      let amortizedPrincipal = loan;
      if (m < nMonths && rMonth > 0) {
        const remaining = (loan * (Math.pow(1 + rMonth, nMonths) - Math.pow(1 + rMonth, m))) / (Math.pow(1 + rMonth, nMonths) - 1);
        amortizedPrincipal = loan - remaining;
      }
      const interestsPaidSoFar = Math.max(0, mortgagePaidSoFar - amortizedPrincipal);
      const sunkCost = initialExpenses + interestsPaidSoFar + upkeepPaidSoFar;
      buySunkCost.push(Math.round(sunkCost));
    }
  }

  // Renderizar Chart.js
  let datasets = [];
  if (housingMode === 'buy') {
    datasets = [
      {
        label: 'Desembolso Total de Caja (Entrada + Cuotas + IBI)',
        data: buyCashOut,
        borderColor: '#4edea3',
        backgroundColor: 'rgba(78, 222, 163, 0.1)',
        fill: true,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2.5
      },
      {
        label: 'Coste a Fondo Perdido (Intereses + ITP + IBI)',
        data: buySunkCost,
        borderColor: '#f59e0b',
        backgroundColor: 'transparent',
        borderDash: [4, 4],
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2.5
      }
    ];
  } else if (housingMode === 'rent') {
    datasets = [
      {
        label: 'Dinero Total Pagado en Alquiler (con IPC 2%)',
        data: rentCashOut,
        borderColor: '#f87171',
        backgroundColor: 'rgba(248, 113, 113, 0.12)',
        fill: true,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2.5
      }
    ];
  } else {
    datasets = [
      {
        label: 'Comprar: Desembolso Total de Caja',
        data: buyCashOut,
        borderColor: '#4edea3',
        backgroundColor: 'rgba(78, 222, 163, 0.08)',
        fill: true,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2.5
      },
      {
        label: 'Alquilar: Dinero Acumulado Pagado (IPC 2%)',
        data: rentCashOut,
        borderColor: '#38bdf8',
        backgroundColor: 'transparent',
        borderDash: [5, 4],
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2.5
      }
    ];
  }

  renderSimChart('simHousingChart', {
    labels: labels,
    datasets: datasets
  });
}

// --- COCHE & RENTING (FINANCIACIÓN REAL CON ENTRADA, CUOTAS, BALLOON Y GASTOS) ---
export function updateCarSimulation() {
  const priceInput = document.getElementById('sim-car-price');
  const downPaymentInput = document.getElementById('sim-car-downpayment');
  const yearsInput = document.getElementById('sim-car-years');
  const rateInput = document.getElementById('sim-car-rate');
  const balloonInput = document.getElementById('sim-car-balloon');
  const kmInput = document.getElementById('sim-car-km');
  const rentingInput = document.getElementById('sim-car-renting-fee');

  if (!priceInput) return;

  const price = parseFloat(priceInput.value) || 30000;
  const downPayment = parseFloat(downPaymentInput?.value) || 6000;
  const years = parseInt(yearsInput?.value) || 4;
  const rate = parseFloat(rateInput?.value) || 7.5;
  const balloon = parseFloat(balloonInput?.value) || 10000;
  const kmYear = parseInt(kmInput?.value) || 15000;
  const rentingFee = parseFloat(rentingInput?.value) || 430;

  // Actualizar labels
  const lblPrice = document.getElementById('sim-car-price-val');
  const lblDown = document.getElementById('sim-car-downpayment-val');
  const lblYears = document.getElementById('sim-car-years-val');
  const lblRate = document.getElementById('sim-car-rate-val');
  const lblBalloon = document.getElementById('sim-car-balloon-val');
  const lblKm = document.getElementById('sim-car-km-val');
  const lblRenting = document.getElementById('sim-car-renting-fee-val');

  if (lblPrice) lblPrice.textContent = fmt(price);
  if (lblDown) lblDown.textContent = `${fmt(downPayment)} (${Math.round((downPayment / price) * 100)}%)`;
  if (lblYears) lblYears.textContent = `${years} años (${years * 12} meses)`;
  if (lblRate) lblRate.textContent = `${rate.toFixed(1)}% TIN`;
  if (lblBalloon) lblBalloon.textContent = balloon > 0 ? `${fmt(balloon)} (Final)` : '0 € (Lineal)';
  if (lblKm) lblKm.textContent = `${kmYear.toLocaleString('es-ES')} km/año`;
  if (lblRenting) lblRenting.textContent = `${fmt(rentingFee)}/mes`;

  // Cálculos de Financiación (España)
  const loan = Math.max(0, price - downPayment);
  const nMonths = years * 12;
  const rMonth = (rate / 100.0) / 12.0;

  let financeMonthly = 0;
  if (rMonth > 0) {
    if (balloon > 0 && balloon < loan) {
      const amortPart = loan - (balloon / Math.pow(1 + rMonth, nMonths));
      financeMonthly = (amortPart * rMonth * Math.pow(1 + rMonth, nMonths)) / (Math.pow(1 + rMonth, nMonths) - 1);
    } else {
      financeMonthly = (loan * rMonth * Math.pow(1 + rMonth, nMonths)) / (Math.pow(1 + rMonth, nMonths) - 1);
    }
  } else {
    financeMonthly = (loan - balloon) / nMonths;
  }

  // Costes de tenencia anuales
  const annualInsurance = 650;
  const annualMaint = 350;
  const annualTax = 130;
  const annualFuel = kmYear * 0.085;
  const annualOwnershipUpkeep = annualInsurance + annualMaint + annualTax + annualFuel;
  const monthlyOwnershipUpkeep = annualOwnershipUpkeep / 12.0;

  const totalMonthlyBuyDuringLoan = financeMonthly + monthlyOwnershipUpkeep;
  const totalMonthlyBuyAfterLoan = monthlyOwnershipUpkeep; // ¡Coche pagado!
  const totalMonthlyRenting = rentingFee + (annualFuel / 12.0);

  // Actualizar KPIs compactos
  const horizonMonths = parseInt(document.getElementById('sim-car-horizon')?.value) || 12;
  const monthlySavingsGoal = Math.round(downPayment / horizonMonths);

  const kpiInitial = document.getElementById('kpi-car-initial');
  const kpiMonthly = document.getElementById('kpi-car-monthly');
  const kpiAfter = document.getElementById('kpi-car-after');

  if (kpiInitial) kpiInitial.textContent = fmt(downPayment);
  if (kpiMonthly) {
    if (carMode === 'rent') {
      kpiMonthly.textContent = `${fmt(totalMonthlyRenting)}/m`;
    } else {
      kpiMonthly.textContent = `${fmt(monthlySavingsGoal)}/m`;
    }
  }
  if (kpiAfter) {
    if (carMode === 'rent') {
      kpiAfter.textContent = 'Cuota continua';
      kpiAfter.className = "text-[11px] font-mono text-on-surface font-semibold truncate";
    } else {
      kpiAfter.textContent = `Cuota: ${fmt(financeMonthly)}/m`;
      kpiAfter.className = "text-[11px] font-mono text-secondary font-semibold truncate";
    }
  }

  // Renderizar Gráfica según carScaleMode (Anual 1..8 años vs Mensual)
  if (carScaleMode === 'monthly') {
    // Comparativa de Gasto Mensual
    const labels = carMode === 'both' 
      ? ['Compra (Años 1-' + years + ')', 'Compra (Coche Pagado)', 'Renting Total']
      : carMode === 'buy'
      ? ['Financiando (' + years + ' años)', 'Pagado (Solo Seguro/Maint/Gasolina)']
      : ['Cuota Renting', 'Renting + Combustible'];

    const data = carMode === 'both'
      ? [Math.round(totalMonthlyBuyDuringLoan), Math.round(totalMonthlyBuyAfterLoan), Math.round(totalMonthlyRenting)]
      : carMode === 'buy'
      ? [Math.round(totalMonthlyBuyDuringLoan), Math.round(totalMonthlyBuyAfterLoan)]
      : [Math.round(rentingFee), Math.round(totalMonthlyRenting)];

    renderSimChart('simCarChart', {
      labels: labels,
      datasets: [
        {
          label: 'Gasto Mensual (€/mes)',
          data: data,
          backgroundColor: ['rgba(78, 222, 163, 0.75)', 'rgba(56, 189, 248, 0.75)', 'rgba(245, 158, 11, 0.75)'],
          borderRadius: 8
        }
      ]
    }, 'bar');
  } else {
    // Evolución Multianual Acumulada (Años 0 a 8)
    const labels = [];
    const buyCum = [];
    const rentCum = [];

    let currentBuyTotal = downPayment;
    let currentRentTotal = 0;

    for (let y = 0; y <= 8; y++) {
      labels.push(`Año ${y}`);
      if (y === 0) {
        buyCum.push(Math.round(downPayment));
        rentCum.push(0);
      } else {
        // Renting: cuota anual + combustible cada año
        currentRentTotal += (rentingFee * 12) + annualFuel;
        rentCum.push(Math.round(currentRentTotal));

        // Compra: cuotas de financiación si está dentro del plazo
        if (y <= years) {
          currentBuyTotal += (financeMonthly * 12) + annualOwnershipUpkeep;
          if (y === years && balloon > 0) {
            currentBuyTotal += balloon; // Pago de la cuota final balloon
          }
        } else {
          // Ya pagado: solo gastos de tenencia
          currentBuyTotal += annualOwnershipUpkeep;
        }
        buyCum.push(Math.round(currentBuyTotal));
      }
    }

    let datasets = [];
    if (carMode === 'buy') {
      datasets = [
        {
          label: 'Desembolso Total Compra (Entrada + Cuotas + Balloon + Mantenimiento)',
          data: buyCum,
          borderColor: '#4edea3',
          backgroundColor: 'rgba(78, 222, 163, 0.12)',
          fill: true,
          tension: 0.25,
          borderWidth: 2,
          pointRadius: 2.5
        }
      ];
    } else if (carMode === 'rent') {
      datasets = [
        {
          label: 'Desembolso Total Renting (Cuota continua + Gasolina)',
          data: rentCum,
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.12)',
          fill: true,
          tension: 0.25,
          borderWidth: 2,
          pointRadius: 2.5
        }
      ];
    } else {
      datasets = [
        {
          label: 'Compra: Desembolso Acumulado',
          data: buyCum,
          borderColor: '#4edea3',
          backgroundColor: 'rgba(78, 222, 163, 0.08)',
          fill: true,
          tension: 0.25,
          borderWidth: 2,
          pointRadius: 2.5
        },
        {
          label: 'Renting: Desembolso Acumulado',
          data: rentCum,
          borderColor: '#38bdf8',
          backgroundColor: 'transparent',
          borderDash: [5, 4],
          tension: 0.25,
          borderWidth: 2,
          pointRadius: 2.5
        }
      ];
    }

    renderSimChart('simCarChart', {
      labels: labels,
      datasets: datasets
    }, 'line');
  }
}

// --- VIAJES & PROYECTOS ---
export function updateTravelSimulation() {
  const budgetInput = document.getElementById('sim-travel-budget');
  const monthsInput = document.getElementById('sim-travel-months');
  const savedInput = document.getElementById('sim-travel-saved');
  const nameInput = document.getElementById('sim-travel-name');

  if (!budgetInput) return;

  const budget = parseFloat(budgetInput.value) || 3500;
  const months = Math.max(1, parseInt(monthsInput?.value) || 8);
  const saved = parseFloat(savedInput?.value) || 500;
  const name = nameInput?.value || 'Viaje / Gran Proyecto';

  const lblBudget = document.getElementById('sim-travel-budget-val');
  const lblMonths = document.getElementById('sim-travel-months-val');
  const lblSaved = document.getElementById('sim-travel-saved-val');

  if (lblBudget) lblBudget.textContent = fmt(budget);
  if (lblMonths) lblMonths.textContent = `${months} meses`;
  if (lblSaved) lblSaved.textContent = fmt(saved);

  const pending = Math.max(0, budget - saved);
  const monthlyNeeded = pending / months;
  const pct = Math.min(100, Math.round((saved / budget) * 100));

  const kpiMonthly = document.getElementById('kpi-travel-monthly');
  const kpiProgress = document.getElementById('kpi-travel-progress');
  const kpiPending = document.getElementById('kpi-travel-pending');

  if (kpiMonthly) kpiMonthly.textContent = `${fmt(monthlyNeeded)}/m`;
  if (kpiProgress) kpiProgress.textContent = `${pct}% financiado`;
  if (kpiPending) kpiPending.textContent = fmt(pending);

  const labels = [];
  const accumulated = [];
  const targetLine = [];

  for (let m = 0; m <= months; m++) {
    labels.push(`Mes ${m}`);
    accumulated.push(Math.round(saved + (monthlyNeeded * m)));
    targetLine.push(budget);
  }

  renderSimChart('simTravelChart', {
    labels: labels,
    datasets: [
      {
        label: 'Ahorro Acumulado',
        data: accumulated,
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.15)',
        fill: true,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2.5
      },
      {
        label: 'Presupuesto Meta',
        data: targetLine,
        borderColor: '#4edea3',
        borderDash: [5, 4],
        pointRadius: 0,
        fill: false,
        borderWidth: 1.5
      }
    ]
  });
}

// --- INVERSIÓN DCA ---
export function updateInvestHubSimulation() {
  const initialAInput = document.getElementById('sim-invest-initial-a');
  const monthlyAInput = document.getElementById('sim-invest-monthly-a');
  const rateAInput = document.getElementById('sim-invest-rate-a');
  const yearsInput = document.getElementById('sim-invest-years');

  if (!monthlyAInput) return;

  const initialA = parseFloat(initialAInput?.value) || 2000;
  const monthlyA = parseFloat(monthlyAInput.value) || 300;
  const rateA = parseFloat(rateAInput?.value) || 7.5;
  const years = parseInt(yearsInput?.value) || 20;

  const lblMonthly = document.getElementById('sim-invest-monthly-val');
  const lblYears = document.getElementById('sim-invest-years-val');
  const lblRate = document.getElementById('sim-invest-rate-val');

  if (lblMonthly) lblMonthly.textContent = `${fmt(monthlyA)}/mes`;
  if (lblYears) lblYears.textContent = `${years} años`;
  if (lblRate) lblRate.textContent = `${rateA.toFixed(1)}% anual`;

  const labels = [];
  const contributedData = [];
  const finalValueData = [];

  const rMonth = (rateA / 100.0) / 12.0;
  let currentPortfolio = initialA;
  let totalContributed = initialA;

  for (let y = 0; y <= years; y++) {
    labels.push(`Año ${y}`);
    if (y === 0) {
      contributedData.push(initialA);
      finalValueData.push(initialA);
    } else {
      for (let m = 0; m < 12; m++) {
        currentPortfolio = (currentPortfolio + monthlyA) * (1 + rMonth);
        totalContributed += monthlyA;
      }
      contributedData.push(Math.round(totalContributed));
      finalValueData.push(Math.round(currentPortfolio));
    }
  }

  const kpiContrib = document.getElementById('kpi-hub-invest-contrib');
  const kpiFinal = document.getElementById('kpi-hub-invest-final');
  const kpiInterest = document.getElementById('kpi-hub-invest-interest');

  const finalVal = finalValueData[finalValueData.length - 1];
  const totalContrib = contributedData[contributedData.length - 1];
  const totalInterest = Math.max(0, finalVal - totalContrib);

  if (kpiContrib) kpiContrib.textContent = fmt(totalContrib);
  if (kpiFinal) kpiFinal.textContent = fmt(finalVal);
  if (kpiInterest) kpiInterest.textContent = `+${fmt(totalInterest)}`;

  renderSimChart('simInvestChart', {
    labels: labels,
    datasets: [
      {
        label: 'Valor Total Cartera',
        data: finalValueData,
        borderColor: '#4edea3',
        backgroundColor: 'rgba(78, 222, 163, 0.15)',
        fill: true,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 2.5
      },
      {
        label: 'Capital Aportado de tu Bolsillo',
        data: contributedData,
        borderColor: '#94a3b8',
        backgroundColor: 'transparent',
        borderDash: [4, 4],
        tension: 0.1,
        borderWidth: 1.5,
        pointRadius: 2
      }
    ]
  });
}

// --- PLANIFICADOR IRPF Y DEDUCCIÓN ALQUILER ---
let irpfLastResult = null;

export async function updateIrpfSimulation() {
  const grossInput = document.getElementById('sim-irpf-gross');
  const communitySelect = document.getElementById('sim-irpf-community');
  const ageInput = document.getElementById('sim-irpf-age');
  const rentInput = document.getElementById('sim-irpf-rent');
  const pensionInput = document.getElementById('sim-irpf-pension');
  const childrenSelect = document.getElementById('sim-irpf-children');
  const disabilityCheckbox = document.getElementById('sim-irpf-disability');

  if (!grossInput) return;

  const gross_salary = parseFloat(grossInput.value) || 35000;
  const community = communitySelect ? communitySelect.value : 'madrid';
  const age = parseInt(ageInput?.value) || 30;
  const annual_rent = parseFloat(rentInput?.value) || 9600;
  const pension_contrib = parseFloat(pensionInput?.value) || 0;
  const children = parseInt(childrenSelect?.value) || 0;
  const disability = !!disabilityCheckbox?.checked;

  // Actualizar labels dinámicos
  const lblGross = document.getElementById('sim-irpf-gross-val');
  const lblAge = document.getElementById('sim-irpf-age-val');
  const lblRent = document.getElementById('sim-irpf-rent-val');
  const lblPension = document.getElementById('sim-irpf-pension-val');

  if (lblGross) lblGross.textContent = `€${fmt(gross_salary)}`;
  if (lblAge) lblAge.textContent = `${age} años`;
  if (lblRent) lblRent.textContent = `€${fmt(annual_rent)}/año (€${fmt(annual_rent / 12)}/mes)`;
  if (lblPension) lblPension.textContent = `€${fmt(pension_contrib)}/año`;

  try {
    const res = await fetch('/api/simulations/irpf/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gross_salary,
        community,
        age,
        annual_rent,
        pension_contrib,
        children,
        disability
      })
    });
    const data = await res.json();
    irpfLastResult = data;

    // Actualizar KPIs de resultados
    const kpiResult = document.getElementById('sim-irpf-kpi-result');
    const kpiResultSub = document.getElementById('sim-irpf-kpi-result-sub');
    const kpiTotalTax = document.getElementById('sim-irpf-kpi-total-tax');
    const kpiTaxSub = document.getElementById('sim-irpf-kpi-tax-sub');
    const kpiRentDed = document.getElementById('sim-irpf-kpi-rent-ded');
    const kpiRentSub = document.getElementById('sim-irpf-kpi-rent-sub');
    const kpiNetSalary = document.getElementById('sim-irpf-kpi-net-salary');

    if (kpiResult) {
      const isRefund = data.tax_return.type === 'refund';
      kpiResult.textContent = `€${fmt(data.tax_return.amount)}`;
      kpiResult.className = isRefund ? "text-xl font-bold text-primary font-mono mt-0.5" : "text-xl font-bold text-error font-mono mt-0.5";
    }
    if (kpiResultSub) {
      kpiResultSub.textContent = data.tax_return.label;
    }
    if (kpiTotalTax) {
      kpiTotalTax.textContent = `€${fmt(data.total_tax_payable)}`;
    }
    if (kpiTaxSub) {
      kpiTaxSub.textContent = `Tipo efectivo: ${data.effective_tax_rate}% | Marginal: ${data.marginal_rate}%`;
    }
    if (kpiRentDed) {
      kpiRentDed.textContent = `€${fmt(data.rent_deduction.amount)}`;
      kpiRentDed.className = data.rent_deduction.applies ? "text-xl font-bold text-secondary font-mono mt-0.5" : "text-xl font-bold text-on-surface-variant font-mono mt-0.5";
    }
    if (kpiRentSub) {
      kpiRentSub.textContent = data.rent_deduction.reasons.length ? data.rent_deduction.reasons.join(', ') : 'No aplica deducción';
    }
    if (kpiNetSalary) {
      kpiNetSalary.textContent = `€${fmt(data.net_monthly_salary_12)}/m (12 pagas) • €${fmt(data.net_monthly_salary_14)}/m (14 pagas)`;
    }

    renderIrpfDonutChart(data);
  } catch (err) {
    console.error('Error calculando simulación IRPF:', err);
  }
}

function renderIrpfDonutChart(data) {
  const canvas = document.getElementById('sim-irpf-chart');
  if (!canvas || !window.Chart) return;

  if (canvas._chartInstance) {
    canvas._chartInstance.destroy();
  }

  const ctx = canvas.getContext('2d');
  canvas._chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Sueldo Neto en Bolsillo', 'Cuota IRPF Líquida', 'Cotizaciones Seg. Social', 'Ahorro Fiscal Deducción'],
      datasets: [{
        data: [
          data.net_annual_salary,
          data.total_tax_payable,
          data.ss_contributions,
          data.rent_deduction.amount
        ],
        backgroundColor: [
          '#4edea3', // Verde primario
          '#f87171', // Rojo IRPF
          '#38bdf8', // Azul cielo Seguridad Social
          '#d0bcff'  // Violeta Deducción Ahorro
        ],
        borderColor: '#0f131c',
        borderWidth: 2,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: {
          display: true,
          position: 'right',
          labels: {
            boxWidth: 8,
            boxHeight: 8,
            usePointStyle: true,
            font: { family: 'JetBrains Mono', size: 10 },
            color: '#8e9099'
          }
        },
        tooltip: {
          backgroundColor: '#0f131c',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          callbacks: {
            label: function(ctx) {
              const val = ctx.raw || 0;
              const total = data.gross_salary || 1;
              const pct = (val / total * 100).toFixed(1);
              return ` ${ctx.label}: €${fmt(val)} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

// --- RENDERIZADOR GENERAL DE CHART.JS ---
function renderSimChart(canvasId, chartData, chartType = 'line') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  if (canvas._chartInstance) {
    canvas._chartInstance.destroy();
  }

  const ctx = canvas.getContext('2d');

  canvas._chartInstance = new Chart(ctx, {
    type: chartType,
    data: chartData,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            font: { size: 10, family: 'monospace' },
            color: '#94a3b8'
          }
        },
        tooltip: {
          backgroundColor: '#1e293b',
          borderColor: '#475569',
          borderWidth: 1,
          titleFont: { size: 11, weight: 'bold' },
          bodyFont: { size: 11 },
          padding: 8,
          callbacks: {
            label: function(context) {
              const val = context.parsed.y ?? context.parsed;
              return ` ${context.dataset.label}: ${fmt(val)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(148, 163, 184, 0.08)' },
          ticks: { color: '#64748b', font: { size: 9, family: 'monospace' } }
        },
        y: {
          grid: { color: 'rgba(148, 163, 184, 0.08)' },
          ticks: {
            color: '#64748b',
            font: { size: 9, family: 'monospace' },
            callback: (v) => `€${(v >= 1000 ? Math.round(v / 1000) + 'k' : v)}`
          }
        }
      }
    }
  });
}

// =========================================================================
// 3B. CALCULADORA FIRE (MAYBE FINANCE)
// =========================================================================
let fireDefaultsLoaded = false;
let fireLastResult = null;
let fireChartInstance = null;

export async function loadFireDefaults(notify = false) {
  try {
    const res = await fetch('/api/simulations/fire/defaults');
    const data = await res.json();
    if (data.success && data.defaults) {
      const d = data.defaults;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal('sim-fire-nw', d.current_net_worth);
      setVal('sim-fire-age', d.current_age);
      setVal('sim-fire-expenses', d.monthly_expenses);
      setVal('sim-fire-savings', d.monthly_savings);
      setVal('sim-fire-return', d.expected_return);
      setVal('sim-fire-inflation', d.inflation_rate);
      setVal('sim-fire-swr', d.swr);
      fireDefaultsLoaded = true;
      if (notify) showToast('🔥 Datos reales de patrimonio y gasto cargados.', 'success');
    }
  } catch (e) {
    console.warn('No se pudieron cargar defaults FIRE:', e);
  }
  updateFireSimulation();
}

export async function updateFireSimulation() {
  const payload = {
    current_net_worth: parseFloat(document.getElementById('sim-fire-nw')?.value) || 0,
    current_age: parseInt(document.getElementById('sim-fire-age')?.value, 10) || 28,
    monthly_expenses: parseFloat(document.getElementById('sim-fire-expenses')?.value) || 1200,
    monthly_savings: parseFloat(document.getElementById('sim-fire-savings')?.value) || 0,
    expected_return: parseFloat(document.getElementById('sim-fire-return')?.value) || 7.0,
    inflation_rate: parseFloat(document.getElementById('sim-fire-inflation')?.value) || 2.5,
    swr: parseFloat(document.getElementById('sim-fire-swr')?.value) || 4.0,
    fire_mode: document.getElementById('sim-fire-mode')?.value || 'regular'
  };

  try {
    const res = await fetch('/api/simulations/fire/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) return;
    fireLastResult = data;

    const kpiNum = document.getElementById('sim-fire-kpi-number');
    const kpiProg = document.getElementById('sim-fire-kpi-progress');
    const kpiYears = document.getElementById('sim-fire-kpi-years');
    const kpiAge = document.getElementById('sim-fire-kpi-age');
    const kpiCoast = document.getElementById('sim-fire-kpi-coast');
    const kpiCoastSub = document.getElementById('sim-fire-kpi-coast-status');
    const savRateBadge = document.getElementById('sim-fire-savings-rate');

    if (kpiNum) kpiNum.innerText = `€${fmt(data.fire_number)}`;
    if (kpiProg) kpiProg.innerText = `${data.progress_pct}% completado`;
    if (kpiYears) kpiYears.innerText = data.years_to_fire !== null ? `${data.years_to_fire} años` : '> 70 años';
    if (kpiAge) kpiAge.innerText = data.fire_age !== null ? `Edad: ${data.fire_age} años` : 'Sube ahorro mensual';
    if (kpiCoast) kpiCoast.innerText = `€${fmt(data.coast_fire_number)}`;
    if (kpiCoastSub) kpiCoastSub.innerText = data.coast_reached ? '✅ Coast FIRE alcanzado' : 'Meta para los 65 años';
    if (savRateBadge) savRateBadge.innerText = `Tasa ahorro: ${data.savings_rate_pct}%`;

    const sensEl = document.getElementById('sim-fire-sensitivity');
    if (sensEl && Array.isArray(data.sensitivity)) {
      sensEl.innerHTML = data.sensitivity.map(s => `
        <div class="p-1.5 rounded-lg bg-surface-container border border-outline-variant/40 text-center">
          <div class="text-on-surface-variant truncate">${escapeHtml(s.label)}</div>
          <div class="font-bold text-on-surface mt-0.5">${s.years !== null ? `${s.years}a (${s.age})` : '>70a'}</div>
        </div>
      `).join('');
    }

    renderFireChart(data.trajectory || []);
  } catch (e) {
    console.error('Error calculando FIRE:', e);
  }
}

function renderFireChart(trajectory) {
  const canvas = document.getElementById('sim-fire-chart');
  if (!canvas || typeof Chart === 'undefined') return;
  if (fireChartInstance) fireChartInstance.destroy();

  const labels = trajectory.map(p => `${p.age}a`);
  const nwData = trajectory.map(p => p.net_worth);
  const fireTarget = trajectory.map(p => p.fire_number);
  const contribData = trajectory.map(p => p.contributions_only);

  fireChartInstance = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Patrimonio Real Proyectado',
          data: nwData,
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.14)',
          fill: true,
          tension: 0.3,
          borderWidth: 2,
          pointRadius: 0
        },
        {
          label: 'Número FIRE',
          data: fireTarget,
          borderColor: '#10b981',
          borderDash: [5, 5],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false
        },
        {
          label: 'Solo Aportaciones',
          data: contribData,
          borderColor: '#64748b',
          borderWidth: 1,
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#94a3b8', font: { size: 9 } } },
        tooltip: {
          callbacks: { label: (ctx) => ` ${ctx.dataset.label}: €${fmt(ctx.parsed.y)}` }
        }
      },
      scales: {
        x: { grid: { color: 'rgba(148,163,184,0.08)' }, ticks: { color: '#64748b', font: { size: 9, family: 'monospace' } } },
        y: {
          grid: { color: 'rgba(148,163,184,0.08)' },
          ticks: {
            color: '#64748b',
            font: { size: 9, family: 'monospace' },
            callback: (v) => `€${v >= 1000 ? Math.round(v / 1000) + 'k' : v}`
          }
        }
      }
    }
  });
}

// =========================================================================
// 4. CHAT CONVERSACIONAL IA & PROPUESTAS DE CALIBRACIÓN
// =========================================================================

export function renderSimChat(simType = currentSimSubTab) {
  const container = document.getElementById(`sim-ai-chat-messages-${simType}`);
  if (!container) return;

  const msgs = simChatMessages[simType] || [];
  let html = '';

  msgs.forEach((m, idx) => {
    const isAssistant = m.role === 'assistant';
    html += `
      <div class="flex gap-2.5 ${isAssistant ? 'justify-start' : 'justify-end'}">
        ${isAssistant ? `
          <div class="w-6 h-6 rounded-lg bg-secondary/20 text-secondary flex items-center justify-center shrink-0 mt-0.5">
            <span class="material-symbols-outlined text-[14px]">smart_toy</span>
          </div>
        ` : ''}
        <div class="max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
          isAssistant 
            ? 'bg-surface-container border border-outline-variant/40 text-on-surface shadow-sm' 
            : 'bg-primary text-on-primary font-medium'
        }">
          ${isAssistant ? renderEnhancedMarkdown(m.text) : escapeHtml(m.text)}
          ${m.proposal ? renderSimProposalCard(simType, m.proposal, idx) : ''}
        </div>
        ${!isAssistant ? `
          <div class="w-6 h-6 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-0.5">
            <span class="material-symbols-outlined text-[14px]">person</span>
          </div>
        ` : ''}
      </div>
    `;
  });

  container.innerHTML = html;
  container.scrollTop = container.scrollHeight;
}

function renderSimProposalCard(simType, proposal, msgIdx) {
  if (!proposal || !proposal.changes) return '';

  const changesList = Object.entries(proposal.changes).map(([k, v]) => {
    let label = k;
    let formattedVal = v;
    if (k === 'home_price') { label = 'Precio Vivienda'; formattedVal = fmt(v); }
    else if (k === 'down_payment') { label = 'Entrada'; formattedVal = fmt(v); }
    else if (k === 'mortgage_rate') { label = 'Tipo Interés'; formattedVal = `${v}%`; }
    else if (k === 'years') { label = 'Plazo'; formattedVal = `${v} años`; }
    else if (k === 'monthly_rent') { label = 'Alquiler Mensual'; formattedVal = `${fmt(v)}/m`; }
    else if (k === 'car_price') { label = 'Precio Coche'; formattedVal = fmt(v); }
    else if (k === 'interest_rate') { label = 'Interés Financiación'; formattedVal = `${v}% TIN`; }
    else if (k === 'balloon') { label = 'Cuota Final Balloon'; formattedVal = fmt(v); }
    else if (k === 'km_year') { label = 'Km Anuales'; formattedVal = `${v.toLocaleString('es-ES')} km`; }
    else if (k === 'renting_fee') { label = 'Cuota Renting'; formattedVal = `${fmt(v)}/m`; }
    else if (k === 'target_budget') { label = 'Presupuesto'; formattedVal = fmt(v); }
    else if (k === 'months') { label = 'Meses Plazo'; formattedVal = `${v} meses`; }
    else if (k === 'monthly_a') { label = 'Aportación RV'; formattedVal = `${fmt(v)}/m`; }

    return `
      <div class="flex justify-between items-center py-0.5 border-b border-outline-variant/30 text-[11px]">
        <span class="text-on-surface-variant font-medium">${label}:</span>
        <span class="font-bold text-on-surface font-mono">${formattedVal}</span>
      </div>
    `;
  }).join('');

  if (proposal.applied) {
    return `
      <div class="mt-2.5 p-2.5 rounded-xl bg-primary/10 border border-primary/30 text-[11px] text-primary flex items-center gap-1.5 font-medium">
        <span class="material-symbols-outlined text-[15px]">check_circle</span>
        <span>Parámetros aplicados con éxito a la simulación.</span>
      </div>
    `;
  }

  return `
    <div class="mt-3 p-3 rounded-xl bg-surface-container-high/90 border border-secondary/40 shadow-sm">
      <div class="flex items-center justify-between pb-1.5 mb-2 border-b border-outline-variant/40">
        <span class="text-xs font-bold text-secondary flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">tune</span>
          ${escapeHtml(proposal.title || 'Propuesta de Calibración')}
        </span>
        <span class="text-[9px] font-mono uppercase bg-secondary/15 text-secondary px-2 py-0.5 rounded-full border border-secondary/30">Acción Requerida</span>
      </div>
      <p class="text-[11px] text-on-surface-variant mb-2">${escapeHtml(proposal.explanation || '')}</p>
      <div class="space-y-0.5 mb-2.5 bg-surface-container p-2 rounded-lg">
        ${changesList}
      </div>
      <div class="flex items-center gap-2">
        <button onclick="applySimProposal('${simType}', ${msgIdx})" class="px-3 py-1.5 rounded-xl bg-secondary text-on-secondary text-xs font-semibold hover:bg-secondary/90 transition-all shadow-sm flex items-center gap-1.5 cursor-pointer">
          <span class="material-symbols-outlined text-[14px]">check</span>
          <span>Aceptar y Aplicar Datos</span>
        </button>
      </div>
    </div>
  `;
}

export function applySimProposal(simType, msgIdx) {
  const msg = simChatMessages[simType]?.[msgIdx];
  if (!msg || !msg.proposal || !msg.proposal.changes) return;

  const c = msg.proposal.changes;

  if (simType === 'housing') {
    if (c.home_price) document.getElementById('sim-housing-price').value = c.home_price;
    if (c.down_payment) document.getElementById('sim-housing-downpayment').value = c.down_payment;
    if (c.mortgage_rate) document.getElementById('sim-housing-rate').value = c.mortgage_rate;
    if (c.years) document.getElementById('sim-housing-years').value = c.years;
    if (c.monthly_rent) document.getElementById('sim-housing-rent').value = c.monthly_rent;
    if (c.region) {
      const reg = document.getElementById('sim-housing-region');
      if (reg) {
        if (c.region.includes('Madrid') || c.region === '6') reg.value = '6';
        else if (c.region.includes('Cataluña') || c.region.includes('Valencia') || c.region === '10') reg.value = '10';
        else if (c.region.includes('Andalucía') || c.region === '7') reg.value = '7';
        else reg.value = '8';
      }
    }
    updateHousingSimulation();
  } else if (simType === 'car') {
    if (c.car_price) document.getElementById('sim-car-price').value = c.car_price;
    if (c.down_payment) document.getElementById('sim-car-downpayment').value = c.down_payment;
    if (c.years) document.getElementById('sim-car-years').value = c.years;
    if (c.interest_rate) document.getElementById('sim-car-rate').value = c.interest_rate;
    if (c.balloon !== undefined) document.getElementById('sim-car-balloon').value = c.balloon;
    if (c.km_year) document.getElementById('sim-car-km').value = c.km_year;
    if (c.renting_fee) document.getElementById('sim-car-renting-fee').value = c.renting_fee;
    updateCarSimulation();
  } else if (simType === 'travel') {
    if (c.target_budget) document.getElementById('sim-travel-budget').value = c.target_budget;
    if (c.months) document.getElementById('sim-travel-months').value = c.months;
    if (c.current_saved) document.getElementById('sim-travel-saved').value = c.current_saved;
    updateTravelSimulation();
  } else if (simType === 'invest') {
    if (c.monthly_a) document.getElementById('sim-invest-monthly-a').value = c.monthly_a;
    if (c.rate_a) document.getElementById('sim-invest-rate-a').value = c.rate_a;
    if (c.years) document.getElementById('sim-invest-years').value = c.years;
    updateInvestHubSimulation();
  } else if (simType === 'fire') {
    if (c.monthly_savings !== undefined) document.getElementById('sim-fire-savings').value = c.monthly_savings;
    if (c.monthly_expenses !== undefined) document.getElementById('sim-fire-expenses').value = c.monthly_expenses;
    if (c.swr !== undefined) document.getElementById('sim-fire-swr').value = c.swr;
    updateFireSimulation();
  }

  msg.proposal.applied = true;
  renderSimChat(simType);
  showToast('✅ Parámetros de la simulación actualizados por la IA.', 'success');
}

export async function sendSimChatMessage(simType, promptText = null) {
  const input = document.getElementById(`sim-ai-chat-input-${simType}`);
  const text = promptText || (input ? input.value.trim() : '');
  if (!text) return;

  if (input) {
    input.value = '';
    input.style.height = 'auto';
  }

  if (!simChatMessages[simType]) simChatMessages[simType] = [];
  simChatMessages[simType].push({ role: 'user', text: text });
  renderSimChat(simType);

  const container = document.getElementById(`sim-ai-chat-messages-${simType}`);
  const typingDiv = document.createElement('div');
  typingDiv.id = `sim-typing-indicator-${simType}`;
  typingDiv.className = "flex items-center gap-2 text-xs text-on-surface-variant font-mono p-2";
  typingDiv.innerHTML = `
    <span class="material-symbols-outlined text-[16px] text-secondary animate-spin">sync</span>
    <span>Aura-Finance 8B analizando parámetros y calculando...</span>
  `;
  if (container) {
    container.appendChild(typingDiv);
    container.scrollTop = container.scrollHeight;
  }

  let params = {};
  if (simType === 'housing') {
    params = {
      mode: housingMode,
      home_price: document.getElementById('sim-housing-price')?.value,
      down_payment: document.getElementById('sim-housing-downpayment')?.value,
      mortgage_rate: document.getElementById('sim-housing-rate')?.value,
      years: document.getElementById('sim-housing-years')?.value,
      monthly_rent: document.getElementById('sim-housing-rent')?.value,
      region: document.getElementById('sim-housing-region')?.options[document.getElementById('sim-housing-region')?.selectedIndex]?.text
    };
  } else if (simType === 'car') {
    params = {
      mode: carMode,
      car_price: document.getElementById('sim-car-price')?.value,
      down_payment: document.getElementById('sim-car-downpayment')?.value,
      years: document.getElementById('sim-car-years')?.value,
      interest_rate: document.getElementById('sim-car-rate')?.value,
      balloon: document.getElementById('sim-car-balloon')?.value,
      km_year: document.getElementById('sim-car-km')?.value,
      renting_fee: document.getElementById('sim-car-renting-fee')?.value
    };
  } else if (simType === 'travel') {
    params = {
      target_budget: document.getElementById('sim-travel-budget')?.value,
      months: document.getElementById('sim-travel-months')?.value,
      current_saved: document.getElementById('sim-travel-saved')?.value,
      project_name: document.getElementById('sim-travel-name')?.value
    };
  } else if (simType === 'invest') {
    params = {
      initial_a: document.getElementById('sim-invest-initial-a')?.value,
      monthly_a: document.getElementById('sim-invest-monthly-a')?.value,
      rate_a: document.getElementById('sim-invest-rate-a')?.value,
      years: document.getElementById('sim-invest-years')?.value
    };
  } else if (simType === 'irpf') {
    const commEl = document.getElementById('sim-irpf-community');
    params = {
      gross_salary: document.getElementById('sim-irpf-gross')?.value || 35000,
      community: commEl ? commEl.value : 'madrid',
      community_name: commEl ? commEl.options[commEl.selectedIndex]?.text : 'Madrid',
      age: document.getElementById('sim-irpf-age')?.value || 30,
      annual_rent: document.getElementById('sim-irpf-rent')?.value || 9600,
      pension_contrib: document.getElementById('sim-irpf-pension')?.value || 0,
      children: document.getElementById('sim-irpf-children')?.value || 0,
      disability: document.getElementById('sim-irpf-disability')?.checked || false,
      total_tax_payable: irpfLastResult?.total_tax_payable || 0,
      effective_tax_rate: irpfLastResult?.effective_tax_rate || 0,
      rent_deduction_amount: irpfLastResult?.rent_deduction?.amount || 0,
      tax_return_label: irpfLastResult?.tax_return?.label || '',
      tax_return_amount: irpfLastResult?.tax_return?.amount || 0
    };
  } else if (simType === 'fire') {
    params = {
      current_net_worth: document.getElementById('sim-fire-nw')?.value || 0,
      current_age: document.getElementById('sim-fire-age')?.value || 28,
      monthly_expenses: document.getElementById('sim-fire-expenses')?.value || 1200,
      monthly_savings: document.getElementById('sim-fire-savings')?.value || 500,
      expected_return: document.getElementById('sim-fire-return')?.value || 7.0,
      inflation_rate: document.getElementById('sim-fire-inflation')?.value || 2.5,
      swr: document.getElementById('sim-fire-swr')?.value || 4.0,
      fire_number: fireLastResult?.fire_number || 360000,
      years_to_fire: fireLastResult?.years_to_fire ?? null
    };
  }

  try {
    const res = await fetch('/api/simulations/hub-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sim_type: simType,
        params: params,
        user_prompt: text
      })
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const typingIndicator = document.getElementById(`sim-typing-indicator-${simType}`);
    if (typingIndicator) typingIndicator.remove();

    if (data.success && data.analysis) {
      let cleanedAnalysis = data.analysis;
      if (data.proposal) {
        cleanedAnalysis = cleanedAnalysis.replace(/```sim_proposal[\s\S]*?```/g, '').trim();
      }

      simChatMessages[simType].push({
        role: 'assistant',
        text: cleanedAnalysis,
        proposal: data.proposal || null
      });
      renderSimChat(simType);
    } else {
      throw new Error(data.error || 'Respuesta vacía del peritaje IA');
    }
  } catch (err) {
    console.error('Error en sim AI chat:', err);
    const typingIndicator = document.getElementById(`sim-typing-indicator-${simType}`);
    if (typingIndicator) typingIndicator.remove();

    simChatMessages[simType].push({
      role: 'assistant',
      text: `⚠️ **Error en consulta IA:** ${err.message}`
    });
    renderSimChat(simType);
  }
}

export function triggerSimAiAudit(simType = currentSimSubTab) {
  let prompt = '';
  if (simType === 'housing') {
    prompt = housingMode === 'buy'
      ? "Realiza un peritaje cuantitativo de esta compra de vivienda: desglosa los costes reales (entrada, ITP, notaría, intereses bancarios y mantenimiento) y evalúa si el esfuerzo hipotecario es seguro para mi perfil."
      : housingMode === 'rent'
      ? "Analiza el desembolso acumulado en alquiler proyectado a largo plazo con actualización de IPC frente a la estabilidad de tener vivienda propia."
      : "Realiza un peritaje comparativo de coste real de caja entre comprar y alquilar con estos parámetros: ¿en qué año se compensa la entrada y los gastos iniciales frente al alquiler continuo?";
  } else if (simType === 'car') {
    prompt = carMode === 'buy'
      ? "Evalúa la financiación de este coche nuevo: calcula el coste real de la cuota mensual, el impacto del pago balloon final y el ahorro acumulado a partir del año que queda pagado."
      : carMode === 'rent'
      ? "Analiza si la cuota de renting es competitiva y qué ventajas o desventajas tiene no asumir la propiedad del vehículo."
      : "Compara exhaustivamente la compra financiada de coche nuevo vs renting todo incluido: analiza el coste por año durante el préstamo y qué ocurre cuando el coche queda pagado.";
  } else if (simType === 'travel') {
    prompt = "Evalúa la viabilidad financiera de este viaje/proyecto: ¿la cuota de ahorro mensual requerida es prudente respecto a mi liquidez o recomiendas ampliar el plazo?";
  } else if (simType === 'invest') {
    prompt = "Realiza un dictamen pericial sobre esta cartera de inversión DCA: analiza el impacto real de la inflación en el poder adquisitivo futuro y recomendaciones de aportación.";
  }

  sendSimChatMessage(simType, prompt);
}

// =========================================================================
// 5. CREACIÓN DE OBJETIVOS FINANCIEROS (GOALS) DESDE LA SIMULACIÓN
// =========================================================================

export async function createGoalFromSimulation(simType = currentSimSubTab) {
  let title = '';
  let targetAmount = 0;
  let currentAmount = 0;
  let targetDate = null;
  let category = 'Ahorro';
  let icon = 'flag';
  let color = '#4edea3';

  const now = new Date();

  if (simType === 'housing') {
    const price = parseFloat(document.getElementById('sim-housing-price')?.value) || 220000;
    const downPayment = parseFloat(document.getElementById('sim-housing-downpayment')?.value) || 50000;
    const region = parseFloat(document.getElementById('sim-housing-region')?.value) || 8;
    const horizonMonths = parseInt(document.getElementById('sim-housing-horizon')?.value) || 24;
    const itpAmount = price * (region / 100.0);
    const notary = price * 0.025;
    targetAmount = Math.round(downPayment + itpAmount + notary);
    title = `Entrada Vivienda (${fmt(targetAmount)})`;
    category = 'Vivienda';
    icon = 'home';
    color = '#4edea3';

    const targetDt = new Date(now.getFullYear(), now.getMonth() + horizonMonths, now.getDate());
    targetDate = targetDt.toISOString().split('T')[0];
  } else if (simType === 'car') {
    const downPayment = parseFloat(document.getElementById('sim-car-downpayment')?.value) || 6000;
    const horizonMonths = parseInt(document.getElementById('sim-car-horizon')?.value) || 12;
    targetAmount = Math.round(downPayment);
    title = `Entrada Coche (${fmt(targetAmount)})`;
    category = 'Vehículo';
    icon = 'directions_car';
    color = '#38bdf8';

    const targetDt = new Date(now.getFullYear(), now.getMonth() + horizonMonths, now.getDate());
    targetDate = targetDt.toISOString().split('T')[0];
  } else if (simType === 'travel') {
    const name = document.getElementById('sim-travel-name')?.value || 'Viaje / Proyecto';
    targetAmount = parseFloat(document.getElementById('sim-travel-budget')?.value) || 3500;
    currentAmount = parseFloat(document.getElementById('sim-travel-saved')?.value) || 0;
    const months = parseInt(document.getElementById('sim-travel-months')?.value) || 12;
    title = `${name}`;
    category = 'Viajes';
    icon = 'flight_takeoff';
    color = '#f59e0b';

    const targetDt = new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
    targetDate = targetDt.toISOString().split('T')[0];
  } else {
    showToast('Las inversiones a largo plazo no requieren crear un objetivo de ahorro cerrado.', 'info');
    return;
  }

  try {
    const res = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        target_amount: targetAmount,
        current_amount: currentAmount,
        target_date: targetDate,
        category: category,
        icon: icon,
        color: color
      })
    });
    const data = await res.json();
    if (data.success || data.id) {
      showToast(`🎯 Objetivo "${title}" creado en tu Bóveda.`, 'success');
      
      simChatMessages[simType].push({
        role: 'assistant',
        text: `🎯 **Objetivo de Entrada Creado:** He registrado en tu Bóveda la meta **"${escapeHtml(title)}"** por **${fmt(targetAmount)}** con fecha objetivo **${targetDate}**.\n\nPodrás ver el ritmo de ahorro mensual necesario en Cuentas y Dashboard.`
      });
      renderSimChat(simType);
    } else {
      throw new Error(data.error || 'No se pudo guardar el objetivo');
    }
  } catch (err) {
    console.error('Error al crear objetivo:', err);
    showToast(`Error al crear objetivo: ${err.message}`, 'error');
  }
}

// =========================================================================
// 6. EXPORTACIÓN A INFORME PDF EJECUTIVO
// =========================================================================

export async function exportSimulationReportPDF(simType = currentSimSubTab) {
  showToast('📄 Generando informe pericial...', 'info');

  const canvasMap = {
    housing: 'simHousingChart',
    car: 'simCarChart',
    travel: 'simTravelChart',
    invest: 'simInvestChart',
    irpf: 'sim-irpf-chart'
  };

  const titlesMap = {
    housing: 'Informe Pericial: Desembolso en Compra de Vivienda vs Alquiler',
    car: 'Dictamen Financiero: Compra de Coche Nuevo vs Renting',
    travel: 'Planificación de Metas & Grandes Proyectos Patrimoniales',
    invest: 'Proyección Cuantitativa de Cartera Indexada (DCA)',
    irpf: 'Dictamen de Planificación Fiscal, IRPF y Deducción por Alquiler'
  };

  const canvas = document.getElementById(canvasMap[simType]);
  let chartImg = '';
  if (canvas && canvas._chartInstance) {
    try {
      chartImg = canvas._chartInstance.toBase64Image();
    } catch (e) {
      console.warn('No se pudo extraer imagen de la gráfica:', e);
    }
  }

  let paramRows = '';
  if (simType === 'housing') {
    paramRows = `
      <tr><td>Precio Inmueble:</td><td><b>${fmt(parseFloat(document.getElementById('sim-housing-price')?.value))}</b></td></tr>
      <tr><td>Entrada Aportada:</td><td><b>${fmt(parseFloat(document.getElementById('sim-housing-downpayment')?.value))}</b></td></tr>
      <tr><td>Tipo de Interés Hipotecario:</td><td><b>${document.getElementById('sim-housing-rate')?.value}%</b></td></tr>
      <tr><td>Plazo de Financiación:</td><td><b>${document.getElementById('sim-housing-years')?.value} años</b></td></tr>
      <tr><td>Alquiler Equivalente:</td><td><b>${fmt(parseFloat(document.getElementById('sim-housing-rent')?.value))}/mes</b></td></tr>
    `;
  } else if (simType === 'car') {
    paramRows = `
      <tr><td>Precio Vehículo Nuevo:</td><td><b>${fmt(parseFloat(document.getElementById('sim-car-price')?.value))}</b></td></tr>
      <tr><td>Entrada Inicial:</td><td><b>${fmt(parseFloat(document.getElementById('sim-car-downpayment')?.value))}</b></td></tr>
      <tr><td>Plazo Financiación:</td><td><b>${document.getElementById('sim-car-years')?.value} años</b></td></tr>
      <tr><td>Tipo Interés:</td><td><b>${document.getElementById('sim-car-rate')?.value}% TIN</b></td></tr>
      <tr><td>Última Cuota (Balloon):</td><td><b>${fmt(parseFloat(document.getElementById('sim-car-balloon')?.value))}</b></td></tr>
      <tr><td>Cuota Renting Todo Incluido:</td><td><b>${fmt(parseFloat(document.getElementById('sim-car-renting-fee')?.value))}/mes</b></td></tr>
    `;
  } else if (simType === 'travel') {
    paramRows = `
      <tr><td>Proyecto / Viaje:</td><td><b>${document.getElementById('sim-travel-name')?.value}</b></td></tr>
      <tr><td>Presupuesto Total:</td><td><b>${fmt(parseFloat(document.getElementById('sim-travel-budget')?.value))}</b></td></tr>
      <tr><td>Plazo Estimado:</td><td><b>${document.getElementById('sim-travel-months')?.value} meses</b></td></tr>
      <tr><td>Ya Reservado:</td><td><b>${fmt(parseFloat(document.getElementById('sim-travel-saved')?.value))}</b></td></tr>
    `;
  } else if (simType === 'invest') {
    paramRows = `
      <tr><td>Aportación Mensual:</td><td><b>${fmt(parseFloat(document.getElementById('sim-invest-monthly-a')?.value))}/mes</b></td></tr>
      <tr><td>Rentabilidad Esperada:</td><td><b>${document.getElementById('sim-invest-rate-a')?.value}% anual</b></td></tr>
      <tr><td>Horizonte Temporal:</td><td><b>${document.getElementById('sim-invest-years')?.value} años</b></td></tr>
    `;
  } else if (simType === 'irpf') {
    const commEl = document.getElementById('sim-irpf-community');
    const commName = commEl ? commEl.options[commEl.selectedIndex]?.text : 'Madrid';
    paramRows = `
      <tr><td>Salario Bruto Anual:</td><td><b>€${fmt(parseFloat(document.getElementById('sim-irpf-gross')?.value || 35000))}</b></td></tr>
      <tr><td>Comunidad Autónoma:</td><td><b>${commName}</b></td></tr>
      <tr><td>Edad del Contribuyente:</td><td><b>${document.getElementById('sim-irpf-age')?.value || 30} años</b></td></tr>
      <tr><td>Gasto Anual Alquiler:</td><td><b>€${fmt(parseFloat(document.getElementById('sim-irpf-rent')?.value || 0))}</b></td></tr>
      <tr><td>Aportación Plan Pensiones:</td><td><b>€${fmt(parseFloat(document.getElementById('sim-irpf-pension')?.value || 0))}</b></td></tr>
      <tr><td>Cuota IRPF Líquida:</td><td><b>€${fmt(irpfLastResult?.total_tax_payable || 0)}</b></td></tr>
      <tr><td>Deducción Alquiler Aplicada:</td><td><b>€${fmt(irpfLastResult?.rent_deduction?.amount || 0)}</b></td></tr>
      <tr><td>Resultado Estimado Renta:</td><td><b>${irpfLastResult?.tax_return?.label || ''} €${fmt(irpfLastResult?.tax_return?.amount || 0)}</b></td></tr>
    `;
  }

  const msgs = simChatMessages[simType] || [];
  const lastAiMsg = [...msgs].reverse().find(m => m.role === 'assistant');
  const aiTextHtml = lastAiMsg ? renderEnhancedMarkdown(lastAiMsg.text) : '<p>Sin peritaje previo emitido.</p>';

  const printHtml = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>${titlesMap[simType]} • Aura Vault</title>
      <style>
        @page { size: A4 portrait; margin: 15mm; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; margin: 30px auto; max-width: 820px; line-height: 1.5; background: #ffffff; }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 15px; margin-bottom: 20px; }
        .logo { font-size: 20px; font-weight: 800; letter-spacing: -0.5px; color: #0f172a; }
        .badge { background: #e2e8f0; font-family: monospace; font-size: 11px; padding: 4px 8px; border-radius: 6px; color: #334155; }
        h1 { font-size: 18px; margin: 0 0 5px 0; color: #0f172a; }
        .meta { font-size: 11px; color: #64748b; font-family: monospace; }
        .grid { display: flex; gap: 20px; margin-bottom: 20px; }
        .card { flex: 1; border: 1px solid #cbd5e1; border-radius: 10px; padding: 15px; background: #f8fafc; }
        table { width: 100%; font-size: 12px; border-collapse: collapse; }
        td { padding: 6px 4px; border-bottom: 1px solid #e2e8f0; }
        .chart-box { text-align: center; margin: 20px 0; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #ffffff; }
        .chart-box img { max-width: 100%; max-height: 280px; }
        .ai-section { border-top: 2px solid #38bdf8; background: #f0f9ff; padding: 18px; border-radius: 10px; font-size: 12px; margin-top: 20px; }
        .ai-section h2 { font-size: 14px; margin-top: 0; color: #0369a1; display: flex; align-items: center; gap: 6px; }
        .toolbar { background: #0f172a; color: white; padding: 12px 20px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
        .btn-print { background: #38bdf8; color: #0f172a; font-weight: bold; padding: 8px 18px; border-radius: 8px; border: none; cursor: pointer; font-size: 13px; }
        .btn-print:hover { background: #7dd3fc; }
        @media print {
          body { margin: 0; max-width: 100%; }
          .toolbar { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <div>
          <span style="font-weight: bold; font-size: 13px;">Documento Listo para Imprimir o Guardar en PDF</span>
          <div style="font-size: 11px; color: #94a3b8;">Usa el botón de la derecha o pulsa Ctrl + P en tu teclado</div>
        </div>
        <button onclick="window.print()" class="btn-print">🖨️ Guardar como PDF / Imprimir</button>
      </div>

      <div class="header">
        <div>
          <div class="logo">AURA VAULT • FINANZAS SOBERANAS</div>
          <div class="meta">DOCUMENTO EJECUTIVO DE PERITAJE CUANTITATIVO</div>
        </div>
        <div style="text-align: right;">
          <span class="badge">Aura-Finance 8B</span>
          <div class="meta" style="margin-top: 4px;">${new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
        </div>
      </div>

      <h1>${titlesMap[simType]}</h1>
      <div class="meta" style="margin-bottom: 20px;">Parámetros calibrados según marco económico y financiero de España.</div>

      <div class="grid">
        <div class="card">
          <h3 style="font-size: 13px; margin: 0 0 10px 0; color: #334155;">Parámetros de Entrada</h3>
          <table>
            ${paramRows}
          </table>
        </div>
      </div>

      ${chartImg ? `
        <div class="chart-box">
          <div style="font-size: 11px; font-family: monospace; color: #64748b; margin-bottom: 8px;">CURVA PROYECTADA DE RENDIMIENTO / COSTE</div>
          <img src="${chartImg}" alt="Curva de Simulación"/>
        </div>
      ` : ''}

      <div class="ai-section">
        <h2>Dictamen Pericial & Recomendaciones de Aura-Finance</h2>
        ${aiTextHtml}
      </div>
    </body>
    </html>
  `;

  try {
    const res = await fetch('/api/simulations/export-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: printHtml,
        title: titlesMap[simType] || 'Informe_Financiero'
      })
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    
    // Configurar y abrir el modal de previsualización
    lastSimPdfDownloadUrl = data.pdf_url || null;
    const modal = document.getElementById('modal-simulation-pdf-preview');
    const iframe = document.getElementById('sim-pdf-preview-iframe');
    const titleEl = document.getElementById('sim-pdf-preview-title');
    const dlBtn = document.getElementById('btn-sim-pdf-direct-download');
    
    if (titleEl) titleEl.innerText = titlesMap[simType] || 'Previsualización del Dictamen';
    if (dlBtn && data.pdf_url) {
      dlBtn.href = data.pdf_url;
      dlBtn.setAttribute('download', data.filename || 'Informe_Financiero.pdf');
    }
    if (iframe) {
      if (data.url) {
        iframe.src = data.url;
      } else {
        iframe.srcdoc = printHtml;
      }
    }
    if (modal) modal.classList.remove('hidden');

    showToast('📄 Previsualización de informe generada.', 'success');

    simChatMessages[simType].push({
      role: 'assistant',
      text: `📄 **Informe Ejecutivo Generado:** He preparado el documento formal para ti. Puedes previsualizarlo y descargarlo directamente en tu ordenador en formato PDF.`
    });
    renderSimChat(simType);
  } catch (err) {
    console.error('Error al exportar informe PDF:', err);
    showToast(`Error al exportar informe: ${err.message}`, 'error');
  }
}

let lastSimPdfDownloadUrl = null;

export function triggerSimPdfDirectDownload() {
  if (lastSimPdfDownloadUrl) {
    const a = document.createElement('a');
    a.href = lastSimPdfDownloadUrl;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('💾 Descargando PDF directamente a tu PC...', 'success');
  } else {
    // Si no hay PDF binario precompilado, lanzar impresión directa
    const iframe = document.getElementById('sim-pdf-preview-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }
  }
}

export function closeSimPdfPreviewModal() {
  const modal = document.getElementById('modal-simulation-pdf-preview');
  if (modal) modal.classList.add('hidden');
}

// =========================================================================
// 7. BINDEO GLOBAL EN WINDOW
// =========================================================================

window.switchSimSubTab = switchSimSubTab;
window.setHousingMode = setHousingMode;
window.setCarMode = setCarMode;
window.setCarScaleMode = setCarScaleMode;
window.updateHousingSimulation = updateHousingSimulation;
window.updateCarSimulation = updateCarSimulation;
window.updateTravelSimulation = updateTravelSimulation;
window.updateInvestHubSimulation = updateInvestHubSimulation;
window.sendSimChatMessage = sendSimChatMessage;
window.triggerSimAiAudit = triggerSimAiAudit;
window.applySimProposal = applySimProposal;
window.createGoalFromSimulation = createGoalFromSimulation;
window.exportSimulationReportPDF = exportSimulationReportPDF;
window.triggerSimPdfDirectDownload = triggerSimPdfDirectDownload;
window.closeSimPdfPreviewModal = closeSimPdfPreviewModal;
window.updateIrpfSimulation = updateIrpfSimulation;
window.loadFireDefaults = loadFireDefaults;
window.updateFireSimulation = updateFireSimulation;
