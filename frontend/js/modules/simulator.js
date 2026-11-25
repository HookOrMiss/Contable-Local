/**
 * Módulo: Simulador de Inversión a Largo Plazo (DCA + Interés Compuesto)
 * Archivo: frontend/js/modules/simulator.js
 */

const fmt = (num) => (window.fmt ? window.fmt(num) : new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num || 0));
const escapeHtml = (text) => (window.escapeHtml ? window.escapeHtml(text) : String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
const renderEnhancedMarkdown = (md) => (window.renderEnhancedMarkdown ? window.renderEnhancedMarkdown(md) : md);

// =========================================================================
// --- SIMULADOR DE INVERSIÓN A LARGO PLAZO (DCA + INTERÉS COMPUESTO) ---
// =========================================================================

let simChartInstance = null;
let currentActivePresetKey = 'boglehead_80_20';
let currentSimAiRec = null;

const BUILTIN_SIM_PRESETS = {
  boglehead_80_20: {
    initial_a: 1600,
    initial_b: 400,
    monthly_a: 240,
    monthly_b: 60,
    rate_a: 8.0,
    rate_b: 3.2,
    years: 20,
    inflation: 2.0
  },
  aggressive_100: {
    initial_a: 2000,
    initial_b: 0,
    monthly_a: 350,
    monthly_b: 0,
    rate_a: 10.0,
    rate_b: 0.0,
    years: 25,
    inflation: 2.0
  },
  all_weather: {
    initial_a: 1000,
    initial_b: 1500,
    monthly_a: 150,
    monthly_b: 200,
    rate_a: 7.0,
    rate_b: 4.0,
    years: 15,
    inflation: 2.0
  },
  fire_movement: {
    initial_a: 3000,
    initial_b: 1000,
    monthly_a: 500,
    monthly_b: 150,
    rate_a: 8.5,
    rate_b: 3.5,
    years: 18,
    inflation: 2.0
  },
  conservative_capital: {
    initial_a: 500,
    initial_b: 2000,
    monthly_a: 75,
    monthly_b: 175,
    rate_a: 6.0,
    rate_b: 3.4,
    years: 8,
    inflation: 2.0
  }
};

function openInvestmentSimulatorModal(options = {}) {
  const modal = document.getElementById('modal-investment-simulator');
  if (!modal) return;

  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');

  switchSimulatorTab('calc');

  if (options.preset && BUILTIN_SIM_PRESETS[options.preset]) {
    applySimulationPreset(options.preset);
  } else if (options.initial_a !== undefined) {
    setSimulatorParam('initial-a', options.initial_a);
    if (options.monthly_a !== undefined) setSimulatorParam('monthly-a', options.monthly_a);
    if (options.rate_a !== undefined) setSimulatorParam('rate-a', options.rate_a);
    if (options.years !== undefined) setSimulatorParam('years', options.years);
    updateInvestmentSimulation();
  } else {
    // Aplicar preset actual o boglehead por defecto
    applySimulationPreset(currentActivePresetKey || 'boglehead_80_20');
  }
};

function closeInvestmentSimulatorModal() {
  const modal = document.getElementById('modal-investment-simulator');
  if (modal) modal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');

  if (simChartInstance) {
    simChartInstance.destroy();
    simChartInstance = null;
  }
};

window.switchSimulatorTab = function(tab) {
  const btnCalc = document.getElementById('sim-tab-btn-calc');
  const btnAi = document.getElementById('sim-tab-btn-ai');
  const viewCalc = document.getElementById('sim-view-calc');
  const viewAi = document.getElementById('sim-view-ai');

  if (tab === 'calc') {
    if (btnCalc) btnCalc.className = "px-3 py-1.5 rounded-xl text-xs font-semibold bg-primary/15 text-primary border border-primary/30 flex items-center gap-1.5 transition-all cursor-pointer";
    if (btnAi) btnAi.className = "px-3 py-1.5 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center gap-1.5 transition-all cursor-pointer";
    if (viewCalc) viewCalc.classList.remove('hidden');
    if (viewAi) viewAi.classList.add('hidden');
  } else {
    if (btnCalc) btnCalc.className = "px-3 py-1.5 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center gap-1.5 transition-all cursor-pointer";
    if (btnAi) btnAi.className = "px-3 py-1.5 rounded-xl text-xs font-semibold bg-secondary/15 text-secondary border border-secondary/30 flex items-center gap-1.5 transition-all cursor-pointer";
    if (viewCalc) viewCalc.classList.add('hidden');
    if (viewAi) viewAi.classList.remove('hidden');

    const dot = document.getElementById('sim-ai-status-dot');
    if (dot) dot.classList.add('hidden');
  }
};

function setSliderVal(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val;
}

function getSliderVal(id, fallback = 0) {
  const el = document.getElementById(id);
  return el ? parseFloat(el.value) || fallback : fallback;
}

function setSimulatorParam(key, val) {
  setSliderVal(`sim-slider-${key}`, val);
  const numEl = document.getElementById(`sim-num-${key}`);
  if (numEl) numEl.value = val;
}

window.applySimulationPreset = function(presetKey) {
  currentActivePresetKey = presetKey;
  const p = BUILTIN_SIM_PRESETS[presetKey];
  if (!p) return;

  setSimulatorParam('initial-a', p.initial_a);
  setSimulatorParam('initial-b', p.initial_b);
  setSimulatorParam('monthly-a', p.monthly_a);
  setSimulatorParam('monthly-b', p.monthly_b);
  setSimulatorParam('rate-a', p.rate_a);
  setSimulatorParam('rate-b', p.rate_b);
  setSimulatorParam('years', p.years);
  setSimulatorParam('inflation', p.inflation);

  // Asegurar que ambos bloques se marquen activos si estaban desactivados
  const toggleA = document.getElementById('sim-toggle-block-a');
  const toggleB = document.getElementById('sim-toggle-block-b');
  if (toggleA && !toggleA.checked) {
    toggleA.checked = true;
    window.toggleSimulatorBlock('a', true);
  }
  if (toggleB && !toggleB.checked) {
    toggleB.checked = true;
    window.toggleSimulatorBlock('b', true);
  }

  // Actualizar estilos de los botones de preset
  const presetBtns = document.querySelectorAll('.sim-preset-btn');
  presetBtns.forEach(btn => {
    if (btn.getAttribute('onclick')?.includes(presetKey)) {
      btn.className = "sim-preset-btn px-2.5 py-1 rounded-xl text-xs font-semibold bg-primary/20 text-primary border border-primary/40 shrink-0 transition-all cursor-pointer shadow-sm";
    } else {
      btn.className = "sim-preset-btn px-2.5 py-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container border border-outline-variant/40 shrink-0 transition-all cursor-pointer";
    }
  });

  const yearsLabel = document.getElementById('sim-chart-years-label');
  if (yearsLabel) yearsLabel.innerText = `${p.years}`;

  updateInvestmentSimulation();
};

window.onSimulatorSliderChange = function(numInputId, value) {
  const numInput = document.getElementById(numInputId);
  if (numInput) numInput.value = value;

  if (numInputId === 'sim-num-years') {
    const yearsLabel = document.getElementById('sim-chart-years-label');
    if (yearsLabel) yearsLabel.innerText = `${value}`;
  }

  updateInvestmentSimulation();
};

window.onSimulatorNumInputChange = function(sliderId, value) {
  const slider = document.getElementById(sliderId);
  if (slider) slider.value = value;

  if (sliderId === 'sim-slider-years') {
    const yearsLabel = document.getElementById('sim-chart-years-label');
    if (yearsLabel) yearsLabel.innerText = `${value}`;
  }

  updateInvestmentSimulation();
};

window.toggleSimulatorBlock = function(blockKey, isChecked) {
  const controls = document.getElementById(`sim-controls-block-${blockKey}`);
  if (controls) {
    if (isChecked) {
      controls.classList.remove('opacity-35', 'pointer-events-none');
    } else {
      controls.classList.add('opacity-35', 'pointer-events-none');
    }
  }
  updateInvestmentSimulation();
};

window.updateInvestmentSimulation = function() {
  const isBlockAActive = document.getElementById('sim-toggle-block-a')?.checked ?? true;
  const isBlockBActive = document.getElementById('sim-toggle-block-b')?.checked ?? true;

  const initialA = isBlockAActive ? getSliderVal('sim-slider-initial-a', 0) : 0;
  const monthlyA = isBlockAActive ? getSliderVal('sim-slider-monthly-a', 0) : 0;
  const rateA = isBlockAActive ? getSliderVal('sim-slider-rate-a', 0) : 0;

  const initialB = isBlockBActive ? getSliderVal('sim-slider-initial-b', 0) : 0;
  const monthlyB = isBlockBActive ? getSliderVal('sim-slider-monthly-b', 0) : 0;
  const rateB = isBlockBActive ? getSliderVal('sim-slider-rate-b', 0) : 0;

  const years = parseInt(getSliderVal('sim-slider-years', 15), 10);
  const inflation = getSliderVal('sim-slider-inflation', 2.0);

  const yearsLabel = document.getElementById('sim-chart-years-label');
  if (yearsLabel) yearsLabel.innerText = `${years}`;

  // Fórmulas financieras de capitalización mensual exacta
  const r_m_a = (rateA / 100.0) / 12.0;
  const r_m_b = (rateB / 100.0) / 12.0;

  const labels = [];
  const seriesTotal = [];
  const seriesA = [];
  const seriesB = [];
  const seriesCapital = [];

  for (let t = 0; t <= years; t++) {
    const m = t * 12;

    // Bloque A
    let valA = 0;
    if (r_m_a > 0) {
      const gA = Math.pow(1.0 + r_m_a, m);
      valA = initialA * gA + monthlyA * ((gA - 1.0) / r_m_a);
    } else {
      valA = initialA + (monthlyA * m);
    }

    // Bloque B
    let valB = 0;
    if (r_m_b > 0) {
      const gB = Math.pow(1.0 + r_m_b, m);
      valB = initialB * gB + monthlyB * ((gB - 1.0) / r_m_b);
    } else {
      valB = initialB + (monthlyB * m);
    }

    const valTot = valA + valB;
    const capTot = (initialA + initialB) + (monthlyA + monthlyB) * m;

    labels.push(t === 0 ? 'Inicio' : `Año ${t}`);
    seriesTotal.push(Math.round(valTot));
    seriesA.push(Math.round(valA));
    seriesB.push(Math.round(valB));
    seriesCapital.push(Math.round(capTot));
  }

  const finalTotal = seriesTotal[seriesTotal.length - 1] || 0;
  const finalCapital = seriesCapital[seriesCapital.length - 1] || 1;
  const finalProfit = Math.max(0, finalTotal - finalCapital);
  const finalA = seriesA[seriesA.length - 1] || 0;
  const finalB = seriesB[seriesB.length - 1] || 0;

  const multiplier = (finalTotal / finalCapital).toFixed(2);
  const profitPct = (((finalTotal - finalCapital) / finalCapital) * 100).toFixed(1);

  // Ajuste por inflación
  const inflFactor = Math.pow(1.0 + (inflation / 100.0), years);
  const realValInflation = Math.round(finalTotal / inflFactor);

  // Regla del 4%
  const annualPassive = Math.round(finalTotal * 0.04);
  const monthlyPassive = Math.round(annualPassive / 12);

  // Estimación IRPF del Ahorro España (19%-28%)
  let tax = 0;
  if (finalProfit > 0) {
    tax += Math.min(finalProfit, 6000) * 0.19;
    if (finalProfit > 6000) tax += Math.min(finalProfit - 6000, 44000) * 0.21;
    if (finalProfit > 50000) tax += Math.min(finalProfit - 50000, 150000) * 0.23;
    if (finalProfit > 200000) tax += Math.min(finalProfit - 200000, 100000) * 0.27;
    if (finalProfit > 300000) tax += (finalProfit - 300000) * 0.28;
  }
  tax = Math.round(tax);
  const netValue = Math.max(0, finalTotal - tax);

  // Actualizar KPIs en el DOM
  const setEl = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; };

  setEl('sim-kpi-capital-total', `€${fmt(finalCapital)}`);
  setEl('sim-kpi-capital-breakdown', `Inicial: €${fmt(initialA + initialB)} | €${fmt(monthlyA + monthlyB)}/m`);

  setEl('sim-kpi-profit-total', `+€${fmt(finalProfit)}`);
  setEl('sim-kpi-multiplier-badge', `x${multiplier}`);
  setEl('sim-kpi-profit-pct', `+${profitPct}% retorno acumulado`);

  setEl('sim-kpi-value-total', `€${fmt(finalTotal)}`);
  setEl('sim-kpi-value-real-infl', `Poder real (${inflation}% infl): €${fmt(realValInflation)}`);

  setEl('sim-kpi-monthly-passive', `€${fmt(monthlyPassive)}`);
  setEl('sim-kpi-annual-passive', `€${fmt(annualPassive)} / año retiro seguro (4%)`);

  setEl('sim-display-block-a-total', `€${fmt(finalA)}`);
  setEl('sim-display-block-b-total', `€${fmt(finalB)}`);

  setEl('sim-display-tax', `-€${fmt(tax)}`);
  setEl('sim-display-net-value', `€${fmt(netValue)}`);

  // Actualizar Gráfica Chart.js
  const canvas = document.getElementById('investmentSimulationChart');
  if (canvas && window.Chart) {
    const ctx = canvas.getContext('2d');

    if (!simChartInstance) {
      simChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Total Cartera Combinada',
              data: seriesTotal,
              borderColor: '#4edea3',
              backgroundColor: 'rgba(78, 222, 163, 0.12)',
              borderWidth: 2.8,
              pointBackgroundColor: '#4edea3',
              pointRadius: years > 25 ? 2 : 3.5,
              tension: 0.3,
              fill: true,
              order: 1
            },
            {
              label: 'Renta Variable (Acciones / ETFs)',
              data: seriesA,
              hidden: !isBlockAActive,
              borderColor: '#38bdf8',
              backgroundColor: 'transparent',
              borderWidth: 2,
              pointBackgroundColor: '#38bdf8',
              pointRadius: years > 25 ? 1.5 : 2.5,
              tension: 0.3,
              fill: false,
              order: 2
            },
            {
              label: 'Renta Fija / Monetario',
              data: seriesB,
              hidden: !isBlockBActive,
              borderColor: '#fbbf24',
              backgroundColor: 'transparent',
              borderWidth: 2,
              pointBackgroundColor: '#fbbf24',
              pointRadius: years > 25 ? 1.5 : 2.5,
              tension: 0.3,
              fill: false,
              order: 3
            },
            {
              label: 'Capital Total Aportado',
              data: seriesCapital,
              borderColor: '#94a3b8',
              backgroundColor: 'transparent',
              borderWidth: 1.8,
              borderDash: [5, 5],
              pointRadius: 0,
              tension: 0,
              fill: false,
              order: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          animation: { duration: 250 },
          plugins: {
            legend: {
              display: true,
              labels: {
                boxWidth: 12,
                color: '#8e9099',
                font: { size: 10, family: 'monospace' }
              }
            },
            tooltip: {
              backgroundColor: 'rgba(15, 19, 28, 0.95)',
              borderColor: 'rgba(255, 255, 255, 0.12)',
              borderWidth: 1,
              titleFont: { size: 11, family: 'monospace' },
              bodyFont: { size: 11, family: 'monospace' },
              callbacks: {
                label: (ctx) => ` ${ctx.dataset.label}: €${fmt(ctx.parsed.y)}`
              }
            }
          },
          scales: {
            x: {
              grid: { color: 'rgba(255, 255, 255, 0.05)' },
              ticks: { color: '#8e9099', font: { size: 9, family: 'monospace' } }
            },
            y: {
              grid: { color: 'rgba(255, 255, 255, 0.05)' },
              ticks: {
                color: '#8e9099',
                font: { size: 9, family: 'monospace' },
                callback: (v) => `€${fmt(v)}`
              }
            }
          }
        }
      });
    } else {
      simChartInstance.data.labels = labels;
      simChartInstance.data.datasets[0].data = seriesTotal;
      simChartInstance.data.datasets[1].data = seriesA;
      simChartInstance.data.datasets[1].hidden = !isBlockAActive;
      simChartInstance.data.datasets[2].data = seriesB;
      simChartInstance.data.datasets[2].hidden = !isBlockBActive;
      simChartInstance.data.datasets[3].data = seriesCapital;
      simChartInstance.update();
    }
  }
};

window.applyAiSimulationCalibration = function() {
  if (!currentSimAiRec) return;
  setSimulatorParam('rate-a', currentSimAiRec.calibrated_rate_a);
  setSimulatorParam('rate-b', currentSimAiRec.calibrated_rate_b);
  updateInvestmentSimulation();
  switchSimulatorTab('calc');
  if (typeof showToast === 'function') {
    showToast('Calibración realista de la IA aplicada a tus rentabilidades', 'success');
  }
};

window.runSimulationAiAudit = async function(forceRefresh = false) {
  const container = document.getElementById('sim-ai-report-container');
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-10 gap-2.5 text-xs text-on-surface-variant font-mono">
      <span class="material-symbols-outlined text-[32px] text-secondary animate-spin">progress_activity</span>
      <span class="text-secondary font-bold">Analizando simulación con el modelo local de Aura...</span>
      <span class="text-[10px] text-on-surface-variant/80">Contrastando rentabilidades con S&P 500, MSCI World, inflación y fiscalidad IRPF en España</span>
    </div>
  `;

  const banner = document.getElementById('sim-ai-apply-banner');
  if (banner) banner.classList.add('hidden');

  const payload = {
    initial_a: getSliderVal('sim-slider-initial-a'),
    initial_b: getSliderVal('sim-slider-initial-b'),
    monthly_a: getSliderVal('sim-slider-monthly-a'),
    monthly_b: getSliderVal('sim-slider-monthly-b'),
    rate_a: getSliderVal('sim-slider-rate-a'),
    rate_b: getSliderVal('sim-slider-rate-b'),
    years: parseInt(getSliderVal('sim-slider-years'), 10),
    inflation_rate: getSliderVal('sim-slider-inflation'),
    strategy_name: currentActivePresetKey ? BUILTIN_SIM_PRESETS[currentActivePresetKey]?.name : 'Estrategia Personalizada'
  };

  try {
    const res = await fetch('/api/investments/simulate-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (!data.success || !data.analysis) {
      throw new Error(data.error || 'No se pudo generar la auditoría de inversión con IA.');
    }

    container.innerHTML = `
      <div class="prose prose-invert prose-xs text-xs text-on-surface leading-relaxed max-w-none space-y-3">
        ${renderEnhancedMarkdown(data.analysis)}
      </div>
    `;

    if (data.recommendation) {
      currentSimAiRec = data.recommendation;
      const recText = document.getElementById('sim-ai-rec-text');
      if (recText) {
        recText.innerText = `RV ${data.recommendation.calibrated_rate_a}% | RF ${data.recommendation.calibrated_rate_b}%`;
      }
      if (banner) {
        banner.classList.remove('hidden');
        banner.classList.add('flex');
      }
    }
  } catch (err) {
    console.error('Error en auditoría IA de inversión:', err);
    container.innerHTML = `
      <div class="p-4 rounded-xl bg-error/15 border border-error/30 text-error text-xs flex items-center gap-2">
        <span class="material-symbols-outlined text-[18px]">error</span>
        <span>Error ejecutando auditoría: ${escapeHtml(err.message)}</span>
      </div>
    `;
  }
};

window.openInvestmentSimulatorModal = openInvestmentSimulatorModal;
window.closeInvestmentSimulatorModal = closeInvestmentSimulatorModal;

export {
  openInvestmentSimulatorModal,
  closeInvestmentSimulatorModal
};
