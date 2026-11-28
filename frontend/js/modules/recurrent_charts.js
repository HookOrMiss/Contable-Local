// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, renderEnhancedMarkdown, showToast } from './utils.js';

// ============================================================================
// 12. PREDICCIÓN DE GASTOS Y EVOLUCIÓN DE GASTOS RECURRENTES VARIABLES
// ============================================================================
let recurrentChartInstance = null;
let currentRecurrentEvolutionData = null;
let currentRecurrentFilter = 'all';

window.loadRecurrentView = async function() {
  try {
    const [predRes, evoRes] = await Promise.all([
      fetch('/api/recurrent/prediction').then(r => r.json()),
      fetch('/api/recurrent/evolution').then(r => r.json())
    ]);

    if (predRes && predRes.success) {
      renderRecurrentPrediction(predRes);
    }
    if (evoRes && evoRes.success) {
      currentRecurrentEvolutionData = evoRes;
      renderRecurrentEvolution(evoRes);
    }
  } catch (err) {
    console.error("Error cargando vista de gastos recurrentes:", err);
  }
};

function renderRecurrentPrediction(data) {
  const badgeMonth = document.getElementById('recurrent-target-month-badge');
  if (badgeMonth && data.target_month) badgeMonth.innerText = `Mes: ${data.target_month}`;

  const hasData = Boolean(data && data.has_data && (data.all_items?.length > 0 || data.total_predicted > 0 || data.expected_income > 0));

  const elTotal = document.getElementById('pred-total-amount');
  if (elTotal) elTotal.innerText = hasData ? `€${fmt(data.total_predicted)}` : `€0,00`;

  const elRange = document.getElementById('pred-range-label');
  if (elRange) {
    elRange.innerText = hasData 
      ? `Rango: €${fmt(data.range_min)} - €${fmt(data.range_max)}` 
      : `Rango: €0,00 - €0,00`;
  }

  const elFixed = document.getElementById('pred-fixed-amount');
  if (elFixed) elFixed.innerText = hasData ? `F: €${fmt(data.total_fixed)}` : `F: €0,00`;

  const elVar = document.getElementById('pred-variable-amount');
  if (elVar) elVar.innerText = hasData ? `V: €${fmt(data.total_variable)}` : `V: €0,00`;

  const totalSum = (data.total_fixed + data.total_variable) || 1;
  const pctFixed = hasData ? Math.round((data.total_fixed / totalSum) * 100) : 50;
  const pctVar = 100 - pctFixed;

  const barFixed = document.getElementById('pred-bar-fixed');
  if (barFixed) barFixed.style.width = `${pctFixed}%`;
  const barVar = document.getElementById('pred-bar-variable');
  if (barVar) barVar.style.width = `${pctVar}%`;

  const elSavings = document.getElementById('pred-savings-amount');
  const elSavingsRate = document.getElementById('pred-savings-rate');
  const elStatus = document.getElementById('pred-status-badge');
  const elIncome = document.getElementById('pred-income-ref');

  if (elIncome) elIncome.innerText = hasData ? `€${fmt(data.expected_income)}` : `€0,00`;

  if (elSavings) {
    if (!hasData) {
      elSavings.innerText = `€0,00`;
      elSavings.className = `text-xl lg:text-2xl font-extrabold font-mono text-on-surface-variant`;
    } else {
      const isPos = data.projected_savings >= 0;
      elSavings.innerText = `${isPos ? '+' : ''}€${fmt(data.projected_savings)}`;
      elSavings.className = `text-xl lg:text-2xl font-extrabold font-mono ${isPos ? 'text-primary' : 'text-error'}`;
    }
  }

  if (elSavingsRate) {
    elSavingsRate.innerText = hasData ? `${data.projected_savings_rate}%` : `0%`;
    elSavingsRate.className = hasData && data.projected_savings >= 0 ? `text-[11px] font-mono font-semibold text-primary` : `text-[11px] font-mono font-semibold text-on-surface-variant`;
  }

  if (elStatus) {
    if (!hasData) {
      elStatus.innerText = 'Sin movimientos';
      elStatus.className = 'text-[10px] font-mono font-semibold text-on-surface-variant';
    } else if (data.projected_savings >= 100) {
      elStatus.innerText = 'Superávit saludable';
      elStatus.className = 'text-[10px] font-mono font-semibold text-primary';
    } else if (data.projected_savings >= 0) {
      elStatus.innerText = 'Equilibrado';
      elStatus.className = 'text-[10px] font-mono font-semibold text-amber-400';
    } else {
      elStatus.innerText = 'Déficit previsto';
      elStatus.className = 'text-[10px] font-mono font-semibold text-error';
    }
  }

  // Actualizar contador y total al pie de la tabla
  const countEl = document.getElementById('pred-items-count');
  if (countEl) countEl.innerText = hasData ? `${data.all_items.length} conceptos` : '0 conceptos';

  const totalBadge = document.getElementById('pred-table-total-badge');
  if (totalBadge) totalBadge.innerText = hasData ? `Total: €${fmt(data.total_predicted)}` : `Total: €0,00`;

  // Renderizar la tabla completa desglosada
  const tbody = document.getElementById('recurrent-pred-table-body');
  if (tbody) {
    if (!hasData || !data.all_items || data.all_items.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="py-6 text-center text-xs font-mono text-on-surface-variant">
            <div class="flex flex-col items-center justify-center gap-1">
              <span class="material-symbols-outlined text-[24px] opacity-40">receipt_long</span>
              <span>Sin movimientos recurrentes registrados</span>
              <span class="text-[10px] text-on-surface-variant/70">Importa un extracto bancario en Cuentas para proyectar el próximo mes</span>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = data.all_items.map(it => {
        const isFixed = it.type === 'fixed';
        const badgeType = isFixed
          ? `<span class="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 font-semibold whitespace-nowrap">Fijo</span>`
          : `<span class="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-amber-400/10 text-amber-400 border border-amber-400/25 font-semibold whitespace-nowrap">Variable</span>`;

        const rangeStr = it.range 
          ? `€${fmt(it.range[0])} - €${fmt(it.range[1])}` 
          : (it.frequency || 'Mensual');

        const detectedKey = detectSupplyKey(it.concept, it.category);
        const safeConcept = escapeHtml(it.concept || '').replace(/'/g, "\\'");

        return `
          <tr class="hover:bg-surface-container/60 transition-colors cursor-pointer group" onclick="openSupplyAuditModal('${detectedKey}', '${safeConcept}')" title="Clic para abrir auditoría, comparar con la media en España o chatear con IA">
            <td class="py-2 px-3 whitespace-nowrap truncate">
              <div class="flex items-center justify-between min-w-0">
                <div class="flex items-center gap-2 min-w-0 truncate">
                  <span class="material-symbols-outlined text-[15px] text-on-surface-variant shrink-0 group-hover:text-secondary transition-colors">${it.icon || 'receipt'}</span>
                  <span class="font-medium text-on-surface truncate text-xs group-hover:text-secondary transition-colors" title="${escapeHtml(it.concept)}">${escapeHtml(it.concept)}</span>
                </div>
                <span class="material-symbols-outlined text-[14px] text-secondary opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1" title="Auditar con IA">troubleshoot</span>
              </div>
            </td>
            <td class="py-2 px-3 text-on-surface-variant font-mono text-[11px] whitespace-nowrap truncate">${escapeHtml(it.category)}</td>
            <td class="py-2 px-3 text-center whitespace-nowrap">${badgeType}</td>
            <td class="py-2 px-3 text-center font-mono text-on-surface-variant text-[11px] whitespace-nowrap">${rangeStr}</td>
            <td class="py-2 px-3 text-right font-mono font-bold text-on-surface text-xs whitespace-nowrap">€${fmt(it.amount)}</td>
          </tr>
        `;
      }).join('');
    }
  }
}

function renderRecurrentEvolution(data) {
  const canvas = document.getElementById('recurrentEvolutionChart');
  if (canvas && window.Chart) {
    const ctx = canvas.getContext('2d');
    if (recurrentChartInstance) {
      recurrentChartInstance.destroy();
    }

    if (!data || !data.timeline || data.timeline.length === 0) {
      // Estado limpio vacío
      recurrentChartInstance = new Chart(ctx, {
        type: 'line',
        data: { labels: ['Sin datos'], datasets: [] },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } }
        }
      });
    } else {
      const labels = data.timeline.map(t => t.label);

      const datasets = [
        {
          label: 'Alimentación',
          id: 'alimentacion',
          data: data.timeline.map(t => t.alimentacion),
          borderColor: '#4edea3',
          backgroundColor: 'rgba(78, 222, 163, 0.12)',
          tension: 0.35,
          borderWidth: 2,
          pointBackgroundColor: '#4edea3',
          pointRadius: 3.5,
          fill: true
        },
        {
          label: 'Luz',
          id: 'luz',
          data: data.timeline.map(t => t.luz),
          borderColor: '#fbbf24',
          backgroundColor: 'rgba(251, 191, 36, 0.10)',
          tension: 0.35,
          borderWidth: 2,
          pointBackgroundColor: '#fbbf24',
          pointRadius: 3.5,
          fill: true
        },
        {
          label: 'Agua',
          id: 'agua',
          data: data.timeline.map(t => t.agua),
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.10)',
          tension: 0.35,
          borderWidth: 1.5,
          pointBackgroundColor: '#38bdf8',
          pointRadius: 3,
          fill: true
        },
        {
          label: 'Gas',
          id: 'gas',
          data: data.timeline.map(t => t.gas),
          borderColor: '#f87171',
          backgroundColor: 'rgba(248, 113, 113, 0.10)',
          tension: 0.35,
          borderWidth: 1.5,
          pointBackgroundColor: '#f87171',
          pointRadius: 3,
          fill: true
        }
      ];

      const visibleDatasets = currentRecurrentFilter === 'all' 
        ? datasets 
        : datasets.filter(d => d.id === currentRecurrentFilter);

      recurrentChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: visibleDatasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'index',
            intersect: false
          },
          plugins: {
            legend: { display: false },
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
              ticks: { color: '#8e9099', font: { size: 10, family: 'monospace' } }
            },
            y: {
              grid: { color: 'rgba(255, 255, 255, 0.05)' },
              ticks: {
                color: '#8e9099',
                font: { size: 10, family: 'monospace' },
                callback: (v) => `€${v}`
              }
            }
          }
        }
      });
    }
  }

  // Renderizar las 4 pastillas full compactas de gasto variable en la parte baja
  const cardsContainer = document.getElementById('recurrent-categories-cards-container');
  if (cardsContainer && data.categories) {
    cardsContainer.innerHTML = '';

    const catOrder = ['alimentacion', 'luz', 'agua', 'gas'];
    catOrder.forEach(k => {
      const cat = data.categories[k];
      if (!cat) return;

      const isTrendUp = cat.trend_pct > 0;
      const trendColor = isTrendUp ? 'text-amber-400 bg-amber-400/10' : 'text-primary bg-primary/10';
      const trendSign = isTrendUp ? '+' : '';
      const trendBadge = cat.previous_month > 0
        ? `<span class="text-[9px] font-mono px-1.5 py-0.2 rounded-full ${trendColor} font-semibold shrink-0">${trendSign}${cat.trend_pct}%</span>`
        : `<span class="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-surface-container text-on-surface-variant shrink-0">Estable</span>`;

      const card = document.createElement('div');
      card.className = "bg-surface-container/60 border border-outline-variant/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-sm hover:border-primary/40 transition-all cursor-pointer hover:scale-[1.01] hover:bg-surface-container-high/50 group";
      card.title = `Clic para ver auditoría de ${cat.label}, comparar con la media en España y peritar facturas con IA`;
      card.onclick = () => openSupplyAuditModal(k);
      card.innerHTML = `
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform" style="background-color: ${cat.color}20; color: ${cat.color}">
            <span class="material-symbols-outlined text-[16px]">${cat.icon}</span>
          </div>
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-bold text-on-surface truncate leading-tight group-hover:text-primary transition-colors">${escapeHtml(cat.label)}</span>
              <span class="material-symbols-outlined text-[13px] text-secondary opacity-0 group-hover:opacity-100 transition-opacity" title="Auditar con IA">troubleshoot</span>
            </div>
            <span class="text-[10px] font-mono text-on-surface-variant truncate leading-tight">Último: €${fmt(cat.current_month)}</span>
          </div>
        </div>
        <div class="flex flex-col items-end shrink-0 font-mono">
          <span class="text-xs font-bold text-on-surface leading-tight">€${fmt(cat.monthly_average)}<span class="text-[9px] font-normal text-on-surface-variant">/m</span></span>
          <div class="mt-0.5">${trendBadge}</div>
        </div>
      `;
      cardsContainer.appendChild(card);
    });
  }
}

// 3. Previsión de Gastos Recurrentes en Popup Flotante
window.updatePredictionWithAi = async function(forceRefresh = false) {
  const chatPrompt = "Realiza una auditoría forense de mis gastos recurrentes: analiza el impacto de mi alquiler y las fluctuaciones que estoy experimentando en mis recibos variables (alimentación, luz, agua y gas). ¿Qué medidas de contención o presupuesto sobre cerrado me recomiendas para el próximo mes?";

  await openFloatingAudit({
    type: 'recurrent',
    targetId: 'monthly_recurrent',
    title: 'Previsión & Auditoría de Gastos Recurrentes',
    subtitle: 'Estacionalidad, Fugas y Suministros Variables • Aura Finance 8B',
    icon: 'event_repeat',
    badge: 'Aura Finance 8B • Gastos Fijos',
    chatPrompt: chatPrompt,
    forceRefresh: forceRefresh,
    loaderFn: async () => {
      const res = await fetch('/api/recurrent/ai-forecast', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.analysis) {
        return data.analysis;
      }
      throw new Error(data.error || 'No se pudo generar la previsión inteligente con IA.');
    }
  });
};

window.closeAiForecastModal = function() {
  closeFloatingAudit();
};

window.filterRecurrentChart = function(filterKey) {
  currentRecurrentFilter = filterKey;
  const pills = document.querySelectorAll('#recurrent-chart-filter-pills button');
  pills.forEach(p => {
    if (p.getAttribute('data-filter') === filterKey) {
      p.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary transition-colors cursor-pointer";
    } else {
      p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer";
    }
  });

  if (currentRecurrentEvolutionData) {
    renderRecurrentEvolution(currentRecurrentEvolutionData);
  }
};

window.askAiAboutRecurrentExpenses = async function() {
  window.switchTab('chat');
  setTimeout(() => {
    insertPrompt("Realiza una auditoría forense de mis gastos recurrentes: analiza el impacto de mi alquiler y las fluctuaciones que estoy experimentando en mis recibos variables (alimentación, luz, agua y gas). ¿Qué medidas de contención o presupuesto sobre cerrado me recomiendas para el próximo mes?");
  }, 300);
};

// [MÓDULO EXTRAÍDO] Auditoría de Suministros y Recurrentes -> frontend/js/modules/recurrents.js
// [MÓDULO EXTRAÍDO] Simulador de Inversión DCA -> frontend/js/modules/simulator.js

const loadRecurrentView = window.loadRecurrentView;
export { loadRecurrentView };
