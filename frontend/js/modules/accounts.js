// =========================================================================
// MÓDULO: Cuentas Bancarias, Tesorería & Rosco de Gastos (ES Module)
// =========================================================================

import { fmt, escapeHtml, formatCompactDate } from "./utils.js";

// --- 6. Cuentas & Tesorería (Rosco de Gastos + Detalle Enriquecido) ---
function getAccountCategoryBadge(acc) {
  const type = acc.type || 'checking';
  if (type === 'emergency') {
    return `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary border border-tertiary/30 font-semibold">Colchón</span>`;
  }
  if (type === 'savings') {
    const taeStr = (acc.interest_rate && acc.interest_rate > 0) ? ` (${acc.interest_rate}% TAE)` : '';
    return `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30 font-semibold">Meta${taeStr}</span>`;
  }
  if (type === 'investment') {
    return `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-400/15 text-sky-400 border border-sky-400/30 font-semibold">Broker</span>`;
  }
  if (type === 'crypto') {
    return `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 border border-amber-400/30 font-semibold">Cripto</span>`;
  }
  return `<span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">Operativa</span>`;
}

function renderAccounts(accounts) {
  const container = document.getElementById('accounts-cards-container');
  if (!container) return;
  container.innerHTML = '';

  if (accounts.length === 0) {
    container.innerHTML = `
      <div class="col-span-3 p-6 text-center rounded-2xl bg-surface-container border border-outline-variant/40 text-xs text-on-surface-variant">
        No tienes cuentas registradas. Pulsa en "Nueva Cuenta" para dar de alta tu cuenta corriente o fondo de ahorro.
      </div>
    `;
    return;
  }

  accounts.forEach(acc => {
    const card = document.createElement('div');
    card.className = "relative overflow-hidden rounded-2xl bg-surface-container-low border border-outline-variant/60 p-4 flex flex-col justify-between h-36 group hover:border-primary/40 transition-all shadow-sm cursor-pointer";
    card.onclick = (e) => {
      if (!e.target.closest('button')) {
        openAccountDetail(acc.id);
      }
    };

    const badge = getAccountCategoryBadge(acc);
    const accColor = acc.color || '#4edea3';

    // Micro-indicador sutil de Saldo Mínimo o Meta
    let minIndicatorHtml = '';
    const minVal = parseFloat(acc.goal_amount) || 0;
    if (minVal > 0) {
      if (acc.type === 'savings') {
        const pct = Math.min(100, Math.round(((parseFloat(acc.balance) || 0) / minVal) * 100));
        minIndicatorHtml = `
          <div class="flex items-center gap-1.5 text-[10px] font-mono text-tertiary">
            <span class="material-symbols-outlined text-[12px]">flag</span>
            <span>Meta: €${fmt(minVal)} (${pct}%)</span>
          </div>
        `;
      } else {
        const diff = (parseFloat(acc.balance) || 0) - minVal;
        if (diff >= 0) {
          minIndicatorHtml = `
            <div class="flex items-center gap-1 text-[10px] font-mono text-primary font-medium" title="Saldo por encima del umbral mínimo">
              <span class="material-symbols-outlined text-[12px] text-primary">trending_up</span>
              <span>Mín: €${fmt(minVal)} (+€${fmt(diff)})</span>
            </div>
          `;
        } else {
          const deficit = Math.abs(diff);
          minIndicatorHtml = `
            <div class="flex items-center gap-1 text-[10px] font-mono text-amber-400 font-medium" title="Saldo por debajo del umbral mínimo">
              <span class="material-symbols-outlined text-[12px] text-amber-400">warning</span>
              <span>Mín: €${fmt(minVal)} (-€${fmt(deficit)})</span>
            </div>
          `;
        }
      }
    }

    card.innerHTML = `
      <div class="flex justify-between items-start">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform shrink-0" style="background-color: ${accColor}1a; color: ${accColor};">
            <span class="material-symbols-outlined text-[20px]">${acc.icon || 'account_balance'}</span>
          </div>
          <div class="flex flex-col min-w-0">
            <h4 class="text-sm font-semibold text-on-surface group-hover:text-primary transition-colors truncate max-w-[150px]">${escapeHtml(acc.name)}</h4>
            <span class="text-[10px] font-mono text-on-surface-variant uppercase">${escapeHtml(acc.type || 'checking')}</span>
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${badge}
          <button onclick="event.stopPropagation(); openEditAccountModal(${acc.id})" class="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-primary transition-all rounded cursor-pointer" title="Editar cuenta">
            <span class="material-symbols-outlined text-[15px]">edit</span>
          </button>
          <button onclick="event.stopPropagation(); deleteAccount(${acc.id})" class="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-error transition-all rounded cursor-pointer" title="Eliminar cuenta">
            <span class="material-symbols-outlined text-[15px]">delete</span>
          </button>
        </div>
      </div>

      <div class="my-auto flex flex-col">
        <span class="text-2xl font-bold font-sans text-secondary leading-tight">€${fmt(acc.balance)}</span>
        ${minIndicatorHtml}
      </div>

      <div class="flex items-center justify-between text-[11px] font-mono text-on-surface-variant pt-2 border-t border-outline-variant/30">
        <span>Acceder al extracto</span>
        <span class="material-symbols-outlined text-[15px] text-primary group-hover:translate-x-1 transition-transform">arrow_forward</span>
      </div>
    `;
    container.appendChild(card);
  });
}

// Render Tarjetas de Objetivos Financieros (Zona Verde en Resumen de Cuentas)
function renderAccountGoals(goals) {
  const container = document.getElementById('accounts-goals-cards-container');
  if (!container) return;
  container.innerHTML = '';

  const activeGoals = (goals || []).filter(g => g.status !== 'completed');

  if (activeGoals.length === 0) {
    container.innerHTML = `
      <div class="col-span-3 p-2.5 text-center rounded-xl bg-surface-container border border-outline-variant/30 text-[11px] text-on-surface-variant flex items-center justify-center gap-2">
        <span>No tienes metas de ahorro activas registradas.</span>
        <button onclick="openCreateGoalModal()" class="text-primary font-semibold hover:underline cursor-pointer">Crear Objetivo</button>
      </div>
    `;
    return;
  }

  activeGoals.forEach(g => {
    const current = parseFloat(g.current_amount) || 0;
    const target = parseFloat(g.target_amount) || 1;
    const pct = Math.min(100, Math.round((current / target) * 100));
    const card = document.createElement('div');
    card.className = "relative overflow-hidden rounded-2xl bg-surface-container-low border border-outline-variant/50 p-2.5 flex flex-col justify-between hover:border-primary/40 transition-all shadow-sm cursor-pointer";
    card.onclick = () => {
      if (typeof window.openEditGoalModal === 'function') window.openEditGoalModal(g.id);
    };
    card.innerHTML = `
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
            <span class="material-symbols-outlined text-[15px]">${escapeHtml(g.icon || 'savings')}</span>
          </div>
          <div class="min-w-0">
            <h4 class="text-xs font-bold text-on-surface truncate" title="${escapeHtml(g.title)}">${escapeHtml(g.title)}</h4>
            <span class="text-[9px] font-mono text-on-surface-variant truncate block">${g.target_date || 'En progreso'}</span>
          </div>
        </div>
        <span class="text-[10px] font-mono font-bold text-primary shrink-0">${pct}%</span>
      </div>

      <div class="mt-2 space-y-1">
        <div class="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
          <div class="bg-primary h-1.5 rounded-full transition-all duration-500" style="width: ${pct}%"></div>
        </div>
        <div class="flex justify-between text-[10px] font-mono text-on-surface-variant pt-0.5">
          <span class="text-on-surface font-semibold">€${fmt(current)}</span>
          <span>Meta: €${fmt(target)}</span>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

// Render Desglose de Gastos e Ingresos por Categoría (Doble Rosco Chart.js)
function renderCategoryExpenses(expenseCategories, incomeCategories) {
  if (expenseCategories) window.cachedCategoryExpenses = expenseCategories;
  if (incomeCategories) window.cachedCategoryIncomes = incomeCategories;

  const expenses = expenseCategories || window.cachedCategoryExpenses || [];
  const incomes = incomeCategories || window.cachedCategoryIncomes || [];

  // --- 1. GASTOS ---
  const expContainer = document.getElementById('category-expenses-container');
  const expBadge = document.getElementById('cuentas-total-expenses-badge');
  const expCount = document.getElementById('cuentas-expenses-count');

  const totalExpense = expenses.reduce((sum, c) => sum + c.total, 0) || 0;
  if (expBadge) expBadge.innerText = `Gastos: €${fmt(totalExpense)}`;
  if (expCount) expCount.innerText = `${expenses.length} cat.`;

  const expPalette = ['#f87171', '#fb923c', '#fbbf24', '#f43f5e', '#e879f9', '#c084fc', '#a855f7'];

  if (expContainer) {
    expContainer.innerHTML = '';
    if (expenses.length === 0) {
      if (window.categoryDonutChartInstance) {
        window.categoryDonutChartInstance.destroy();
        window.categoryDonutChartInstance = null;
      }
      expContainer.innerHTML = `
        <div class="flex flex-col items-center justify-center py-6 text-center text-[11px] text-on-surface-variant gap-1">
          <span class="material-symbols-outlined text-xl text-outline opacity-40">donut_large</span>
          <span>Sin gastos registrados</span>
        </div>
      `;
    } else {
      const expCanvas = document.getElementById('categoryExpensesDonutChart');
      if (expCanvas && window.Chart) {
        const ctx = expCanvas.getContext('2d');
        if (window.categoryDonutChartInstance) {
          window.categoryDonutChartInstance.destroy();
          window.categoryDonutChartInstance = null;
        }

        window.categoryDonutChartInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: expenses.map(c => c.category),
            datasets: [{
              data: expenses.map(c => c.total),
              backgroundColor: expPalette.slice(0, expenses.length),
              borderColor: '#0f131c',
              borderWidth: 2,
              hoverOffset: 3
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 250 },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 19, 28, 0.95)',
                borderColor: 'rgba(255, 255, 255, 0.1)',
                borderWidth: 1,
                callbacks: {
                  label: (ctx) => ` €${fmt(ctx.parsed)} (${totalExpense > 0 ? ((ctx.parsed / totalExpense) * 100).toFixed(0) : 0}%)`
                }
              }
            },
            cutout: '68%'
          }
        });
      }

      expenses.forEach((c, idx) => {
        const pct = totalExpense > 0 ? ((c.total / totalExpense) * 100).toFixed(0) : 0;
        const color = expPalette[idx % expPalette.length];
        const row = document.createElement('div');
        row.className = "flex items-center justify-between text-[11px] py-1 border-b border-outline-variant/20";
        row.innerHTML = `
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${color}"></span>
            <span class="font-medium text-on-surface truncate">${escapeHtml(c.category)}</span>
          </div>
          <div class="flex items-center gap-1.5 font-mono shrink-0">
            <span class="text-on-surface-variant text-[10px]">${pct}%</span>
            <span class="font-semibold text-error text-[11px]">€${fmt(c.total)}</span>
          </div>
        `;
        expContainer.appendChild(row);
      });
    }
  }

  // --- 2. INGRESOS ---
  const incContainer = document.getElementById('category-income-container');
  const incBadge = document.getElementById('cuentas-total-income-badge');
  const incCount = document.getElementById('cuentas-income-count');

  const totalIncome = incomes.reduce((sum, c) => sum + c.total, 0) || 0;
  if (incBadge) incBadge.innerText = `Ingresos: €${fmt(totalIncome)}`;
  if (incCount) incCount.innerText = `${incomes.length} cat.`;

  const incPalette = ['#4edea3', '#34d399', '#10b981', '#6ee7b7', '#2dd4bf', '#a7f3d0', '#059669'];

  if (incContainer) {
    incContainer.innerHTML = '';
    if (incomes.length === 0) {
      if (window.categoryIncomeDonutChartInstance) {
        window.categoryIncomeDonutChartInstance.destroy();
        window.categoryIncomeDonutChartInstance = null;
      }
      incContainer.innerHTML = `
        <div class="flex flex-col items-center justify-center py-6 text-center text-[11px] text-on-surface-variant gap-1">
          <span class="material-symbols-outlined text-xl text-outline opacity-40">donut_large</span>
          <span>Sin ingresos registrados</span>
        </div>
      `;
    } else {
      const incCanvas = document.getElementById('categoryIncomeDonutChart');
      if (incCanvas && window.Chart) {
        const ctx = incCanvas.getContext('2d');
        if (window.categoryIncomeDonutChartInstance) {
          window.categoryIncomeDonutChartInstance.destroy();
          window.categoryIncomeDonutChartInstance = null;
        }

        window.categoryIncomeDonutChartInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: incomes.map(c => c.category),
            datasets: [{
              data: incomes.map(c => c.total),
              backgroundColor: incPalette.slice(0, incomes.length),
              borderColor: '#0f131c',
              borderWidth: 2,
              hoverOffset: 3
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 250 },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 19, 28, 0.95)',
                borderColor: 'rgba(255, 255, 255, 0.1)',
                borderWidth: 1,
                callbacks: {
                  label: (ctx) => ` €${fmt(ctx.parsed)} (${totalIncome > 0 ? ((ctx.parsed / totalIncome) * 100).toFixed(0) : 0}%)`
                }
              }
            },
            cutout: '68%'
          }
        });
      }

      incomes.forEach((c, idx) => {
        const pct = totalIncome > 0 ? ((c.total / totalIncome) * 100).toFixed(0) : 0;
        const color = incPalette[idx % incPalette.length];
        const row = document.createElement('div');
        row.className = "flex items-center justify-between text-[11px] py-1 border-b border-outline-variant/20";
        row.innerHTML = `
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${color}"></span>
            <span class="font-medium text-on-surface truncate">${escapeHtml(c.category)}</span>
          </div>
          <div class="flex items-center gap-1.5 font-mono shrink-0">
            <span class="text-on-surface-variant text-[10px]">${pct}%</span>
            <span class="font-semibold text-primary text-[11px]">€${fmt(c.total)}</span>
          </div>
        `;
        incContainer.appendChild(row);
      });
    }
  }
}

let txShowAll = false;

// Render Ledger de Transacciones
function renderTransactions(txs) {
  const tbody = document.getElementById('tx-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  let filtered = txs;
  if (window.txCurrentFilter === 'expense') filtered = txs.filter(t => t.type === 'expense' && t.category !== 'Transferencia');
  if (window.txCurrentFilter === 'income') filtered = txs.filter(t => t.type === 'income' && t.category !== 'Transferencia');
  if (window.txCurrentFilter === 'transfer') filtered = txs.filter(t => t.category === 'Transferencia');

  const countLabel = document.getElementById('tx-table-count-label');
  const btnToggle = document.getElementById('btn-toggle-all-txs');

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-xs text-on-surface-variant">No hay movimientos coincidentes.</td></tr>`;
    if (countLabel) countLabel.innerText = '0 movimientos';
    if (btnToggle) {
      btnToggle.innerHTML = '';
      btnToggle.classList.add('hidden');
    }
    return;
  }

  const MAX_RECENT = 20;
  const displayTxs = filtered.slice(0, MAX_RECENT);

  if (countLabel) {
    if (filtered.length > MAX_RECENT) {
      countLabel.innerText = `Mostrando ${displayTxs.length} de ${filtered.length} movimientos`;
    } else {
      countLabel.innerText = `${filtered.length} movimiento(s)`;
    }
  }

  if (btnToggle) {
    if (filtered.length > MAX_RECENT) {
      btnToggle.innerHTML = `<span>Ver todos (${filtered.length})</span><span class="material-symbols-outlined text-[13px]">open_in_new</span>`;
      btnToggle.onclick = () => window.openAllTransactionsModal('all');
      btnToggle.classList.remove('hidden');
    } else {
      btnToggle.innerHTML = '';
      btnToggle.classList.add('hidden');
    }
  }

  displayTxs.forEach(tx => {
    const isTransfer = tx.category === 'Transferencia';
    const isIncome = tx.type === 'income';
    const sign = isTransfer ? '⇄ ' : (isIncome ? '+' : '-');
    const color = isTransfer ? 'text-secondary font-semibold' : (isIncome ? 'text-primary font-semibold' : 'text-error font-semibold');
    const icon = isTransfer ? 'sync_alt' : (isIncome ? 'south_west' : 'shopping_bag');
    const iconBg = isTransfer ? 'bg-secondary/15 text-secondary' : (isIncome ? 'bg-primary/15 text-primary' : 'bg-error/15 text-error');

    const tr = document.createElement('tr');
    tr.className = "hover:bg-surface-container-high/40 transition-colors";
    tr.innerHTML = `
      <td class="py-2 px-3 min-w-0 w-[40%]">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-lg ${iconBg} flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[14px]">${icon}</span>
          </div>
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-semibold text-on-surface truncate" title="${escapeHtml(tx.original_description || tx.description || tx.category)}">${escapeHtml(tx.description || tx.category)}</span>
            <span class="text-[10px] font-mono text-on-surface-variant truncate leading-tight">${escapeHtml(tx.account_name || 'Bóveda')}</span>
          </div>
        </div>
      </td>
      <td class="py-2 px-2 whitespace-nowrap w-[22%]">
        <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant/60 text-on-surface inline-block truncate max-w-full">
          ${escapeHtml(tx.category)}
        </span>
      </td>
      <td class="py-2 px-1.5 text-xs text-on-surface-variant font-mono whitespace-nowrap w-[14%] text-center" title="${tx.date}">${formatCompactDate(tx.date) || tx.date}</td>
      <td class="py-2 px-2 text-right font-mono text-xs font-bold ${color} whitespace-nowrap w-[18%]">
        ${sign}€${fmt(tx.amount)}
      </td>
      <td class="py-2 px-1 text-center w-[6%] whitespace-nowrap">
        <button onclick="window.deleteTransaction(${tx.id})" class="p-1 text-on-surface-variant hover:text-error transition-colors rounded cursor-pointer" title="Eliminar movimiento">
          <span class="material-symbols-outlined text-[15px]">delete</span>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.toggleAllTransactionsView = function() {
  window.openAllTransactionsModal('all');
};

// Filtro de tipo en transacciones (Pills)
document.addEventListener('click', (e) => {
  if (e.target.matches('#tx-filter-pills button')) {
    const pills = document.querySelectorAll('#tx-filter-pills button');
    pills.forEach(p => p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface transition-colors");
    e.target.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary transition-colors";
    window.txCurrentFilter = e.target.getAttribute('data-filter');
    renderTransactions(window.allTransactions);
  }
});

const searchInput = document.getElementById('tx-search-input');
if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const filtered = window.allTransactions.filter(tx => 
      (tx.description && tx.description.toLowerCase().includes(query)) ||
      (tx.category && tx.category.toLowerCase().includes(query))
    );
    renderTransactions(filtered);
  });
}

function populateAccountsDropdown(accounts) {
  ['tx-account', 'transfer-from-account', 'transfer-to-account'].forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = '';
    accounts.forEach(acc => {
      const opt = document.createElement('option');
      opt.value = acc.id;
      opt.innerText = `${acc.name} (€${fmt(acc.balance)})`;
      sel.appendChild(opt);
    });
  });
}

// --- 7. Detalle de Cuenta Individual Enriquecido (Nivel 2) ---
async function openAccountDetail(accountId) {
  window.activeAccountId = accountId;
  const hub = document.getElementById('accounts-level-hub');
  const detail = document.getElementById('accounts-level-detail');
  if (hub && detail) {
    hub.classList.add('hidden');
    detail.classList.remove('hidden');
  }

  try {
    const res = await fetch(`/api/accounts/${accountId}/detail-stats`);
    const stats = await res.json();
    const acc = stats.account;
    window.activeAccount = acc;

    document.getElementById('acc-detail-name').innerText = acc.name;
    const typeBadge = document.getElementById('acc-detail-type');
    if (typeBadge) {
      typeBadge.innerHTML = getAccountCategoryBadge(acc);
      typeBadge.className = "inline-flex items-center";
    }
    document.getElementById('acc-detail-balance').innerText = `€${fmt(acc.balance)}`;

    // Indicador visual de Mínimo Deseado / Target en el panel de Saldo
    const minIndicator = document.getElementById('acc-detail-min-indicator');
    if (minIndicator) {
      const isGoal = acc.type === 'savings';
      const matchingGoal = (window.allGoals || []).find(g => 
        (g.title && acc.name && g.title.toLowerCase() === acc.name.toLowerCase()) ||
        (isGoal && g.title && acc.name && (acc.name.toLowerCase().includes(g.title.toLowerCase()) || g.title.toLowerCase().includes(acc.name.toLowerCase())))
      );
      const targetAmt = (matchingGoal ? parseFloat(matchingGoal.target_amount) : 0) || parseFloat(acc.goal_amount) || 0;

      if (isGoal && targetAmt > 0) {
        const bal = parseFloat(acc.balance) || 0;
        const now = new Date();
        const startDt = (matchingGoal && matchingGoal.created_at) ? new Date(matchingGoal.created_at) : new Date(now.getFullYear(), 0, 1);
        const targetDt = (matchingGoal && matchingGoal.target_date) ? new Date(matchingGoal.target_date) : new Date(now.getFullYear(), 11, 31);
        const t0 = startDt.getTime();
        const t1 = targetDt.getTime() > t0 ? targetDt.getTime() : (t0 + 365 * 86400000);
        const frac = Math.max(0, Math.min(1, (now.getTime() - t0) / (t1 - t0)));
        const targetToday = Math.round(targetAmt * frac * 100) / 100;
        const diff = bal - targetToday;
        const totalPct = Math.min(100, Math.round((bal / targetAmt) * 100));

        if (diff >= 0) {
          minIndicator.className = "text-[10px] font-mono mt-1.5 flex items-center gap-1 text-primary font-medium";
          minIndicator.innerHTML = `
            <span class="material-symbols-outlined text-[13px]">trending_up</span>
            <span>Ritmo Óptimo: +€${fmt(diff)} sobre lo necesario hoy (previsto hoy: €${fmt(targetToday)} | meta: €${fmt(targetAmt)} • ${totalPct}%)</span>
          `;
        } else {
          const deficit = Math.abs(diff);
          minIndicator.className = "text-[10px] font-mono mt-1.5 flex items-center gap-1 text-amber-400 font-medium";
          minIndicator.innerHTML = `
            <span class="material-symbols-outlined text-[13px]">warning</span>
            <span>Ritmo Rezagado: -€${fmt(deficit)} bajo lo necesario hoy (previsto hoy: €${fmt(targetToday)} | meta: €${fmt(targetAmt)} • ${totalPct}%)</span>
          `;
        }
      } else {
        const minVal = parseFloat(acc.goal_amount) || 0;
        if (minVal > 0) {
          const diff = (parseFloat(acc.balance) || 0) - minVal;
          if (diff >= 0) {
            minIndicator.className = "text-[10px] font-mono mt-1.5 flex items-center gap-1 text-primary font-medium";
            minIndicator.innerHTML = `
              <span class="material-symbols-outlined text-[13px]">trending_up</span>
              <span>+€${fmt(diff)} por encima del mín. de seguridad (mín: €${fmt(minVal)})</span>
            `;
          } else {
            const deficit = Math.abs(diff);
            minIndicator.className = "text-[10px] font-mono mt-1.5 flex items-center gap-1 text-amber-400 font-medium";
            minIndicator.innerHTML = `
              <span class="material-symbols-outlined text-[13px]">warning</span>
              <span>-€${fmt(deficit)} por debajo del mín. de seguridad (mín: €${fmt(minVal)})</span>
            `;
          }
        } else {
          minIndicator.className = "text-[10px] font-mono mt-1.5 text-on-surface-variant/60";
          minIndicator.innerHTML = `<span>Liquidación en tiempo real</span>`;
        }
      }
    }

    // Panel de Auditoría IA de esta cuenta
    const aiPanel = document.getElementById('acc-detail-ai-panel');
    if (aiPanel) {
      if (typeof window.renderAccountAiAnalysis === 'function' && window.accountAiAnalysisCache[accountId]) {
        window.renderAccountAiAnalysis(window.accountAiAnalysisCache[accountId]);
        aiPanel.classList.remove('hidden');
      } else {
        aiPanel.classList.add('hidden');
      }
    }

    document.getElementById('acc-detail-income').innerText = `€${fmt(stats.current_income)}`;
    const incComp = document.getElementById('acc-detail-income-compare');
    if (incComp) {
      const sign = stats.income_change_pct >= 0 ? '+' : '';
      incComp.innerText = `${sign}${stats.income_change_pct}% vs mes anterior`;
      incComp.className = `text-[10px] font-mono ${stats.income_change_pct >= 0 ? 'text-primary' : 'text-error'}`;
    }

    document.getElementById('acc-detail-expense').innerText = `€${fmt(stats.current_expense)}`;
    const expComp = document.getElementById('acc-detail-expense-compare');
    if (expComp) {
      const sign = stats.expense_change_pct >= 0 ? '+' : '';
      expComp.innerText = `${sign}${stats.expense_change_pct}% vs mes anterior`;
      expComp.className = `text-[10px] font-mono ${stats.expense_change_pct <= 0 ? 'text-primary' : 'text-error'}`;
    }

    document.getElementById('acc-detail-net-savings').innerText = `€${fmt(stats.monthly_savings)}`;

    // Gráfica de evolución de esta cuenta
    if (typeof window.loadAccountTimelineChart === 'function') {
      window.loadAccountTimelineChart(window.accountTimelineCurrentView, accountId);
    }
    setTimeout(() => {
      if (window.accountChartInstance) window.accountChartInstance.resize();
    }, 100);

    // Guardar estadísticas para interactividad reactiva
    window.activeAccountStats = stats;
    window.accExpPeriod = window.accExpPeriod || 'month';
    window.accIncPeriod = window.accIncPeriod || 'month';
    window.accTxFilter = window.accTxFilter || 'all';

    // Renderizar desglose de gastos en rojo
    renderAccountDetailExpenses();

    // Renderizar desglose de ingresos en verde
    renderAccountDetailIncomes();

    // Renderizar movimientos con soporte de filtros
    filterAccountTransactions();
  } catch (err) {
    console.error("Error cargando detalle de cuenta:", err);
  }
};

function renderAccountDetailExpenses() {
  const stats = window.activeAccountStats;
  if (!stats) return;
  const period = window.accExpPeriod || 'month';
  const list = period === 'month' ? (stats.expense_categories_month || []) : (stats.expense_categories_total || stats.categories || []);
  const container = document.getElementById('acc-detail-categories-list');
  const badge = document.getElementById('acc-detail-exp-total-badge');
  
  const total = list.reduce((sum, c) => sum + (parseFloat(c.total) || 0), 0);
  if (badge) badge.innerText = `€${fmt(total)}`;

  // Actualizar píldoras de periodo
  const pills = document.querySelectorAll('#acc-exp-period-pills button');
  pills.forEach(btn => {
    if (btn.dataset.period === period) {
      btn.className = "px-1.5 py-0.5 rounded font-medium bg-error/20 text-error cursor-pointer";
    } else {
      btn.className = "px-1.5 py-0.5 rounded font-medium text-on-surface-variant hover:text-on-surface cursor-pointer";
    }
  });

  if (!container) return;
  container.innerHTML = '';
  if (list.length === 0) {
    container.innerHTML = `<span class="text-xs text-on-surface-variant py-4 text-center">Sin gastos registrados ${period === 'month' ? 'este mes' : 'históricos'}.</span>`;
    return;
  }

  const maxVal = Math.max(...list.map(c => parseFloat(c.total) || 0), 1);
  list.forEach(c => {
    const amt = parseFloat(c.total) || 0;
    const pct = total > 0 ? ((amt / total) * 100).toFixed(0) : 0;
    const barWidth = Math.max(4, Math.round((amt / maxVal) * 100));

    const row = document.createElement('div');
    row.className = "flex flex-col gap-1 text-xs py-1 border-b border-outline-variant/20";
    row.innerHTML = `
      <div class="flex justify-between items-center">
        <span class="font-medium text-on-surface truncate max-w-[130px]" title="${escapeHtml(c.category)}">${escapeHtml(c.category)}</span>
        <div class="flex items-center gap-1.5 font-mono">
          <span class="text-[10px] text-on-surface-variant">${pct}%</span>
          <span class="font-semibold text-error">€${fmt(amt)}</span>
        </div>
      </div>
      <div class="w-full h-1 bg-error/15 rounded-full overflow-hidden">
        <div class="h-full bg-error rounded-full transition-all duration-300" style="width: ${barWidth}%"></div>
      </div>
    `;
    container.appendChild(row);
  });
}

function renderAccountDetailIncomes() {
  const stats = window.activeAccountStats;
  if (!stats) return;
  const period = window.accIncPeriod || 'month';
  const list = period === 'month' ? (stats.income_categories_month || []) : (stats.income_categories_total || []);
  const container = document.getElementById('acc-detail-income-categories-list');
  const badge = document.getElementById('acc-detail-inc-total-badge');
  
  const total = list.reduce((sum, c) => sum + (parseFloat(c.total) || 0), 0);
  if (badge) badge.innerText = `€${fmt(total)}`;

  // Actualizar píldoras de periodo
  const pills = document.querySelectorAll('#acc-inc-period-pills button');
  pills.forEach(btn => {
    if (btn.dataset.period === period) {
      btn.className = "px-1.5 py-0.5 rounded font-medium bg-primary/20 text-primary cursor-pointer";
    } else {
      btn.className = "px-1.5 py-0.5 rounded font-medium text-on-surface-variant hover:text-on-surface cursor-pointer";
    }
  });

  if (!container) return;
  container.innerHTML = '';
  if (list.length === 0) {
    container.innerHTML = `<span class="text-xs text-on-surface-variant py-4 text-center">Sin ingresos registrados ${period === 'month' ? 'este mes' : 'históricos'}.</span>`;
    return;
  }

  const maxVal = Math.max(...list.map(c => parseFloat(c.total) || 0), 1);
  list.forEach(c => {
    const amt = parseFloat(c.total) || 0;
    const pct = total > 0 ? ((amt / total) * 100).toFixed(0) : 0;
    const barWidth = Math.max(4, Math.round((amt / maxVal) * 100));

    const row = document.createElement('div');
    row.className = "flex flex-col gap-1 text-xs py-1 border-b border-outline-variant/20";
    row.innerHTML = `
      <div class="flex justify-between items-center">
        <span class="font-medium text-on-surface truncate max-w-[130px]" title="${escapeHtml(c.category)}">${escapeHtml(c.category)}</span>
        <div class="flex items-center gap-1.5 font-mono">
          <span class="text-[10px] text-on-surface-variant">${pct}%</span>
          <span class="font-semibold text-primary">€${fmt(amt)}</span>
        </div>
      </div>
      <div class="w-full h-1 bg-primary/15 rounded-full overflow-hidden">
        <div class="h-full bg-primary rounded-full transition-all duration-300" style="width: ${barWidth}%"></div>
      </div>
    `;
    container.appendChild(row);
  });
}

function filterAccountTransactions(typeFilter) {
  if (typeFilter) window.accTxFilter = typeFilter;
  const currentFilter = window.accTxFilter || 'all';
  const stats = window.activeAccountStats;
  if (!stats || !stats.transactions) return;

  const searchInput = document.getElementById('acc-tx-search-input');
  const term = (searchInput ? searchInput.value : '').toLowerCase().trim();

  // Actualizar estilos de los botones de filtro
  const pills = document.querySelectorAll('#acc-tx-filter-pills button');
  pills.forEach(btn => {
    if (btn.dataset.filter === currentFilter) {
      btn.className = "px-2 py-0.5 rounded font-medium bg-primary/20 text-primary cursor-pointer";
    } else {
      btn.className = "px-2 py-0.5 rounded font-medium text-on-surface-variant hover:text-on-surface cursor-pointer";
    }
  });

  let filtered = stats.transactions.filter(tx => {
    const isTransfer = tx.category === 'Transferencia';
    const isIncome = tx.type === 'income' && !isTransfer;
    const isExpense = tx.type === 'expense' && !isTransfer;

    if (currentFilter === 'expense' && !isExpense) return false;
    if (currentFilter === 'income' && !isIncome) return false;
    if (currentFilter === 'transfer' && !isTransfer) return false;

    if (term) {
      const matchDesc = (tx.description || '').toLowerCase().includes(term);
      const matchCat = (tx.category || '').toLowerCase().includes(term);
      const matchAmt = (tx.amount || '').toString().includes(term);
      if (!matchDesc && !matchCat && !matchAmt) return false;
    }
    return true;
  });

  const tbody = document.getElementById('acc-detail-tx-body');
  const footerCount = document.getElementById('acc-detail-tx-count');
  const footerBtn = document.getElementById('btn-open-acc-all-txs');
  if (!tbody) return;

  tbody.innerHTML = '';
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="py-6 text-center text-xs text-on-surface-variant">No se encontraron movimientos con este filtro.</td></tr>`;
    if (footerCount) footerCount.innerText = '0 movimientos';
    if (footerBtn) footerBtn.classList.add('hidden');
    return;
  }

  const wrapperEl = tbody.closest('.overflow-y-auto');
  const wrapperH = wrapperEl ? wrapperEl.clientHeight : 0;
  const fitRows = wrapperH > 32 ? Math.floor((wrapperH - 30) / 31) : 5;
  const MAX_VISIBLE = Math.max(4, Math.min(8, fitRows));
  const visible = filtered.slice(0, MAX_VISIBLE);

  if (footerCount) {
    if (filtered.length > MAX_VISIBLE) {
      footerCount.innerText = `Mostrando ${visible.length} de ${filtered.length} movimientos (${stats.transactions.length} totales)`;
    } else {
      footerCount.innerText = `${filtered.length} movimiento(s) de ${stats.transactions.length} totales`;
    }
  }

  if (footerBtn) {
    footerBtn.onclick = () => window.openAllTransactionsModal(stats.account.id, stats.account.name);
    footerBtn.classList.remove('hidden');
  }

  visible.forEach(tx => {
    const isTransfer = tx.category === 'Transferencia';
    const isIncome = tx.type === 'income';
    const sign = isTransfer ? '⇄ ' : (isIncome ? '+' : '-');
    const color = isTransfer ? 'text-secondary font-semibold' : (isIncome ? 'text-primary font-semibold' : 'text-error font-semibold');

    const tr = document.createElement('tr');
    tr.className = "hover:bg-surface-container-high/40 transition-colors";
    tr.innerHTML = `
      <td class="py-1 px-2.5 text-xs font-medium text-on-surface min-w-0">
        <span class="truncate block max-w-[170px]" title="${escapeHtml(tx.description || tx.category)}">${escapeHtml(tx.description || tx.category)}</span>
      </td>
      <td class="py-1 px-2 whitespace-nowrap">
        <span class="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-surface-container border border-outline-variant/60 text-on-surface inline-block truncate max-w-[100px]">
          ${escapeHtml(tx.category)}
        </span>
      </td>
      <td class="py-1 px-1 text-[10px] text-on-surface-variant font-mono whitespace-nowrap text-center" title="${tx.date}">${formatCompactDate(tx.date) || tx.date}</td>
      <td class="py-1 px-2 text-right font-mono text-xs font-semibold ${color} whitespace-nowrap">${sign}€${fmt(tx.amount)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function switchAccountExpensePeriod(period) {
  window.accExpPeriod = period;
  renderAccountDetailExpenses();
}

function switchAccountIncomePeriod(period) {
  window.accIncPeriod = period;
  renderAccountDetailIncomes();
}

function toggleAccountTimelineChart() {
  const chartWrapper = document.getElementById('acc-detail-chart-wrapper');
  const btnLabel = document.getElementById('btn-toggle-acc-chart-label');
  if (!chartWrapper) return;

  const isHidden = chartWrapper.classList.contains('hidden');
  if (isHidden) {
    chartWrapper.classList.remove('hidden');
    if (btnLabel) btnLabel.innerText = "Ocultar Gráfica";
    if (typeof window.loadAccountTimelineChart === 'function' && window.activeAccountId) {
      window.loadAccountTimelineChart(window.accountTimelineCurrentView, window.activeAccountId);
    }
  } else {
    chartWrapper.classList.add('hidden');
    if (btnLabel) btnLabel.innerText = "Gráfica";
  }
}

function closeAccountDetail() {
  window.activeAccountId = null;
  const hub = document.getElementById('accounts-level-hub');
  const detail = document.getElementById('accounts-level-detail');
  const aiPanel = document.getElementById('acc-detail-ai-panel');
  if (aiPanel) aiPanel.classList.add('hidden');
  if (hub && detail) {
    detail.classList.add('hidden');
    hub.classList.remove('hidden');
  }
};



// Bindeo global para compatibilidad
window.getAccountCategoryBadge = getAccountCategoryBadge;
window.renderAccounts = renderAccounts;
window.renderAccountGoals = renderAccountGoals;
window.renderCategoryExpenses = renderCategoryExpenses;
window.renderTransactions = renderTransactions;
window.populateAccountsDropdown = populateAccountsDropdown;
window.openAccountDetail = openAccountDetail;
window.closeAccountDetail = closeAccountDetail;
window.renderAccountDetailExpenses = renderAccountDetailExpenses;
window.renderAccountDetailIncomes = renderAccountDetailIncomes;
window.filterAccountTransactions = filterAccountTransactions;
window.switchAccountExpensePeriod = switchAccountExpensePeriod;
window.switchAccountIncomePeriod = switchAccountIncomePeriod;
window.toggleAccountTimelineChart = toggleAccountTimelineChart;

export {
  getAccountCategoryBadge,
  renderAccounts,
  renderAccountGoals,
  renderCategoryExpenses,
  renderTransactions,
  populateAccountsDropdown,
  openAccountDetail,
  closeAccountDetail,
  renderAccountDetailExpenses,
  renderAccountDetailIncomes,
  filterAccountTransactions,
  switchAccountExpensePeriod,
  switchAccountIncomePeriod,
  toggleAccountTimelineChart
};
