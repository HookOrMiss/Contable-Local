// =========================================================================
// MÓDULO DE CALENDARIO DE TESORERÍA Y CASHFLOW PROYECTADO
// =========================================================================

let currentCashflowYear = new Date().getFullYear();
let currentCashflowMonth = new Date().getMonth() + 1; // 1-12
let cashflowProjectionData = null;
let selectedCashflowDay = null;
let cashflowChartInstance = null;

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

function fmt(n) {
  return (n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function initCashflowModule() {
  await loadCashflowMonth(currentCashflowYear, currentCashflowMonth);
}

export async function loadCashflowMonth(year, month) {
  currentCashflowYear = year;
  currentCashflowMonth = month;

  const titleEl = document.getElementById('cashflow-month-title');
  if (titleEl) {
    titleEl.innerText = `${MONTH_NAMES[month - 1]} ${year}`;
  }

  try {
    const res = await fetch(`/api/cashflow/monthly?year=${year}&month=${month}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    cashflowProjectionData = data;
    renderCashflowSummary(data);
    renderCashflowGrid(data);

    // Seleccionar por defecto hoy si está en el mes actual, o el día 1
    const defaultDay = data.today_day || 1;
    selectCashflowDay(defaultDay);
    renderCashflowTimelineChart(data);
  } catch (err) {
    console.error('Error cargando cashflow:', err);
    if (window.showToast) window.showToast(`Error de tesorería: ${err.message}`, 'error');
  }
}

export function prevCashflowMonth() {
  let m = currentCashflowMonth - 1;
  let y = currentCashflowYear;
  if (m < 1) { m = 12; y--; }
  loadCashflowMonth(y, m);
}

export function nextCashflowMonth() {
  let m = currentCashflowMonth + 1;
  let y = currentCashflowYear;
  if (m > 12) { m = 1; y++; }
  loadCashflowMonth(y, m);
}

export function currentCashflowMonthToday() {
  const now = new Date();
  loadCashflowMonth(now.getFullYear(), now.getMonth() + 1);
}

function renderCashflowSummary(data) {
  const liqEl = document.getElementById('cf-kpi-liquidity');
  const minBalEl = document.getElementById('cf-kpi-min-balance');
  const minDateEl = document.getElementById('cf-kpi-min-date');
  const netEl = document.getElementById('cf-kpi-net');
  const alertBadge = document.getElementById('cf-kpi-alert-badge');

  if (liqEl) liqEl.innerText = `€${fmt(data.current_liquidity)}`;
  if (minBalEl) {
    minBalEl.innerText = `€${fmt(data.min_balance)}`;
    minBalEl.className = data.min_balance < 0 ? "text-xl font-bold text-error mt-0.5" : "text-xl font-bold text-primary mt-0.5";
  }
  if (minDateEl) minDateEl.innerText = `Día ${data.min_balance_day} (${data.min_balance_date})`;
  if (netEl) {
    const sign = data.net_cashflow >= 0 ? '+' : '';
    netEl.innerText = `${sign}€${fmt(data.net_cashflow)}`;
    netEl.className = data.net_cashflow >= 0 ? "text-xl font-bold text-primary mt-0.5" : "text-xl font-bold text-error mt-0.5";
  }

  if (alertBadge) {
    if (data.overdraft_risk) {
      alertBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-error/20 text-error border border-error/40 flex items-center gap-1";
      alertBadge.innerHTML = `<span class="material-symbols-outlined text-[13px]">warning</span><span>RIESGO DESCUBIERTO</span>`;
    } else if (data.low_balance_warning) {
      alertBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center gap-1";
      alertBadge.innerHTML = `<span class="material-symbols-outlined text-[13px]">info</span><span>COLCHÓN JUSTO (&lt;€300)</span>`;
    } else {
      alertBadge.className = "px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary/20 text-primary border border-primary/40 flex items-center gap-1";
      alertBadge.innerHTML = `<span class="material-symbols-outlined text-[13px]">verified_user</span><span>TESORERÍA SANA</span>`;
    }
  }
}

function renderCashflowGrid(data) {
  const grid = document.getElementById('cashflow-days-grid');
  if (!grid) return;
  grid.innerHTML = '';

  const firstDayOfWeek = new Date(data.year, data.month - 1, 1).getDay(); // 0 Dom, 1 Lun...
  // Ajustar a Lunes = 0
  const offset = (firstDayOfWeek === 0) ? 6 : (firstDayOfWeek - 1);

  // Celdas vacías de relleno previo
  for (let i = 0; i < offset; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.className = "p-1.5 rounded-xl border border-transparent bg-surface-container-lowest/20 opacity-20 min-h-[55px]";
    grid.appendChild(emptyCell);
  }

  // Celdas de días del mes
  data.daily_projection.forEach(d => {
    const cell = document.createElement('div');
    const isSelected = (selectedCashflowDay === d.day);
    const borderClass = isSelected ? "border-primary ring-1 ring-primary/40 bg-surface-container" : (d.is_today ? "border-primary/50 bg-primary/5" : "border-outline-variant/40 bg-surface-container-low hover:border-outline-variant hover:bg-surface-container/70");

    cell.className = `p-1.5 rounded-xl border ${borderClass} transition-all cursor-pointer flex flex-col justify-between min-h-[55px] group`;
    cell.onclick = () => selectCashflowDay(d.day);

    let eventPillsHtml = '';
    const maxPills = 2;
    const evts = d.events || [];
    evts.slice(0, maxPills).forEach(e => {
      const isInc = e.type === 'income';
      const isProj = !!e.is_projected;
      const sign = isInc ? '+' : '-';
      
      let pillStyle = '';
      let icon = '';
      if (isProj) {
        // Futurible / Previsto: estilo discontinuo distintivo
        pillStyle = isInc 
          ? 'text-sky-300 bg-sky-500/15 border-dashed border-sky-400/60 shadow-[0_0_6px_rgba(56,189,248,0.15)]' 
          : 'text-amber-300 bg-amber-500/15 border-dashed border-amber-400/60 shadow-[0_0_6px_rgba(251,191,36,0.15)]';
        icon = '⏳';
      } else {
        // Consolidado real: estilo sólido
        pillStyle = isInc 
          ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30' 
          : 'text-rose-300 bg-rose-500/15 border-rose-500/30';
      }

      eventPillsHtml += `
        <span class="text-[9px] font-mono px-1 py-0.5 rounded truncate border ${pillStyle} block leading-tight max-w-full" title="${isProj ? 'Previsión futurible' : 'Transacción consolidada'}">
          ${icon ? icon + ' ' : ''}${sign}€${Math.round(e.amount)} ${escapeHtml(e.title)}
        </span>
      `;
    });
    if (evts.length > maxPills) {
      eventPillsHtml += `<span class="text-[8px] font-mono text-on-surface-variant leading-none">+${evts.length - maxPills} más</span>`;
    }

    cell.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="text-xs font-mono font-bold ${d.is_today ? 'text-primary' : 'text-on-surface'}">${d.day}</span>
        <span class="text-[9px] font-mono ${d.balance < 0 ? 'text-error font-bold' : 'text-on-surface-variant'}">€${Math.round(d.balance)}</span>
      </div>
      <div class="flex flex-col gap-0.5 mt-0.5 overflow-hidden">
        ${eventPillsHtml}
      </div>
    `;

    grid.appendChild(cell);
  });
}

export function selectCashflowDay(dayNumber) {
  selectedCashflowDay = dayNumber;
  if (!cashflowProjectionData) return;

  const dayData = cashflowProjectionData.daily_projection.find(d => d.day === dayNumber);
  if (!dayData) return;

  // Re-render grid para marcar celda seleccionada
  renderCashflowGrid(cashflowProjectionData);

  // Render detalle del día en el panel lateral
  const titleEl = document.getElementById('cf-detail-date');
  const balanceEl = document.getElementById('cf-detail-balance');
  const evListEl = document.getElementById('cf-detail-events-list');

  if (titleEl) titleEl.innerText = `Día ${dayData.day} de ${MONTH_NAMES[cashflowProjectionData.month - 1]} (${dayData.date})`;
  if (balanceEl) {
    balanceEl.innerText = `€${fmt(dayData.balance)}`;
    balanceEl.className = dayData.balance < 0 ? "text-lg font-bold text-error font-mono" : "text-lg font-bold text-primary font-mono";
  }

  if (evListEl) {
    evListEl.innerHTML = '';
    const evts = dayData.events || [];
    if (evts.length === 0) {
      evListEl.innerHTML = `
        <div class="flex flex-col items-center justify-center py-6 text-center text-xs text-on-surface-variant gap-1.5">
          <span class="material-symbols-outlined text-2xl text-outline opacity-40">event_available</span>
          <span>Sin cobros ni pagos previstos para este día</span>
        </div>
      `;
      return;
    }

    evts.forEach(e => {
      const isInc = e.type === 'income';
      const isProj = !!e.is_projected;
      const sign = isInc ? '+' : '-';
      
      let badgeHtml = '';
      let color = '';
      let bg = '';
      let icon = '';

      if (isProj) {
        color = isInc ? 'text-sky-300' : 'text-amber-300';
        bg = isInc ? 'bg-sky-500/15 border border-dashed border-sky-400/50' : 'bg-amber-500/15 border border-dashed border-amber-400/50';
        icon = isInc ? 'hourglass_top' : 'schedule';
        badgeHtml = `<span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-medium ${isInc ? 'bg-sky-500/20 text-sky-300 border border-dashed border-sky-400/50' : 'bg-amber-500/20 text-amber-300 border border-dashed border-amber-400/50'}">⏳ Futurible</span>`;
      } else {
        color = isInc ? 'text-emerald-400' : 'text-rose-400';
        bg = isInc ? 'bg-emerald-500/15 border border-emerald-500/30' : 'bg-rose-500/15 border border-rose-500/30';
        icon = isInc ? 'south_west' : 'north_east';
        badgeHtml = `<span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-medium bg-surface-container-high text-on-surface-variant border border-outline-variant/40">✓ Consolidado</span>`;
      }

      const item = document.createElement('div');
      item.className = "flex items-center justify-between p-2 rounded-xl bg-surface-container border border-outline-variant/40 text-xs";
      item.innerHTML = `
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-6 h-6 rounded-lg ${bg} ${color} flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[13px]">${icon}</span>
          </div>
          <div class="flex flex-col min-w-0">
            <span class="font-semibold text-on-surface truncate">${escapeHtml(e.title)}</span>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-[9px] font-mono text-on-surface-variant truncate">${escapeHtml(e.category || 'General')}</span>
              ${badgeHtml}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-mono font-bold ${color}">${sign}€${fmt(e.amount)}</span>
          ${e.is_custom ? `
          <button onclick="deleteCustomCashflowEvent(${e.id})" class="p-1 text-on-surface-variant hover:text-error rounded cursor-pointer" title="Eliminar evento">
            <span class="material-symbols-outlined text-[14px]">delete</span>
          </button>` : ''}
        </div>
      `;
      evListEl.appendChild(item);
    });
  }
}

function renderCashflowTimelineChart(data) {
  const canvas = document.getElementById('cashflowTimelineChart');
  if (!canvas || !window.Chart) return;
  const ctx = canvas.getContext('2d');

  if (cashflowChartInstance) {
    cashflowChartInstance.destroy();
  }

  const labels = data.daily_projection.map(d => `${d.day}`);
  const balances = data.daily_projection.map(d => d.balance);

  const gradient = ctx.createLinearGradient(0, 0, 0, 180);
  gradient.addColorStop(0, 'rgba(78, 222, 163, 0.25)');
  gradient.addColorStop(1, 'rgba(78, 222, 163, 0.0)');

  cashflowChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Saldo de Tesorería (€)',
        data: balances,
        borderColor: '#4edea3',
        backgroundColor: gradient,
        borderWidth: 2,
        tension: 0.3,
        fill: true,
        pointRadius: (c) => (c.dataIndex === data.min_balance_day - 1 ? 5 : 1.5),
        pointBackgroundColor: (c) => (c.dataIndex === data.min_balance_day - 1 ? '#ffb4ab' : '#4edea3'),
        pointBorderColor: '#0f131c'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(15, 19, 28, 0.95)',
          borderColor: 'rgba(255, 255, 255, 0.1)',
          borderWidth: 1,
          padding: 8,
          titleFont: { family: 'Plus Jakarta Sans', size: 11, weight: 'bold' },
          bodyFont: { family: 'JetBrains Mono', size: 10 },
          callbacks: {
            title: (items) => `Día ${items[0].label} de ${MONTH_NAMES[data.month - 1]}`,
            label: (item) => ` Saldo proyectado: €${fmt(item.parsed.y)}`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#8e9099', font: { family: 'JetBrains Mono', size: 9 }, maxTicksLimit: 15 }
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.04)' },
          ticks: {
            color: '#8e9099',
            font: { family: 'JetBrains Mono', size: 9 },
            callback: (v) => `€${Math.round(v)}`
          }
        }
      }
    }
  });
}

export function openAddCashflowEventModal() {
  const modal = document.getElementById('modal-cashflow-event');
  if (!modal) return;
  const dateInput = document.getElementById('cf-new-date');
  if (dateInput) {
    const d = selectedCashflowDay || 1;
    dateInput.value = `${currentCashflowYear}-${String(currentCashflowMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  modal.classList.remove('hidden');
}

export function closeAddCashflowEventModal() {
  const modal = document.getElementById('modal-cashflow-event');
  if (modal) modal.classList.add('hidden');
}

export async function submitCashflowEvent(event) {
  if (event) event.preventDefault();
  const title = document.getElementById('cf-new-title')?.value;
  const amount = parseFloat(document.getElementById('cf-new-amount')?.value || '0');
  const type = document.getElementById('cf-new-type')?.value || 'expense';
  const expected_date = document.getElementById('cf-new-date')?.value;
  const category = document.getElementById('cf-new-category')?.value || 'General';

  if (!title || amount <= 0 || !expected_date) {
    if (window.showToast) window.showToast('Completa título, monto y fecha.', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/cashflow/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, amount, type, expected_date, category })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Error al guardar');

    if (window.showToast) window.showToast('Evento añadido al calendario', 'success');
    closeAddCashflowEventModal();
    await loadCashflowMonth(currentCashflowYear, currentCashflowMonth);
  } catch (err) {
    if (window.showToast) window.showToast(`Error: ${err.message}`, 'error');
  }
}

export async function deleteCustomCashflowEvent(eventId) {
  if (!confirm('¿Eliminar este evento programado?')) return;
  try {
    const res = await fetch(`/api/cashflow/events/${eventId}`, { method: 'DELETE' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'No se pudo eliminar');
    if (window.showToast) window.showToast('Evento eliminado', 'info');
    await loadCashflowMonth(currentCashflowYear, currentCashflowMonth);
  } catch (err) {
    if (window.showToast) window.showToast(`Error: ${err.message}`, 'error');
  }
}

export async function auditCashflowWithAi(forceRefresh = true) {
  const currentMonthName = MONTH_NAMES[currentCashflowMonth - 1];
  const chatPrompt = `Audita mi flujo de caja y la previsión de tesorería para ${currentMonthName} ${currentCashflowYear}. Verifica qué gastos o ingresos previstos (futuribles) detectas, dictamina si son correctos o detectas alguna cifra anómala, y evalúa el saldo mínimo previsto de €${fmt(cashflowProjectionData?.min_balance || 0)} ante posibles descubiertos.`;

  if (window.openFloatingAudit) {
    await window.openFloatingAudit({
      type: 'cashflow',
      targetId: `cashflow_${currentCashflowYear}_${currentCashflowMonth}`,
      title: `Auditoría IA de Tesorería: ${currentMonthName} ${currentCashflowYear}`,
      subtitle: `Saldo Mínimo: €${fmt(cashflowProjectionData?.min_balance || 0)} (Día ${cashflowProjectionData?.min_day || 1}) • Liquidez: €${fmt(cashflowProjectionData?.current_liquidity || 0)}`,
      icon: 'calendar_month',
      badge: 'Aura Finance 8B • Cashflow Predictivo',
      chatPrompt: chatPrompt,
      forceRefresh: forceRefresh,
      loaderFn: async () => {
        const res = await fetch('/api/cashflow/ai-audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            year: currentCashflowYear,
            month: currentCashflowMonth
          })
        });
        const data = await res.json();
        if (data.success && data.analysis) {
          return data.analysis;
        }
        throw new Error(data.error || 'Error al conectar con la IA de tesorería');
      }
    });
  } else {
    if (window.showToast) window.showToast('Módulo de auditoría flotante no disponible en este momento.', 'warning');
  }
}

window.initCashflowModule = initCashflowModule;
window.prevCashflowMonth = prevCashflowMonth;
window.nextCashflowMonth = nextCashflowMonth;
window.currentCashflowMonthToday = currentCashflowMonthToday;
window.selectCashflowDay = selectCashflowDay;
window.openAddCashflowEventModal = openAddCashflowEventModal;
window.closeAddCashflowEventModal = closeAddCashflowEventModal;
window.submitCashflowEvent = submitCashflowEvent;
window.deleteCustomCashflowEvent = deleteCustomCashflowEvent;
window.auditCashflowWithAi = auditCashflowWithAi;
