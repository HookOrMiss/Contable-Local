// Aura Vault • Sovereign Finance Desktop Client
// 100% Local AI & Private Financial Management

let currentScreen = 'dashboard';
let currentPersona = 'auto'; // 'auto' | 'contable' | 'inversiones' | 'fiscal' | 'general'
let currentProject = 'General';
let activeSessionId = 'welcome_session';
let currentTradingViewSymbol = 'XETR:VWCE';
let currentMarketSymbol = 'AMEX:SPY';
let txCurrentFilter = 'all';
let timelineCurrentView = 'daily';
let accountTimelineCurrentView = 'daily';
let activeAccountId = null;
let activeAccount = null;

let timelineChartInstance = null;
let accountChartInstance = null;
let categoryDonutChartInstance = null;

let pendingAttachment = null;
let currentAttachedDocument = null;
let lastUserMessageText = '';

let allTransactions = [];
let allInvestments = [];
let allAccounts = [];
let allGoals = [];
let allSettings = {};
let allProjects = [];
let allSessions = [];
let collapsedProjects = {};
let draggedSessionId = null;
let accountAiAnalysisCache = {};

// Formateador de moneda robusto y global
const fmt = (num) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(num) || 0);
const formatCurrency = (num) => `€${fmt(num)}`;
window.fmt = fmt;
window.formatCurrency = formatCurrency;

document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initShortcuts();
  initModals();
  initEditAccountModal();
  initTransferModal();
  initGoalModal();
  initChatEditModal();
  initProjectModal();
  initProfileModal();
  initBankImportModal();
  initDcaForm();
  initSettingsTab();
  initQuickAI();
  initChat();
  initGlobalSearch();
  initFileAttachment();
  loadAllData();
});

// --- 1. Navegación por Pestañas ---
function initTabs() {
  const buttons = document.querySelectorAll('.nav-tab-btn');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      switchTab(tab);
    });
  });
}

function switchTab(tabName) {
  currentScreen = tabName;

  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    const isTarget = btn.getAttribute('data-tab') === tabName;
    if (isTarget) {
      btn.className = "nav-tab-btn flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-surface-container-high text-primary font-medium transition-all text-sm w-full text-left cursor-pointer";
    } else {
      btn.className = "nav-tab-btn flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all text-sm w-full text-left cursor-pointer";
    }
  });

  const tabs = ['dashboard', 'inversiones', 'cuentas', 'recurrentes', 'noticias', 'chat', 'perfil', 'ajustes'];
  tabs.forEach(t => {
    const el = document.getElementById(`tab-${t}`);
    if (el) {
      if (t === tabName) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    }
  });

  if (tabName === 'cuentas') {
    setTimeout(() => {
      if (categoryDonutChartInstance) {
        categoryDonutChartInstance.resize();
        categoryDonutChartInstance.update();
      } else if (cachedCategoryExpenses) {
        renderCategoryExpenses(cachedCategoryExpenses);
      }
    }, 50);
  }

  if (tabName === 'recurrentes') {
    loadRecurrentView();
  }

  if (tabName === 'ajustes') {
    if (window.loadSystemBackupsList) window.loadSystemBackupsList();
  }

  if (tabName === 'perfil') {
    loadProfileData();
  }

  if (tabName === 'chat') {
    const unreadDot = document.getElementById('chat-tab-unread-dot');
    if (unreadDot) unreadDot.classList.add('hidden');
  }

  if (tabName === 'inversiones') {
    setTimeout(() => {
      const invDetail = document.getElementById('inv-level-detail');
      if (invDetail && !invDetail.classList.contains('hidden')) {
        initTradingViewWidget(currentTradingViewSymbol, 'tradingview_detail_container');
        renderTradingViewTechAnalysis(currentTradingViewSymbol, 'tradingview_detail_gauge');
        renderTradingViewSymbolProfile(currentTradingViewSymbol, 'tradingview_detail_profile');
      } else {
        initTradingViewWidget(currentMarketSymbol, 'tradingview_market_container');
      }
    }, 100);
  }

  if (tabName === 'noticias') {
    loadWeeklyNews();
    setTimeout(() => {
      renderTradingViewTimeline('tv_news_timeline_container');
      renderTradingViewEventsCalendar('tv_economic_calendar_container');
    }, 100);
  }

  updateQuickAIScreen(tabName);
}

// --- 2. Carga y Enlace de Datos Dinámicos ---
async function loadAllData() {
  try {
    const [summaryRes, accountsRes, investmentsRes, txRes, statusRes, catRes, settingsRes, goalsRes, projectsRes] = await Promise.all([
      fetch('/api/summary'),
      fetch('/api/accounts'),
      fetch('/api/investments'),
      fetch('/api/transactions?limit=100'),
      fetch('/api/status'),
      fetch('/api/expenses/by-category'),
      fetch('/api/settings'),
      fetch('/api/goals'),
      fetch('/api/chat/projects')
    ]);

    const summary = await summaryRes.json();
    allAccounts = await accountsRes.json();
    allInvestments = await investmentsRes.json();
    allTransactions = await txRes.json();
    const status = await statusRes.json();
    const catExpenses = await catRes.json();
    cachedCategoryExpenses = catExpenses;
    allSettings = await settingsRes.json();
    allGoals = await goalsRes.json();
    allProjects = await projectsRes.json();

    updateHardwareStatus(status);
    applyVaultSettings(allSettings);
    renderDashboard(summary, allAccounts, allInvestments, allTransactions);
    renderDashboardAccounts(allAccounts);
    renderGoals(allGoals);
    renderInvestments(summary, allInvestments);
    renderAccounts(allAccounts);
    renderCategoryExpenses(catExpenses);
    renderTransactions(allTransactions);
    populateAccountsDropdown(allAccounts);
    loadTimelineChart(timelineCurrentView);
    populateProjectsDropdown();
    loadChatSessions();
    loadProfileData();
    loadMonthlyReport();
    checkMonthlyClosingNotification();
    if (typeof renderDynamicChatPromptChips === 'function') {
      renderDynamicChatPromptChips();
    }
  } catch (err) {
    console.error("Error cargando datos de la bóveda:", err);
  }
}

function updateHardwareStatus(status) {
  const dot = document.getElementById('ollama-status-dot');
  const modelName = document.getElementById('ollama-model-name');
  const badge = document.getElementById('ollama-privacy-badge');
  const rightModel = document.getElementById('chat-right-model');

  const activeModel = status.active_model || 'aura-finance:8b';

  if (status.online) {
    if (dot) dot.className = "h-2 w-2 rounded-full bg-primary animate-pulse";
    if (modelName) modelName.innerText = activeModel;
    if (badge) badge.innerText = "Privado";
    if (rightModel) rightModel.innerText = activeModel;

    const modelSelect = document.getElementById('setting-model-select');
    if (modelSelect && status.models && status.models.length) {
      modelSelect.innerHTML = '';
      status.models.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.innerText = m === activeModel ? `${m} (Activo)` : m;
        if (m === activeModel) opt.selected = true;
        modelSelect.appendChild(opt);
      });
    }
  } else {
    if (dot) dot.className = "h-2 w-2 rounded-full bg-error";
    if (modelName) modelName.innerText = "Ollama: Desconectado";
    if (badge) {
      badge.className = "text-[10px] font-mono text-error bg-error/15 px-2 py-0.5 rounded-full border border-error/30";
      badge.innerText = "Reconectar";
    }
  }
}

function applyVaultSettings(settings) {
  const userName = settings.user_name || 'Alejandro';
  const currency = settings.currency || 'EUR';
  const emergencyMonths = settings.emergency_months || '6';

  const elName = document.getElementById('sidebar-user-name');
  const elAvatar = document.getElementById('sidebar-user-avatar');
  if (elName) elName.innerText = userName;
  if (elAvatar) elAvatar.innerText = userName.charAt(0).toUpperCase();

  const inpName = document.getElementById('setting-user-name');
  const selCurr = document.getElementById('setting-currency');
  const selMonths = document.getElementById('setting-emergency-months');
  if (inpName) inpName.value = userName;
  if (selCurr) selCurr.value = currency;
  if (selMonths) selMonths.value = emergencyMonths;
}

// Render Dashboard
function renderDashboard(summary, accounts, investments, transactions) {
  document.getElementById('dash-net-worth').innerText = `€${fmt(summary.net_worth)}`;
  document.getElementById('dash-net-worth-pct').innerText = `+${summary.profit_pct}%`;
  document.getElementById('dash-liquidity').innerText = `€${fmt(summary.liquidity)}`;
  document.getElementById('dash-accounts-count').innerText = `${accounts.length} cuentas activas`;
  document.getElementById('dash-invested').innerText = `€${fmt(summary.invested_value)}`;
  const invRatio = summary.net_worth > 0 ? ((summary.invested_value / summary.net_worth) * 100).toFixed(1) : 0;
  document.getElementById('dash-invested-pct').innerText = `${invRatio}% del patrimonio`;

  document.getElementById('dash-kpi-income').innerText = `€${fmt(summary.monthly_income)}`;
  document.getElementById('dash-kpi-expense').innerText = `€${fmt(summary.monthly_expense)}`;
  document.getElementById('dash-kpi-savings').innerText = `€${fmt(summary.monthly_savings)}`;
  document.getElementById('dash-kpi-savings-rate').innerText = `${summary.savings_rate}%`;
  document.getElementById('dash-kpi-profit').innerText = `+€${fmt(summary.unrealized_profit)}`;
  document.getElementById('dash-kpi-profit-pct').innerText = `+${summary.profit_pct}%`;

  // Últimos Movimientos al lado de la gráfica (Exactamente 4 para encajar sin scroll)
  const recentContainer = document.getElementById('dash-recent-txs');
  if (recentContainer) {
    recentContainer.innerHTML = '';
    const recents = transactions.slice(0, 4);
    if (recents.length === 0) {
      recentContainer.innerHTML = `<div class="py-4 text-center text-xs text-on-surface-variant">Sin movimientos registrados.</div>`;
    } else {
      recents.forEach(tx => {
        const isTransfer = tx.category === 'Transferencia';
        const isIncome = tx.type === 'income';
        const sign = isTransfer ? '⇄ ' : (isIncome ? '+' : '-');
        const color = isTransfer ? 'text-secondary font-semibold' : (isIncome ? 'text-primary font-semibold' : 'text-error font-semibold');
        const icon = isTransfer ? 'sync_alt' : (isIncome ? 'south_west' : 'payments');
        const iconBg = isTransfer ? 'bg-secondary/15 text-secondary' : (isIncome ? 'bg-primary/15 text-primary' : 'bg-error/15 text-error');

        const row = document.createElement('div');
        row.className = "flex items-center justify-between py-2";
        row.innerHTML = `
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-7 h-7 rounded-lg ${iconBg} flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[15px]">${icon}</span>
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-medium text-on-surface truncate max-w-[150px] sm:max-w-[180px]">${escapeHtml(tx.description || tx.category)}</span>
              <span class="text-[10px] font-mono text-on-surface-variant">${tx.date}</span>
            </div>
          </div>
          <span class="text-xs font-mono font-semibold ${color} shrink-0">${sign}€${fmt(tx.amount)}</span>
        `;
        recentContainer.appendChild(row);
      });
    }
  }
}

// Carrusel / Preview de Cuentas en el Dashboard (Parte Inferior)
function renderDashboardAccounts(accounts) {
  const container = document.getElementById('dash-accounts-preview');
  if (!container) return;
  container.innerHTML = '';

  if (accounts.length === 0) {
    container.innerHTML = `<span class="text-xs text-on-surface-variant col-span-2 py-4 text-center">Sin cuentas activas.</span>`;
    return;
  }

  const categoryLabels = {
    'checking': 'Operativa',
    'savings': 'Colchón / Ahorro',
    'goal': 'Metas / Proyectos',
    'broker': 'Broker / Inversión',
    'crypto': 'Criptoactivos',
    'debt': 'Deuda / Crédito'
  };

  accounts.forEach(acc => {
    const card = document.createElement('div');
    card.className = "p-3.5 rounded-xl bg-surface-container border border-outline-variant/40 flex items-center justify-between hover:border-primary/40 transition-all cursor-pointer group";
    card.onclick = () => {
      switchTab('cuentas');
      openAccountDetail(acc.id);
    };
    const accColor = acc.color || '#4edea3';
    const accIcon = acc.icon || 'account_balance';
    const catLabel = categoryLabels[acc.type] || (acc.type ? acc.type.toUpperCase() : 'CUENTA');
    card.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform" style="background-color: ${accColor}22; color: ${accColor};">
          <span class="material-symbols-outlined text-[18px]">${escapeHtml(accIcon)}</span>
        </div>
        <div class="flex flex-col min-w-0">
          <span class="text-xs font-semibold text-on-surface truncate">${escapeHtml(acc.name)}</span>
          <span class="text-[10px] font-mono text-on-surface-variant truncate">${catLabel}</span>
        </div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span class="text-sm font-bold font-sans text-on-surface">€${fmt(acc.balance)}</span>
        <span class="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:text-primary transition-colors">chevron_right</span>
      </div>
    `;
    container.appendChild(card);
  });
}

// --- 3. Gráfica de Líneas de Tendencia (Dashboard) ---
window.switchTimelineView = function(view) {
  timelineCurrentView = view;
  const pills = document.querySelectorAll('#chart-timeline-pills button');
  pills.forEach(p => {
    if (p.getAttribute('data-view') === view) {
      p.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary transition-colors";
    } else {
      p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface transition-colors";
    }
  });
  loadTimelineChart(view);
};

async function loadTimelineChart(view) {
  try {
    const res = await fetch(`/api/timeline?view=${view}`);
    const data = await res.json();
    renderTimelineChart(data);
  } catch (err) {
    console.error("Error cargando timeline:", err);
  }
}

function renderTimelineChart(data) {
  const canvas = document.getElementById('dashboardTimelineChart');
  if (!canvas || !window.Chart) return;
  const ctx = canvas.getContext('2d');

  if (timelineChartInstance) {
    timelineChartInstance.destroy();
  }

  const gradientNW = ctx.createLinearGradient(0, 0, 0, 220);
  gradientNW.addColorStop(0, 'rgba(56, 189, 248, 0.25)'); // Sky blue
  gradientNW.addColorStop(1, 'rgba(56, 189, 248, 0.0)');

  timelineChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: [
        {
          label: 'Patrimonio',
          data: data.net_worth,
          borderColor: '#38bdf8', // Azul tendencia
          backgroundColor: gradientNW,
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
          pointBackgroundColor: '#38bdf8',
          pointBorderColor: '#0f131c',
          pointBorderWidth: 1.5,
          pointRadius: 3,
          pointHoverRadius: 6,
          yAxisID: 'yNetWorth'
        },
        {
          label: 'Ingresos',
          data: data.income,
          borderColor: '#4edea3', // Verde
          backgroundColor: 'transparent',
          borderWidth: 2,
          tension: 0.3,
          pointBackgroundColor: '#4edea3',
          pointBorderColor: '#0f131c',
          pointRadius: 2.5,
          yAxisID: 'yCashFlow'
        },
        {
          label: 'Gastos',
          data: data.expense,
          borderColor: '#f87171', // Rojo
          backgroundColor: 'transparent',
          borderWidth: 2,
          tension: 0.3,
          pointBackgroundColor: '#f87171',
          pointBorderColor: '#0f131c',
          pointRadius: 2.5,
          yAxisID: 'yCashFlow'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 8,
            boxHeight: 8,
            usePointStyle: true,
            pointStyle: 'circle',
            color: '#8e9099',
            font: { family: 'JetBrains Mono', size: 10 }
          }
        },
        tooltip: {
          backgroundColor: 'rgba(15, 19, 28, 0.95)',
          borderColor: 'rgba(255, 255, 255, 0.1)',
          borderWidth: 1,
          padding: 10,
          titleFont: { family: 'Plus Jakarta Sans', size: 11, weight: 'bold' },
          bodyFont: { family: 'JetBrains Mono', size: 10 },
          callbacks: {
            label: function(context) {
              return ` ${context.dataset.label}: €${fmt(context.parsed.y)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.03)' },
          ticks: { color: '#8e9099', font: { family: 'JetBrains Mono', size: 9 } }
        },
        yNetWorth: {
          position: 'right',
          grid: { color: 'rgba(255, 255, 255, 0.03)' },
          ticks: {
            color: '#38bdf8',
            font: { family: 'JetBrains Mono', size: 9 },
            callback: (val) => '€' + (val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val)
          }
        },
        yCashFlow: {
          position: 'left',
          grid: { display: false },
          ticks: {
            color: '#8e9099',
            font: { family: 'JetBrains Mono', size: 9 },
            callback: (val) => '€' + (val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val)
          }
        }
      }
    }
  });
}

// --- 4. Metas y Objetivos Dinámicos con Auditoría IA ---
let lastGoalCalibration = null;

function getEstimatedMonthlySavingsCapacity() {
  if (allTransactions && allTransactions.length > 0) {
    let inc = 0, exp = 0;
    allTransactions.forEach(t => {
      const amt = parseFloat(t.amount) || 0;
      if (t.type === 'income') inc += amt;
      else if (t.type === 'expense') exp += amt;
    });
    const est = (inc - exp) / Math.max(1, Math.min(3, allTransactions.length / 10));
    if (est > 0) return Math.round(est);
  }
  return 400; // Estimación prudente por defecto
}

function renderGoals(goals) {
  const container = document.getElementById('dash-goals-container');
  if (!container) return;
  container.innerHTML = '';

  if (!goals || goals.length === 0) {
    container.innerHTML = `
      <div class="col-span-2 p-5 text-center rounded-2xl bg-surface-container border border-outline-variant/40 text-xs text-on-surface-variant flex flex-col items-center gap-1.5">
        <span class="material-symbols-outlined text-[24px] text-tertiary">track_changes</span>
        <span>No tienes metas de ahorro activas. Pulsa "Nuevo Objetivo" para comenzar.</span>
      </div>
    `;
    return;
  }

  goals.forEach(g => {
    const targetAmt = g.target_amount || 1;
    const currentAmt = g.current_amount || 0;
    const pct = Math.min(100, Math.round((currentAmt / targetAmt) * 100));
    const isCompleted = pct >= 100;
    const catColor = g.color || '#4edea3';

    let timeTag = '';
    if (g.target_date) {
      const diffDays = Math.ceil((new Date(g.target_date) - new Date()) / (1000 * 60 * 60 * 24));
      if (diffDays > 0) {
        timeTag = `<span class="text-[9px] font-mono text-on-surface-variant flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">schedule</span>${diffDays}d</span>`;
      } else {
        timeTag = `<span class="text-[9px] font-mono text-error font-medium flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">event_busy</span>Plazo cumplido</span>`;
      }
    }

    let statusPill = '';
    if (isCompleted) {
      statusPill = `<span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">🏆 100%</span>`;
    } else if (pct >= 75) {
      statusPill = `<span class="text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">🔥 ${pct}%</span>`;
    } else if (pct >= 50) {
      statusPill = `<span class="text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">⚡ ${pct}%</span>`;
    } else {
      statusPill = `<span class="text-[9px] font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant border border-outline-variant/40">🌱 ${pct}%</span>`;
    }

    const card = document.createElement('div');
    card.className = "relative overflow-hidden bg-surface-container-low p-4 rounded-2xl border border-outline-variant/50 flex flex-col justify-between gap-3 group hover:border-primary/40 transition-all shadow-sm";
    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div onclick="viewGoalTimelineDetail(${g.id})" class="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm cursor-pointer hover:scale-105 transition-transform" style="background-color: ${catColor}1a; color: ${catColor}; border: 1px solid ${catColor}33;" title="Ver evolución temporal y ritmo necesario">
            <span class="material-symbols-outlined text-[18px]">${escapeHtml(g.icon || 'flag')}</span>
          </div>
          <div class="flex flex-col min-w-0">
            <h4 onclick="viewGoalTimelineDetail(${g.id})" class="text-xs font-bold text-on-surface truncate group-hover:text-primary transition-colors cursor-pointer flex items-center gap-1" title="Ver evolución temporal y ritmo necesario">
              <span>${escapeHtml(g.title)}</span>
              <span class="material-symbols-outlined text-[13px] opacity-0 group-hover:opacity-100 transition-opacity text-primary">show_chart</span>
            </h4>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[9px] font-mono text-on-surface-variant uppercase">${escapeHtml(g.category || 'Ahorro')}</span>
              ${timeTag ? `<span>•</span>${timeTag}` : ''}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${statusPill}
          <button onclick="auditGoalWithAI(${g.id})" class="p-1 text-on-surface-variant hover:text-secondary hover:bg-secondary/15 transition-all rounded-lg cursor-pointer" title="Auditar ritmo y calibración con IA">
            <span class="material-symbols-outlined text-[16px]">psychology</span>
          </button>
          <button onclick="openEditGoalModal(${g.id})" class="p-1 text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all rounded-lg cursor-pointer" title="Editar objetivo">
            <span class="material-symbols-outlined text-[16px]">tune</span>
          </button>
          <button onclick="deleteGoalAction(${g.id})" class="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-error hover:bg-error/15 transition-all rounded-lg cursor-pointer" title="Eliminar objetivo">
            <span class="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <div class="flex justify-between items-baseline text-xs font-mono">
          <div class="flex items-baseline gap-1">
            <span class="text-sm font-bold text-on-surface">€${fmt(g.current_amount)}</span>
            <span class="text-[10px] text-on-surface-variant">/ €${fmt(g.target_amount)}</span>
          </div>
          <span class="text-[11px] font-mono font-semibold" style="color: ${catColor};">${pct}%</span>
        </div>
        <div class="w-full bg-surface-container h-2 rounded-full overflow-hidden p-0.5 border border-outline-variant/30">
          <div class="h-full rounded-full transition-all duration-500" style="width: ${pct}%; background: linear-gradient(90deg, ${catColor}bb, ${catColor}); box-shadow: 0 0 8px ${catColor}66;"></div>
        </div>
      </div>

      <div class="flex items-center justify-between pt-2 border-t border-outline-variant/30 text-[11px]">
        <span class="text-on-surface-variant/80 font-mono text-[10px]">Faltan €${fmt(Math.max(0, g.target_amount - g.current_amount))}</span>
        <button onclick="contributeGoalPrompt(${g.id})" class="px-2.5 py-1 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer">
          <span class="material-symbols-outlined text-[14px]">add_circle</span>
          <span>Aportar</span>
        </button>
      </div>
    `;
    container.appendChild(card);
  });
}

window.viewGoalTimelineDetail = function(goalId) {
  const g = (allGoals || []).find(x => x.id === goalId);
  if (!g) return;

  // Buscar si existe una cuenta asociada a esta meta
  const matchingAcc = (allAccounts || []).find(a => 
    (a.name && a.name.toLowerCase() === g.title.toLowerCase()) ||
    (a.type === 'savings' && a.name && (a.name.toLowerCase().includes(g.title.toLowerCase()) || g.title.toLowerCase().includes(a.name.toLowerCase())))
  );

  if (matchingAcc) {
    switchTab('cuentas');
    openAccountDetail(matchingAcc.id);
  } else {
    auditGoalWithAI(goalId);
  }
};

function initGoalModal() {
  const modal = document.getElementById('modal-goal');
  const btnOpen = document.getElementById('btn-open-goal-modal');
  const btnClose = document.getElementById('btn-close-goal-modal');
  const form = document.getElementById('form-goal');

  if (btnOpen) btnOpen.addEventListener('click', () => openCreateGoalModal());
  if (btnClose) btnClose.addEventListener('click', () => closeGoalModal());

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('goal-edit-id')?.value;
      const title = document.getElementById('goal-name').value.trim();
      const targetAmount = parseFloat(document.getElementById('goal-target').value);
      const currentAmount = parseFloat(document.getElementById('goal-current').value) || 0;
      const targetDate = document.getElementById('goal-date').value || null;
      const category = document.getElementById('goal-category').value;

      const iconMap = {
        'Viajes': 'flight',
        'Inversión': 'trending_up',
        'Seguridad': 'shield',
        'Vehículo': 'directions_car',
        'Vivienda': 'home',
        'Proyectos': 'rocket_launch'
      };
      const icon = iconMap[category] || 'flag';

      const submitBtn = document.getElementById('btn-submit-goal');
      const origText = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="material-symbols-outlined text-[18px] animate-spin">sync</span><span>Guardando...</span>';
      }

      try {
        const url = editId ? `/api/goals/${editId}` : '/api/goals';
        const method = editId ? 'PATCH' : 'POST';

        const res = await fetch(url, {
          method: method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title,
            target_amount: targetAmount,
            current_amount: currentAmount,
            target_date: targetDate,
            category: category,
            icon: icon
          })
        });

        if (res.ok) {
          closeGoalModal();
          form.reset();
          await loadAllData();
        } else {
          const errData = await res.json();
          alert("Error guardando objetivo: " + (errData?.error || "Error desconocido"));
        }
      } catch (err) {
        alert("Error guardando objetivo: " + err.message);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origText;
        }
      }
    });
  }
}

window.openCreateGoalModal = function() {
  const modal = document.getElementById('modal-goal');
  const form = document.getElementById('form-goal');
  const editId = document.getElementById('goal-edit-id');
  const titleEl = document.getElementById('goal-modal-title');
  const submitText = document.getElementById('btn-submit-goal-text');
  const calibBtn = document.getElementById('btn-apply-goal-calibration');

  if (form) form.reset();
  if (editId) editId.value = '';
  if (titleEl) titleEl.innerText = "Nuevo Objetivo de Ahorro";
  if (submitText) submitText.innerText = "Crear Objetivo";
  if (calibBtn) calibBtn.classList.add('hidden');

  // Fecha estimada por defecto: hoy + 12 meses
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  const dateInput = document.getElementById('goal-date');
  if (dateInput) dateInput.value = d.toISOString().split('T')[0];

  updateGoalRealtimeCalc();
  if (modal) modal.classList.remove('hidden');
};

window.openEditGoalModal = function(goalId) {
  const modal = document.getElementById('modal-goal');
  const g = allGoals.find(x => x.id === goalId);
  if (!g || !modal) return;

  const editId = document.getElementById('goal-edit-id');
  const nameInput = document.getElementById('goal-name');
  const targetInput = document.getElementById('goal-target');
  const currentInput = document.getElementById('goal-current');
  const catSelect = document.getElementById('goal-category');
  const dateInput = document.getElementById('goal-date');
  const titleEl = document.getElementById('goal-modal-title');
  const submitText = document.getElementById('btn-submit-goal-text');
  const calibBtn = document.getElementById('btn-apply-goal-calibration');

  if (editId) editId.value = g.id;
  if (nameInput) nameInput.value = g.title || '';
  if (targetInput) targetInput.value = g.target_amount || '';
  if (currentInput) currentInput.value = g.current_amount || 0;
  if (catSelect) catSelect.value = g.category || 'Ahorro';
  if (dateInput) dateInput.value = g.target_date || '';
  if (titleEl) titleEl.innerText = `Editar Objetivo: ${g.title}`;
  if (submitText) submitText.innerText = "Guardar Cambios";
  if (calibBtn) calibBtn.classList.add('hidden');

  updateGoalRealtimeCalc();
  modal.classList.remove('hidden');
};

window.closeGoalModal = function() {
  const modal = document.getElementById('modal-goal');
  if (modal) modal.classList.add('hidden');
  const calibBtn = document.getElementById('btn-apply-goal-calibration');
  if (calibBtn) calibBtn.classList.add('hidden');
  lastGoalCalibration = null;
};

window.setGoalMonthsShortcut = function(months) {
  const dateInput = document.getElementById('goal-date');
  if (!dateInput) return;
  const target = new Date();
  target.setDate(target.getDate() + (months * 30));
  dateInput.value = target.toISOString().split('T')[0];
  updateGoalRealtimeCalc();
};

window.updateGoalRealtimeCalc = function() {
  const targetInput = document.getElementById('goal-target');
  const currentInput = document.getElementById('goal-current');
  const dateInput = document.getElementById('goal-date');
  const monthlyEl = document.getElementById('goal-calc-monthly');
  const capacityEl = document.getElementById('goal-calc-capacity');
  const pillEl = document.getElementById('goal-verdict-pill');
  const explEl = document.getElementById('goal-calc-explanation');
  const quickMonthsTag = document.getElementById('goal-quick-months-tag');

  if (!targetInput || !currentInput || !monthlyEl || !capacityEl || !pillEl || !explEl) return;

  const target = parseFloat(targetInput.value) || 0;
  const current = parseFloat(currentInput.value) || 0;
  const remaining = Math.max(0, target - current);
  const dateStr = dateInput ? dateInput.value : '';

  let monthsLeft = 12.0;
  if (dateStr) {
    const targetDate = new Date(dateStr);
    const diffTime = targetDate - new Date();
    monthsLeft = Math.max(0.5, (diffTime / (1000 * 60 * 60 * 24 * 30.44)));
  }

  if (quickMonthsTag) {
    quickMonthsTag.innerText = `En ~${monthsLeft.toFixed(1)} meses`;
  }

  const monthlyNeeded = Math.round(remaining / monthsLeft);
  const netSavings = getEstimatedMonthlySavingsCapacity();

  monthlyEl.innerText = `${formatCurrency(monthlyNeeded)} / mes`;
  capacityEl.innerText = `~${formatCurrency(netSavings)} / mes`;

  if (target <= 0) {
    pillEl.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-bold";
    pillEl.innerText = "Introduce meta";
    explEl.innerText = "Introduce el importe meta y la fecha límite para contrastar la viabilidad con tus cuentas.";
    return;
  }

  if (monthlyNeeded > netSavings * 1.3) {
    pillEl.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-error/15 text-error border border-error/30 font-bold";
    pillEl.innerText = "🔴 Inviable / Sobreesfuerzo";
    explEl.innerHTML = `<span class="text-error font-semibold">Exige ${formatCurrency(monthlyNeeded)}/mes</span>, superando tu margen de ahorro neto (~${formatCurrency(netSavings)}/mes). Pulsa "Test con IA" para calibrar plazo o importe.`;
  } else if (monthlyNeeded > netSavings * 0.70) {
    pillEl.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 border border-amber-400/30 font-bold";
    pillEl.innerText = "🟡 Exigente / Requiere Recortes";
    explEl.innerHTML = `Absorbe más del 70% de tu ahorro mensual libre. Dejará tu margen de imprevistos muy ajustado.`;
  } else {
    pillEl.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30 font-bold";
    pillEl.innerText = "🟢 100% Realista & Viable";
    explEl.innerHTML = `Meta perfectamente sostenible frente a tus ingresos y gastos. Preserva tu colchón de seguridad.`;
  }
};

window.runGoalFeasibilityTest = async function() {
  const title = document.getElementById('goal-name')?.value.trim() || 'Objetivo de Ahorro';
  const target = parseFloat(document.getElementById('goal-target')?.value) || 0;
  const current = parseFloat(document.getElementById('goal-current')?.value) || 0;
  const dateStr = document.getElementById('goal-date')?.value || '';
  const category = document.getElementById('goal-category')?.value || 'Ahorro';

  if (!title || target <= 0) {
    alert("Introduce un nombre de meta e importe objetivo superior a 0 € antes de realizar el test.");
    return;
  }

  const remaining = Math.max(0, target - current);
  let monthsLeft = 12.0;
  if (dateStr) {
    const targetDate = new Date(dateStr);
    const diffTime = targetDate - new Date();
    monthsLeft = Math.max(0.5, (diffTime / (1000 * 60 * 60 * 24 * 30.44)));
  }
  const monthlyNeeded = Math.round(remaining / monthsLeft);

  const chatPrompt = `Realiza un test de estrés y viabilidad financiera para mi meta de ahorro "${title}" (${category}):
- Meta: €${fmt(target)}
- Ahorrado actual: €${fmt(current)}
- Plazo límite: ${dateStr || 'No fijada'} (~${monthsLeft.toFixed(1)} meses)
- Cuota mensual necesaria: €${fmt(monthlyNeeded)} / mes.
Analiza si es un objetivo realista frente a mis cuentas, ingresos y gastos reales, o si es disparatado. Dame tu veredicto y propuestas de calibración.`;

  await openFloatingAudit({
    type: 'goal',
    targetId: 'feasibility_test',
    title: `Test de Viabilidad IA: ${title}`,
    subtitle: `Meta: €${fmt(target)} • Esfuerzo: €${fmt(monthlyNeeded)}/mes (~${monthsLeft.toFixed(1)}m)`,
    icon: 'psychology',
    badge: 'Aura Finance 8B • Test de Estrés',
    chatPrompt: chatPrompt,
    forceRefresh: true,
    loaderFn: async () => {
      const res = await fetch('/api/goals/ai-feasibility-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title,
          target_amount: target,
          current_amount: current,
          target_date: dateStr,
          category: category
        })
      });
      const data = await res.json();
      if (data.success && data.analysis) {
        if (data.recommended_date || data.recommended_target) {
          activeFloatingAudit.calibrations = {
            recommended_months: data.recommended_months,
            recommended_date: data.recommended_date,
            recommended_monthly: data.recommended_monthly,
            recommended_target: data.recommended_target,
            onApplyExtend: async (newDate, newMonths, newMonthly) => {
              const dateInput = document.getElementById('goal-date');
              if (dateInput) {
                dateInput.value = newDate;
                if (typeof updateGoalRealtimeCalc === 'function') updateGoalRealtimeCalc();
              }
            },
            onApplyReduce: async (newTarget) => {
              const targetInput = document.getElementById('goal-target');
              if (targetInput) {
                targetInput.value = newTarget;
                if (typeof updateGoalRealtimeCalc === 'function') updateGoalRealtimeCalc();
              }
            }
          };
        }
        return data.analysis;
      }
      throw new Error(data.error || 'No se pudo generar el test de viabilidad.');
    }
  });
};

window.applyGoalAiCalibration = function() {
  if (!lastGoalCalibration) return;
  const dateInput = document.getElementById('goal-date');
  if (dateInput) {
    dateInput.value = lastGoalCalibration.date;
    updateGoalRealtimeCalc();
  }
  const applyBtn = document.getElementById('btn-apply-goal-calibration');
  if (applyBtn) applyBtn.classList.add('hidden');
  alert(`✅ Calibración aplicada: Plazo ajustado a ${lastGoalCalibration.months} meses para un ritmo sostenible de ~€${fmt(lastGoalCalibration.monthly)}/mes.`);
};

window.auditGoalWithAI = async function(goalId) {
  const g = allGoals.find(x => x.id === goalId);
  if (!g) return;

  const chatPrompt = `Realiza una auditoría forense en curso de mi objetivo de ahorro "${g.title}" (Categoría: ${g.category || 'Ahorro'}):
- Meta Objetivo: €${fmt(g.target_amount)}
- Ahorrado Acumulado: €${fmt(g.current_amount)} (${Math.round((g.current_amount / g.target_amount) * 100)}%)
- Fecha Límite: ${g.target_date || 'Sin fecha'}.
Evalúa el ritmo de cumplimiento frente al tiempo transcurrido, si voy adelantado o retrasado y qué medidas tomar en mis cuentas para alcanzarlo a tiempo.`;

  await openFloatingAudit({
    type: 'goal',
    targetId: `goal_${g.id}`,
    title: `Auditoría: ${g.title}`,
    subtitle: `Meta: €${fmt(g.target_amount)} • Ahorrado: €${fmt(g.current_amount)} (${Math.round((g.current_amount / g.target_amount) * 100)}%)`,
    icon: 'track_changes',
    badge: 'Aura Finance 8B • Ritmo de Meta',
    chatPrompt: chatPrompt,
    forceRefresh: true,
    loaderFn: async () => {
      const res = await fetch(`/api/goals/${g.id}/ai-audit`, { method: 'POST' });
      const data = await res.json();
      if (data.success && data.analysis) {
        if (data.recommended_date || data.recommended_target) {
          activeFloatingAudit.calibrations = {
            recommended_months: data.recommended_months,
            recommended_date: data.recommended_date,
            recommended_monthly: data.recommended_monthly,
            recommended_target: data.recommended_target,
            onApplyExtend: async (newDate) => {
              await fetch(`/api/goals/${g.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target_date: newDate })
              });
              g.target_date = newDate;
              await loadAllData();
            },
            onApplyReduce: async (newTarget) => {
              await fetch(`/api/goals/${g.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target_amount: newTarget })
              });
              g.target_amount = newTarget;
              await loadAllData();
            }
          };
        }
        return data.analysis;
      }
      throw new Error(data.error || 'No se pudo completar la auditoría de la meta.');
    }
  });
};

window.contributeGoalPrompt = async function(goalId) {
  const input = prompt("¿Qué importe deseas aportar a este objetivo (€)?");
  if (!input) return;
  const amount = parseFloat(input);
  if (isNaN(amount) || amount <= 0) {
    alert("Introduce un importe válido.");
    return;
  }

  try {
    const res = await fetch(`/api/goals/${goalId}/contribute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount })
    });
    if (res.ok) {
      await loadAllData();
    }
  } catch (err) {
    alert("Error aportando: " + err.message);
  }
};

window.deleteGoalAction = async function(goalId) {
  if (!confirm("¿Deseas eliminar este objetivo de ahorro?")) return;
  try {
    await fetch(`/api/goals/${goalId}`, { method: 'DELETE' });
    await loadAllData();
  } catch (err) {
    alert("Error eliminando objetivo: " + err.message);
  }
};

// --- 5. Inversiones (Nivel 1: Lista Compacta + Explorador Dinámico; Nivel 2: Ficha con IA Local) ---
let currentDetailAsset = null;
let currentDcaAsset = null;

function renderInvestments(summary, investments) {
  document.getElementById('inv-total-value').innerText = `€${fmt(summary.invested_value)}`;
  document.getElementById('inv-total-cost').innerText = `Coste: €${fmt(summary.invested_cost)}`;
  document.getElementById('inv-total-profit').innerText = `+€${fmt(summary.unrealized_profit)}`;
  document.getElementById('inv-total-return').innerText = `+${summary.profit_pct}% retorno`;
  document.getElementById('inv-assets-count').innerText = `${investments.length}`;

  const badgeCount = document.getElementById('inv-badge-count');
  if (badgeCount) badgeCount.innerText = `${investments.length} posiciones`;

  const tbody = document.getElementById('inv-table-body');
  if (tbody) {
    tbody.innerHTML = '';
    if (investments.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-6 text-xs text-on-surface-variant">No hay activos registrados en tu cartera. Pulsa "Añadir Activo" para empezar.</td></tr>`;
    } else {
      investments.forEach(inv => {
        const isProfitable = inv.profit >= 0;
        const pnlColor = isProfitable ? 'text-primary' : 'text-error';
        const sign = isProfitable ? '+' : '';

        const tr = document.createElement('tr');
        tr.className = "hover:bg-surface-container-high/40 transition-colors cursor-pointer group";
        tr.onclick = (e) => {
          if (!e.target.closest('button')) {
            openInvestmentDetail(inv.symbol);
          }
        };
        tr.innerHTML = `
          <td class="py-2 px-3">
            <div class="flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full ${isProfitable ? 'bg-primary' : 'bg-error'}"></span>
              <div class="flex flex-col min-w-0">
                <span class="font-mono font-bold text-xs text-on-surface group-hover:text-primary transition-colors">${escapeHtml(inv.symbol)}</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[160px]">${escapeHtml(inv.name)}</span>
              </div>
            </div>
          </td>
          <td class="py-2 px-3">
            <span class="text-[9px] font-mono px-2 py-0.5 rounded-md border uppercase bg-surface-container border-outline-variant/50 text-on-surface-variant">${inv.asset_type}</span>
          </td>
          <td class="py-2 px-3 text-right font-mono text-xs text-on-surface">${inv.quantity}</td>
          <td class="py-2 px-3 text-right font-mono text-xs text-on-surface-variant">€${fmt(inv.avg_buy_price)}</td>
          <td class="py-2 px-3 text-right font-mono text-xs font-semibold text-on-surface">€${fmt(inv.current_price)}</td>
          <td class="py-2 px-3 text-right font-mono text-xs font-bold text-primary">€${fmt(inv.current_val)}</td>
          <td class="py-2 px-3 text-right font-mono text-xs font-bold ${pnlColor}">
            ${sign}${inv.return_pct.toFixed(1)}%
          </td>
          <td class="py-2 px-3 text-center">
            <div class="flex items-center justify-center gap-1.5">
              <button onclick="event.stopPropagation(); switchMarketExplorerSymbol('${inv.symbol}')" class="px-2 py-0.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors text-[10px] font-mono flex items-center gap-1 cursor-pointer" title="Ver en gráfico interactivo inferior">
                <span class="material-symbols-outlined text-[13px]">show_chart</span>
                <span>Gráfico</span>
              </button>
              <button onclick="openInvestmentDetail('${inv.symbol}')" class="px-2 py-0.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary transition-colors text-[10px] font-mono flex items-center gap-1 cursor-pointer font-semibold" title="Abrir análisis y recomendaciones IA">
                <span class="material-symbols-outlined text-[13px]">psychology</span>
                <span>IA & Detalle</span>
              </button>
              <button onclick="event.stopPropagation(); deleteInvestment(${inv.id})" class="p-1 text-on-surface-variant hover:text-error transition-colors rounded cursor-pointer" title="Eliminar posición">
                <span class="material-symbols-outlined text-[14px]">delete</span>
              </button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  }

  // Actualizar píldoras interactivas de TradingView dinámicamente
  const pillsContainer = document.getElementById('tv-market-pills');
  if (pillsContainer) {
    pillsContainer.innerHTML = '';
    // Benchmarks globales y ETFs líderes con símbolos 100% compatibles con widgets
    const benchmarks = [
      { sym: 'AMEX:SPY', label: 'S&P 500' },
      { sym: 'NASDAQ:QQQ', label: 'NASDAQ' },
      { sym: 'TVC:IBEX35', label: 'IBEX 35' },
      { sym: 'XETR:VWCE', label: 'VWCE' },
      { sym: 'NASDAQ:SMH', label: 'SMH (Semis)' },
      { sym: 'CBOE:EUV', label: 'EUV (Litografía)' },
      { sym: 'CBOE:DRAM', label: 'DRAM (Memoria)' }
    ];

    benchmarks.forEach(bm => {
      const btn = document.createElement('button');
      const isActive = currentMarketSymbol === bm.sym || resolveTradingViewSymbol(currentMarketSymbol) === resolveTradingViewSymbol(bm.sym);
      btn.setAttribute('data-symbol', bm.sym);
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${isActive ? 'bg-primary/20 text-primary border border-primary/30 font-bold' : 'bg-surface-container/60 text-on-surface-variant hover:text-on-surface'}`;
      btn.innerText = bm.label;
      btn.onclick = () => switchMarketExplorerSymbol(bm.sym);
      pillsContainer.appendChild(btn);
    });

    // Activos de la cartera del usuario (evitando duplicar los que ya están en benchmarks)
    const benchmarkSymbols = new Set(benchmarks.map(b => resolveTradingViewSymbol(b.sym).toUpperCase()));
    investments.forEach(inv => {
      const resolved = resolveTradingViewSymbol(inv.symbol).toUpperCase();
      if (benchmarkSymbols.has(resolved) || benchmarkSymbols.has(inv.symbol.toUpperCase())) {
        return; // Ya está disponible en la barra de exploración
      }
      const btn = document.createElement('button');
      const isActive = currentMarketSymbol === inv.symbol || currentMarketSymbol === resolved;
      btn.setAttribute('data-symbol', inv.symbol);
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer flex items-center gap-1 ${isActive ? 'bg-secondary/20 text-secondary border border-secondary/40 font-bold' : 'bg-surface-container/60 text-on-surface-variant hover:text-on-surface'}`;
      btn.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full ${inv.profit >= 0 ? 'bg-primary' : 'bg-error'}"></span>
        <span>${escapeHtml(inv.symbol)}</span>
      `;
      btn.onclick = () => switchMarketExplorerSymbol(inv.symbol);
      pillsContainer.appendChild(btn);
    });
  }

  // Iniciar explorador de mercado si estamos en la pestaña inversiones y no en detalle
  const invTab = document.getElementById('tab-inversiones');
  const invDetail = document.getElementById('inv-level-detail');
  if (invTab && !invTab.classList.contains('hidden') && (!invDetail || invDetail.classList.contains('hidden'))) {
    initTradingViewWidget(currentMarketSymbol, 'tradingview_market_container');
  }
}

// Mapeo exhaustivo de símbolos para TradingView (evita errores de símbolos restringidos o no encontrados)
function resolveTradingViewSymbol(rawSymbol) {
  if (!rawSymbol) return 'AMEX:SPY';
  const clean = rawSymbol.trim().toUpperCase();

  const symbolMap = {
    // Benchmarks mundiales e índices
    'SP:SPX': 'AMEX:SPY',
    'SPX': 'AMEX:SPY',
    'S&P 500': 'AMEX:SPY',
    'S&P500': 'AMEX:SPY',
    'SP500': 'AMEX:SPY',
    'SPY': 'AMEX:SPY',
    'AMEX:SPY': 'AMEX:SPY',
    'FOREXCOM:SPXUSD': 'FOREXCOM:SPXUSD',
    'NASDAQ:NDX': 'NASDAQ:QQQ',
    'NDX': 'NASDAQ:QQQ',
    'NASDAQ': 'NASDAQ:QQQ',
    'NASDAQ 100': 'NASDAQ:QQQ',
    'NASDAQ100': 'NASDAQ:QQQ',
    'QQQ': 'NASDAQ:QQQ',
    'NASDAQ:QQQ': 'NASDAQ:QQQ',
    'BME:IBEX': 'TVC:IBEX35',
    'IBEX': 'TVC:IBEX35',
    'IBEX 35': 'TVC:IBEX35',
    'IBEX35': 'TVC:IBEX35',
    'BME:IBC': 'TVC:IBEX35',
    'IBC': 'TVC:IBEX35',
    'TVC:IBEX35': 'TVC:IBEX35',
    // ETFs y fondos habituales
    'VWCE': 'XETR:VWCE',
    'VWCE (GLOBAL)': 'XETR:VWCE',
    'VWCE(GLOBAL)': 'XETR:VWCE',
    'XETR:VWCE': 'XETR:VWCE',
    'IWDA': 'XETR:IWDA',
    'CSPX': 'LSE:CSPX',
    'SXR8': 'XETR:SXR8',
    'AGGH': 'XETR:AGGH',
    'XETR:AGGH': 'XETR:AGGH',
    'EUNL': 'XETR:EUNL',
    'VUAA': 'XETR:VUAA',
    'SMH': 'NASDAQ:SMH',
    'NASDAQ:SMH': 'NASDAQ:SMH',
    'EUV': 'CBOE:EUV',
    'CBOE:EUV': 'CBOE:EUV',
    'DRAM': 'CBOE:DRAM',
    'CBOE:DRAM': 'CBOE:DRAM',
    // Criptoactivos
    'BTC': 'BINANCE:BTCEUR',
    'BTC/EUR': 'BINANCE:BTCEUR',
    'BTC / EUR': 'BINANCE:BTCEUR',
    'BTCEUR': 'BINANCE:BTCEUR',
    'BTCUSD': 'BINANCE:BTCUSDT',
    'BTC/USD': 'BINANCE:BTCUSDT',
    'ETH': 'BINANCE:ETHEUR',
    'ETH/EUR': 'BINANCE:ETHEUR',
    'ETHEUR': 'BINANCE:ETHEUR',
    // Acciones principales
    'AAPL': 'NASDAQ:AAPL',
    'MSFT': 'NASDAQ:MSFT',
    'GOOGL': 'NASDAQ:GOOGL',
    'GOOG': 'NASDAQ:GOOG',
    'AMZN': 'NASDAQ:AMZN',
    'NVDA': 'NASDAQ:NVDA',
    'TSLA': 'NASDAQ:TSLA',
    'META': 'NASDAQ:META'
  };

  if (symbolMap[clean]) {
    return symbolMap[clean];
  }

  if (clean.includes(':')) {
    const [exchange, ticker] = clean.split(':');
    if (exchange === 'SP') return 'AMEX:SPY';
    if (exchange === 'BME' && (ticker === 'IBEX' || ticker === 'IBC')) return 'TVC:IBEX35';
    if (exchange === 'NASDAQ' && ticker === 'NDX') return 'NASDAQ:QQQ';
    return clean;
  }

  return `NASDAQ:${clean}`;
}

// Widget Pro: Velocímetro de Análisis Técnico (26 Indicadores de TradingView)
function renderTradingViewTechAnalysis(symbol, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const tvSymbol = resolveTradingViewSymbol(symbol);
  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container w-full h-full';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  widget.style.width = '100%';
  widget.style.height = '100%';
  wrapper.appendChild(widget);

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "interval": "1D",
    "width": "100%",
    "isTransparent": true,
    "height": "100%",
    "symbol": tvSymbol,
    "showIntervalTabs": true,
    "displayMode": "single",
    "locale": "es",
    "colorTheme": "dark"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

// Widget Pro: Perfil Fundamental & Resumen de Empresa / Fondo
function renderTradingViewSymbolProfile(symbol, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const tvSymbol = resolveTradingViewSymbol(symbol);
  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container w-full h-full';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  widget.style.width = '100%';
  widget.style.height = '100%';
  wrapper.appendChild(widget);

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "width": "100%",
    "height": "100%",
    "isTransparent": true,
    "colorTheme": "dark",
    "symbol": tvSymbol,
    "locale": "es"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

window.switchMarketExplorerSymbol = function(symbol) {
  currentMarketSymbol = symbol;
  const targetResolved = resolveTradingViewSymbol(symbol).toUpperCase();
  const pills = document.querySelectorAll('#tv-market-pills button');
  pills.forEach(b => {
    const btnSym = b.getAttribute('data-symbol');
    const btnResolved = btnSym ? resolveTradingViewSymbol(btnSym).toUpperCase() : '';
    const isTarget = (btnSym && (btnSym.toUpperCase() === symbol.toUpperCase() || btnResolved === targetResolved)) ||
                     b.innerText.trim().toUpperCase() === symbol.toUpperCase() ||
                     b.getAttribute('onclick')?.includes(symbol);

    if (isTarget) {
      b.classList.add('bg-primary/20', 'text-primary', 'border', 'border-primary/30', 'font-bold');
      b.classList.remove('bg-surface-container/60', 'text-on-surface-variant');
    } else {
      b.classList.remove('bg-primary/20', 'text-primary', 'border', 'border-primary/30', 'font-bold');
      b.classList.add('bg-surface-container/60', 'text-on-surface-variant');
    }
  });
  initTradingViewWidget(symbol, 'tradingview_market_container');
};

// Navegación Nivel 2: Ficha del Activo con IA Local
window.openInvestmentDetail = function(symbol) {
  currentTradingViewSymbol = symbol;
  const asset = allInvestments.find(i => i.symbol.toUpperCase() === symbol.toUpperCase()) || {
    symbol: symbol,
    name: symbol,
    current_price: 150.0,
    current_val: 0,
    return_pct: 0,
    avg_buy_price: 150.0,
    quantity: 0
  };
  currentDetailAsset = asset;

  const hub = document.getElementById('inv-level-hub');
  const detail = document.getElementById('inv-level-detail');
  if (hub && detail) {
    hub.classList.add('hidden');
    detail.classList.remove('hidden');
  }

  document.getElementById('inv-detail-ticker').innerText = asset.symbol;
  document.getElementById('inv-detail-name').innerText = asset.name;
  document.getElementById('inv-detail-position-value').innerText = `Valor en cartera: €${fmt(asset.current_val)}`;

  const isProf = (asset.return_pct || 0) >= 0;
  const elRet = document.getElementById('inv-detail-return');
  if (elRet) {
    elRet.className = `text-xs font-mono px-2.5 py-1 rounded-full font-semibold ${isProf ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-error/10 text-error border border-error/20'}`;
    elRet.innerText = `${isProf ? '+' : ''}${(asset.return_pct || 0).toFixed(1)}%`;
  }

  // Métricas Técnicas y Rangos Estimados
  const cur = asset.current_price || 100;
  const highEst = (cur * 1.12).toFixed(2);
  const lowEst = (cur * 0.88).toFixed(2);
  const distHigh = (((cur - highEst) / highEst) * 100).toFixed(1);
  const distLow = (((cur - lowEst) / lowEst) * 100).toFixed(1);

  document.getElementById('inv-detail-high').innerText = `€${fmt(highEst)}`;
  document.getElementById('inv-detail-high-dist').innerText = `A ${distHigh}% de techos anuales`;
  document.getElementById('inv-detail-low').innerText = `€${fmt(lowEst)}`;
  document.getElementById('inv-detail-low-dist').innerText = `+${distLow}% sobre suelo técnico`;

  const trendEl = document.getElementById('inv-detail-trend');
  const signalEl = document.getElementById('inv-detail-signal');
  if (trendEl) trendEl.innerText = isProf ? "Alcista (Momentum Positivo)" : "Consolidación / Soporte";
  if (signalEl) signalEl.innerText = isProf ? "Mantener / Vigilar Peso" : "Zona Aportación DCA";

  const badgeEl = document.getElementById('inv-chat-folder-badge');
  if (badgeEl) badgeEl.innerText = "Estrategia Inversión";

  // Cargar suite Pro TradingView del activo (Gráfico interactivo + Termómetro técnico + Perfil fundamental)
  setTimeout(() => {
    initTradingViewWidget(symbol, 'tradingview_detail_container');
    renderTradingViewTechAnalysis(symbol, 'tradingview_detail_gauge');
    renderTradingViewSymbolProfile(symbol, 'tradingview_detail_profile');
  }, 80);

  // Historial de compras de este activo
  const txTable = document.getElementById('inv-asset-tx-table');
  if (txTable) {
    txTable.innerHTML = '';
    const buys = allTransactions.filter(t => t.description && t.description.toLowerCase().includes(asset.symbol.toLowerCase()));
    if (buys.length === 0) {
      txTable.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-xs text-on-surface-variant">Posición consolidada inicial (${asset.quantity} uds registradas a precio medio de €${fmt(asset.avg_buy_price)}).</td></tr>`;
    } else {
      buys.forEach(b => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-surface-container-high/40 transition-colors";
        tr.innerHTML = `
          <td class="py-2.5 px-3 font-mono text-xs text-on-surface-variant">${b.date}</td>
          <td class="py-2.5 px-3 text-xs text-primary font-medium">Compra de Títulos</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs">${asset.quantity}</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs">€${fmt(asset.avg_buy_price)}</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs font-semibold text-on-surface">€${fmt(b.amount)}</td>
        `;
        txTable.appendChild(tr);
      });
    }
  }
};

// Obtener o crear una sesión de chat dedicada para el activo en la carpeta "Estrategia Inversión"
async function getOrCreateInvestmentChatSession(symbol, name) {
  const symUpper = (symbol || '').toUpperCase().trim();
  const cleanName = name || symUpper;
  const targetId = `inv_chat_${symUpper.toLowerCase()}`;

  // 1. Buscar si ya existe la sesión en la lista actual
  let session = allSessions.find(s => s.id === targetId || (s.title && s.title.includes(`Inversión: ${symUpper}`)));

  if (!session) {
    // 2. Crear sesión en el backend vinculada a 'Estrategia Inversión'
    try {
      const resp = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: targetId,
          title: `Inversión: ${symUpper} (${cleanName})`,
          persona: 'inversiones',
          icon: 'monitoring',
          project: 'Estrategia Inversión'
        })
      });
      const res = await resp.json();
      if (res.success) {
        await loadChatSessions();
        session = allSessions.find(s => s.id === targetId) || { id: targetId, title: `Inversión: ${symUpper}` };
      }
    } catch (e) {
      console.error("Error creando sesión dedicada de inversión:", e);
    }
  }

  return session || { id: targetId };
}

// Disparar auditoría de la IA mandándola directamente al Chat del activo
window.runInvestmentAiAnalysis = async function() {
  if (!currentDetailAsset) return;
  const asset = currentDetailAsset;
  const isProf = (asset.return_pct || 0) >= 0;

  // 1. Obtener o crear sesión dedicada de la inversión
  const session = await getOrCreateInvestmentChatSession(asset.symbol, asset.name);
  activeSessionId = session.id;

  // 2. Navegar directamente a la pestaña de Chat y cargar la sesión
  switchTab('chat');
  await loadChatSessions();
  await loadChatHistory();

  // 3. Fijar el especialista en Inversiones
  const roleDropdown = document.getElementById('chat-persona-dropdown');
  if (roleDropdown) roleDropdown.value = 'inversiones';
  selectRole('inversiones');

  // 4. Preparar el prompt forense institucional completo y enviarlo inmediatamente
  const auditPrompt = `Realiza un informe forense y estratégico institucional completo para mi posición en ${asset.symbol} (${asset.name}). Tengo ${asset.quantity} títulos comprados a un precio medio de €${fmt(asset.avg_buy_price)} (cotización actual €${fmt(asset.current_price)}, rentabilidad acumulada ${isProf ? '+' : ''}${(asset.return_pct || 0).toFixed(1)}%).

CRITERIOS OBLIGATORIOS PARA TU ANÁLISIS:
1. Recuerda que en España los ETFs NO son traspasables (tributan al 19%-28% en el IRPF por cualquier venta). Evalúa si compensa vender o si el rebalanceo debe hacerse mediante aportaciones de ahorro nuevo (DCA).
2. Analiza el riesgo divisa real (las empresas subyacentes cotizan en USD y otras divisas, aunque el ETF cotice en EUR).
3. No confundas mi precio medio personal de compra con una sobrevaloración del mercado global.
4. Diferencia estrictamente entre activos seguros/defensivos (renta fija de calidad, fondos monetarios) y activos especulativos de alta volatilidad (criptomonedas).
5. Ten en cuenta la liquidez disponible real en mis cuentas antes de sugerir aportaciones.`;

  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.value = auditPrompt;
    sendMessage();
  }
};

// Abrir la conversación dedicada del activo para hacer consultas libres
window.askChatAboutCurrentInvestment = async function() {
  if (!currentDetailAsset) return;
  const asset = currentDetailAsset;

  // 1. Obtener o crear la misma sesión dedicada de esta inversión
  const session = await getOrCreateInvestmentChatSession(asset.symbol, asset.name);
  activeSessionId = session.id;

  // 2. Navegar directamente al Chat
  switchTab('chat');
  await loadChatSessions();
  await loadChatHistory();

  // 3. Fijar especialista inversiones
  const roleDropdown = document.getElementById('chat-persona-dropdown');
  if (roleDropdown) roleDropdown.value = 'inversiones';
  selectRole('inversiones');

  // 4. Dejar el input listo y enfocado para el usuario
  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.value = `¿Cuál es la estrategia óptima para ampliar o rebalancear mi posición en ${asset.symbol} (${asset.name}) según el ciclo actual?`;
    chatInput.focus();
  }
};

// Modal de Aportación Rápida DCA
window.openDcaModal = function(symbol) {
  const asset = allInvestments.find(i => i.symbol.toUpperCase() === (symbol || '').toUpperCase()) || currentDetailAsset;
  if (!asset) return;
  currentDcaAsset = asset;

  document.getElementById('dca-modal-ticker').innerText = asset.symbol;
  document.getElementById('dca-modal-name').innerText = asset.name;
  document.getElementById('dca-buy-price').value = asset.current_price || 0;
  document.getElementById('dca-buy-qty').value = '';

  // Cargar cuentas bancarias disponibles
  const accSelect = document.getElementById('dca-buy-account');
  if (accSelect) {
    accSelect.innerHTML = `<option value="">Sin cargo en cuenta (solo registrar compra)</option>`;
    allAccounts.forEach(a => {
      accSelect.innerHTML += `<option value="${a.id}">${escapeHtml(a.name)} (Saldo: €${fmt(a.balance)})</option>`;
    });
  }

  updateDcaSimulation();
  const modal = document.getElementById('modal-add-dca');
  if (modal) modal.classList.remove('hidden');
};

window.openDcaModalCurrent = function() {
  if (currentDetailAsset) {
    openDcaModal(currentDetailAsset.symbol);
  }
};

window.closeDcaModal = function() {
  const modal = document.getElementById('modal-add-dca');
  if (modal) modal.classList.add('hidden');
};

window.updateDcaSimulation = function() {
  if (!currentDcaAsset) return;
  const addQty = parseFloat(document.getElementById('dca-buy-qty').value) || 0;
  const buyPrice = parseFloat(document.getElementById('dca-buy-price').value) || 0;

  const oldQty = parseFloat(currentDcaAsset.quantity) || 0;
  const oldAvg = parseFloat(currentDcaAsset.avg_buy_price) || 0;

  const newQty = oldQty + addQty;
  const newAvg = newQty > 0 ? ((oldQty * oldAvg) + (addQty * buyPrice)) / newQty : oldAvg;
  const totalCost = addQty * buyPrice;

  document.getElementById('dca-sim-cost').innerText = `€${fmt(totalCost)}`;
  document.getElementById('dca-sim-new-qty').innerText = `${oldQty} ➔ ${newQty.toFixed(4)} títulos`;
  
  const avgDiff = newAvg - oldAvg;
  const avgDiffStr = avgDiff <= 0 ? `(${fmt(avgDiff)} €)` : `(+${fmt(avgDiff)} €)`;
  document.getElementById('dca-sim-new-avg').innerText = `€${fmt(newAvg)} ${avgDiffStr}`;
};

// Formulario de confirmación DCA
function initDcaForm() {
  const form = document.getElementById('form-dca-buy');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentDcaAsset) return;

    const qty = parseFloat(document.getElementById('dca-buy-qty').value);
    const price = parseFloat(document.getElementById('dca-buy-price').value);
    const accountId = document.getElementById('dca-buy-account').value || null;

    if (!qty || qty <= 0 || !price || price <= 0) {
      alert("Por favor introduce una cantidad y precio válidos.");
      return;
    }

    const btn = document.getElementById('btn-submit-dca');
    if (btn) btn.disabled = true;

    try {
      const resp = await fetch(`/api/investments/${encodeURIComponent(currentDcaAsset.symbol)}/dca-buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quantity: qty,
          buy_price: price,
          account_id: accountId
        })
      });
      const res = await resp.json();

      if (res.success) {
        closeDcaModal();
        await loadAllData();
        if (currentDetailAsset && currentDetailAsset.symbol === currentDcaAsset.symbol) {
          openInvestmentDetail(currentDcaAsset.symbol);
        }
        alert(`¡Aportación registrada! Nueva posición: ${res.new_quantity} títulos a un precio medio ponderado de €${fmt(res.new_avg_price)}.`);
      } else {
        alert("Error al registrar aportación: " + (res.error || "Error desconocido"));
      }
    } catch (err) {
      alert("Error de conexión: " + err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ============================================================================
// ALTA INTELIGENTE Y AUTOMATIZADA DE INVERSIONES
// ============================================================================

const ASSETS_LOCAL_CATALOG = {
  'VWCE': { name: 'Vanguard FTSE All-World UCITS ETF (Acc)', asset_type: 'etf', price: 132.50 },
  'SMH': { name: 'VanEck Semiconductor ETF', asset_type: 'etf', price: 248.80 },
  'DRAM': { name: 'Defiance Memory & Storage ETF', asset_type: 'etf', price: 29.40 },
  'EUV': { name: 'Defiance Lithography & Semi Equip ETF', asset_type: 'etf', price: 34.20 },
  'SPY': { name: 'SPDR S&P 500 ETF Trust', asset_type: 'etf', price: 585.10 },
  'QQQ': { name: 'Invesco QQQ Trust (Nasdaq 100)', asset_type: 'etf', price: 508.30 },
  'VUAA': { name: 'Vanguard S&P 500 UCITS ETF (Acc)', asset_type: 'etf', price: 104.20 },
  'EQAC': { name: 'Amundi Nasdaq 100 UCITS ETF', asset_type: 'etf', price: 45.60 },
  'AGGH': { name: 'iShares Global Aggregate Bond (EUR Hedged)', asset_type: 'bond', price: 4.85 },
  'IWDA': { name: 'iShares Core MSCI World UCITS ETF', asset_type: 'etf', price: 98.40 },
  'EMIM': { name: 'iShares Core MSCI Emerging Markets IMI', asset_type: 'etf', price: 34.10 },
  'QDVE': { name: 'iShares S&P 500 Information Technology Sector', asset_type: 'etf', price: 28.50 },
  'VVSM': { name: 'VanEck Semiconductor UCITS ETF EUR', asset_type: 'etf', price: 44.20 },
  'IBEX': { name: 'IBEX 35 TR ETF', asset_type: 'etf', price: 11600.00 },
  'BTC': { name: 'Bitcoin (Spot / MiCA)', asset_type: 'crypto', price: 89500.00 },
  'ETH': { name: 'Ethereum (Spot / MiCA)', asset_type: 'crypto', price: 3150.00 },
  'SOL': { name: 'Solana (Spot / MiCA)', asset_type: 'crypto', price: 215.00 },
  'NVDA': { name: 'NVIDIA Corporation', asset_type: 'stock', price: 138.25 },
  'AAPL': { name: 'Apple Inc.', asset_type: 'stock', price: 210.50 },
  'MSFT': { name: 'Microsoft Corporation', asset_type: 'stock', price: 395.00 },
  'GOOGL': { name: 'Alphabet Inc. (Google)', asset_type: 'stock', price: 165.40 },
  'AMZN': { name: 'Amazon.com Inc.', asset_type: 'stock', price: 192.10 },
  'META': { name: 'Meta Platforms Inc.', asset_type: 'stock', price: 545.00 },
  'TSLA': { name: 'Tesla Inc.', asset_type: 'stock', price: 295.00 },
  'ASML': { name: 'ASML Holding N.V.', asset_type: 'stock', price: 680.00 },
  'TSM': { name: 'Taiwan Semiconductor Manufacturing Co.', asset_type: 'stock', price: 175.00 },
  'SAN': { name: 'Banco Santander S.A.', asset_type: 'stock', price: 4.45 },
  'BBVA': { name: 'Banco Bilbao Vizcaya Argentaria S.A.', asset_type: 'stock', price: 9.20 },
  'ITX': { name: 'Inditex S.A. (Zara)', asset_type: 'stock', price: 51.50 },
  'IBE': { name: 'Iberdrola S.A.', asset_type: 'stock', price: 13.80 }
};

let invCurrentCalcMode = 'amount'; // 'amount' | 'qty'

window.openInvestmentModal = function(preselectedSymbol = null) {
  const modalInv = document.getElementById('modal-investment');
  if (!modalInv) return;

  // 1. Resetear fecha a hoy por defecto
  const today = new Date().toISOString().split('T')[0];
  const dateInput = document.getElementById('inv-purchase-date');
  if (dateInput) {
    dateInput.value = today;
    handleInvDateChange(today);
  }

  // 2. Poblar opciones de datalist de catálogo
  const datalist = document.getElementById('inv-catalog-list');
  if (datalist) {
    let optionsHtml = '';
    Object.entries(ASSETS_LOCAL_CATALOG).forEach(([sym, info]) => {
      optionsHtml += `<option value="${sym}">${sym} - ${info.name}</option>`;
    });
    datalist.innerHTML = optionsHtml;
  }

  // 3. Poblar cuentas de cargo disponibles
  const accountSelect = document.getElementById('inv-charge-account');
  if (accountSelect) {
    let accHtml = '<option value="">No descontar (solo registrar activo en cartera)</option>';
    if (allAccounts && allAccounts.length > 0) {
      allAccounts.forEach(acc => {
        accHtml += `<option value="${acc.id}">Descontar de ${escapeHtml(acc.name)} (${formatCurrency(acc.balance)})</option>`;
      });
    }
    accountSelect.innerHTML = accHtml;
  }

  // 4. Modo por defecto: Por Importe
  setInvCalcMode('amount');

  // 5. Preseleccionar símbolo si se indicó, o por defecto VWCE
  if (preselectedSymbol) {
    selectAssetPreset(preselectedSymbol);
  } else {
    const symInput = document.getElementById('inv-symbol');
    if (!symInput || !symInput.value) {
      selectAssetPreset('VWCE');
    } else {
      updateInvCalculations();
    }
  }

  modalInv.classList.remove('hidden');
};

window.closeInvestmentModal = function() {
  const modalInv = document.getElementById('modal-investment');
  if (modalInv) modalInv.classList.add('hidden');
};

window.setInvCalcMode = function(mode) {
  invCurrentCalcMode = mode;
  const btnAmount = document.getElementById('inv-mode-amount-btn');
  const btnQty = document.getElementById('inv-mode-qty-btn');
  const lblAmount = document.getElementById('lbl-inv-total-amount');
  const lblQty = document.getElementById('lbl-inv-qty');

  if (mode === 'amount') {
    if (btnAmount) btnAmount.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all bg-secondary/15 text-secondary border border-secondary/30";
    if (btnQty) btnQty.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all text-on-surface-variant hover:text-on-surface";
    if (lblAmount) lblAmount.className = "text-[11px] font-mono text-secondary uppercase font-bold";
    if (lblQty) lblQty.className = "text-[11px] font-mono text-on-surface-variant uppercase";
    handleInvTotalAmountInput();
  } else {
    if (btnAmount) btnAmount.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all text-on-surface-variant hover:text-on-surface";
    if (btnQty) btnQty.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all bg-secondary/15 text-secondary border border-secondary/30";
    if (lblAmount) lblAmount.className = "text-[11px] font-mono text-on-surface-variant uppercase";
    if (lblQty) lblQty.className = "text-[11px] font-mono text-secondary uppercase font-bold";
    handleInvQtyInput();
  }
};

window.handleInvDateChange = function(dateStr) {
  const badge = document.getElementById('inv-date-badge');
  const expl = document.getElementById('inv-date-explanation');
  const btnSync = document.getElementById('btn-sync-current-price');
  if (!dateStr) return;

  const today = new Date().toISOString().split('T')[0];
  const isToday = dateStr === today;

  if (isToday) {
    if (badge) {
      badge.innerText = "Hoy (Mercado en vivo)";
      badge.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30 font-medium";
    }
    if (expl) {
      expl.innerText = "Compra en tiempo real: precio de adquisición sincronizado con mercado actual.";
    }
    if (btnSync) btnSync.classList.add('hidden');
    syncCurrentWithBuyPrice();
  } else {
    const dateBuy = new Date(dateStr);
    const dateNow = new Date(today);
    const diffTime = dateNow - dateBuy;
    const diffDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    
    if (badge) {
      badge.innerText = diffDays > 0 ? `Histórica (hace ${diffDays} d)` : "Fecha seleccionada";
      badge.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 border border-amber-400/30 font-medium";
    }
    if (expl) {
      expl.innerText = diffDays > 0 
        ? `Compra registrada hace ${diffDays} días. Fija tu precio histórico de compra para calcular plusvalía con la cotización actual.`
        : "Fecha seleccionada.";
    }
    if (btnSync) btnSync.classList.remove('hidden');
  }
  updateInvCalculations();
};

window.handleInvTotalAmountInput = function() {
  const totalInput = document.getElementById('inv-total-amount');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const qtyInput = document.getElementById('inv-qty');
  if (!totalInput || !buyPriceInput || !qtyInput) return;

  const total = parseFloat(totalInput.value) || 0;
  const price = parseFloat(buyPriceInput.value) || 1;
  if (price > 0) {
    const qty = total / price;
    qtyInput.value = qty > 0 ? (qty % 1 === 0 ? qty : qty.toFixed(4)) : '0';
  }
  updateInvCalculations();
};

window.handleInvQtyInput = function() {
  const totalInput = document.getElementById('inv-total-amount');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const qtyInput = document.getElementById('inv-qty');
  if (!totalInput || !buyPriceInput || !qtyInput) return;

  const qty = parseFloat(qtyInput.value) || 0;
  const price = parseFloat(buyPriceInput.value) || 0;
  const total = qty * price;
  totalInput.value = total > 0 ? total.toFixed(2) : '';
  updateInvCalculations();
};

window.handleInvBuyPriceInput = function() {
  const dateInput = document.getElementById('inv-purchase-date');
  const today = new Date().toISOString().split('T')[0];
  const isToday = !dateInput || dateInput.value === today;

  if (isToday) {
    const buyPriceInput = document.getElementById('inv-buy-price');
    const currentPriceInput = document.getElementById('inv-current-price');
    if (buyPriceInput && currentPriceInput) {
      currentPriceInput.value = buyPriceInput.value;
    }
  }

  if (invCurrentCalcMode === 'amount') {
    handleInvTotalAmountInput();
  } else {
    handleInvQtyInput();
  }
};

window.handleInvCurrentPriceInput = function() {
  updateInvCalculations();
};

window.syncCurrentWithBuyPrice = function() {
  const buyPriceInput = document.getElementById('inv-buy-price');
  const currentPriceInput = document.getElementById('inv-current-price');
  if (buyPriceInput && currentPriceInput) {
    currentPriceInput.value = buyPriceInput.value;
  }
  updateInvCalculations();
};

window.updateInvCalculations = function() {
  const qtyInput = document.getElementById('inv-qty');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const currentPriceInput = document.getElementById('inv-current-price');
  const valEl = document.getElementById('inv-pos-value');
  const returnEl = document.getElementById('inv-pos-return');

  if (!qtyInput || !buyPriceInput || !currentPriceInput || !valEl || !returnEl) return;

  const qty = parseFloat(qtyInput.value) || 0;
  const buyPrice = parseFloat(buyPriceInput.value) || 0;
  const currentPrice = parseFloat(currentPriceInput.value) || buyPrice;

  const cost = qty * buyPrice;
  const currentVal = qty * currentPrice;
  const profit = currentVal - cost;
  const returnPct = cost > 0 ? ((profit / cost) * 100) : 0;

  valEl.innerText = formatCurrency(currentVal);
  if (profit >= 0) {
    returnEl.className = "text-xs font-bold font-mono text-secondary";
    returnEl.innerText = `+${formatCurrency(profit)} (+${returnPct.toFixed(2)}%)`;
  } else {
    returnEl.className = "text-xs font-bold font-mono text-error";
    returnEl.innerText = `${formatCurrency(profit)} (${returnPct.toFixed(2)}%)`;
  }
};

window.selectAssetPreset = function(symbol) {
  const sym = symbol.toUpperCase().trim();
  const info = ASSETS_LOCAL_CATALOG[sym] || (allInvestments ? allInvestments.find(i => i.symbol === sym) : null);

  const symInput = document.getElementById('inv-symbol');
  const nameInput = document.getElementById('inv-name');
  const typeSelect = document.getElementById('inv-type');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const currentPriceInput = document.getElementById('inv-current-price');
  const totalInput = document.getElementById('inv-total-amount');

  if (symInput) symInput.value = sym;
  if (info) {
    if (nameInput) nameInput.value = info.name || sym;
    if (typeSelect) typeSelect.value = info.asset_type || 'stock';
    const p = info.price || info.current_price || info.avg_buy_price || 100.0;
    if (buyPriceInput) buyPriceInput.value = p.toFixed(2);
    if (currentPriceInput) currentPriceInput.value = p.toFixed(2);
  }

  if (totalInput && !totalInput.value) {
    totalInput.value = '500.00';
  }

  handleInvTotalAmountInput();
};

window.handleInvSymbolInput = function(rawVal) {
  const sym = rawVal.toUpperCase().trim();
  const info = ASSETS_LOCAL_CATALOG[sym] || (allInvestments ? allInvestments.find(i => i.symbol === sym) : null);
  if (info) {
    const nameInput = document.getElementById('inv-name');
    const typeSelect = document.getElementById('inv-type');
    const buyPriceInput = document.getElementById('inv-buy-price');
    const currentPriceInput = document.getElementById('inv-current-price');

    if (nameInput) nameInput.value = info.name || sym;
    if (typeSelect) typeSelect.value = info.asset_type || 'stock';
    const p = info.price || info.current_price || info.avg_buy_price;
    if (p) {
      if (buyPriceInput && (!buyPriceInput.value || parseFloat(buyPriceInput.value) === 0)) {
        buyPriceInput.value = p.toFixed(2);
      }
      if (currentPriceInput && (!currentPriceInput.value || parseFloat(currentPriceInput.value) === 0)) {
        currentPriceInput.value = p.toFixed(2);
      }
    }
    handleInvTotalAmountInput();
  }
};

window.closeInvestmentDetail = function() {
  const hub = document.getElementById('inv-level-hub');
  const detail = document.getElementById('inv-level-detail');
  if (hub && detail) {
    detail.classList.add('hidden');
    hub.classList.remove('hidden');
  }
};

function initTradingViewWidget(symbol, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  // Reintento resiliente si la librería externa aún no ha terminado de cargar en el navegador
  if (!window.TradingView) {
    setTimeout(() => initTradingViewWidget(symbol, containerId), 200);
    return;
  }

  container.innerHTML = '';
  const tvSymbol = resolveTradingViewSymbol(symbol);

  new TradingView.widget({
    "autosize": true,
    "symbol": tvSymbol,
    "interval": "D",
    "timezone": "Europe/Madrid",
    "theme": "dark",
    "style": "1",
    "locale": "es",
    "toolbar_bg": "#0f131c",
    "enable_publishing": false,
    "hide_top_toolbar": false,
    "hide_legend": false,
    "save_image": false,
    "container_id": containerId,
    "studies": [
      "STD;SMA",
      "STD;RSI"
    ],
    "withdateranges": true,
    "details": true,
    "allow_symbol_change": true,
    "show_popup_button": true,
    "popup_width": "1000",
    "popup_height": "650"
  });
}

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
    card.className = "relative overflow-hidden rounded-2xl bg-surface-container-low border border-outline-variant/60 p-5 flex flex-col justify-between h-48 group hover:border-primary/40 transition-all shadow-sm cursor-pointer";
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
          <div class="flex items-center gap-1.5 mt-1 text-[10px] font-mono text-tertiary">
            <span class="material-symbols-outlined text-[12px]">flag</span>
            <span>Meta: €${fmt(minVal)} (${pct}%)</span>
          </div>
        `;
      } else {
        const diff = (parseFloat(acc.balance) || 0) - minVal;
        if (diff >= 0) {
          minIndicatorHtml = `
            <div class="flex items-center gap-1 mt-1 text-[10px] font-mono text-primary font-medium" title="Saldo por encima del umbral mínimo">
              <span class="material-symbols-outlined text-[12px] text-primary">trending_up</span>
              <span>Mín: €${fmt(minVal)} (+€${fmt(diff)})</span>
            </div>
          `;
        } else {
          const deficit = Math.abs(diff);
          minIndicatorHtml = `
            <div class="flex items-center gap-1 mt-1 text-[10px] font-mono text-amber-400 font-medium" title="Saldo por debajo del umbral mínimo">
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
          <div class="w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform" style="background-color: ${accColor}1a; color: ${accColor};">
            <span class="material-symbols-outlined text-[20px]">${acc.icon || 'account_balance'}</span>
          </div>
          <div class="flex flex-col">
            <h4 class="text-sm font-semibold text-on-surface group-hover:text-primary transition-colors">${escapeHtml(acc.name)}</h4>
            <span class="text-[10px] font-mono text-on-surface-variant uppercase">${escapeHtml(acc.type || 'checking')}</span>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          ${badge}
          <button onclick="event.stopPropagation(); openEditAccountModal(${acc.id})" class="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-primary transition-all rounded cursor-pointer" title="Editar cuenta">
            <span class="material-symbols-outlined text-[16px]">edit</span>
          </button>
          <button onclick="event.stopPropagation(); deleteAccount(${acc.id})" class="opacity-0 group-hover:opacity-100 p-1 text-on-surface-variant hover:text-error transition-all rounded cursor-pointer" title="Eliminar cuenta">
            <span class="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </div>

      <div class="my-auto flex flex-col">
        <span class="text-2xl font-bold font-sans text-on-surface">€${fmt(acc.balance)}</span>
        ${minIndicatorHtml}
      </div>

      <div class="flex items-center justify-between text-[11px] font-mono text-on-surface-variant pt-2 border-t border-outline-variant/40">
        <span>Acceder al extracto</span>
        <span class="material-symbols-outlined text-[16px] text-primary group-hover:translate-x-1 transition-transform">arrow_forward</span>
      </div>
    `;
    container.appendChild(card);
  });
}

// Render Desglose de Gastos por Categoría con Rosco (Chart.js)
function renderCategoryExpenses(categories) {
  if (categories) cachedCategoryExpenses = categories;
  const container = document.getElementById('category-expenses-container');
  if (!container) return;
  container.innerHTML = '';

  if (!categories || categories.length === 0) {
    if (categoryDonutChartInstance) {
      categoryDonutChartInstance.destroy();
      categoryDonutChartInstance = null;
    }
    container.innerHTML = `
      <div class="flex flex-col items-center justify-center py-8 text-center text-xs text-on-surface-variant gap-2">
        <span class="material-symbols-outlined text-3xl text-outline opacity-40">donut_large</span>
        <span class="font-medium">Sin gastos registrados para categorizar</span>
        <span class="text-[11px] opacity-70">Importa extractos o añade movimientos para ver el desglose</span>
      </div>
    `;
    return;
  }

  const totalMonthExpense = categories.reduce((sum, c) => sum + c.total, 0) || 1;
  const palette = ['#4edea3', '#38bdf8', '#d0bcff', '#f87171', '#fbbf24', '#80d5d4', '#a78bfa'];

  // Actualizar Donut Chart
  const canvas = document.getElementById('categoryExpensesDonutChart');
  if (canvas && window.Chart) {
    const ctx = canvas.getContext('2d');
    if (categoryDonutChartInstance) {
      categoryDonutChartInstance.destroy();
      categoryDonutChartInstance = null;
    }

    categoryDonutChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: categories.map(c => c.category),
        datasets: [{
          data: categories.map(c => c.total),
          backgroundColor: palette.slice(0, categories.length),
          borderColor: '#0f131c',
          borderWidth: 2,
          hoverOffset: 4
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
              label: (ctx) => ` €${fmt(ctx.parsed)} (${((ctx.parsed / totalMonthExpense) * 100).toFixed(0)}%)`
            }
          }
        },
        cutout: '70%'
      }
    });
  }

  // Lista compacta con barra de color
  categories.forEach((c, idx) => {
    const pct = ((c.total / totalMonthExpense) * 100).toFixed(0);
    const color = palette[idx % palette.length];
    const row = document.createElement('div');
    row.className = "flex items-center justify-between text-xs py-1 border-b border-outline-variant/30";
    row.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color: ${color}"></span>
        <span class="font-medium text-on-surface truncate">${escapeHtml(c.category)}</span>
      </div>
      <div class="flex items-center gap-2 font-mono shrink-0">
        <span class="text-on-surface-variant text-[11px]">${pct}%</span>
        <span class="font-semibold text-on-surface">€${fmt(c.total)}</span>
      </div>
    `;
    container.appendChild(row);
  });
}

let txShowAll = false;

// Render Ledger de Transacciones
function renderTransactions(txs) {
  const tbody = document.getElementById('tx-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  let filtered = txs;
  if (txCurrentFilter === 'expense') filtered = txs.filter(t => t.type === 'expense' && t.category !== 'Transferencia');
  if (txCurrentFilter === 'income') filtered = txs.filter(t => t.type === 'income' && t.category !== 'Transferencia');
  if (txCurrentFilter === 'transfer') filtered = txs.filter(t => t.category === 'Transferencia');

  const countLabel = document.getElementById('tx-table-count-label');
  const btnToggle = document.getElementById('btn-toggle-all-txs');

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-xs text-on-surface-variant">No hay movimientos coincidentes.</td></tr>`;
    if (countLabel) countLabel.innerText = '0 movimientos';
    if (btnToggle) {
      btnToggle.innerHTML = '';
      btnToggle.classList.add('hidden');
    }
    return;
  }

  const MAX_RECENT = 11; // Reducido para encajar perfectamente sin scroll
  const displayTxs = filtered.slice(0, MAX_RECENT);

  if (countLabel) {
    if (filtered.length > MAX_RECENT) {
      countLabel.innerText = `Mostrando los últimos ${displayTxs.length} de ${filtered.length} movimientos`;
    } else {
      countLabel.innerText = `${filtered.length} movimiento(s)`;
    }
  }

  if (btnToggle) {
    if (filtered.length > MAX_RECENT) {
      btnToggle.innerHTML = `<span>Ver todos (${filtered.length})</span><span class="material-symbols-outlined text-[14px]">open_in_new</span>`;
      btnToggle.onclick = () => openAllTransactionsModal('all');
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
    const color = isTransfer ? 'text-secondary' : (isIncome ? 'text-primary' : 'text-error font-semibold');
    const icon = isTransfer ? 'sync_alt' : (isIncome ? 'south_west' : 'shopping_bag');
    const iconBg = isTransfer ? 'bg-secondary/15 text-secondary' : (isIncome ? 'bg-primary/15 text-primary' : 'bg-error/15 text-error');

    const tr = document.createElement('tr');
    tr.className = "hover:bg-surface-container-high/40 transition-colors";
    tr.innerHTML = `
      <td class="py-2 px-3 min-w-0">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-6 h-6 rounded-lg ${iconBg} flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[13px]">${icon}</span>
          </div>
          <span class="text-xs font-medium text-on-surface truncate max-w-[200px] lg:max-w-[240px]" title="${escapeHtml(tx.description || tx.category)}">${escapeHtml(tx.description || tx.category)}</span>
        </div>
      </td>
      <td class="py-2 px-3 text-xs text-on-surface-variant font-mono whitespace-nowrap w-28 truncate" title="${escapeHtml(tx.account_name || 'Bóveda')}">${escapeHtml(tx.account_name || 'Bóveda')}</td>
      <td class="py-2 px-3 whitespace-nowrap w-32">
        <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant/60 text-on-surface inline-block truncate max-w-[120px]">
          ${escapeHtml(tx.category)}
        </span>
      </td>
      <td class="py-2 px-3 text-xs text-on-surface-variant font-mono whitespace-nowrap w-24 text-center" title="${tx.date}">${formatCompactDate(tx.date) || tx.date}</td>
      <td class="py-2 px-3 text-right font-mono text-xs font-semibold ${color} whitespace-nowrap w-32">
        ${sign}€${fmt(tx.amount)}
      </td>
      <td class="py-2 px-2 text-center w-12 whitespace-nowrap">
        <button onclick="deleteTransaction(${tx.id})" class="p-1 text-on-surface-variant hover:text-error transition-colors rounded cursor-pointer" title="Eliminar movimiento">
          <span class="material-symbols-outlined text-[16px]">delete</span>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.toggleAllTransactionsView = function() {
  openAllTransactionsModal('all');
};

// Filtro de tipo en transacciones (Pills)
document.addEventListener('click', (e) => {
  if (e.target.matches('#tx-filter-pills button')) {
    const pills = document.querySelectorAll('#tx-filter-pills button');
    pills.forEach(p => p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface transition-colors");
    e.target.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary transition-colors";
    txCurrentFilter = e.target.getAttribute('data-filter');
    renderTransactions(allTransactions);
  }
});

const searchInput = document.getElementById('tx-search-input');
if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const filtered = allTransactions.filter(tx => 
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
window.openAccountDetail = async function(accountId) {
  activeAccountId = accountId;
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
    activeAccount = acc;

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
      const matchingGoal = (allGoals || []).find(g => 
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
      if (accountAiAnalysisCache[accountId]) {
        renderAccountAiAnalysis(accountAiAnalysisCache[accountId]);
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
    loadAccountTimelineChart(accountTimelineCurrentView, accountId);

    // Desglose de gastos de esta cuenta
    const catContainer = document.getElementById('acc-detail-categories-list');
    if (catContainer) {
      catContainer.innerHTML = '';
      if (stats.categories.length === 0) {
        catContainer.innerHTML = `<span class="text-xs text-on-surface-variant py-4 text-center">Sin gastos este mes.</span>`;
      } else {
        const totalExp = stats.categories.reduce((s, c) => s + c.total, 0) || 1;
        stats.categories.forEach(c => {
          const pct = ((c.total / totalExp) * 100).toFixed(0);
          const row = document.createElement('div');
          row.className = "flex justify-between items-center text-xs py-1.5 border-b border-outline-variant/30";
          row.innerHTML = `
            <span class="font-medium text-on-surface">${escapeHtml(c.category)}</span>
            <div class="flex items-center gap-2 font-mono">
              <span class="text-[10px] text-on-surface-variant">${pct}%</span>
              <span class="font-semibold text-primary">€${fmt(c.total)}</span>
            </div>
          `;
          catContainer.appendChild(row);
        });
      }
    }

    // Movimientos de esta cuenta
    const tbody = document.getElementById('acc-detail-tx-body');
    const footerCount = document.getElementById('acc-detail-tx-count');
    const footerBtn = document.getElementById('btn-open-acc-all-txs');
    if (tbody) {
      tbody.innerHTML = '';
      if (!stats.transactions || stats.transactions.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-xs text-on-surface-variant">Sin movimientos registrados en esta cuenta.</td></tr>`;
        if (footerCount) footerCount.innerText = '0 movimientos';
        if (footerBtn) footerBtn.classList.add('hidden');
      } else {
        const MAX_DETAIL_RECENT = 8;
        const totalAccTxs = stats.transactions.length;
        const visibleDetailTxs = stats.transactions.slice(0, MAX_DETAIL_RECENT);

        if (footerCount) {
          if (totalAccTxs > MAX_DETAIL_RECENT) {
            footerCount.innerText = `Mostrando los últimos ${visibleDetailTxs.length} de ${totalAccTxs} movimientos`;
          } else {
            footerCount.innerText = `${totalAccTxs} movimiento(s)`;
          }
        }

        if (footerBtn) {
          if (totalAccTxs > MAX_DETAIL_RECENT) {
            footerBtn.innerHTML = `<span>Ver todos (${totalAccTxs})</span><span class="material-symbols-outlined text-[14px]">open_in_new</span>`;
            footerBtn.onclick = () => openAllTransactionsModal(stats.account.id, stats.account.name);
            footerBtn.classList.remove('hidden');
          } else {
            footerBtn.classList.add('hidden');
          }
        }

        visibleDetailTxs.forEach(tx => {
          const isTransfer = tx.category === 'Transferencia';
          const isIncome = tx.type === 'income';
          const sign = isTransfer ? '⇄ ' : (isIncome ? '+' : '-');
          const color = isTransfer ? 'text-secondary' : (isIncome ? 'text-primary' : 'text-error font-semibold');

          const tr = document.createElement('tr');
          tr.className = "hover:bg-surface-container-high/40 transition-colors";
          tr.innerHTML = `
            <td class="py-2 px-3 text-xs font-medium text-on-surface min-w-0">
              <span class="truncate max-w-[200px] lg:max-w-[260px] block" title="${escapeHtml(tx.description || tx.category)}">${escapeHtml(tx.description || tx.category)}</span>
            </td>
            <td class="py-2 px-3 whitespace-nowrap w-32">
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant/60 text-on-surface inline-block truncate max-w-[120px]">
                ${escapeHtml(tx.category)}
              </span>
            </td>
            <td class="py-2 px-3 text-xs text-on-surface-variant font-mono whitespace-nowrap w-24 text-center" title="${tx.date}">${formatCompactDate(tx.date) || tx.date}</td>
            <td class="py-2 px-3 text-right font-mono text-xs font-semibold ${color} whitespace-nowrap w-32">${sign}€${fmt(tx.amount)}</td>
            <td class="py-2 px-2 text-center w-12 whitespace-nowrap">
              <button onclick="deleteTransaction(${tx.id})" class="p-1 text-on-surface-variant hover:text-error transition-colors rounded cursor-pointer" title="Eliminar movimiento">
                <span class="material-symbols-outlined text-[16px]">delete</span>
              </button>
            </td>
          `;
          tbody.appendChild(tr);
        });
      }
    }
  } catch (err) {
    console.error("Error cargando detalle de cuenta:", err);
  }
};

window.closeAccountDetail = function() {
  activeAccountId = null;
  const hub = document.getElementById('accounts-level-hub');
  const detail = document.getElementById('accounts-level-detail');
  const aiPanel = document.getElementById('acc-detail-ai-panel');
  if (aiPanel) aiPanel.classList.add('hidden');
  if (hub && detail) {
    detail.classList.add('hidden');
    hub.classList.remove('hidden');
  }
};

// ============================================================================
// SISTEMA FLOTANTE UNIFICADO DE AUDITORÍAS CON IA (POPUP + MINIMIZAR + RESTAURAR)
// ============================================================================
let activeFloatingAudit = {
  type: null, // 'account' | 'investment' | 'recurrent' | 'goal'
  targetId: null,
  title: '',
  subtitle: '',
  icon: 'psychology',
  badge: 'Aura Finance 8B',
  rawAnalysis: '',
  loaderFn: null,
  chatPrompt: '',
  actionBtn: null,
  calibrations: null
};

window.applyGoalCalibrationAction = async function(actionType) {
  const cal = activeFloatingAudit.calibrations;
  if (!cal) return;
  const container = document.getElementById('floating-audit-calibrations-container');

  try {
    if (actionType === 'extend' && typeof cal.onApplyExtend === 'function') {
      await cal.onApplyExtend(cal.recommended_date, cal.recommended_months, cal.recommended_monthly);
      if (container) {
        container.innerHTML = `
          <div class="p-3 bg-primary/20 border border-primary/40 rounded-xl text-xs font-mono text-primary flex items-center justify-between animate-in fade-in duration-200">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-[18px]">verified</span>
              <span>¡Plazo ampliado a <strong>${cal.recommended_months} meses (${cal.recommended_date})</strong> con cuota de ~€${fmt(cal.recommended_monthly)}/mes!</span>
            </div>
            <span class="text-[10px] text-on-surface font-sans font-medium px-2 py-0.5 rounded bg-primary/30">Aplicado</span>
          </div>
        `;
      }
    } else if (actionType === 'reduce' && typeof cal.onApplyReduce === 'function') {
      await cal.onApplyReduce(cal.recommended_target);
      if (container) {
        container.innerHTML = `
          <div class="p-3 bg-secondary/20 border border-secondary/40 rounded-xl text-xs font-mono text-secondary flex items-center justify-between animate-in fade-in duration-200">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-[18px]">verified</span>
              <span>¡Meta ajustada a <strong>€${fmt(cal.recommended_target)}</strong> manteniendo la fecha límite!</span>
            </div>
            <span class="text-[10px] text-on-surface font-sans font-medium px-2 py-0.5 rounded bg-secondary/30">Aplicado</span>
          </div>
        `;
      }
    }
  } catch (err) {
    alert("Error aplicando calibración: " + err.message);
  }
};

window.openFloatingAudit = async function({ type, targetId, title, subtitle, icon, badge, loaderFn, chatPrompt, actionBtn = null, calibrations = null, forceRefresh = false }) {
  activeFloatingAudit.type = type;
  activeFloatingAudit.targetId = targetId;
  activeFloatingAudit.title = title || 'Auditoría Financiera';
  activeFloatingAudit.subtitle = subtitle || 'Diagnóstico cuantitativo con IA Local';
  activeFloatingAudit.icon = icon || 'psychology';
  activeFloatingAudit.badge = badge || 'Aura Finance 8B';
  activeFloatingAudit.loaderFn = loaderFn;
  activeFloatingAudit.chatPrompt = chatPrompt || '';
  activeFloatingAudit.actionBtn = actionBtn || null;
  activeFloatingAudit.calibrations = calibrations || null;

  const modal = document.getElementById('modal-floating-audit');
  const pill = document.getElementById('floating-audit-minimized-pill');
  if (!modal) return;

  // Actualizar textos y badges de cabecera
  const titleEl = document.getElementById('floating-audit-title');
  const subEl = document.getElementById('floating-audit-subtitle');
  const iconEl = document.getElementById('floating-audit-icon');
  const badgeEl = document.getElementById('floating-audit-badge');
  const pillLabel = document.getElementById('floating-audit-pill-label');

  if (titleEl) titleEl.innerText = activeFloatingAudit.title;
  if (subEl) subEl.innerText = activeFloatingAudit.subtitle;
  if (iconEl) iconEl.innerText = activeFloatingAudit.icon;
  if (badgeEl) badgeEl.innerText = activeFloatingAudit.badge;
  if (pillLabel) pillLabel.innerText = activeFloatingAudit.title;

  // Botón de acción personalizada opcional (ej. Visto bueno y crear meta)
  const customBtn = document.getElementById('floating-audit-custom-action-btn');
  const doneBtn = document.getElementById('floating-audit-done-btn');
  if (customBtn) {
    if (actionBtn) {
      const customTxt = document.getElementById('floating-audit-custom-action-text');
      const customIco = document.getElementById('floating-audit-custom-action-icon');
      if (customTxt) customTxt.innerText = actionBtn.text || 'Aprobar';
      if (customIco) customIco.innerText = actionBtn.icon || 'check_circle';
      customBtn.onclick = actionBtn.onClick;
      customBtn.classList.remove('hidden');
      customBtn.classList.add('flex');
      if (doneBtn) {
        doneBtn.innerText = 'Cancelar / Modificar';
        doneBtn.className = "px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/50 text-xs text-on-surface font-sans transition-colors cursor-pointer";
      }
    } else {
      customBtn.classList.add('hidden');
      customBtn.classList.remove('flex');
      if (doneBtn) {
        doneBtn.innerText = 'Listo';
        doneBtn.className = "px-4 py-1.5 rounded-xl bg-primary text-on-primary hover:bg-primary/90 font-semibold text-xs font-sans transition-colors cursor-pointer";
      }
    }
  }

  // Ocultar pill minimizado y mostrar modal
  if (pill) {
    pill.classList.add('hidden');
    pill.classList.remove('flex');
  }
  modal.classList.remove('hidden');

  // Si ya tenemos análisis en memoria y no se pide refresco, mostrarlo directamente
  const cacheKey = `${type}_${targetId}`;
  if (!forceRefresh && accountAiAnalysisCache[cacheKey]) {
    activeFloatingAudit.rawAnalysis = accountAiAnalysisCache[cacheKey];
    renderFloatingAuditContent(activeFloatingAudit.rawAnalysis);
    return;
  }

  // Estado de carga con spinner y estética cyber-finance
  const body = document.getElementById('floating-audit-body');
  if (body) {
    body.innerHTML = `
      <div class="py-12 flex flex-col items-center justify-center gap-3.5 text-center">
        <div class="w-9 h-9 rounded-full border-2 border-primary border-t-transparent animate-spin"></div>
        <div class="flex flex-col gap-1 max-w-sm">
          <span class="text-sm font-semibold text-on-surface">Auditoría en Curso</span>
          <span class="text-xs text-on-surface-variant font-mono">Aura Finance 8B está evaluando las métricas, flujos de caja y reglas fiscales en local...</span>
        </div>
      </div>
    `;
  }

  try {
    const analysisText = await loaderFn();
    activeFloatingAudit.rawAnalysis = analysisText;
    accountAiAnalysisCache[cacheKey] = analysisText;
    renderFloatingAuditContent(analysisText);
  } catch (err) {
    if (body) {
      body.innerHTML = `
        <div class="p-4 bg-error/10 text-error rounded-2xl border border-error/20 text-xs">
          Error conectando con el motor local de IA: ${escapeHtml(err.message)}
        </div>
      `;
    }
  }
};

function renderFloatingAuditContent(markdownText) {
  const body = document.getElementById('floating-audit-body');
  if (!body) return;

  let contentHtml = '';
  if (window.marked && typeof window.marked.parse === 'function') {
    contentHtml = `
      <div class="ai-analysis-rendered prose prose-invert max-w-none text-xs leading-relaxed space-y-2.5">
        ${window.marked.parse(markdownText)}
      </div>
    `;
  } else {
    const formatted = escapeHtml(markdownText)
      .replace(/###\s*(.*)/g, '<h4 class="font-bold text-primary text-sm mt-3 mb-1.5 flex items-center gap-1.5"><span class="material-symbols-outlined text-[16px]">chevron_right</span>$1</h4>')
      .replace(/\*\*(.*?)\*\*/g, '<strong class="text-on-surface font-semibold">$1</strong>')
      .replace(/^\s*-\s*(.*)/gm, '<li class="ml-4 list-disc text-on-surface/90 my-0.5">$1</li>')
      .replace(/\n\n/g, '</p><p class="mt-2 text-on-surface/90">');
    contentHtml = `<div class="text-xs leading-relaxed text-on-surface/90"><p>${formatted}</p></div>`;
  }

  // Si hay calibraciones con 1-clic disponibles para la meta
  let calibrationHtml = '';
  const cal = activeFloatingAudit.calibrations;
  if (cal && (cal.recommended_date || cal.recommended_target)) {
    calibrationHtml = `
      <div id="floating-audit-calibrations-container" class="mt-4 p-4 rounded-2xl bg-surface-container-high/90 border border-primary/35 shadow-md flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-xl bg-primary/20 text-primary flex items-center justify-center border border-primary/30">
              <span class="material-symbols-outlined text-[17px]">auto_fix_high</span>
            </div>
            <div>
              <h5 class="text-xs font-bold text-on-surface">Calibraciones Recomendadas por la IA</h5>
              <span class="text-[10px] text-on-surface-variant font-mono">Modificaciones con 1 clic para hacer la meta 100% alcanzable</span>
            </div>
          </div>
          <span class="text-[9px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/25 font-bold">1-CLIC</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
          ${cal.recommended_date ? `
            <button type="button" onclick="applyGoalCalibrationAction('extend')" class="p-3 rounded-xl bg-surface-container hover:bg-primary/15 border border-outline-variant/60 hover:border-primary/50 text-left flex items-start gap-2.5 transition-all cursor-pointer group shadow-sm">
              <div class="w-8 h-8 rounded-lg bg-primary/15 text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors flex items-center justify-center shrink-0 mt-0.5">
                <span class="material-symbols-outlined text-[18px]">calendar_month</span>
              </div>
              <div class="flex flex-col min-w-0">
                <span class="text-xs font-bold text-on-surface group-hover:text-primary transition-colors">1. Ampliar Fecha Límite</span>
                <span class="text-[10px] font-mono text-on-surface-variant mt-0.5">A ${cal.recommended_months || '~'} meses (${cal.recommended_date})</span>
                <span class="text-[10px] font-mono text-primary font-medium">Cuota: ~€${fmt(cal.recommended_monthly)}/mes</span>
              </div>
            </button>
          ` : ''}

          ${cal.recommended_target ? `
            <button type="button" onclick="applyGoalCalibrationAction('reduce')" class="p-3 rounded-xl bg-surface-container hover:bg-secondary/15 border border-outline-variant/60 hover:border-secondary/50 text-left flex items-start gap-2.5 transition-all cursor-pointer group shadow-sm">
              <div class="w-8 h-8 rounded-lg bg-secondary/15 text-secondary group-hover:bg-secondary group-hover:text-on-secondary transition-colors flex items-center justify-center shrink-0 mt-0.5">
                <span class="material-symbols-outlined text-[18px]">trending_down</span>
              </div>
              <div class="flex flex-col min-w-0">
                <span class="text-xs font-bold text-on-surface group-hover:text-secondary transition-colors">2. Reducir Meta Objetivo</span>
                <span class="text-[10px] font-mono text-on-surface-variant mt-0.5">Ajustar a €${fmt(cal.recommended_target)}</span>
                <span class="text-[10px] font-mono text-secondary font-medium">Mantiene el plazo actual</span>
              </div>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  body.innerHTML = contentHtml + calibrationHtml;
}

window.minimizeFloatingAudit = function() {
  const modal = document.getElementById('modal-floating-audit');
  const pill = document.getElementById('floating-audit-minimized-pill');
  if (modal) modal.classList.add('hidden');
  if (pill && activeFloatingAudit.title) {
    pill.classList.remove('hidden');
    pill.classList.add('flex');
  }
};

window.restoreFloatingAudit = function() {
  const modal = document.getElementById('modal-floating-audit');
  const pill = document.getElementById('floating-audit-minimized-pill');
  if (pill) {
    pill.classList.add('hidden');
    pill.classList.remove('flex');
  }
  if (modal) {
    modal.classList.remove('hidden');
  }
};

window.closeFloatingAudit = function() {
  const modal = document.getElementById('modal-floating-audit');
  const pill = document.getElementById('floating-audit-minimized-pill');
  if (modal) modal.classList.add('hidden');
  if (pill) {
    pill.classList.add('hidden');
    pill.classList.remove('flex');
  }
  const customBtn = document.getElementById('floating-audit-custom-action-btn');
  const doneBtn = document.getElementById('floating-audit-done-btn');
  if (customBtn) {
    customBtn.classList.add('hidden');
    customBtn.classList.remove('flex');
  }
  if (doneBtn) {
    doneBtn.innerText = 'Listo';
    doneBtn.className = "px-4 py-1.5 rounded-xl bg-primary text-on-primary hover:bg-primary/90 font-semibold text-xs font-sans transition-colors cursor-pointer";
  }
  activeFloatingAudit = {
    type: null,
    targetId: null,
    title: '',
    subtitle: '',
    icon: 'psychology',
    badge: 'Aura Finance 8B',
    rawAnalysis: '',
    loaderFn: null,
    chatPrompt: '',
    actionBtn: null,
    calibrations: null
  };
};

window.refreshFloatingAudit = function() {
  if (activeFloatingAudit.loaderFn) {
    openFloatingAudit({
      type: activeFloatingAudit.type,
      targetId: activeFloatingAudit.targetId,
      title: activeFloatingAudit.title,
      subtitle: activeFloatingAudit.subtitle,
      icon: activeFloatingAudit.icon,
      badge: activeFloatingAudit.badge,
      loaderFn: activeFloatingAudit.loaderFn,
      chatPrompt: activeFloatingAudit.chatPrompt,
      forceRefresh: true
    });
  }
};

window.askChatFromFloatingAudit = async function() {
  const rawAnalysis = activeFloatingAudit.rawAnalysis;
  const prompt = activeFloatingAudit.chatPrompt;
  const auditTitle = activeFloatingAudit.title || 'Auditoría IA';
  const auditType = activeFloatingAudit.type || 'gen';
  const auditIcon = activeFloatingAudit.icon || 'psychology';

  if (rawAnalysis) {
    const sessionId = `audit_${auditType}_${Date.now()}`;
    const persona = auditType === 'investment' ? 'inversiones' : (auditType === 'recurrent' ? 'contable' : 'contable');
    const project = 'Auditorías IA';
    const userPrompt = prompt || `Solicito auditoría y diagnóstico estratégico sobre: ${auditTitle}`;

    try {
      const res = await fetch('/api/chat/inject-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          title: `Auditoría: ${auditTitle}`,
          icon: auditIcon,
          persona: persona,
          project: project,
          user_prompt: userPrompt,
          assistant_analysis: rawAnalysis
        })
      });
      const data = await res.json();
      if (data && data.success) {
        closeFloatingAudit();
        switchTab('chat');
        activeSessionId = data.session_id;
        await loadChatSessions();
        await loadChatHistory();
        const chatInput = document.getElementById('chat-input');
        if (chatInput) {
          chatInput.placeholder = `Pregunta cualquier duda sobre la auditoría de ${auditTitle}...`;
          chatInput.focus();
        }
        return;
      }
    } catch (e) {
      console.warn("Fallo inyección de auditoría en chat, usando fallback:", e);
    }
  }

  // Fallback si no había análisis listo todavía
  closeFloatingAudit();
  switchTab('chat');
  setTimeout(() => {
    if (prompt) insertPrompt(prompt);
  }, 250);
};

window.copyFloatingAuditMarkdown = async function() {
  if (!activeFloatingAudit.rawAnalysis) return;
  try {
    await navigator.clipboard.writeText(activeFloatingAudit.rawAnalysis);
    alert('Informe de auditoría copiado al portapapeles.');
  } catch (e) {
    console.error(e);
  }
};

// 1. Auditoría de Cuentas en Popup Flotante
window.auditActiveAccountWithAI = async function(forceRefresh = false) {
  if (!activeAccountId) return;
  const nameEl = document.getElementById('acc-detail-name');
  const balEl = document.getElementById('acc-detail-balance');
  const incEl = document.getElementById('acc-detail-income');
  const expEl = document.getElementById('acc-detail-expense');

  const accName = nameEl ? nameEl.innerText : 'Cuenta';
  const accBal = balEl ? balEl.innerText : '€0,00';
  const accInc = incEl ? incEl.innerText : '€0,00';
  const accExp = expEl ? expEl.innerText : '€0,00';

  const chatPrompt = `Realiza una auditoría forense y asesoramiento integral para mi cuenta "${accName}" (Saldo disponible: ${accBal}, Ingresos este mes: ${accInc}, Gastos este mes: ${accExp}). ¿Cómo va el flujo de caja de esta cuenta, qué riesgos detectas y qué 3 medidas prioritarias debo tomar para optimizar su rendimiento y evitar fugas de capital?`;

  await openFloatingAudit({
    type: 'account',
    targetId: activeAccountId,
    title: `Auditoría: ${accName}`,
    subtitle: `Saldo: ${accBal} • Ingresos: ${accInc} • Gastos: ${accExp}`,
    icon: 'account_balance',
    badge: 'Aura Finance 8B • Cuenta',
    chatPrompt: chatPrompt,
    forceRefresh: forceRefresh,
    loaderFn: async () => {
      const res = await fetch(`/api/accounts/${activeAccountId}/ai-analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data.success && data.analysis) {
        return data.analysis;
      }
      throw new Error(data.error || 'No se pudo generar la auditoría de la cuenta.');
    }
  });
};

// 2. Diagnóstico de Inversión en Popup Flotante
window.auditActiveInvestmentWithAI = async function(forceRefresh = false) {
  if (!currentDetailAsset) return;
  const asset = currentDetailAsset;
  const isProf = (asset.return_pct || 0) >= 0;

  const chatPrompt = `Realiza un informe forense y estratégico institucional completo para mi posición en ${asset.symbol} (${asset.name}). Tengo ${asset.quantity} títulos comprados a un precio medio de €${fmt(asset.avg_buy_price)} (cotización actual €${fmt(asset.current_price)}, rentabilidad acumulada ${isProf ? '+' : ''}${(asset.return_pct || 0).toFixed(1)}%).
Evalúa la fiscalidad en España (no traspasabilidad de ETFs, regla 2 meses), el riesgo divisa y dime si recomiendas comprar DCA, mantener o rebalancear.`;

  await openFloatingAudit({
    type: 'investment',
    targetId: asset.symbol,
    title: `Diagnóstico: ${asset.symbol} (${asset.name})`,
    subtitle: `${asset.asset_type ? asset.asset_type.toUpperCase() : 'ACTIVO'} • Valor: €${fmt(asset.current_val)} • Retorno: ${isProf ? '+' : ''}${(asset.return_pct || 0).toFixed(1)}%`,
    icon: 'candlestick_chart',
    badge: 'Aura Finance 8B • Inversión',
    chatPrompt: chatPrompt,
    forceRefresh: forceRefresh,
    loaderFn: async () => {
      const res = await fetch(`/api/investments/${encodeURIComponent(asset.symbol)}/ai-analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data.success && data.analysis) {
        return data.analysis;
      }
      throw new Error(data.error || 'No se pudo generar el análisis del activo.');
    }
  });
};

window.openTransferWithSource = function() {
  if (activeAccountId) {
    const sel = document.getElementById('transfer-from-account');
    if (sel) sel.value = activeAccountId;
  }
  document.getElementById('modal-transfer')?.classList.remove('hidden');
};

window.openTxWithAccount = function() {
  if (activeAccountId) {
    const sel = document.getElementById('tx-account');
    if (sel) sel.value = activeAccountId;
  }
  document.getElementById('modal-transaction')?.classList.remove('hidden');
};

window.switchAccountTimelineView = function(view) {
  accountTimelineCurrentView = view;
  const pills = document.querySelectorAll('#account-chart-pills button');
  pills.forEach(p => {
    if (p.getAttribute('data-view') === view) {
      p.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary";
    } else {
      p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface";
    }
  });
  if (activeAccountId) {
    loadAccountTimelineChart(view, activeAccountId);
  }
};

async function loadAccountTimelineChart(view, accountId) {
  try {
    const res = await fetch(`/api/timeline?view=${view}&account_id=${accountId}`);
    const data = await res.json();
    renderAccountTimelineChart(data);
  } catch (e) {
    console.error("Error timeline cuenta:", e);
  }
}

function renderAccountTimelineChart(data) {
  const canvas = document.getElementById('accountTimelineChart');
  if (!canvas || !window.Chart) return;
  const ctx = canvas.getContext('2d');

  if (accountChartInstance) {
    accountChartInstance.destroy();
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, 220);
  gradient.addColorStop(0, 'rgba(78, 222, 163, 0.25)');
  gradient.addColorStop(1, 'rgba(78, 222, 163, 0.0)');

  const datasets = [
    {
      label: 'Saldo de Cuenta',
      data: data.net_worth,
      borderColor: '#4edea3',
      backgroundColor: gradient,
      borderWidth: 2.5,
      tension: 0.35,
      fill: true,
      pointBackgroundColor: '#4edea3',
      pointBorderColor: '#0f131c',
      pointRadius: 3
    },
    {
      label: 'Ingresos',
      data: data.income,
      borderColor: '#38bdf8',
      borderWidth: 1.5,
      borderDash: [4, 4],
      pointRadius: 2
    },
    {
      label: 'Gastos',
      data: data.expense,
      borderColor: '#f87171',
      borderWidth: 1.5,
      borderDash: [4, 4],
      pointRadius: 2
    }
  ];

  // Línea de Referencia: Mínimo Deseado o Ritmo Teórico Necesario de la Meta según el momento exacto
  if (activeAccount) {
    const isGoal = activeAccount.type === 'savings';
    const matchingGoal = (allGoals || []).find(g => 
      (g.title && activeAccount.name && g.title.toLowerCase() === activeAccount.name.toLowerCase()) ||
      (isGoal && g.title && activeAccount.name && (activeAccount.name.toLowerCase().includes(g.title.toLowerCase()) || g.title.toLowerCase().includes(activeAccount.name.toLowerCase())))
    );
    const targetAmt = (matchingGoal ? parseFloat(matchingGoal.target_amount) : 0) || parseFloat(activeAccount.goal_amount) || 0;

    if (isGoal && targetAmt > 0) {
      // Cálculo del ritmo teórico progresivo necesario en cada fecha de la gráfica
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const startDt = (matchingGoal && matchingGoal.created_at) ? new Date(matchingGoal.created_at) : new Date(currentYear, 0, 1);
      const targetDt = (matchingGoal && matchingGoal.target_date) ? new Date(matchingGoal.target_date) : new Date(currentYear, 11, 31);
      const t0 = startDt.getTime();
      const t1 = targetDt.getTime() > t0 ? targetDt.getTime() : (t0 + 365 * 86400000);
      const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

      const pacingData = (data.labels || []).map(label => {
        let labelDate = new Date();
        if (accountTimelineCurrentView === 'daily') {
          const dayNum = parseInt(label) || 1;
          labelDate = new Date(currentYear, currentMonth - 1, dayNum);
        } else if (accountTimelineCurrentView === 'monthly') {
          const mIdx = monthNames.indexOf(label);
          labelDate = new Date(currentYear, (mIdx >= 0 ? mIdx + 1 : currentMonth), 0);
        } else if (accountTimelineCurrentView === 'annual') {
          const yr = parseInt(label) || currentYear;
          labelDate = new Date(yr, 11, 31);
        }

        const t = labelDate.getTime();
        const fraction = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
        return Math.round(targetAmt * fraction * 100) / 100;
      });

      datasets.push({
        label: `Ritmo Teórico Meta (€${fmt(targetAmt)})`,
        data: pacingData,
        borderColor: '#2dd4bf',
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderDash: [5, 4],
        pointRadius: 2,
        pointHoverRadius: 4,
        pointBackgroundColor: '#2dd4bf',
        fill: false,
        tension: 0.1
      });
    } else if (parseFloat(activeAccount.goal_amount) > 0) {
      const minVal = parseFloat(activeAccount.goal_amount);
      datasets.push({
        label: `Mínimo de Seguridad (€${fmt(minVal)})`,
        data: (data.labels || []).map(() => minVal),
        borderColor: '#fbbf24',
        borderWidth: 1.5,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        tension: 0
      });
    }
  }

  accountChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { boxWidth: 8, boxHeight: 8, font: { family: 'JetBrains Mono', size: 9 }, color: '#8e9099' }
        },
        tooltip: {
          backgroundColor: 'rgba(15, 19, 28, 0.95)',
          callbacks: { label: (ctx) => ` ${ctx.dataset.label}: €${fmt(ctx.parsed.y)}` }
        }
      },
      scales: {
        x: { grid: { color: 'rgba(255, 255, 255, 0.03)' }, ticks: { color: '#8e9099', font: { family: 'JetBrains Mono', size: 9 } } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.03)' }, ticks: { color: '#8e9099', font: { family: 'JetBrains Mono', size: 9 }, callback: (v) => '€' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v) } }
      }
    }
  });
}

// --- 8. Modales y Operaciones CRUD ---
function initModals() {
  const modalTx = document.getElementById('modal-transaction');
  const btnOpenTx1 = document.getElementById('btn-open-tx-modal');
  const btnOpenTx2 = document.getElementById('btn-open-tx-modal-2');
  const btnCloseTx = document.getElementById('btn-close-tx-modal');
  const formTx = document.getElementById('form-transaction');
  let txType = 'expense';

  const btnExpense = document.getElementById('tx-type-expense');
  const btnIncome = document.getElementById('tx-type-income');

  if (btnExpense && btnIncome) {
    btnExpense.addEventListener('click', () => {
      txType = 'expense';
      btnExpense.className = "flex-1 py-2 rounded-xl bg-error/20 text-error border border-error/40 font-medium text-xs transition-all";
      btnIncome.className = "flex-1 py-2 rounded-xl bg-surface-container text-on-surface-variant hover:text-on-surface font-medium text-xs transition-all";
    });
    btnIncome.addEventListener('click', () => {
      txType = 'income';
      btnIncome.className = "flex-1 py-2 rounded-xl bg-primary/20 text-primary border border-primary/40 font-medium text-xs transition-all";
      btnExpense.className = "flex-1 py-2 rounded-xl bg-surface-container text-on-surface-variant hover:text-on-surface font-medium text-xs transition-all";
    });
  }

  [btnOpenTx1, btnOpenTx2].forEach(btn => {
    if (btn) btn.addEventListener('click', () => modalTx.classList.remove('hidden'));
  });
  if (btnCloseTx) btnCloseTx.addEventListener('click', () => modalTx.classList.add('hidden'));

  if (formTx) {
    formTx.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = parseFloat(document.getElementById('tx-amount').value);
      const accountId = parseInt(document.getElementById('tx-account').value);
      const category = document.getElementById('tx-category').value;
      const description = document.getElementById('tx-desc').value;

      try {
        const res = await fetch('/api/transactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            account_id: accountId,
            type: txType,
            amount: amount,
            category: category,
            description: description
          })
        });
        if (res.ok) {
          modalTx.classList.add('hidden');
          formTx.reset();
          await loadAllData();
          if (activeAccountId) openAccountDetail(activeAccountId);
        }
      } catch (err) {
        alert("Error guardando movimiento: " + err.message);
      }
    });
  }

  // Modal Activo de Inversión (Alta Inteligente y Automatizada)
  const modalInv = document.getElementById('modal-investment');
  const btnOpenInv1 = document.getElementById('btn-open-asset-modal');
  const btnOpenInv2 = document.getElementById('btn-open-asset-modal-2');
  const btnCloseInv = document.getElementById('btn-close-asset-modal');
  const formInv = document.getElementById('form-investment');

  [btnOpenInv1, btnOpenInv2].forEach(btn => {
    if (btn) btn.addEventListener('click', () => openInvestmentModal());
  });
  if (btnCloseInv) btnCloseInv.addEventListener('click', () => closeInvestmentModal());

  if (formInv) {
    formInv.addEventListener('submit', async (e) => {
      e.preventDefault();
      const symbol = document.getElementById('inv-symbol').value.trim().toUpperCase();
      const name = document.getElementById('inv-name').value.trim() || symbol;
      const assetType = document.getElementById('inv-type').value;
      const qty = parseFloat(document.getElementById('inv-qty').value);
      const buyPrice = parseFloat(document.getElementById('inv-buy-price').value);
      const currentPrice = parseFloat(document.getElementById('inv-current-price').value) || buyPrice;
      const target = parseFloat(document.getElementById('inv-target').value) || 0;
      const accountId = document.getElementById('inv-charge-account')?.value || null;
      const purchaseDate = document.getElementById('inv-purchase-date')?.value || null;

      if (!symbol || isNaN(qty) || qty <= 0 || isNaN(buyPrice) || buyPrice <= 0) {
        alert("Por favor completa un símbolo válido, cantidad y precio de compra mayores a 0.");
        return;
      }

      const submitBtn = document.getElementById('btn-save-investment');
      const originalText = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="material-symbols-outlined text-[18px] animate-spin">sync</span><span>Guardando en cartera...</span>';
      }

      try {
        const res = await fetch('/api/investments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            symbol: symbol,
            name: name,
            asset_type: assetType,
            quantity: qty,
            avg_buy_price: buyPrice,
            current_price: currentPrice,
            allocation_target: target,
            account_id: accountId ? parseInt(accountId) : null,
            purchase_date: purchaseDate
          })
        });
        const data = await res.json();
        if (data && data.success) {
          closeInvestmentModal();
          formInv.reset();
          await loadAllData();
          if (data.is_update) {
            alert(`✅ Se ha actualizado y promediado la posición de ${symbol} en tu cartera.`);
          }
        } else {
          alert("Error guardando activo: " + (data?.error || "Error desconocido"));
        }
      } catch (err) {
        alert("Error guardando activo: " + err.message);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }
      }
    });
  }

  // Modal Nueva Cuenta
  const modalAcc = document.getElementById('modal-account');
  const btnOpenAcc = document.getElementById('btn-open-account-modal');
  const btnCloseAcc = document.getElementById('btn-close-account-modal');
  const formAcc = document.getElementById('form-account');
  const accTypeSel = document.getElementById('acc-type');
  const stdFields = document.getElementById('acc-standard-fields');
  const goalFields = document.getElementById('acc-goal-fields');
  const btnSubmitIcon = document.getElementById('btn-submit-account-icon');
  const btnSubmitText = document.getElementById('btn-submit-account-text');

  function updateAccountModalFields() {
    if (!accTypeSel) return;
    const isSavings = accTypeSel.value === 'savings';
    if (stdFields) stdFields.classList.toggle('hidden', isSavings);
    if (goalFields) {
      goalFields.classList.toggle('hidden', !isSavings);
      goalFields.classList.toggle('flex', isSavings);
    }
    if (btnSubmitIcon && btnSubmitText) {
      if (isSavings) {
        btnSubmitIcon.innerText = 'psychology';
        btnSubmitText.innerText = 'Auditar Viabilidad & Crear Meta';
      } else {
        btnSubmitIcon.innerText = 'check';
        btnSubmitText.innerText = 'Crear Cuenta';
      }
    }
  }

  if (accTypeSel) {
    accTypeSel.addEventListener('change', updateAccountModalFields);
  }

  if (btnOpenAcc) {
    btnOpenAcc.addEventListener('click', () => {
      updateAccountModalFields();
      modalAcc.classList.remove('hidden');
    });
  }
  if (btnCloseAcc) btnCloseAcc.addEventListener('click', () => modalAcc.classList.add('hidden'));

  if (formAcc) {
    formAcc.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('acc-name').value.trim();
      const type = document.getElementById('acc-type').value;
      const balance = parseFloat(document.getElementById('acc-balance').value) || 0;

      if (type === 'savings') {
        const target = parseFloat(document.getElementById('acc-goal-target').value);
        const targetDate = document.getElementById('acc-goal-date').value;
        if (isNaN(target) || target <= 0) {
          alert("Introduce un importe objetivo válido para la meta.");
          return;
        }

        let monthsLeft = 12;
        if (targetDate) {
          const dTarget = new Date(targetDate);
          const dNow = new Date();
          const diffMonths = (dTarget.getFullYear() - dNow.getFullYear()) * 12 + (dTarget.getMonth() - dNow.getMonth());
          monthsLeft = Math.max(1, diffMonths);
        }
        const pendingAmount = Math.max(0, target - balance);
        const monthlyNeeded = monthsLeft > 0 ? (pendingAmount / monthsLeft) : pendingAmount;

        const chatPrompt = `He diseñado la siguiente meta de ahorro: "${name}" (Objetivo: €${fmt(target)}, Aporte inicial: €${fmt(balance)}, Plazo estimado: ${targetDate || 'Sin fecha'}, Esfuerzo necesario: ~€${fmt(monthlyNeeded)}/mes). Analiza si es un objetivo realista frente a mis ingresos y gastos reales, evalúa riesgos de estrés financiero y dame tu veredicto.`;

        // Lanzar popup de auditoría con botón de visto bueno
        await openFloatingAudit({
          type: 'goal',
          targetId: 'feasibility_new_meta',
          title: `Test de Viabilidad IA: ${name}`,
          subtitle: `Meta: €${fmt(target)} • Inicial: €${fmt(balance)} • Cuota: ~€${fmt(monthlyNeeded)}/mes`,
          icon: 'psychology',
          badge: 'Aura Finance 8B • Test Previo a Creación',
          chatPrompt: chatPrompt,
          forceRefresh: true,
          actionBtn: {
            text: 'Dar Visto Bueno & Crear Meta',
            icon: 'verified',
            onClick: async () => {
              try {
                // 1. Obtener valores finales (pueden haber sido calibrados con 1 clic)
                const finalTarget = parseFloat(document.getElementById('acc-goal-target').value) || target;
                const finalDate = document.getElementById('acc-goal-date').value || targetDate || null;

                // 2. Crear la cuenta bancaria de categoría savings
                const accRes = await fetch('/api/accounts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: name,
                    type: 'savings',
                    balance: balance,
                    interest_rate: 0,
                    goal_amount: finalTarget
                  })
                });
                const accData = await accRes.json();
                if (!accData.success) throw new Error(accData.error || 'Error al crear la cuenta');

                // 3. Crear el objetivo en goals
                const goalRes = await fetch('/api/goals', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: name,
                    target_amount: finalTarget,
                    current_amount: balance,
                    target_date: finalDate,
                    category: 'Ahorro / Metas',
                    icon: 'flag',
                    color: '#4edea3'
                  })
                });
                const goalData = await goalRes.json();

                // 4. Cerrar modales y actualizar
                modalAcc.classList.add('hidden');
                formAcc.reset();
                updateAccountModalFields();
                closeFloatingAudit();
                await loadAllData();
                alert(`¡Meta y cuenta "${name}" creadas con éxito con el visto bueno de la IA!`);
              } catch (err) {
                alert("Error al crear meta y cuenta: " + err.message);
              }
            }
          },
          loaderFn: async () => {
            const res = await fetch('/api/goals/ai-feasibility-test', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: name,
                target_amount: target,
                current_amount: balance,
                target_date: targetDate,
                category: 'Ahorro / Metas'
              })
            });
            const data = await res.json();
            if (data.success && data.analysis) {
              if (data.recommended_date || data.recommended_target) {
                activeFloatingAudit.calibrations = {
                  recommended_months: data.recommended_months,
                  recommended_date: data.recommended_date,
                  recommended_monthly: data.recommended_monthly,
                  recommended_target: data.recommended_target,
                  onApplyExtend: async (newDate, newMonths, newMonthly) => {
                    const dateInp = document.getElementById('acc-goal-date');
                    if (dateInp) dateInp.value = newDate;
                    const sub = document.getElementById('floating-audit-subtitle');
                    if (sub) sub.innerText = `Meta: €${fmt(parseFloat(document.getElementById('acc-goal-target').value) || target)} • Inicial: €${fmt(balance)} • Cuota: ~€${fmt(newMonthly)}/mes (${newDate})`;
                  },
                  onApplyReduce: async (newTarget) => {
                    const targetInp = document.getElementById('acc-goal-target');
                    if (targetInp) targetInp.value = newTarget;
                    const sub = document.getElementById('floating-audit-subtitle');
                    if (sub) sub.innerText = `Meta calibrada: €${fmt(newTarget)} • Inicial: €${fmt(balance)} (${document.getElementById('acc-goal-date').value || 'Sin fecha'})`;
                  }
                };
              }
              return data.analysis;
            }
            throw new Error(data.error || 'No se pudo generar el test de viabilidad con la IA local.');
          }
        });
        return;
      }

      // Cuenta estándar (no meta)
      const tae = parseFloat(document.getElementById('acc-tae').value) || 0;
      const goal = parseFloat(document.getElementById('acc-goal').value) || 0;

      try {
        const res = await fetch('/api/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name,
            type: type,
            balance: balance,
            interest_rate: tae,
            goal_amount: goal
          })
        });
        if (res.ok) {
          modalAcc.classList.add('hidden');
          formAcc.reset();
          updateAccountModalFields();
          await loadAllData();
        }
      } catch (err) {
        alert("Error creando cuenta: " + err.message);
      }
    });
  }
}

// Modal Editar Cuenta Existente (Título, Icono, Color y Categoría de Uso)
const ACCOUNT_PALETTE = [
  '#4edea3', // Esmeralda / Menta
  '#38bdf8', // Azul Cielo
  '#d0bcff', // Lavanda / Púrpura
  '#fbbf24', // Ámbar / Oro
  '#f87171', // Coral / Rojo
  '#80d5d4', // Teal suave
  '#f472b6', // Rosa
  '#a78bfa'  // Violeta
];

window.openEditAccountModal = function(accountId) {
  const acc = (allAccounts || []).find(a => Number(a.id) === Number(accountId));
  if (!acc) return;

  document.getElementById('edit-acc-id').value = acc.id;
  document.getElementById('edit-acc-name').value = acc.name || '';
  document.getElementById('edit-acc-type').value = acc.type || 'checking';
  document.getElementById('edit-acc-balance').value = parseFloat(acc.balance) || 0;
  document.getElementById('edit-acc-tae').value = parseFloat(acc.interest_rate) || 0;
  document.getElementById('edit-acc-goal').value = parseFloat(acc.goal_amount) || 0;
  const editGoalLabel = document.getElementById('edit-acc-goal-label');
  if (editGoalLabel) {
    editGoalLabel.innerText = acc.type === 'savings' ? 'Importe Objetivo (€)' : 'Saldo Mínimo (€)';
  }
  const editTypeSel = document.getElementById('edit-acc-type');
  if (editTypeSel) {
    editTypeSel.onchange = () => {
      if (editGoalLabel) {
        editGoalLabel.innerText = editTypeSel.value === 'savings' ? 'Importe Objetivo (€)' : 'Saldo Mínimo (€)';
      }
    };
  }
  document.getElementById('edit-acc-icon').value = acc.icon || 'account_balance';
  document.getElementById('edit-acc-color').value = acc.color || '#4edea3';

  // Configurar grid de iconos
  const iconGrid = document.getElementById('edit-acc-icons-grid');
  if (iconGrid) {
    const activeIcon = acc.icon || 'account_balance';
    iconGrid.querySelectorAll('button').forEach(btn => {
      const btnIcon = btn.getAttribute('data-icon');
      if (btnIcon === activeIcon) {
        btn.className = "p-2 rounded-lg bg-primary/20 text-primary border border-primary flex items-center justify-center cursor-pointer";
      } else {
        btn.className = "p-2 rounded-lg hover:bg-surface-container-high flex items-center justify-center text-on-surface border border-outline-variant/40 cursor-pointer";
      }
      btn.onclick = () => {
        document.getElementById('edit-acc-icon').value = btnIcon;
        iconGrid.querySelectorAll('button').forEach(b => {
          b.className = b.getAttribute('data-icon') === btnIcon
            ? "p-2 rounded-lg bg-primary/20 text-primary border border-primary flex items-center justify-center cursor-pointer"
            : "p-2 rounded-lg hover:bg-surface-container-high flex items-center justify-center text-on-surface border border-outline-variant/40 cursor-pointer";
        });
      };
    });
  }

  // Configurar barra de colores
  const colorBar = document.getElementById('edit-acc-colors-bar');
  if (colorBar) {
    colorBar.innerHTML = '';
    const activeColor = (acc.color || '#4edea3').toLowerCase();
    ACCOUNT_PALETTE.forEach(c => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = c.toLowerCase() === activeColor;
      btn.className = `w-7 h-7 rounded-full cursor-pointer transition-all ${isSelected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container scale-110' : 'hover:scale-110'}`;
      btn.style.backgroundColor = c;
      btn.onclick = () => {
        document.getElementById('edit-acc-color').value = c;
        colorBar.querySelectorAll('button').forEach(b => {
          const match = b.style.backgroundColor === btn.style.backgroundColor;
          b.className = `w-7 h-7 rounded-full cursor-pointer transition-all ${match ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container scale-110' : 'hover:scale-110'}`;
        });
      };
      colorBar.appendChild(btn);
    });
  }

  document.getElementById('modal-edit-account')?.classList.remove('hidden');
};

window.closeEditAccountModal = function() {
  document.getElementById('modal-edit-account')?.classList.add('hidden');
};

function initEditAccountModal() {
  const form = document.getElementById('form-edit-account');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const accId = document.getElementById('edit-acc-id').value;
      const payload = {
        name: document.getElementById('edit-acc-name').value.trim(),
        type: document.getElementById('edit-acc-type').value,
        balance: parseFloat(document.getElementById('edit-acc-balance').value) || 0,
        interest_rate: parseFloat(document.getElementById('edit-acc-tae').value) || 0,
        goal_amount: parseFloat(document.getElementById('edit-acc-goal').value) || 0,
        icon: document.getElementById('edit-acc-icon').value || 'account_balance',
        color: document.getElementById('edit-acc-color').value || '#4edea3'
      };

      try {
        const res = await fetch(`/api/accounts/${accId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          closeEditAccountModal();
          await loadAllData();
          if (activeAccountId && Number(activeAccountId) === Number(accId)) {
            openAccountDetail(accId);
          }
        } else {
          alert("Error actualizando cuenta: " + (data.error || "Desconocido"));
        }
      } catch (err) {
        alert("Error de conexión al actualizar cuenta: " + err.message);
      }
    });
  }
}

// Modal Transferencia entre Cuentas
function initTransferModal() {
  const modalTransfer = document.getElementById('modal-transfer');
  const btnOpen = document.getElementById('btn-open-transfer-modal');
  const btnClose = document.getElementById('btn-close-transfer-modal');
  const form = document.getElementById('form-transfer');

  if (btnOpen) btnOpen.addEventListener('click', () => modalTransfer.classList.remove('hidden'));
  if (btnClose) btnClose.addEventListener('click', () => modalTransfer.classList.add('hidden'));

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fromAcc = parseInt(document.getElementById('transfer-from-account').value);
      const toAcc = parseInt(document.getElementById('transfer-to-account').value);
      const amount = parseFloat(document.getElementById('transfer-amount').value);
      const desc = document.getElementById('transfer-desc').value.trim();

      if (fromAcc === toAcc) {
        alert("La cuenta origen y destino deben ser distintas.");
        return;
      }

      try {
        const res = await fetch('/api/transfers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from_account_id: fromAcc,
            to_account_id: toAcc,
            amount: amount,
            description: desc
          })
        });

        if (res.ok) {
          modalTransfer.classList.add('hidden');
          form.reset();
          await loadAllData();
          if (activeAccountId) openAccountDetail(activeAccountId);
        } else {
          const err = await res.json();
          alert("Error en transferencia: " + (err.error || "Datos inválidos"));
        }
      } catch (err) {
        alert("Error en transferencia: " + err.message);
      }
    });
  }
}

window.deleteTransaction = async function(id) {
  if (!confirm("¿Deseas eliminar este movimiento contable?")) return;
  try {
    await fetch(`/api/transactions/${id}`, { method: 'DELETE' });
    await loadAllData();
    if (activeAccountId) openAccountDetail(activeAccountId);
    const modal = document.getElementById('modal-all-transactions');
    if (modal && !modal.classList.contains('hidden')) {
      renderModalTransactions();
    }
  } catch (err) {
    alert("Error eliminando movimiento: " + err.message);
  }
};

// --- Modal de Historial Completo de Movimientos (Bóveda y Cuenta) ---
let modalTxContext = 'all'; // 'all' o un ID de cuenta numérico
let modalTxContextName = '';
let modalTxFilter = 'all'; // 'all', 'expense', 'income', 'transfer'
let modalTxSearchQuery = '';

window.openAllTransactionsModal = function(context = 'all', accountName = '') {
  modalTxContext = context;
  modalTxContextName = accountName;
  modalTxFilter = 'all';
  modalTxSearchQuery = '';

  const titleEl = document.getElementById('modal-all-txs-title');
  const subtitleEl = document.getElementById('modal-all-txs-subtitle');
  const searchInput = document.getElementById('modal-tx-search');

  if (searchInput) searchInput.value = '';

  if (context === 'all') {
    if (titleEl) titleEl.innerText = 'Todos los Movimientos de la Bóveda';
    if (subtitleEl) subtitleEl.innerText = 'Historial completo de todas las cuentas';
  } else {
    if (titleEl) titleEl.innerText = `Movimientos: ${accountName || 'Cuenta'}`;
    if (subtitleEl) subtitleEl.innerText = 'Historial completo de esta cuenta';
  }

  const pills = document.querySelectorAll('#modal-tx-filter-pills button');
  pills.forEach(p => {
    if (p.getAttribute('data-filter') === 'all') {
      p.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary transition-colors cursor-pointer";
    } else {
      p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer";
    }
  });

  renderModalTransactions();
  document.getElementById('modal-all-transactions')?.classList.remove('hidden');
};

window.closeAllTransactionsModal = function() {
  document.getElementById('modal-all-transactions')?.classList.add('hidden');
};

window.setModalTxFilter = function(filter) {
  modalTxFilter = filter;
  const pills = document.querySelectorAll('#modal-tx-filter-pills button');
  pills.forEach(p => {
    if (p.getAttribute('data-filter') === filter) {
      p.className = "px-2.5 py-1 rounded-lg font-medium bg-primary/20 text-primary transition-colors cursor-pointer";
    } else {
      p.className = "px-2.5 py-1 rounded-lg font-medium text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer";
    }
  });
  renderModalTransactions();
};

window.filterModalTransactions = function() {
  const searchInput = document.getElementById('modal-tx-search');
  modalTxSearchQuery = (searchInput ? searchInput.value : '').toLowerCase().trim();
  renderModalTransactions();
};

function renderModalTransactions() {
  const tbody = document.getElementById('modal-tx-tbody');
  const countLabel = document.getElementById('modal-tx-summary-count');
  if (!tbody) return;
  tbody.innerHTML = '';

  let list = allTransactions || [];
  if (modalTxContext !== 'all') {
    list = list.filter(t => Number(t.account_id) === Number(modalTxContext));
  }

  if (modalTxFilter === 'expense') list = list.filter(t => t.type === 'expense' && t.category !== 'Transferencia');
  if (modalTxFilter === 'income') list = list.filter(t => t.type === 'income' && t.category !== 'Transferencia');
  if (modalTxFilter === 'transfer') list = list.filter(t => t.category === 'Transferencia');

  if (modalTxSearchQuery) {
    list = list.filter(t => {
      const desc = (t.description || '').toLowerCase();
      const cat = (t.category || '').toLowerCase();
      const acc = (t.account_name || '').toLowerCase();
      const amt = String(t.amount || '');
      return desc.includes(modalTxSearchQuery) ||
             cat.includes(modalTxSearchQuery) ||
             acc.includes(modalTxSearchQuery) ||
             amt.includes(modalTxSearchQuery);
    });
  }

  if (countLabel) {
    countLabel.innerText = `${list.length} movimiento(s) encontrado(s)`;
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-xs text-on-surface-variant">No se encontraron movimientos con los filtros aplicados.</td></tr>`;
    return;
  }

  list.forEach(tx => {
    const isTransfer = tx.category === 'Transferencia';
    const isIncome = tx.type === 'income';
    const sign = isTransfer ? '⇄ ' : (isIncome ? '+' : '-');
    const color = isTransfer ? 'text-secondary' : (isIncome ? 'text-primary' : 'text-error font-semibold');
    const icon = isTransfer ? 'sync_alt' : (isIncome ? 'south_west' : 'shopping_bag');
    const iconBg = isTransfer ? 'bg-secondary/15 text-secondary' : (isIncome ? 'bg-primary/15 text-primary' : 'bg-error/15 text-error');

    const tr = document.createElement('tr');
    tr.className = "hover:bg-surface-container-high/40 transition-colors";
    tr.innerHTML = `
      <td class="py-2.5 px-3 min-w-0">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-6 h-6 rounded-lg ${iconBg} flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[13px]">${icon}</span>
          </div>
          <span class="text-xs font-medium text-on-surface truncate max-w-[200px] lg:max-w-[280px]" title="${escapeHtml(tx.description || tx.category)}">${escapeHtml(tx.description || tx.category)}</span>
        </div>
      </td>
      <td class="py-2.5 px-3 text-xs text-on-surface-variant font-mono whitespace-nowrap w-28 truncate" title="${escapeHtml(tx.account_name || 'Bóveda')}">${escapeHtml(tx.account_name || 'Bóveda')}</td>
      <td class="py-2.5 px-3 whitespace-nowrap w-32">
        <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant/60 text-on-surface inline-block truncate max-w-[120px]">
          ${escapeHtml(tx.category)}
        </span>
      </td>
      <td class="py-2.5 px-3 text-xs text-on-surface-variant font-mono whitespace-nowrap w-24 text-center" title="${tx.date}">${formatCompactDate(tx.date) || tx.date}</td>
      <td class="py-2.5 px-3 text-right font-mono text-xs font-semibold ${color} whitespace-nowrap w-32">
        ${sign}€${fmt(tx.amount)}
      </td>
      <td class="py-2.5 px-2 text-center w-12 whitespace-nowrap">
        <button onclick="deleteTransaction(${tx.id})" class="p-1 text-on-surface-variant hover:text-error transition-colors rounded cursor-pointer" title="Eliminar movimiento">
          <span class="material-symbols-outlined text-[16px]">delete</span>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

window.deleteInvestment = async function(id) {
  if (!confirm("¿Deseas eliminar esta posición de inversión de tu cartera?")) return;
  try {
    await fetch(`/api/investments/${id}`, { method: 'DELETE' });
    await loadAllData();
    closeInvestmentDetail();
  } catch (err) {
    alert("Error eliminando inversión: " + err.message);
  }
};

window.deleteAccount = async function(id) {
  if (!confirm("¿Deseas eliminar esta cuenta o depósito? Todos sus movimientos asociados también serán eliminados permanentemente sin dejar restos.")) return;
  try {
    const res = await fetch(`/api/accounts/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      await loadAllData();
      closeAccountDetail();
    } else {
      alert("Error eliminando cuenta: " + (data.error || 'Desconocido'));
    }
  } catch (err) {
    alert("Error eliminando cuenta: " + err.message);
  }
};

// --- 9. Pestaña de Ajustes & Gestión de Bóveda ---
function initSettingsTab() {
  const btnSaveModel = document.getElementById('btn-save-model');
  if (btnSaveModel) {
    btnSaveModel.addEventListener('click', async () => {
      const model = document.getElementById('setting-model-select').value;
      try {
        const res = await fetch('/api/model', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model })
        });
        if (res.ok) {
          alert(`Modelo ${model} activado para todas las inferencias.`);
          await loadAllData();
        }
      } catch (e) {
        alert("Error activando modelo: " + e.message);
      }
    });
  }

  const formSettings = document.getElementById('form-vault-settings');
  if (formSettings) {
    formSettings.addEventListener('submit', async (e) => {
      e.preventDefault();
      const userName = document.getElementById('setting-user-name').value.trim();
      const currency = document.getElementById('setting-currency').value;
      const emergencyMonths = document.getElementById('setting-emergency-months').value;

      try {
        await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_name: userName,
            currency: currency,
            emergency_months: emergencyMonths
          })
        });
        alert("Parámetros guardados con éxito.");
        await loadAllData();
      } catch (e) {
        alert("Error guardando ajustes: " + e.message);
      }
    });
  }

  const btnWipe = document.getElementById('btn-wipe-data');
  if (btnWipe) {
    btnWipe.addEventListener('click', async () => {
      if (!confirm("⚠️ ¿Estás seguro de que deseas vaciar todos los datos de simulación?\n\nEsta acción borrará las cuentas, inversiones y movimientos de prueba para que puedas empezar desde cero con tus datos reales.")) return;
      try {
        await fetch('/api/settings/reset', { method: 'POST' });
        alert("Bóveda vaciada correctamente. Ahora puedes dar de alta tus cuentas reales.");
        await loadAllData();
      } catch (e) {
        alert("Error al vaciar datos: " + e.message);
      }
    });
  }

  const btnSeed = document.getElementById('btn-seed-demo');
  if (btnSeed) {
    btnSeed.addEventListener('click', async () => {
      if (!confirm("¿Deseas restaurar los datos de simulación y ejemplo?")) return;
      try {
        await fetch('/api/settings/seed-demo', { method: 'POST' });
        alert("Datos de simulación restaurados.");
        await loadAllData();
      } catch (e) {
        alert("Error restaurando demo: " + e.message);
      }
    });
  }

  const btnExport = document.getElementById('btn-export-backup');
  if (btnExport) {
    btnExport.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/backup/export');
        const backupData = await res.json();
        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Aura_Vault_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } catch (e) {
        alert("Error exportando copia de seguridad: " + e.message);
      }
    });
  }

  const inputImport = document.getElementById('input-import-backup');
  if (inputImport) {
    inputImport.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm(`¿Restaurar la copia de seguridad desde "${file.name}"? Los datos actuales serán sustituidos.`)) return;

      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const json = JSON.parse(evt.target.result);
          const res = await fetch('/api/backup/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(json)
          });
          if (res.ok) {
            alert("Copia de seguridad restaurada correctamente.");
            await loadAllData();
          } else {
            alert("Error al importar el archivo JSON.");
          }
        } catch (err) {
          alert("Error leyendo archivo de backup: " + err.message);
        }
      };
      reader.readAsText(file);
    });
  }
}

window.loadSystemBackupsList = async function() {
  const container = document.getElementById('system-backups-list');
  if (!container) return;

  try {
    const res = await fetch('/api/system/backups');
    const data = await res.json();
    if (!data.success || !data.backups || data.backups.length === 0) {
      container.innerHTML = `<span class="text-on-surface-variant/70 italic text-[10px]">No hay copias .db aún en database/backups/</span>`;
      return;
    }

    container.innerHTML = data.backups.slice(0, 4).map(b => {
      const typeBadge = b.is_manual
        ? `<span class="text-[9px] font-mono px-1 py-0.2 rounded bg-secondary/15 text-secondary border border-secondary/25">Manual</span>`
        : `<span class="text-[9px] font-mono px-1 py-0.2 rounded bg-primary/10 text-primary border border-primary/20">Diario</span>`;
      return `
        <div class="flex items-center justify-between py-1 border-b border-outline-variant/20 last:border-0">
          <div class="flex items-center gap-1.5 truncate">
            ${typeBadge}
            <span class="text-on-surface font-mono text-[11px] truncate" title="${b.filename}">${b.filename}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0 text-[10px] text-on-surface-variant">
            <span>${b.size_kb} KB</span>
            <span class="text-on-surface-variant/60">${b.modified.split(' ')[0]}</span>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<span class="text-error text-[10px]">Error cargando copias: ${err.message}</span>`;
  }
};

window.triggerManualDbBackup = async function() {
  try {
    const res = await fetch('/api/system/backup', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      if (typeof showToast === 'function') {
        showToast(`Copia física creada: ${data.filename} (${data.size_kb} KB)`, 'success');
      } else {
        alert(`Copia física creada con éxito:\n${data.filename} (${data.size_kb} KB)`);
      }
      await window.loadSystemBackupsList();
    } else {
      alert("Error creando backup: " + (data.error || 'Error desconocido'));
    }
  } catch (err) {
    alert("Error en la solicitud de backup: " + err.message);
  }
};

// --- 10. Quick AI Drawer (`local_quick_ai`) ---
function initQuickAI() {
  const drawer = document.getElementById('quick-ai-drawer');
  const btnClose = document.getElementById('btn-close-quick-ai');
  const btnTrigger1 = document.getElementById('btn-open-quick-ai-sidebar');
  const form = document.getElementById('form-quick-ai');
  const input = document.getElementById('input-quick-ai');

  const toggleDrawer = () => {
    if (drawer.classList.contains('translate-x-full')) {
      drawer.classList.remove('translate-x-full');
      updateQuickAIScreen(currentScreen);
      setTimeout(() => input?.focus(), 150);
    } else {
      drawer.classList.add('translate-x-full');
    }
  };

  if (btnTrigger1) btnTrigger1.addEventListener('click', toggleDrawer);
  if (btnClose) btnClose.addEventListener('click', toggleDrawer);

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const query = input.value.trim();
      if (!query) return;

      appendQuickAIMessage('user', query);
      input.value = '';

      const loadingId = appendQuickAIMessage('assistant', '<span class="animate-pulse">Consultando Aura-Finance 8B...</span>');

      try {
        const res = await fetch('/api/quick-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: query,
            screen: currentScreen
          })
        });
        const data = await res.json();
        const msgEl = document.getElementById(loadingId);
        if (msgEl) {
          msgEl.innerHTML = parseSimpleMarkdown(data.reply || "Sin respuesta.");
        }
      } catch (err) {
        const msgEl = document.getElementById(loadingId);
        if (msgEl) msgEl.innerText = "Error: " + err.message;
      }
    });
  }
}

function updateQuickAIScreen(screen) {
  const badge = document.getElementById('quick-ai-screen-badge');
  const chipsContainer = document.getElementById('quick-ai-chips');
  if (badge) {
    badge.innerText = screen.charAt(0).toUpperCase() + screen.slice(1);
  }
  if (!chipsContainer) return;
  chipsContainer.innerHTML = '';

  const promptChips = {
    'dashboard': ['¿Cuál es mi tasa de ahorro?', '¿Liquidez vs Inversiones?', 'Auditoría rápida de gastos'],
    'inversiones': ['¿Cuál es mi activo más rentable?', 'Simular rebalanceo Bogleheads', '¿Tengo riesgo de concentración?'],
    'cuentas': ['¿Cuánto me da el depósito al 3.25%?', 'Comprobar fondo de emergencia', '¿En qué categoría gasto más?'],
    'chat': ['Auditar patrimonio global', 'Plan de aportación mensual DCA'],
    'ajustes': ['¿Cómo optimizar mi modelo local?', 'Buenas prácticas de seguridad']
  };

  const list = promptChips[screen] || promptChips['dashboard'];
  list.forEach(txt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = "text-[10px] font-mono px-2 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors border border-outline-variant/40 text-left truncate";
    btn.innerText = txt;
    btn.onclick = () => {
      const input = document.getElementById('input-quick-ai');
      if (input) {
        input.value = txt;
        document.getElementById('form-quick-ai').dispatchEvent(new Event('submit'));
      }
    };
    chipsContainer.appendChild(btn);
  });
}

function appendQuickAIMessage(role, content) {
  const container = document.getElementById('quick-ai-messages');
  if (!container) return;
  const msgId = 'qmsg_' + Date.now();
  const div = document.createElement('div');
  div.id = msgId;

  if (role === 'user') {
    div.className = "self-end max-w-[85%] bg-primary/15 text-primary border border-primary/30 p-2.5 rounded-xl rounded-tr-none text-xs";
    div.innerText = content;
  } else {
    div.className = "self-start max-w-[95%] bg-surface-container text-on-surface border border-outline-variant/50 p-2.5 rounded-xl rounded-tl-none text-xs leading-relaxed space-y-1";
    div.innerHTML = content;
  }
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return msgId;
}

// --- 11. Atajos Globales ---
function initShortcuts() {
  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'q' || e.key === 'Q')) {
      e.preventDefault();
      const drawer = document.getElementById('quick-ai-drawer');
      if (drawer) {
        drawer.classList.toggle('translate-x-full');
        if (!drawer.classList.contains('translate-x-full')) {
          document.getElementById('input-quick-ai')?.focus();
        }
      }
    }
    if (e.key === 'Escape') {
      const floatAudit = document.getElementById('modal-floating-audit');
      if (floatAudit && !floatAudit.classList.contains('hidden')) {
        minimizeFloatingAudit();
        return;
      }
      const aiHelp = document.getElementById('modal-ai-help');
      if (aiHelp && !aiHelp.classList.contains('hidden')) {
        closeAiHelpModal();
        return;
      }
    }
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      const globalSearch = document.getElementById('global-search-input');
      if (globalSearch) globalSearch.focus();
    }
  });
}

// --- 12. Chat IA Local Central (Con Proyectos, Desplegables, Copiar y Reformular) ---
function initChat() {
  const input = document.getElementById('chat-input');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Auto-ajustar altura suavemente manteniendo alineación centrada
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });
  }

  loadChatHistory();
}

window.onPersonaDropdownChange = function(val) {
  selectRole(val);
};

window.toggleRoleDropdownMenu = function() {
  const menu = document.getElementById('custom-role-menu');
  const arrow = document.getElementById('custom-role-arrow');
  if (!menu) return;
  const isHidden = menu.classList.contains('hidden');
  if (isHidden) {
    menu.classList.remove('hidden');
    if (arrow) arrow.classList.add('rotate-180');
  } else {
    menu.classList.add('hidden');
    if (arrow) arrow.classList.remove('rotate-180');
  }
};

window.selectRole = function(roleKey) {
  currentPersona = roleKey;
  const menu = document.getElementById('custom-role-menu');
  const arrow = document.getElementById('custom-role-arrow');
  if (menu) menu.classList.add('hidden');
  if (arrow) arrow.classList.remove('rotate-180');

  const roleMeta = {
    'auto': { label: 'Auto-Detect Inteligente', icon: 'bolt', color: 'text-secondary' },
    'contable': { label: 'Contable Personal', icon: 'receipt_long', color: 'text-primary' },
    'inversiones': { label: 'Broker & Inversiones', icon: 'trending_up', color: 'text-sky-400' },
    'fiscal': { label: 'Estratega Fiscal IRPF', icon: 'gavel', color: 'text-amber-400' },
    'general': { label: 'General / Macro', icon: 'public', color: 'text-teal-400' }
  };

  const meta = roleMeta[roleKey] || roleMeta['auto'];
  const iconEl = document.getElementById('custom-role-icon');
  const labelEl = document.getElementById('custom-role-label');
  if (iconEl) {
    iconEl.innerText = meta.icon;
    iconEl.className = `material-symbols-outlined text-[16px] ${meta.color}`;
  }
  if (labelEl) labelEl.innerText = meta.label;

  const headerLabel = document.getElementById('active-persona-label');
  if (headerLabel) {
    headerLabel.innerText = meta.label.split(' ')[0];
  }

  const sel = document.getElementById('chat-persona-dropdown');
  if (sel && sel.value !== roleKey) sel.value = roleKey;
};

// Listener global para cerrar desplegable al hacer clic fuera
document.addEventListener('click', (e) => {
  const container = document.getElementById('custom-role-dropdown-container');
  const menu = document.getElementById('custom-role-menu');
  const arrow = document.getElementById('custom-role-arrow');
  if (container && !container.contains(e.target) && menu && !menu.classList.contains('hidden')) {
    menu.classList.add('hidden');
    if (arrow) arrow.classList.remove('rotate-180');
  }
});

function populateProjectsDropdown() {
  const dropdown = document.getElementById('chat-project-dropdown');
  if (!dropdown) return;
  dropdown.innerHTML = '';

  if (!allProjects || allProjects.length === 0) {
    allProjects = [{ id: 'proj_general', name: 'General' }];
  }

  allProjects.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.innerText = `📁 ${p.name}`;
    if (p.name === currentProject) opt.selected = true;
    dropdown.appendChild(opt);
  });
}

window.onProjectDropdownChange = function(val) {
  currentProject = val;
  const tag = document.getElementById('chat-active-project-name');
  if (tag) tag.innerText = val;
};

// Carga de Sesiones y Árbol de Proyectos
async function loadChatSessions() {
  try {
    const [sessRes, projRes] = await Promise.all([
      fetch('/api/chat/sessions'),
      fetch('/api/chat/projects')
    ]);
    allSessions = await sessRes.json();
    allProjects = await projRes.json();
    if (!allProjects || allProjects.length === 0) {
      allProjects = [{ id: 'proj_general', name: 'General' }];
    }

    renderChatProjectsTree();

    const active = allSessions.find(s => s.id === activeSessionId);
    if (active) {
      const headerTitle = document.getElementById('chat-header-title');
      const headerIcon = document.getElementById('chat-header-icon');
      const activeProjName = document.getElementById('chat-active-project-name');
      if (headerTitle) headerTitle.innerText = active.title || 'Aura FinLLM';
      if (headerIcon) headerIcon.innerText = active.icon || 'smart_toy';
      if (activeProjName) {
        if (active.project && active.project.trim() !== '') {
          activeProjName.innerText = active.project;
        } else {
          activeProjName.innerText = 'Chat Individual';
        }
      }
      currentProject = active.project || '';
      if (active.persona) selectRole(active.persona);
    }
  } catch (err) {
    console.warn("Error cargando sesiones y proyectos:", err);
  }
}

// Renderizar el árbol organizado de Proyectos y Chats Individuales
function renderChatProjectsTree() {
  const container = document.getElementById('chat-projects-tree');
  if (!container) return;
  container.innerHTML = '';

  // 1. Separar sesiones entre proyectos y chats individuales
  const projectGroups = {};
  allProjects.forEach(p => {
    projectGroups[p.name] = [];
  });

  const individualSessions = [];

  allSessions.forEach(s => {
    const pName = (s.project || '').trim();
    if (pName && projectGroups[pName]) {
      projectGroups[pName].push(s);
    } else {
      individualSessions.push(s);
    }
  });

  // 2. Sección: Carpetas y Proyectos
  const projectsWrapper = document.createElement('div');
  projectsWrapper.className = "flex flex-col gap-1.5";

  allProjects.forEach(p => {
    const pName = p.name;
    const sessionsInProj = projectGroups[pName] || [];
    const isCollapsed = collapsedProjects[pName] === true;

    const folderWrap = document.createElement('div');
    folderWrap.className = "flex flex-col rounded-xl transition-all select-none";
    folderWrap.setAttribute('data-project', pName);

    // HTML5 Drag and Drop - Drop Zone sobre Carpeta
    folderWrap.ondragover = (e) => handleProjectDragOver(e, pName);
    folderWrap.ondragleave = (e) => handleProjectDragLeave(e);
    folderWrap.ondrop = (e) => handleProjectDrop(e, pName);
    folderWrap.addEventListener('drop', (e) => handleProjectDrop(e, pName));

    // Cabecera limpia y estilizada de la Carpeta
    const header = document.createElement('div');
    header.className = "flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-surface-container/40 hover:bg-surface-container/80 cursor-pointer group transition-all";
    header.innerHTML = `
      <div class="flex items-center gap-1.5 flex-1 min-w-0" onclick="toggleProjectCollapse('${escapeHtml(pName)}')">
        <span class="material-symbols-outlined text-[15px] text-on-surface-variant group-hover:text-primary transition-transform duration-200 ${isCollapsed ? '' : 'rotate-90'}">chevron_right</span>
        <span class="material-symbols-outlined text-[17px] ${isCollapsed ? 'text-on-surface-variant' : 'text-primary'}">${isCollapsed ? 'folder' : 'folder_open'}</span>
        <span class="text-xs font-semibold text-on-surface truncate">${escapeHtml(pName)}</span>
        <span class="text-[10px] font-mono text-on-surface-variant/70 px-1.5 py-0.2 rounded-full bg-surface-container-high">${sessionsInProj.length}</span>
      </div>
      <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onclick="event.stopPropagation(); openEditProjectModal('${p.id}', '${escapeHtml(pName)}')" class="p-1 text-on-surface-variant hover:text-primary rounded transition-colors" title="Renombrar carpeta">
          <span class="material-symbols-outlined text-[14px]">edit</span>
        </button>
        <button onclick="event.stopPropagation(); deleteProjectAction('${p.id}', '${escapeHtml(pName)}')" class="p-1 text-on-surface-variant hover:text-error rounded transition-colors" title="Eliminar carpeta">
          <span class="material-symbols-outlined text-[14px]">delete</span>
        </button>
      </div>
    `;

    // Rama o sub-árbol de chats de la carpeta
    const listBody = document.createElement('div');
    listBody.className = `ml-3 pl-2.5 my-1 border-l border-outline-variant/40 flex flex-col gap-1 transition-all ${isCollapsed ? 'hidden' : ''}`;

    if (sessionsInProj.length === 0) {
      listBody.innerHTML = `
        <div class="py-1.5 px-2 text-[11px] text-on-surface-variant/40 italic flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[14px]">drive_file_move</span>
          <span>Carpeta vacía (arrastra aquí)</span>
        </div>
      `;
    } else {
      sessionsInProj.forEach(s => {
        listBody.appendChild(createChatItemEl(s));
      });
    }

    folderWrap.appendChild(header);
    folderWrap.appendChild(listBody);
    projectsWrapper.appendChild(folderWrap);
  });

  container.appendChild(projectsWrapper);

  // 3. Sección: Chats Individuales (Sin Proyecto)
  const individualSection = document.createElement('div');
  individualSection.className = "flex flex-col gap-1.5 pt-3 mt-1 border-t border-outline-variant/40";

  const indHeader = document.createElement('div');
  indHeader.className = "flex items-center justify-between px-1 text-on-surface-variant select-none";
  indHeader.innerHTML = `
    <span class="text-[10px] font-mono uppercase tracking-wider font-bold flex items-center gap-1 text-on-surface-variant">
      <span class="material-symbols-outlined text-[14px] text-secondary">forum</span>
      <span>Chats Individuales</span>
    </span>
    <span class="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-surface-container-high">${individualSessions.length}</span>
  `;
  individualSection.appendChild(indHeader);

  // Drop zone para sacar un chat de un proyecto y dejarlo como Individual
  const indDropZone = document.createElement('div');
  indDropZone.id = "individual-chats-dropzone";
  indDropZone.className = "flex flex-col gap-1 rounded-xl transition-all p-0.5";
  indDropZone.ondragover = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    indDropZone.classList.add('ring-2', 'ring-secondary', 'bg-secondary/10');
  };
  indDropZone.ondragleave = (e) => {
    indDropZone.classList.remove('ring-2', 'ring-secondary', 'bg-secondary/10');
  };
  indDropZone.ondrop = async (e) => {
    e.preventDefault();
    indDropZone.classList.remove('ring-2', 'ring-secondary', 'bg-secondary/10');
    const sessionId = e.dataTransfer.getData('text/plain') || draggedSessionId;
    if (!sessionId) return;
    await handleProjectDrop(e, '');
  };

  if (individualSessions.length === 0) {
    indDropZone.innerHTML = `
      <div class="py-2 px-2 text-[11px] text-on-surface-variant/40 italic flex items-center gap-1.5">
        <span class="material-symbols-outlined text-[14px]">chat_bubble_outline</span>
        <span>Sin chats sueltos. Pulsa "+ Nueva Conversación"</span>
      </div>
    `;
  } else {
    individualSessions.forEach(s => {
      indDropZone.appendChild(createChatItemEl(s));
    });
  }

  individualSection.appendChild(indDropZone);
  container.appendChild(individualSection);
}

function createChatItemEl(s) {
  const isActive = s.id === activeSessionId;
  const chatItem = document.createElement('div');
  chatItem.draggable = true;
  chatItem.ondragstart = (e) => handleChatDragStart(e, s.id);
  chatItem.ondragend = (e) => handleChatDragEnd(e);

  chatItem.className = `w-full px-2.5 py-2 rounded-lg text-xs transition-all flex items-center justify-between group cursor-grab active:cursor-grabbing ${
    isActive 
      ? 'bg-primary/15 text-primary font-medium border border-primary/30 shadow-xs' 
      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface border border-transparent'
  }`;

  chatItem.innerHTML = `
    <div class="flex items-center gap-2 truncate flex-1 cursor-pointer min-w-0" onclick="switchChatSession('${s.id}')">
      <span class="material-symbols-outlined text-[16px] shrink-0 ${isActive ? 'text-primary' : 'text-on-surface-variant/80'}">${s.icon || 'chat_bubble'}</span>
      <span class="truncate font-sans">${escapeHtml(s.title || 'Consulta')}</span>
    </div>
    <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1">
      <button onclick="event.stopPropagation(); openEditChatModal('${s.id}')" class="p-1 text-on-surface-variant/70 hover:text-primary rounded transition-colors" title="Editar título o icono">
        <span class="material-symbols-outlined text-[14px]">edit</span>
      </button>
      <button onclick="event.stopPropagation(); deleteChatSessionAction('${s.id}')" class="p-1 text-on-surface-variant/70 hover:text-error rounded transition-colors" title="Eliminar">
        <span class="material-symbols-outlined text-[14px]">delete</span>
      </button>
    </div>
  `;
  return chatItem;
}

window.toggleProjectCollapse = function(projectName) {
  collapsedProjects[projectName] = !collapsedProjects[projectName];
  renderChatProjectsTree();
};

// Handlers de Arrastre (Drag and Drop)
window.handleChatDragStart = function(e, sessionId) {
  draggedSessionId = sessionId;
  e.dataTransfer.setData('text/plain', sessionId);
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.classList.add('opacity-40');
};

window.handleChatDragEnd = function(e) {
  e.currentTarget.classList.remove('opacity-40');
};

window.handleProjectDragOver = function(e, projectName) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const target = e.currentTarget;
  target.classList.add('ring-2', 'ring-primary', 'bg-primary/10', 'rounded-xl');
};

window.handleProjectDragLeave = function(e) {
  const target = e.currentTarget;
  target.classList.remove('ring-2', 'ring-primary', 'bg-primary/10', 'rounded-xl');
};

window.handleProjectDrop = async function(e, projectName) {
  e.preventDefault();
  const target = e.currentTarget;
  target.classList.remove('ring-2', 'ring-primary', 'bg-primary/10', 'rounded-xl');

  const sessionId = e.dataTransfer.getData('text/plain') || draggedSessionId;
  if (!sessionId) return;

  try {
    await fetch(`/api/chat/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: projectName })
    });
    if (sessionId === activeSessionId) {
      currentProject = projectName;
      const tag = document.getElementById('chat-active-project-name');
      if (tag) tag.innerText = projectName;
    }
    await loadChatSessions();
  } catch (err) {
    console.error("Error moviendo chat a proyecto:", err);
  }
};

// Modal: Editar Conversación (Título, Icono y Proyecto)
window.openEditChatModal = function(sessionId) {
  const s = allSessions.find(x => x.id === sessionId);
  if (!s) return;

  document.getElementById('edit-chat-id').value = s.id;
  document.getElementById('edit-chat-title').value = s.title || '';
  
  const selProj = document.getElementById('edit-chat-project');
  if (selProj) {
    selProj.innerHTML = '<option value="">-- Sin Proyecto (Chat Individual) --</option>';
    allProjects.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.innerText = `📁 ${p.name}`;
      if (p.name === (s.project || '')) opt.selected = true;
      selProj.appendChild(opt);
    });
  }

  const currentIcon = s.icon || 'smart_toy';
  document.getElementById('edit-chat-selected-icon').value = currentIcon;
  highlightSelectedChatIcon(currentIcon);

  document.getElementById('modal-edit-chat')?.classList.remove('hidden');
};

function highlightSelectedChatIcon(iconName) {
  const grid = document.getElementById('edit-chat-icons-grid');
  if (!grid) return;
  const btns = grid.querySelectorAll('button');
  btns.forEach(btn => {
    if (btn.getAttribute('data-icon') === iconName) {
      btn.className = "p-2 rounded-lg bg-primary/20 border-2 border-primary flex items-center justify-center text-primary";
    } else {
      btn.className = "p-2 rounded-lg hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant border border-transparent";
    }
  });
}

function initChatEditModal() {
  const modal = document.getElementById('modal-edit-chat');
  const btnClose = document.getElementById('btn-close-edit-chat-modal');
  const form = document.getElementById('form-edit-chat');
  const grid = document.getElementById('edit-chat-icons-grid');

  if (btnClose && modal) {
    btnClose.addEventListener('click', () => modal.classList.add('hidden'));
  }

  if (grid) {
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const icon = btn.getAttribute('data-icon');
      if (icon) {
        document.getElementById('edit-chat-selected-icon').value = icon;
        highlightSelectedChatIcon(icon);
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sessionId = document.getElementById('edit-chat-id').value;
      const title = document.getElementById('edit-chat-title').value.trim();
      const project = document.getElementById('edit-chat-project').value;
      const icon = document.getElementById('edit-chat-selected-icon').value;

      try {
        await fetch(`/api/chat/sessions/${sessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, project, icon })
        });
        modal.classList.add('hidden');
        await loadChatSessions();
      } catch (err) {
        alert("Error actualizando conversación: " + err.message);
      }
    });
  }
}

// Modal: Gestión de Proyectos / Carpetas
window.openNewProjectModal = function() {
  document.getElementById('project-edit-id').value = '';
  document.getElementById('modal-project-title').innerText = "Nuevo Proyecto";
  document.getElementById('project-name-input').value = '';
  document.getElementById('modal-project')?.classList.remove('hidden');
};

window.openEditProjectModal = function(projectId, projectName) {
  document.getElementById('project-edit-id').value = projectId;
  document.getElementById('modal-project-title').innerText = "Renombrar Proyecto";
  document.getElementById('project-name-input').value = projectName;
  document.getElementById('modal-project')?.classList.remove('hidden');
};

function initProjectModal() {
  const modal = document.getElementById('modal-project');
  const btnClose = document.getElementById('btn-close-project-modal');
  const form = document.getElementById('form-project');

  if (btnClose && modal) {
    btnClose.addEventListener('click', () => modal.classList.add('hidden'));
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('project-edit-id').value;
      const name = document.getElementById('project-name-input').value.trim();
      if (!name) return;

      try {
        if (id) {
          await fetch(`/api/chat/projects/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
          });
        } else {
          await fetch('/api/chat/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
          });
        }
        modal.classList.add('hidden');
        await loadChatSessions();
      } catch (err) {
        alert("Error guardando proyecto: " + err.message);
      }
    });
  }
}

window.deleteProjectAction = async function(projectId, projectName) {
  if (!confirm(`¿Eliminar la carpeta "${projectName}"?\n\nLas conversaciones no se borrarán: pasarán a ser Chats Individuales.`)) return;

  try {
    await fetch(`/api/chat/projects/${projectId}`, { method: 'DELETE' });
    await loadChatSessions();
  } catch (err) {
    alert("Error eliminando carpeta: " + err.message);
  }
};

window.switchChatSession = function(sessionId) {
  activeSessionId = sessionId;
  loadChatSessions();
  loadChatHistory();
};

window.startNewChatSession = async function() {
  const sessionId = 'session_' + Date.now();
  try {
    await fetch('/api/chat/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: sessionId,
        title: 'Nueva Consulta',
        persona: currentPersona,
        icon: 'smart_toy',
        project: ''
      })
    });
    activeSessionId = sessionId;
    await loadChatSessions();
    const container = document.getElementById('chat-messages-scroll');
    if (container) container.innerHTML = '';
    appendChatMessage('assistant', '¡Hola! He abierto una nueva sesión privada. ¿En qué aspecto de tus finanzas o inversiones te gustaría profundizar hoy?');
  } catch (e) {
    console.error("Error creando sesión:", e);
  }
};

window.renameChatSessionPrompt = function() {
  openEditChatModal(activeSessionId);
};

window.changeChatIconPrompt = function() {
  openEditChatModal(activeSessionId);
};

window.deleteChatSessionAction = async function(sessionId) {
  if (!confirm("¿Deseas eliminar permanentemente esta conversación de la bóveda?")) return;
  try {
    await fetch(`/api/chat/sessions/${sessionId}`, { method: 'DELETE' });
    if (activeSessionId === sessionId) {
      activeSessionId = 'welcome_session';
    }
    await loadChatSessions();
    await loadChatHistory();
  } catch (e) {
    alert("Error eliminando chat: " + e.message);
  }
};

async function loadChatHistory() {
  try {
    const res = await fetch(`/api/chat/messages?session_id=${activeSessionId}`);
    const messages = await res.json();
    const container = document.getElementById('chat-messages-scroll');
    if (!container) return;
    container.innerHTML = '';

    if (messages.length === 0) {
      appendChatMessage('assistant', `
        ¡Hola! Soy tu asistente financiero y patrimonial local con motor **Aura-Finance 8B**.
        Tengo acceso a tus cuentas, inversiones y objetivos para ayudarte a planificar tu futuro económico con total privacidad y rigor.
      `);
      return;
    }

    messages.forEach(m => {
      appendChatMessage(m.role, m.content);
    });
  } catch (err) {
    console.warn("No se pudo cargar historial de chat:", err);
  }
}

window.insertPrompt = function(promptText) {
  switchTab('chat');
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = promptText;
    input.focus();
  }
};

window.sendMessage = async function() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  let text = input.value.trim();
  if (!text && !currentAttachedDocument) return;

  lastUserMessageText = text;

  let attachedDocForRequest = currentAttachedDocument;
  let userDisplayMessage = text;

  if (attachedDocForRequest) {
    userDisplayMessage = `📎 **[Archivo adjunto: ${attachedDocForRequest.filename}]**\n` + (text || "¿Puedes analizar y auditar detalladamente los datos de este documento?");
    if (!text) text = "¿Puedes analizar y auditar detalladamente los datos de este documento adjunto?";
    removeAttachedDocument();
  }

  input.value = '';

  let effectivePersona = currentPersona;
  if (currentPersona === 'auto') {
    try {
      const detectRes = await fetch('/api/auto-detect-persona', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const detectData = await detectRes.json();
      effectivePersona = detectData.persona;
      const label = document.getElementById('active-persona-label');
      if (label) label.innerText = `Auto: ${detectData.name || effectivePersona}`;
    } catch (e) {
      effectivePersona = 'general';
    }
  }

  // Recoger skills activas en la interfaz
  const activeSkills = [];
  if (document.getElementById('skill-tax-toggle')?.checked) activeSkills.push('tax_spain');
  if (document.getElementById('skill-math-toggle')?.checked) activeSkills.push('math_finance');
  if (document.getElementById('skill-budget-toggle')?.checked) activeSkills.push('treasury_budget');
  if (document.getElementById('skill-fundamental-toggle')?.checked) activeSkills.push('fundamental_analysis');

  appendChatMessage('user', userDisplayMessage);

  const startTime = Date.now();
  const streamId = 'stream_' + startTime;
  appendChatMessage('assistant', `
    <span class="animate-pulse text-on-surface-variant text-xs flex items-center gap-2">
      <span class="h-2 w-2 rounded-full bg-primary animate-ping"></span>
      Iniciando inferencia local en GPU...
    </span>
  `, streamId);

  const contentBox = document.getElementById(streamId);
  const scrollContainer = document.getElementById('chat-messages-scroll');

  if (window.Notification && Notification.permission === 'default') {
    try { Notification.requestPermission(); } catch (e) {}
  }

  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: activeSessionId,
        message: text,
        persona: effectivePersona,
        skills: activeSkills,
        attached_document: attachedDocForRequest
      })
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';
    let tokenCount = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.replace('data: ', '').trim());
            if (data.token) {
              fullText += data.token;
              tokenCount++;
              if (contentBox) {
                contentBox.innerHTML = renderEnhancedMarkdown(fullText);
              }
              if (scrollContainer) scrollContainer.scrollTop = scrollContainer.scrollHeight;
            }
          } catch (e) {
            // Ignorar
          }
        }
      }
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const speed = elapsed > 0 ? Math.round(tokenCount / elapsed) : tokenCount;

    // Actualizar pie del mensaje con telemetría y botones de copiar/reformular
    const metaBox = contentBox?.parentElement?.querySelector('.chat-msg-meta');
    if (metaBox) {
      metaBox.innerHTML = `
        <div class="flex items-center justify-between w-full pt-1.5 border-t border-outline-variant/30 text-[10px] font-mono text-on-surface-variant">
          <span class="text-primary font-semibold">⚡ ${elapsed}s • ${speed} tok/s • RTX 5060</span>
          <div class="flex items-center gap-2">
            <button onclick="copyMsgText('${streamId}')" class="hover:text-primary transition-colors flex items-center gap-0.5">
              <span class="material-symbols-outlined text-[13px]">content_copy</span>
              <span>Copiar</span>
            </button>
            <button onclick="regenerateLastResponse()" class="hover:text-secondary transition-colors flex items-center gap-0.5">
              <span class="material-symbols-outlined text-[13px]">refresh</span>
              <span>Reformular</span>
            </button>
          </div>
        </div>
      `;
    }

    loadChatSessions();

    // Detección y ejecución automática de tool_call si la IA emitió una directiva
    if (fullText.includes(':::tool_call')) {
      try {
        const match = fullText.match(/:::tool_call\s*(\{.*?\})\s*:::/s);
        if (match && match[1]) {
          const callObj = JSON.parse(match[1]);
          // 1. Limpiar el bloque crudo :::tool_call del texto del mensaje para una estética impecable
          const cleanMarkdown = fullText.replace(/:::tool_call\s*(\{.*?\})\s*:::/s, '').trim();
          if (contentBox) contentBox.innerHTML = marked.parse(cleanMarkdown);
          // 2. Procesar la herramienta y renderizar la tarjeta interactiva
          processChatToolCall(callObj, contentBox);
        }
      } catch(e) {
        console.warn("Tool call parse error:", e);
      }
    }

    // Notificación de escritorio si el usuario está en otra pestaña o ventana minimizada
    if (document.hidden || currentScreen !== 'chat') {
      const unreadDot = document.getElementById('chat-tab-unread-dot');
      if (unreadDot) unreadDot.classList.remove('hidden');

      if (window.Notification && Notification.permission === 'granted') {
        try {
          const previewText = fullText.slice(0, 120).replace(/[#*`|]/g, '').trim();
          const notif = new Notification("Aura Vault • Asistente IA", {
            body: previewText || "Tu respuesta y análisis financiero están listos.",
            icon: "/assets/icon.png"
          });
          notif.onclick = () => {
            window.focus();
            switchTab('chat');
          };
        } catch (e) {
          console.log("Notificación ignorada:", e);
        }
      }
    }
  } catch (err) {
    if (contentBox) {
      contentBox.innerHTML = `<span class="text-error font-semibold">Error al conectar con el motor local: ${err.message}</span>`;
    }
  }
};

window.copyMsgText = function(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const text = el.innerText;
  navigator.clipboard.writeText(text).then(() => {
    alert("Respuesta copiada al portapapeles.");
  });
};

window.regenerateLastResponse = function() {
  if (!lastUserMessageText) return;
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = lastUserMessageText;
    sendMessage();
  }
};

function appendChatMessage(role, content, customId = null) {
  const container = document.getElementById('chat-messages-scroll');
  if (!container) return;

  const wrapper = document.createElement('div');
  const isUser = role === 'user';
  const msgId = customId || 'msg_' + Date.now();

  if (isUser) {
    wrapper.className = "flex items-start justify-end gap-2.5 max-w-4xl ml-auto w-full";
    wrapper.innerHTML = `
      <div class="flex flex-col items-end gap-1 max-w-[85%]">
        <div class="p-3.5 rounded-2xl rounded-tr-none bg-surface-container text-on-surface border border-outline-variant/60 text-sm leading-relaxed shadow-sm">
          ${escapeHtml(content)}
        </div>
        <span class="text-[10px] font-mono text-on-surface-variant flex items-center gap-1">
          <span>Tú</span> • <span class="material-symbols-outlined text-[12px] text-primary">done_all</span>
        </span>
      </div>
      <div class="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs shrink-0 mt-1">
        A
      </div>
    `;
  } else {
    wrapper.className = "flex items-start gap-3 w-full";
    wrapper.innerHTML = `
      <div class="w-8 h-8 rounded-full bg-secondary/15 border border-secondary/30 flex items-center justify-center text-secondary shrink-0 mt-1">
        <span class="material-symbols-outlined text-[18px]">smart_toy</span>
      </div>
      <div class="flex flex-col gap-1 w-full min-w-0">
        <div class="p-4 rounded-2xl rounded-tl-none bg-surface-container-low border border-outline-variant/60 text-on-surface text-sm leading-relaxed shadow-sm flex flex-col gap-2 w-full chat-msg-content overflow-x-auto" id="${msgId}">
          <div>${customId ? content : renderEnhancedMarkdown(content)}</div>
        </div>
        <div class="chat-msg-meta px-1">
          <span class="text-[10px] font-mono text-on-surface-variant">
            <strong class="text-primary font-semibold">Aura-Finance 8B</strong> • RTX 5060 8GB
          </span>
        </div>
      </div>
    `;
  }

  container.appendChild(wrapper);
  container.scrollTop = container.scrollHeight;
}

// Adjuntos en Chat y Lector de Documentos Financieros (PDF, CSV, Excel, TXT)
function initFileAttachment() {
  const fileInput = document.getElementById('chat-file-input');
  if (!fileInput) return;

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const badge = document.getElementById('chat-attached-doc-badge');
    const nameEl = document.getElementById('chat-attached-doc-name');
    const detailsEl = document.getElementById('chat-attached-doc-details');
    const iconEl = document.getElementById('chat-attached-doc-icon');

    if (badge && nameEl && detailsEl) {
      badge.classList.remove('hidden');
      badge.classList.add('flex');
      nameEl.innerText = file.name;
      detailsEl.innerText = '(Extrayendo datos estructurados...)';
      if (iconEl) iconEl.innerText = 'sync';
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      const resp = await fetch('/api/chat/parse-document', {
        method: 'POST',
        body: formData
      });
      const res = await resp.json();

      if (res.success) {
        currentAttachedDocument = res;
        let desc = 'Listo para auditoría';
        if (res.file_type === 'pdf') desc = `${res.pages} pág(s) leídas`;
        else if (res.file_type === 'csv') desc = `${res.total_rows} filas estructuradas`;
        else if (res.file_type === 'excel') desc = `${res.sheets?.length || 1} hoja(s) analizadas`;

        if (detailsEl) detailsEl.innerText = `(${desc})`;
        if (iconEl) {
          if (res.file_type === 'pdf') iconEl.innerText = 'picture_as_pdf';
          else if (res.file_type === 'csv' || res.file_type === 'excel') iconEl.innerText = 'table_chart';
          else iconEl.innerText = 'description';
        }
      } else {
        alert('No se pudo procesar el documento: ' + (res.error || 'Formato incompatible'));
        removeAttachedDocument();
      }
    } catch (err) {
      alert('Error de conexión al extraer el documento: ' + err.message);
      removeAttachedDocument();
    }
  });
}

window.removeAttachedDocument = function() {
  currentAttachedDocument = null;
  const fileInput = document.getElementById('chat-file-input');
  if (fileInput) fileInput.value = '';
  const badge = document.getElementById('chat-attached-doc-badge');
  if (badge) {
    badge.classList.add('hidden');
    badge.classList.remove('flex');
  }
};

// --- 13. Buscador Global Funcional ---
function initGlobalSearch() {
  const input = document.getElementById('global-search-input');
  if (!input) return;

  let resultsBox = document.getElementById('global-search-results');
  if (!resultsBox) {
    resultsBox = document.createElement('div');
    resultsBox.id = 'global-search-results';
    resultsBox.className = "absolute left-0 top-12 w-80 bg-surface-container-low border border-outline-variant/60 rounded-2xl p-2 shadow-2xl z-50 flex flex-col gap-1 hidden max-h-96 overflow-y-auto";
    const searchContainer = input.closest('.relative') || input.parentElement || document.body;
    searchContainer.appendChild(resultsBox);
  }

  input.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (!q) {
      resultsBox.classList.add('hidden');
      return;
    }

    const matchesAcc = allAccounts.filter(a => a.name.toLowerCase().includes(q));
    const matchesInv = allInvestments.filter(i => i.symbol.toLowerCase().includes(q) || i.name.toLowerCase().includes(q));
    const matchesTx = allTransactions.filter(t => (t.description && t.description.toLowerCase().includes(q)) || (t.category && t.category.toLowerCase().includes(q))).slice(0, 5);

    if (matchesAcc.length === 0 && matchesInv.length === 0 && matchesTx.length === 0) {
      resultsBox.innerHTML = `<div class="p-3 text-xs text-on-surface-variant text-center">Sin resultados para "${escapeHtml(q)}"</div>`;
      resultsBox.classList.remove('hidden');
      return;
    }

    resultsBox.innerHTML = '';

    if (matchesAcc.length > 0) {
      resultsBox.innerHTML += `<span class="text-[10px] font-mono text-on-surface-variant uppercase px-2 pt-1 font-semibold">Cuentas</span>`;
      matchesAcc.forEach(a => {
        const item = document.createElement('div');
        item.className = "p-2 rounded-xl hover:bg-surface-container text-xs cursor-pointer flex justify-between items-center";
        item.innerHTML = `
          <span class="text-on-surface font-medium">${escapeHtml(a.name)}</span>
          <span class="text-primary font-mono">€${fmt(a.balance)}</span>
        `;
        item.onclick = () => {
          resultsBox.classList.add('hidden');
          input.value = '';
          switchTab('cuentas');
          openAccountDetail(a.id);
        };
        resultsBox.appendChild(item);
      });
    }

    if (matchesInv.length > 0) {
      resultsBox.innerHTML += `<span class="text-[10px] font-mono text-on-surface-variant uppercase px-2 pt-1 font-semibold">Inversiones</span>`;
      matchesInv.forEach(i => {
        const item = document.createElement('div');
        item.className = "p-2 rounded-xl hover:bg-surface-container text-xs cursor-pointer flex justify-between items-center";
        item.innerHTML = `
          <div class="flex flex-col">
            <span class="text-on-surface font-medium">${escapeHtml(i.symbol)}</span>
            <span class="text-[10px] text-on-surface-variant">${escapeHtml(i.name)}</span>
          </div>
          <span class="text-primary font-mono">€${fmt(i.current_val)}</span>
        `;
        item.onclick = () => {
          resultsBox.classList.add('hidden');
          input.value = '';
          switchTab('inversiones');
          openInvestmentDetail(i.symbol);
        };
        resultsBox.appendChild(item);
      });
    }

    if (matchesTx.length > 0) {
      resultsBox.innerHTML += `<span class="text-[10px] font-mono text-on-surface-variant uppercase px-2 pt-1 font-semibold">Movimientos</span>`;
      matchesTx.forEach(t => {
        const item = document.createElement('div');
        item.className = "p-2 rounded-xl hover:bg-surface-container text-xs cursor-pointer flex justify-between items-center";
        item.innerHTML = `
          <div class="flex flex-col">
            <span class="text-on-surface font-medium">${escapeHtml(t.description || t.category)}</span>
            <span class="text-[10px] text-on-surface-variant font-mono">${t.date}</span>
          </div>
          <span class="font-mono ${t.type === 'income' ? 'text-primary' : 'text-on-surface'}">€${fmt(t.amount)}</span>
        `;
        item.onclick = () => {
          resultsBox.classList.add('hidden');
          input.value = '';
          switchTab('cuentas');
        };
        resultsBox.appendChild(item);
      });
    }

    resultsBox.classList.remove('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !resultsBox.contains(e.target)) {
      resultsBox.classList.add('hidden');
    }
  });
}

// --- 14. Utilidades Generales ---
function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return (text || '').replace(/[&<>"']/g, m => map[m]);
}

// Renderizador Markdown Financiero Profesional con Soporte para Tablas, KPIs y Prosa Fluida
function parseSimpleMarkdown(md) {
  return renderEnhancedMarkdown(md);
}

function renderEnhancedMarkdown(md) {
  if (!md) return '';

  // 1. Usar Marked.js si está cargado
  if (window.marked && typeof window.marked.parse === 'function') {
    try {
      window.marked.setOptions({
        gfm: true,
        breaks: false // Párrafos naturales en prosa sin partir líneas arbitrariamente
      });
      const rawHtml = window.marked.parse(md);
      return postProcessMarkdownHtml(rawHtml);
    } catch (e) {
      console.warn("Fallo en marked.js, usando parser interno:", e);
    }
  }

  // 2. Parser interno enriquecido para ejecución offline
  return fallbackMarkdownParser(md);
}

function postProcessMarkdownHtml(html) {
  // Tablas financieras con bordes sutiles y estilo fintech
  html = html.replace(/<table>/g, '<div class="overflow-x-auto my-3 rounded-xl border border-outline-variant/60 bg-surface-container/60 shadow-sm"><table class="w-full text-left text-xs border-collapse">');
  html = html.replace(/<\/table>/g, '</table></div>');
  html = html.replace(/<thead>/g, '<thead class="bg-surface-container-high/90 text-on-surface-variant font-mono text-[11px] uppercase tracking-wider">');
  html = html.replace(/<th/g, '<th class="py-2.5 px-3 border-b border-outline-variant/40 font-semibold"');
  html = html.replace(/<td/g, '<td class="py-2 px-3 border-b border-outline-variant/30 text-on-surface/90 hover:bg-surface-container-high/30 transition-colors"');

  // Encabezados con jerarquía clara y acento visual
  html = html.replace(/<h2>(.*?)<\/h2>/g, '<h3 class="text-sm font-bold text-on-surface mt-4 mb-2 pb-1.5 border-b border-outline-variant/40 flex items-center gap-2"><span class="w-1.5 h-3.5 rounded-full bg-primary inline-block shrink-0"></span><span>$1</span></h3>');
  html = html.replace(/<h3>(.*?)<\/h3>/g, '<h4 class="text-xs font-semibold text-primary mt-3 mb-1.5 flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px] text-primary">arrow_right</span><span>$1</span></h4>');
  html = html.replace(/<h4>(.*?)<\/h4>/g, '<h5 class="text-xs font-semibold text-secondary mt-2.5 mb-1">$1</h5>');

  // Párrafos con interlineado cómodo y texto claro
  html = html.replace(/<p>/g, '<p class="text-xs leading-relaxed text-on-surface/90 mb-2.5">');

  // Negrita blanca / legible (NO verde estridente)
  html = html.replace(/<strong>(.*?)<\/strong>/g, '<strong class="font-semibold text-on-surface">$1</strong>');

  // Listas con viñetas ordenadas
  html = html.replace(/<ul>/g, '<ul class="space-y-1.5 my-2.5 pl-4 list-disc text-on-surface/90 text-xs">');
  html = html.replace(/<ol>/g, '<ol class="space-y-1.5 my-2.5 pl-4 list-decimal text-on-surface/90 text-xs">');
  html = html.replace(/<li>/g, '<li class="leading-normal">');

  // Separadores sutiles
  html = html.replace(/<hr\s*\/?>/g, '<hr class="border-t border-outline-variant/40 my-3"/>');

  // Bloques de código e inline code
  html = html.replace(/<pre><code>/g, '<pre class="bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/40 font-mono text-xs overflow-x-auto my-2 text-on-surface"><code>');
  html = html.replace(/<code>(.*?)<\/code>/g, '<code class="bg-surface-container-high px-1.5 py-0.5 rounded text-secondary font-mono text-[11px]">$1</code>');

  // Destacar fórmulas o cálculos matemáticos en pastillas KPI limpias
  html = html.replace(/(€[\d,.]+\s*\/\s*€[\d,.]+\s*=\s*[\d,.]+%\s*(?:\([^)]+\))?)/g, '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary font-mono text-xs font-bold my-0.5">$1</span>');

  return html;
}

function fallbackMarkdownParser(md) {
  let text = escapeHtml(md);

  // Separar bloques por párrafos (doble salto de línea)
  const blocks = text.split(/\n\s*\n/);
  const parsedBlocks = blocks.map(block => {
    block = block.trim();
    if (!block) return '';

    // Separadores
    if (/^---|\*\*\*|___$/.test(block)) {
      return '<hr class="border-t border-outline-variant/40 my-3"/>';
    }

    // Encabezados
    if (block.startsWith('#### ')) {
      return `<h5 class="text-xs font-semibold text-secondary mt-2.5 mb-1">${formatInline(block.slice(5))}</h5>`;
    }
    if (block.startsWith('### ')) {
      return `<h4 class="text-xs font-semibold text-primary mt-3 mb-1.5 flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px] text-primary">arrow_right</span><span>${formatInline(block.slice(4))}</span></h4>`;
    }
    if (block.startsWith('## ')) {
      return `<h3 class="text-sm font-bold text-on-surface mt-4 mb-2 pb-1.5 border-b border-outline-variant/40 flex items-center gap-2"><span class="w-1.5 h-3.5 rounded-full bg-primary inline-block"></span><span>${formatInline(block.slice(3))}</span></h3>`;
    }
    if (block.startsWith('# ')) {
      return `<h2 class="text-base font-bold text-on-surface mt-4 mb-2">${formatInline(block.slice(2))}</h2>`;
    }

    // Tablas Markdown (| col | col |)
    const lines = block.split('\n');
    if (lines.length >= 2 && lines[0].includes('|') && lines[1].includes('|') && lines[1].includes('-')) {
      const headerCols = lines[0].split('|').map(c => c.trim()).filter(c => c !== '');
      let tableHtml = '<div class="overflow-x-auto my-3 rounded-xl border border-outline-variant/60 bg-surface-container/60 shadow-sm"><table class="w-full text-left text-xs border-collapse">';
      tableHtml += '<thead class="bg-surface-container-high/90 text-on-surface-variant font-mono text-[11px] uppercase tracking-wider"><tr>';
      headerCols.forEach(col => {
        tableHtml += `<th class="py-2.5 px-3 border-b border-outline-variant/40 font-semibold">${formatInline(col)}</th>`;
      });
      tableHtml += '</tr></thead><tbody>';

      for (let i = 2; i < lines.length; i++) {
        const rowCols = lines[i].split('|').map(c => c.trim()).filter(c => c !== '');
        if (rowCols.length > 0) {
          tableHtml += '<tr class="hover:bg-surface-container-high/30 transition-colors">';
          rowCols.forEach(col => {
            tableHtml += `<td class="py-2 px-3 border-b border-outline-variant/30 text-on-surface/90">${formatInline(col)}</td>`;
          });
          tableHtml += '</tr>';
        }
      }
      tableHtml += '</tbody></table></div>';
      return tableHtml;
    }

    // Listas con viñetas
    if (lines.every(l => /^\s*[-*•]\s+/.test(l))) {
      let listHtml = '<ul class="space-y-1.5 my-2.5 pl-4 list-disc text-on-surface/90 text-xs">';
      lines.forEach(l => {
        const itemText = l.replace(/^\s*[-*•]\s+/, '');
        listHtml += `<li class="leading-normal">${formatInline(itemText)}</li>`;
      });
      listHtml += '</ul>';
      return listHtml;
    }

    // Párrafo continuo en prosa (sin saltos de línea internos artificiales)
    const singlePara = lines.map(l => l.trim()).join(' ');
    return `<p class="text-xs leading-relaxed text-on-surface/90 mb-2.5">${formatInline(singlePara)}</p>`;
  });

  return parsedBlocks.join('');
}

function formatInline(str) {
  if (!str) return '';
  // Negrita blanca legible y de alto contraste
  str = str.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-on-surface">$1</strong>');
  // Cursiva elegante
  str = str.replace(/\*(.*?)\*/g, '<em class="text-secondary">$1</em>');
  // Código en línea
  str = str.replace(/`(.*?)`/g, '<code class="bg-surface-container-high px-1.5 py-0.5 rounded text-secondary font-mono text-[11px]">$1</code>');
  // Fórmulas o cálculos (ej: €2,070.33 / €5,230.33 = 39.6%)
  str = str.replace(/(€[\d,.]+\s*\/\s*€[\d,.]+\s*=\s*[\d,.]+%\s*(?:\([^)]+\))?)/g, '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary font-mono text-xs font-bold my-0.5">$1</span>');
  return str;
}

// --- 14. Perfil, Madurez Patrimonial, Metas y Logros ---
let allProfileData = null;
let currentAchievementFilter = 'all';

async function loadProfileData() {
  try {
    const res = await fetch('/api/profile');
    if (!res.ok) return;
    allProfileData = await res.json();
    renderProfileView(allProfileData);
  } catch (err) {
    console.error("Error al cargar perfil:", err);
  }
}

function renderProfileView(data) {
  if (!data) return;

  const u = data.user || {};
  const lvl = data.level || {};
  const health = data.health_score || {};

  // 1. Sidebar User Tag
  const sideName = document.getElementById('sidebar-user-name');
  if (sideName) sideName.innerText = u.name || 'Alejandro';
  const sideTag = document.getElementById('sidebar-user-level-tag');
  if (sideTag) sideTag.innerText = `Nivel ${lvl.current || 1} • ${lvl.title || 'Iniciado'}`;
  const sideAvatar = document.getElementById('sidebar-user-avatar');
  if (sideAvatar) {
    if (u.avatar && u.avatar !== 'account_circle') {
      sideAvatar.innerHTML = `<span class="material-symbols-outlined text-[16px]">${escapeHtml(u.avatar)}</span>`;
    } else {
      sideAvatar.innerText = (u.name || 'A').charAt(0).toUpperCase();
    }
  }

  // 2. Hero Card Perfil
  const profName = document.getElementById('profile-user-name');
  if (profName) profName.innerText = u.name || 'Alejandro';
  const profBio = document.getElementById('profile-user-bio');
  if (profBio) profBio.innerText = u.bio || 'Inversor Bogleheads a largo plazo y optimización fiscal soberana.';
  const profBadge = document.getElementById('profile-level-badge-text');
  if (profBadge) profBadge.innerText = `Nivel ${lvl.current || 1} • ${lvl.title || 'Iniciado'}`;
  const profAchCount = document.getElementById('profile-hero-achievements-count');
  if (profAchCount) profAchCount.innerText = `${data.unlocked_count || 0} de ${data.total_achievements || 12} Logros Desbloqueados`;

  const heroAvatarIcon = document.getElementById('profile-hero-avatar-icon');
  if (heroAvatarIcon) heroAvatarIcon.innerText = u.avatar || 'account_circle';

  // Barra de XP
  const xpCurrent = document.getElementById('profile-xp-current-text');
  if (xpCurrent) xpCurrent.innerText = `${fmt(lvl.total_xp)} XP`;
  const xpPct = document.getElementById('profile-xp-pct-text');
  if (xpPct) xpPct.innerText = `(${lvl.progress_pct || 0}%)`;
  const xpNeeded = document.getElementById('profile-xp-needed-text');
  if (xpNeeded) {
    if (lvl.xp_needed > 0) {
      xpNeeded.innerText = `${fmt(lvl.xp_needed)} XP para ${lvl.next_title || 'siguiente rango'}`;
    } else {
      xpNeeded.innerText = '¡Rango Máximo Alcanzado!';
    }
  }
  const xpBar = document.getElementById('profile-xp-bar');
  if (xpBar) xpBar.style.width = `${lvl.progress_pct || 0}%`;

  // 3. Métricas de Salud Financiera
  const scoreVal = document.getElementById('profile-score-val');
  if (scoreVal) scoreVal.innerText = health.total || 0;
  const scoreDesc = document.getElementById('profile-score-desc');
  if (scoreDesc) {
    const s = health.total || 0;
    if (s >= 80) scoreDesc.innerText = 'Fortaleza Soberana Óptima';
    else if (s >= 60) scoreDesc.innerText = 'Saludable y Resiliente';
    else if (s >= 40) scoreDesc.innerText = 'Moderada - Reforzar Ahorro';
    else scoreDesc.innerText = 'Vulnerable - Auditar Gastos';
  }

  const emergMonths = document.getElementById('profile-emergency-months');
  if (emergMonths) emergMonths.innerText = (health.emergency_coverage_months || 0).toFixed(1);
  const savRate = document.getElementById('profile-savings-rate');
  if (savRate) savRate.innerText = `${(health.savings_rate_pct || 0).toFixed(1)}%`;
  const monthSav = document.getElementById('profile-monthly-savings');
  if (monthSav) {
    const s = health.monthly_savings || 0;
    monthSav.innerText = `${s >= 0 ? '+' : ''}${fmt(s)} €/mes`;
  }
  const investRatio = document.getElementById('profile-invest-ratio');
  if (investRatio) investRatio.innerText = `${(health.cash_vs_invested_ratio || 0).toFixed(1)}%`;

  // 4. Renderizar Metas y Logros
  renderProfileGoals(data.goals || []);
  renderProfileAchievements(data.achievements || []);
}

function renderProfileGoals(goals) {
  const container = document.getElementById('profile-goals-container');
  if (!container) return;

  if (!goals || goals.length === 0) {
    container.innerHTML = `
      <div class="col-span-full p-6 text-center text-xs text-on-surface-variant flex flex-col items-center gap-2">
        <span class="material-symbols-outlined text-[32px] text-outline">flag</span>
        <span>Aún no tienes metas de ahorro registradas.</span>
        <button onclick="document.getElementById('btn-open-goal-modal')?.click()" class="mt-1 px-3 py-1.5 rounded-xl bg-primary/10 text-primary border border-primary/20 text-xs font-medium hover:bg-primary/20 transition-colors">
          Crear tu primera meta
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = goals.map(g => {
    const targetAmt = g.target_amount || 1;
    const currentAmt = g.current_amount || 0;
    const pct = Math.min(100, Math.round((currentAmt / targetAmt) * 100));
    const isCompleted = pct >= 100;
    const catColor = g.color || '#4edea3';

    let stagePill = '';
    if (isCompleted) {
      stagePill = `<span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">🏆 100% Conseguida</span>`;
    } else if (pct >= 75) {
      stagePill = `<span class="text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">🔥 ${pct}%</span>`;
    } else if (pct >= 50) {
      stagePill = `<span class="text-[9px] font-mono font-semibold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">⚡ ${pct}%</span>`;
    } else {
      stagePill = `<span class="text-[9px] font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant border border-outline-variant/40">🌱 ${pct}%</span>`;
    }

    return `
      <div class="p-4 rounded-2xl bg-surface-container border border-outline-variant/50 flex flex-col justify-between gap-3 shadow-sm hover:border-primary/40 transition-colors">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background-color: ${catColor}20; color: ${catColor}; border: 1px solid ${catColor}40;">
              <span class="material-symbols-outlined text-[18px]">${escapeHtml(g.icon || 'flag')}</span>
            </div>
            <div class="flex flex-col">
              <span class="text-xs font-semibold text-on-surface leading-tight">${escapeHtml(g.title)}</span>
              <span class="text-[10px] font-mono text-on-surface-variant">${escapeHtml(g.category || 'Ahorro')}</span>
            </div>
          </div>
          ${stagePill}
        </div>

        <!-- Progreso y Cantidades -->
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center justify-between text-xs font-mono">
            <span class="text-on-surface font-semibold">€${fmt(g.current_amount)}</span>
            <span class="text-on-surface-variant text-[11px]">de €${fmt(g.target_amount)}</span>
          </div>
          <div class="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden p-0.5 border border-outline-variant/30">
            <div class="h-full rounded-full transition-all duration-500" style="width: ${pct}%; background: linear-gradient(90deg, ${catColor}bb, ${catColor}); box-shadow: 0 0 8px ${catColor}66;"></div>
          </div>
        </div>

        <!-- Proyección Inteligente de Cumplimiento -->
        <div class="pt-2 border-t border-outline-variant/30 flex items-center justify-between text-[11px]">
          <div class="flex items-center gap-1 text-on-surface-variant">
            <span class="material-symbols-outlined text-[14px] ${isCompleted ? 'text-primary' : 'text-secondary'}">
              ${isCompleted ? 'task_alt' : 'schedule'}
            </span>
            <span class="${isCompleted ? 'text-primary font-semibold' : 'text-on-surface-variant'}">
              ${escapeHtml(g.estimated_completion || '')}
            </span>
          </div>

          <div class="flex items-center gap-1">
            <button onclick="auditGoalWithAI(${g.id})" class="p-1 rounded-lg text-secondary hover:bg-surface-container-high transition-colors cursor-pointer" title="Auditar ritmo con IA">
              <span class="material-symbols-outlined text-[16px]">psychology</span>
            </button>
            <button onclick="openEditGoalModal(${g.id})" class="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer" title="Editar objetivo">
              <span class="material-symbols-outlined text-[16px]">tune</span>
            </button>
            <button onclick="contributeGoalPrompt(${g.id})" class="px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 text-[11px] font-medium transition-colors cursor-pointer">
              + Aportar
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderProfileAchievements(achievements) {
  const container = document.getElementById('profile-achievements-container');
  if (!container) return;

  const filtered = (achievements || []).filter(a => {
    if (currentAchievementFilter === 'unlocked') return a.unlocked;
    if (currentAchievementFilter === 'locked') return !a.unlocked;
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="col-span-full p-6 text-center text-xs text-on-surface-variant">
        No hay insignias en esta categoría.
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(a => {
    const isUnlocked = a.unlocked;
    const borderClass = isUnlocked ? 'border-primary/50 bg-gradient-to-br from-surface-container to-primary/5' : 'border-outline-variant/30 bg-surface-container/40 opacity-70';
    const iconWrapClass = isUnlocked ? 'bg-primary/20 text-primary border border-primary/40 shadow-[0_0_12px_rgba(78,222,163,0.3)]' : 'bg-surface-container-high text-on-surface-variant/40 border border-outline-variant/20';

    return `
      <div class="p-4 rounded-2xl border ${borderClass} flex flex-col justify-between gap-3 transition-all hover:scale-[1.02]">
        <div class="flex items-start justify-between gap-2">
          <div class="w-10 h-10 rounded-2xl ${iconWrapClass} flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[22px]">${escapeHtml(a.icon || 'military_tech')}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full ${isUnlocked ? 'bg-primary/15 text-primary font-bold border border-primary/20' : 'bg-surface-container-highest text-on-surface-variant'}">
              +${a.xp} XP
            </span>
            ${isUnlocked ? '<span class="material-symbols-outlined text-primary text-[16px]">verified</span>' : '<span class="material-symbols-outlined text-outline text-[16px]">lock</span>'}
          </div>
        </div>

        <div class="flex flex-col gap-0.5">
          <span class="text-xs font-bold ${isUnlocked ? 'text-on-surface' : 'text-on-surface-variant'} leading-tight">
            ${escapeHtml(a.title)}
          </span>
          <span class="text-[10px] font-mono text-secondary">${escapeHtml(a.category)}</span>
          <p class="text-[11px] text-on-surface-variant leading-relaxed mt-1">
            ${escapeHtml(a.description)}
          </p>
        </div>

        <!-- Progreso hacia el desbloqueo -->
        <div class="pt-2 border-t border-outline-variant/30 flex flex-col gap-1">
          <div class="flex items-center justify-between text-[10px] font-mono text-on-surface-variant">
            <span>${isUnlocked ? 'Completado' : 'Progreso'}</span>
            <span class="${isUnlocked ? 'text-primary font-semibold' : ''}">${a.progress_pct}%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
            <div class="h-full rounded-full ${isUnlocked ? 'bg-primary' : 'bg-secondary/70'} transition-all duration-500" style="width: ${a.progress_pct}%;"></div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.filterAchievements = function(filter) {
  currentAchievementFilter = filter;
  ['all', 'unlocked', 'locked'].forEach(f => {
    const btn = document.getElementById(`ach-filter-${f}`);
    if (btn) {
      if (f === filter) {
        btn.className = "px-2.5 py-1 rounded-lg bg-surface-container-high text-primary font-semibold transition-colors";
      } else {
        btn.className = "px-2.5 py-1 rounded-lg text-on-surface-variant hover:text-on-surface transition-colors";
      }
    }
  });

  if (allProfileData) {
    renderProfileAchievements(allProfileData.achievements || []);
  }
};

window.openEditProfileModal = function() {
  const modal = document.getElementById('modal-edit-profile');
  if (!modal) return;
  const nameInput = document.getElementById('profile-edit-name');
  const bioInput = document.getElementById('profile-edit-bio');
  const avatarInput = document.getElementById('profile-edit-avatar-icon');

  if (allProfileData?.user) {
    if (nameInput) nameInput.value = allProfileData.user.name || 'Alejandro';
    if (bioInput) bioInput.value = allProfileData.user.bio || '';
    if (avatarInput) avatarInput.value = allProfileData.user.avatar || 'account_circle';
    highlightSelectedProfileAvatar(allProfileData.user.avatar || 'account_circle');
  }

  modal.classList.remove('hidden');
};

window.closeEditProfileModal = function() {
  const modal = document.getElementById('modal-edit-profile');
  if (modal) modal.classList.add('hidden');
};

function highlightSelectedProfileAvatar(avatarName) {
  const grid = document.getElementById('profile-avatars-grid');
  if (!grid) return;
  grid.querySelectorAll('button').forEach(btn => {
    const isSel = btn.getAttribute('data-avatar') === avatarName;
    if (isSel) {
      btn.className = "p-2 rounded-xl bg-primary/20 text-primary border border-primary";
    } else {
      btn.className = "p-2 rounded-xl hover:bg-surface-container-high text-on-surface-variant border border-transparent";
    }
  });
}

function initProfileModal() {
  const form = document.getElementById('form-edit-profile');
  const grid = document.getElementById('profile-avatars-grid');
  const avatarInput = document.getElementById('profile-edit-avatar-icon');

  if (grid && avatarInput) {
    grid.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        const icon = btn.getAttribute('data-avatar');
        avatarInput.value = icon;
        highlightSelectedProfileAvatar(icon);
      });
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('profile-edit-name')?.value.trim();
      const bio = document.getElementById('profile-edit-bio')?.value.trim();
      const avatar = document.getElementById('profile-edit-avatar-icon')?.value;

      try {
        const resp = await fetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, bio, avatar })
        });
        const res = await resp.json();
        if (res.success) {
          closeEditProfileModal();
          await loadProfileData();
        }
      } catch (err) {
        alert('Error al guardar perfil: ' + err.message);
      }
    });
  }
}

// --- 15. Importador Automático de Cuentas Bancarias (CSV / Excel) ---
let pendingBankImportData = null;

const BANK_GUIDES = {
  bbva: {
    name: "BBVA",
    url: "https://www.bbva.es",
    steps: [
      "Inicia sesión en la web de <strong>BBVA</strong> con tus credenciales.",
      "Accede a <strong>Cuentas</strong> y haz clic sobre tu cuenta bancaria.",
      "En el menú de movimientos, pulsa en el icono de <strong>Descarga / Exportar</strong>.",
      "Elige el formato <strong>Excel (.xlsx)</strong> o <strong>CSV</strong> y selecciona el periodo.",
      "Guarda el archivo en tu equipo y súbelo en el recuadro de la derecha."
    ]
  },
  santander: {
    name: "Banco Santander",
    url: "https://www.bancosantander.es",
    steps: [
      "Entra en la web de <strong>Banco Santander</strong> e inicia sesión.",
      "Ve a <strong>Posición Global</strong> y entra en tu cuenta corriente.",
      "En el listado de movimientos, pulsa en <strong>Descargar movimientos</strong>.",
      "Selecciona formato <strong>Excel</strong> y el rango de fechas.",
      "Descarga el archivo y arrástralo al panel de la derecha."
    ]
  },
  caixabank: {
    name: "CaixaBank",
    url: "https://www.caixabank.es",
    steps: [
      "Accede a <strong>CaixaBankNow</strong> con tu identificador y clave.",
      "Entra en <strong>Mis Cuentas</strong> y selecciona la cuenta deseada.",
      "Haz clic en el botón de <strong>Descargar</strong> (icono de hoja de cálculo).",
      "Confirma la descarga en formato <strong>.xlsx</strong> o <strong>.csv</strong>.",
      "Sube el documento descargado aquí a la derecha."
    ]
  },
  ing: {
    name: "ING",
    url: "https://www.ing.es",
    steps: [
      "Inicia sesión en el área de clientes de <strong>ING</strong>.",
      "Selecciona tu <strong>Cuenta Nómina</strong> o <strong>Cuenta NoCuenta</strong>.",
      "En la parte superior de los movimientos, haz clic en <strong>Descargar</strong>.",
      "Elige <strong>Formato Excel (.xlsx)</strong>.",
      "Guarda el fichero y súbelo a la derecha."
    ]
  },
  sabadell: {
    name: "Banco Sabadell",
    url: "https://www.bancsabadell.com",
    steps: [
      "Accede a la banca a distancia de <strong>Banco Sabadell</strong>.",
      "Dirígete a <strong>Cuentas</strong> y consulta tus movimientos.",
      "Pulsa en <strong>Exportar a Excel / CSV</strong>.",
      "Selecciona el rango mensual y confirma la descarga.",
      "Arrastra el extracto al recuadro de la derecha."
    ]
  },
  openbank: {
    name: "Openbank",
    url: "https://www.openbank.es",
    steps: [
      "Inicia sesión en tu cuenta de <strong>Openbank</strong>.",
      "Entra en tu <strong>Cuenta Corriente / Nómina</strong>.",
      "Haz clic en <strong>Descargar en Excel</strong> en la tabla de movimientos.",
      "Guarda el archivo descargado y súbelo en este importador."
    ]
  },
  myinvestor: {
    name: "MyInvestor",
    url: "https://myinvestor.es",
    steps: [
      "Entra en tu banca online de <strong>MyInvestor</strong>.",
      "Selecciona tu <strong>Cuenta Corriente</strong>.",
      "Haz clic en <strong>Descargar Extracto / Movimientos</strong>.",
      "Elige <strong>Excel (.xlsx)</strong> y confirma.",
      "Súbelo en el panel de la derecha."
    ]
  },
  bankinter: {
    name: "Bankinter",
    url: "https://www.bankinter.com",
    steps: [
      "Inicia sesión en la web de <strong>Bankinter</strong>.",
      "Entra en <strong>Cuentas</strong> -> <strong>Movimientos</strong>.",
      "Pulsa en el botón superior derecho <strong>Descargar</strong>.",
      "Selecciona <strong>Excel</strong> y guarda el archivo.",
      "Arrastra el archivo a la derecha."
    ]
  },
  revolut: {
    name: "Revolut / N26",
    url: "https://app.revolut.com",
    steps: [
      "Accede a <strong>Revolut Web</strong> o <strong>N26 Web</strong> (o app móvil).",
      "Ve a <strong>Extractos / Declaración (Statements)</strong>.",
      "Elige formato <strong>Excel</strong> o <strong>CSV</strong> y el mes deseado.",
      "Descarga el documento y arrástralo en el panel de la derecha."
    ]
  }
};

window.updateBankGuideSteps = function() {
  const sel = document.getElementById('bank-guide-selector');
  const bankKey = sel ? sel.value : 'bbva';
  const guide = BANK_GUIDES[bankKey] || BANK_GUIDES.bbva;

  const titleEl = document.getElementById('bank-guide-bank-name');
  if (titleEl) titleEl.innerText = `Pasos para ${guide.name}`;

  const listEl = document.getElementById('bank-guide-steps-list');
  if (listEl) {
    listEl.innerHTML = guide.steps.map(s => `<li>${s}</li>`).join('');
  }

  const linkEl = document.getElementById('bank-guide-link');
  const btnText = document.getElementById('bank-guide-btn-text');
  if (linkEl) linkEl.href = guide.url;
  if (btnText) btnText.innerText = `Iniciar sesión en ${guide.name}`;
};

window.openImportBankModal = function(defaultAccId = null) {
  const modal = document.getElementById('modal-import-bank');
  if (!modal) return;

  const select = document.getElementById('bank-import-account-select');
  if (select) {
    select.innerHTML = allAccounts.map(a => `
      <option value="${a.id}" ${defaultAccId == a.id ? 'selected' : ''}>
        ${escapeHtml(a.name)} (Saldo actual: €${fmt(a.balance)})
      </option>
    `).join('');
  }

  updateBankGuideSteps();
  resetImportModal();
  modal.classList.remove('hidden');
};

window.closeImportBankModal = function() {
  const modal = document.getElementById('modal-import-bank');
  if (modal) modal.classList.add('hidden');
  resetImportModal();
};

window.resetImportModal = function() {
  pendingBankImportData = null;
  const fileInput = document.getElementById('bank-import-file-input');
  if (fileInput) fileInput.value = '';

  const stepUpload = document.getElementById('bank-import-step-upload');
  const stepPreview = document.getElementById('bank-import-step-preview');
  if (stepUpload) stepUpload.classList.remove('hidden');
  if (stepPreview) stepPreview.classList.add('hidden');

  const balCard = document.getElementById('bank-detected-balance-card');
  if (balCard) balCard.classList.add('hidden');

  const banner = document.getElementById('bank-ai-insight-banner');
  if (banner) banner.classList.add('hidden');

  const aiBadge = document.getElementById('import-stats-ai-badge');
  if (aiBadge) aiBadge.classList.add('hidden');

  const recBadge = document.getElementById('import-stats-recurrent');
  if (recBadge) recBadge.classList.add('hidden');

  const btnEnrich = document.getElementById('btn-bank-ai-enrich');
  if (btnEnrich) {
    btnEnrich.disabled = false;
    btnEnrich.innerHTML = `<span class="material-symbols-outlined text-[16px]">auto_awesome</span><span>Pulir & Clasificar con IA</span>`;
  }
};

function initBankImportModal() {
  const fileInput = document.getElementById('bank-import-file-input');
  if (!fileInput) return;

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const accountSelect = document.getElementById('bank-import-account-select');
    const accountId = accountSelect ? accountSelect.value : 1;

    const formData = new FormData();
    formData.append('file', file);

    const stepUpload = document.getElementById('bank-import-step-upload');
    const stepPreview = document.getElementById('bank-import-step-preview');

    try {
      const resp = await fetch(`/api/bank/parse-statement?account_id=${accountId}`, {
        method: 'POST',
        body: formData
      });
      const res = await resp.json();

      if (res.success && res.items && res.items.length > 0) {
        pendingBankImportData = res;
        if (stepUpload) stepUpload.classList.add('hidden');
        if (stepPreview) stepPreview.classList.remove('hidden');
        renderImportPreview(res);
      } else {
        alert(res.error || 'No se encontraron movimientos válidos en el extracto.');
        resetImportModal();
      }
    } catch (err) {
      alert('Error al procesar el archivo: ' + err.message);
      resetImportModal();
    }
  });
}

function formatCompactDate(dateStr) {
  if (!dateStr) return '';
  const m = String(dateStr).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const yr = m[1].slice(-2);
    const mo = m[2].padStart(2, '0');
    const da = m[3].padStart(2, '0');
    return `${da}/${mo}/${yr}`;
  }
  const m2 = String(dateStr).match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m2) {
    const da = m2[1].padStart(2, '0');
    const mo = m2[2].padStart(2, '0');
    const yr = m2[3].slice(-2);
    return `${da}/${mo}/${yr}`;
  }
  return dateStr;
}

function showImportToast(msg) {
  const toast = document.getElementById('bank-import-toast');
  if (!toast) return;
  toast.innerHTML = `<span class="material-symbols-outlined text-[16px]">sync_alt</span><span>${escapeHtml(msg)}</span>`;
  toast.classList.remove('hidden');
  toast.classList.add('opacity-100');
  if (window._bankImportToastTimer) clearTimeout(window._bankImportToastTimer);
  window._bankImportToastTimer = setTimeout(() => {
    toast.classList.remove('opacity-100');
    toast.classList.add('hidden');
  }, 3200);
}

function renderImportPreview(data) {
  const tbody = document.getElementById('bank-import-table-body');
  if (!tbody || !data || !data.items) return;

  // Actualizar métricas de resumen
  const countEl = document.getElementById('import-stats-count');
  if (countEl) countEl.innerText = `${data.total_found} detectados`;
  const incEl = document.getElementById('import-stats-income');
  if (incEl) incEl.innerText = `+€${fmt(data.total_income)}`;
  const expEl = document.getElementById('import-stats-expense');
  if (expEl) expEl.innerText = `-€${fmt(data.total_expense)}`;

  const dupsEl = document.getElementById('import-stats-dups');
  if (dupsEl) {
    if (data.duplicates_detected > 0) {
      dupsEl.innerText = `${data.duplicates_detected} posible(s) duplicado(s) desmarcados`;
      dupsEl.classList.remove('hidden');
    } else {
      dupsEl.classList.add('hidden');
    }
  }

  // Recurrencias detectadas
  const recurrentCount = (data.items || []).filter(i => i.is_recurring).length;
  const recEl = document.getElementById('import-stats-recurrent');
  if (recEl) {
    if (recurrentCount > 0) {
      recEl.innerText = `${recurrentCount} recurrente(s)`;
      recEl.classList.remove('hidden');
    } else {
      recEl.classList.add('hidden');
    }
  }

  // Badge de IA Activa
  const isAiEnriched = (data.items || []).some(i => i.ai_enriched);
  const aiBadge = document.getElementById('import-stats-ai-badge');
  if (aiBadge) {
    if (isAiEnriched) {
      aiBadge.classList.remove('hidden');
      aiBadge.classList.add('flex');
    } else {
      aiBadge.classList.add('hidden');
      aiBadge.classList.remove('flex');
    }
  }

  // Banner de diagnóstico de IA
  const banner = document.getElementById('bank-ai-insight-banner');
  const summaryText = document.getElementById('bank-ai-summary-text');
  if (banner && summaryText) {
    let cleanText = '';
    const raw = data.ai_summary;
    if (raw) {
      if (typeof raw === 'string') {
        cleanText = raw.trim();
      } else if (typeof raw === 'object' && raw !== null) {
        for (const k of ['summary', 'description', 'overview', 'analysis', 'diagnostico', 'text', 'mensaje']) {
          if (typeof raw[k] === 'string' && raw[k].trim() && raw[k].trim() !== '[object Object]') {
            cleanText = raw[k].trim();
            break;
          }
        }
        if (!cleanText) {
          const parts = Object.entries(raw)
            .filter(([_, v]) => typeof v === 'string' || typeof v === 'number')
            .map(([k, v]) => `${k}: ${v}`)
            .filter(s => !s.includes('[object Object]'));
          cleanText = parts.join(' • ');
        }
      }
    }
    if (cleanText === '[object Object]' || cleanText === '{}' || cleanText === '[]') {
      cleanText = '';
    }
    if (cleanText) {
      summaryText.innerText = cleanText;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  // Tarjeta de Saldo Real detectado en el documento bancario
  const balCard = document.getElementById('bank-detected-balance-card');
  const balVal = document.getElementById('bank-detected-balance-val');
  const balChk = document.getElementById('chk-sync-detected-balance');
  if (balCard && balVal) {
    if (data.detected_balance !== undefined && data.detected_balance !== null) {
      balVal.innerText = `€${fmt(data.detected_balance)}`;
      balCard.classList.remove('hidden');
      if (balChk) balChk.checked = true;
    } else {
      balCard.classList.add('hidden');
    }
  }

  const categoryOptions = [
    'Alimentación', 'Vivienda', 'Suministros', 'Transporte',
    'Restauración / Ocio', 'Suscripciones', 'Salud / Farmacia',
    'Nómina', 'Ingresos Varios', 'Inversión', 'General'
  ];

  tbody.innerHTML = data.items.map((it, idx) => {
    const isInc = it.type === 'income';
    const amountColor = isInc ? 'text-primary' : 'text-error';
    const sign = isInc ? '+' : '-';
    const dupBadge = it.is_duplicate ? '<span class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-400 border border-amber-400/30 ml-1 font-semibold">Duplicado?</span>' : '';
    const recBadge = it.is_recurring ? '<span class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-secondary/15 text-secondary border border-secondary/30 ml-1 font-semibold">Recurrente</span>' : '';
    const warnBadge = it.duplicate_warning ? '<span class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-400/25 text-amber-300 border border-amber-400/40 ml-1 font-semibold">Cobro Doble?</span>' : '';
    
    const hasOriginal = it.original_description && it.original_description.trim() !== (it.description || '').trim();
    const compactDate = formatCompactDate(it.date);

    return `
      <tr class="hover:bg-surface-container/60 transition-colors ${it.is_duplicate ? 'opacity-70 bg-amber-400/5' : ''}">
        <td class="py-1.5 px-2 text-center">
          <input type="checkbox" data-index="${idx}" ${it.selected ? 'checked' : ''} onchange="updateImportRowSelection(${idx}, this.checked)" class="accent-primary cursor-pointer"/>
        </td>
        <td class="py-1.5 px-2 font-mono text-[11px] text-on-surface-variant whitespace-nowrap" title="${escapeHtml(it.date)}">
          ${escapeHtml(compactDate)}
        </td>
        <td class="py-1.5 px-2 text-on-surface min-w-0">
          <div class="flex flex-col gap-0.5">
            <div class="flex items-center gap-1 flex-wrap">
              <span class="font-semibold text-xs text-on-surface leading-tight">${escapeHtml(it.description)}</span>
              ${recBadge}
              ${dupBadge}
              ${warnBadge}
            </div>
            ${hasOriginal ? `<div class="text-[10px] text-on-surface-variant font-mono truncate max-w-[320px]" title="${escapeHtml(it.original_description)}">${escapeHtml(it.original_description)}</div>` : ''}
          </div>
        </td>
        <td class="py-1.5 px-2">
          <div class="flex items-center gap-1">
            ${it.ai_enriched ? `<span class="material-symbols-outlined text-[13px] text-secondary cursor-help shrink-0" title="${escapeHtml(it.ai_reason || 'Categorizado por IA Local')}">auto_awesome</span>` : ''}
            <select onchange="updateImportRowCategory(${idx}, this.value)" class="w-full bg-surface-container border ${it.ai_enriched ? 'border-secondary/40' : 'border-outline-variant/50'} rounded-lg px-1.5 py-1 text-[11px] text-on-surface focus:outline-none focus:border-primary truncate">
              ${categoryOptions.map(cat => `<option value="${cat}" ${it.category === cat ? 'selected' : ''}>${cat}</option>`).join('')}
            </select>
          </div>
        </td>
        <td class="py-1.5 px-2.5 text-right font-mono font-semibold text-xs ${amountColor} whitespace-nowrap">
          ${sign}€${fmt(it.amount)}
        </td>
      </tr>
    `;
  }).join('');

  updateConfirmButtonText();
}

window.runAiBankEnrichment = async function() {
  if (!pendingBankImportData || !pendingBankImportData.items || pendingBankImportData.items.length === 0) return;

  const btn = document.getElementById('btn-bank-ai-enrich');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="material-symbols-outlined text-[16px] animate-spin">sync</span><span>Analizando con IA Local...</span>`;
  }

  try {
    const resp = await fetch('/api/bank/ai-enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: pendingBankImportData.items })
    });
    const res = await resp.json();
    if (res.success && res.items) {
      pendingBankImportData.items = res.items;
      if (res.recurrent_count !== undefined) {
        pendingBankImportData.recurrent_detected = res.recurrent_count;
      }
      if (res.summary) {
        pendingBankImportData.ai_summary = res.summary;
      }
      renderImportPreview(pendingBankImportData);
    } else {
      alert(res.error || 'No se pudo completar el análisis con la IA local.');
    }
  } catch (err) {
    alert('Error conectando con la IA local: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-outlined text-[16px]">auto_awesome</span><span>Volver a Analizar con IA</span>`;
    }
  }
};

window.updateImportRowSelection = function(idx, isChecked) {
  if (pendingBankImportData && pendingBankImportData.items[idx]) {
    pendingBankImportData.items[idx].selected = isChecked;
    updateConfirmButtonText();
  }
};

window.updateImportRowCategory = function(idx, newCategory) {
  if (!pendingBankImportData || !pendingBankImportData.items || !pendingBankImportData.items[idx]) return;
  const targetItem = pendingBankImportData.items[idx];
  targetItem.category = newCategory;

  const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const descNorm = normalize(targetItem.description);
  const origNorm = normalize(targetItem.original_description);

  let matchCount = 0;
  pendingBankImportData.items.forEach((item, i) => {
    if (i === idx) return;
    const itDesc = normalize(item.description);
    const itOrig = normalize(item.original_description);

    const isSameDesc = (descNorm.length > 3 && itDesc === descNorm);
    const isSameOrig = (origNorm.length > 3 && itOrig === origNorm);
    const isBothPeriodica = (descNorm.includes('periodica') || origNorm.includes('periodica')) &&
                            (itDesc.includes('periodica') || itOrig.includes('periodica'));

    if (isSameDesc || isSameOrig || isBothPeriodica) {
      item.category = newCategory;
      item.is_recurring = true;
      targetItem.is_recurring = true;
      matchCount++;
    }
  });

  if (matchCount > 0) {
    renderImportPreview(pendingBankImportData);
    showImportToast(`Categoría "${newCategory}" sincronizada en ${matchCount + 1} movimientos recurrentes.`);
  }
};

window.handleImportCheckAll = function(isChecked) {
  if (!pendingBankImportData || !pendingBankImportData.items) return;
  pendingBankImportData.items.forEach((it, idx) => {
    it.selected = isChecked;
    const chk = document.querySelector(`input[data-index="${idx}"]`);
    if (chk) chk.checked = isChecked;
  });
  updateConfirmButtonText();
};

window.toggleSelectAllImportTxs = function() {
  const master = document.getElementById('import-check-all');
  if (master) {
    master.checked = !master.checked;
    handleImportCheckAll(master.checked);
  }
};

function updateConfirmButtonText() {
  if (!pendingBankImportData || !pendingBankImportData.items) return;
  const selectedCount = pendingBankImportData.items.filter(i => i.selected).length;
  const btnText = document.getElementById('btn-confirm-import-text');
  if (btnText) {
    btnText.innerText = selectedCount > 0 ? `Importar ${selectedCount} Movimientos` : 'Selecciona al menos 1';
  }
  const btn = document.getElementById('btn-confirm-bank-import');
  if (btn) {
    btn.disabled = selectedCount === 0;
    btn.className = selectedCount > 0 
      ? "px-5 py-2 rounded-xl bg-primary text-on-primary font-semibold text-xs hover:bg-primary/90 transition-all shadow-[0_0_15px_rgba(78,222,163,0.3)] flex items-center gap-1.5 cursor-pointer"
      : "px-5 py-2 rounded-xl bg-surface-container-high text-on-surface-variant font-semibold text-xs opacity-50 cursor-not-allowed flex items-center gap-1.5";
  }
}

window.commitBankImportAction = async function() {
  if (!pendingBankImportData || !pendingBankImportData.items) return;
  const selectedItems = pendingBankImportData.items.filter(i => i.selected);
  if (selectedItems.length === 0) return;

  const accountId = pendingBankImportData.target_account_id;
  const btn = document.getElementById('btn-confirm-bank-import');
  if (btn) btn.innerHTML = `<span class="material-symbols-outlined text-[18px] animate-spin">sync</span><span>Guardando...</span>`;

  const chkSyncBal = document.getElementById('chk-sync-detected-balance');
  const shouldSyncBalance = chkSyncBal && chkSyncBal.checked && pendingBankImportData.detected_balance != null;

  const payload = {
    account_id: accountId,
    items: selectedItems
  };
  if (shouldSyncBalance) {
    payload.set_balance = pendingBankImportData.detected_balance;
  }

  try {
    const resp = await fetch('/api/bank/commit-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const res = await resp.json();

    if (res.success) {
      const detectedBal = pendingBankImportData ? pendingBankImportData.detected_balance : null;
      closeImportBankModal();
      const balMsg = (shouldSyncBalance && detectedBal != null)
        ? ` y se ha ajustado el saldo de la cuenta a €${fmt(detectedBal)}` 
        : '';
      alert(`¡Éxito! Se han importado ${res.imported_count} transacciones correctamente${balMsg}.`);
      await loadAllData();
      await loadProfileData();
    } else {
      alert('Error en la importación: ' + (res.error || 'Desconocido'));
    }
  } catch (err) {
    alert('Error al conectar con la base de datos: ' + err.message);
  } finally {
    if (btn) btn.innerHTML = `<span class="material-symbols-outlined text-[18px]">done_all</span><span>Importar Movimientos</span>`;
  }
};

// ============================================================================
// 10. MENSAJES RÁPIDOS DINÁMICOS ACORDE AL USUARIO & PERSONALIZACIÓN DE PROMPTS
// ============================================================================
function renderDynamicChatPromptChips() {
  const container = document.getElementById('chat-prompt-chips');
  if (!container) return;
  container.innerHTML = '';

  const symbols = (allInvestments || []).map(i => i.symbol).filter(Boolean);
  const totalLiq = (allAccounts || []).reduce((acc, a) => acc + (parseFloat(a.balance) || 0), 0);
  const formattedLiq = Math.round(totalLiq).toLocaleString('es-ES');

  // Prompts contextuales ejecutivos, claros y directos de consulta diaria
  const dynamicPrompts = [
    {
      label: "Liquidez y Ritmo de Gasto",
      icon: "account_balance_wallet",
      color: "text-primary",
      prompt: "¿Cómo va mi liquidez y ritmo de gasto este mes? Haz una auditoría rápida de mi tesorería, balance disponible y ritmo de gasto frente a ingresos."
    },
    {
      label: "Rendimiento de Cartera",
      icon: "trending_up",
      color: "text-secondary",
      prompt: "¿Cómo rinde mi cartera de inversiones actualmente y qué peso tiene cada activo en mi patrimonio? Resume beneficios y distribución."
    },
    {
      label: "Margen de Ahorro Previsto",
      icon: "track_changes",
      color: "text-tertiary",
      prompt: "¿Cuál es mi margen de ahorro previsto para el próximo mes según mis ingresos y gastos habituales? Dame un diagnóstico de mi colchón financiero."
    },
    {
      label: "3 Consejos de Optimización",
      icon: "lightbulb",
      color: "text-amber-400",
      prompt: "Analiza mi situación patrimonial consolidada y dame 3 consejos directos, claros y accionables para optimizar mis finanzas personales hoy."
    }
  ];

  // Añadir prompts personalizados por el usuario guardados en localStorage
  let savedPrompts = [];
  try {
    savedPrompts = JSON.parse(localStorage.getItem('aura_custom_prompts') || '[]');
  } catch (e) {
    savedPrompts = [];
  }

  const allToRender = [...dynamicPrompts, ...savedPrompts.map(p => ({
    label: p.label,
    icon: "bookmark",
    color: "text-secondary",
    prompt: p.prompt,
    isCustom: true
  }))];

  allToRender.forEach(p => {
    const btn = document.createElement('button');
    btn.className = "flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all border border-outline-variant/40 shrink-0 cursor-pointer";
    btn.innerHTML = `
      <span class="material-symbols-outlined text-[15px] ${p.color}">${p.icon}</span>
      <span>${escapeHtml(p.label)}</span>
    `;
    btn.onclick = () => insertPrompt(p.prompt);
    container.appendChild(btn);
  });
}
window.renderDynamicChatPromptChips = renderDynamicChatPromptChips;

window.openCustomPromptsModal = function() {
  const modal = document.getElementById('modal-custom-prompts');
  if (modal) {
    modal.classList.remove('hidden');
    renderCustomPromptsList();
  }
};

window.closeCustomPromptsModal = function() {
  const modal = document.getElementById('modal-custom-prompts');
  if (modal) modal.classList.add('hidden');
};

function renderCustomPromptsList() {
  const list = document.getElementById('custom-prompts-list');
  if (!list) return;
  list.innerHTML = '';

  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('aura_custom_prompts') || '[]');
  } catch(e) { saved = []; }

  if (saved.length === 0) {
    list.innerHTML = '<span class="text-xs text-on-surface-variant italic">No tienes prompts propios aún. Añade uno arriba.</span>';
    return;
  }

  saved.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = "p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 flex items-center justify-between gap-3";
    div.innerHTML = `
      <div class="flex flex-col min-w-0">
        <span class="text-xs font-bold text-on-surface truncate">${escapeHtml(item.label)}</span>
        <span class="text-[11px] text-on-surface-variant truncate">${escapeHtml(item.prompt)}</span>
      </div>
      <button onclick="deleteCustomPrompt(${idx})" class="p-1.5 text-on-surface-variant hover:text-error transition-colors rounded-lg cursor-pointer">
        <span class="material-symbols-outlined text-[16px]">delete</span>
      </button>
    `;
    list.appendChild(div);
  });
}

window.saveNewCustomPrompt = function() {
  const labelInput = document.getElementById('new-prompt-label');
  const textInput = document.getElementById('new-prompt-text');
  if (!labelInput || !textInput) return;
  const label = labelInput.value.trim();
  const text = textInput.value.trim();
  if (!label || !text) {
    alert("Por favor completa el título y el texto del prompt.");
    return;
  }

  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('aura_custom_prompts') || '[]');
  } catch(e) { saved = []; }

  saved.push({ label, prompt: text });
  localStorage.setItem('aura_custom_prompts', JSON.stringify(saved));
  labelInput.value = '';
  textInput.value = '';
  renderCustomPromptsList();
  renderDynamicChatPromptChips();
};

window.deleteCustomPrompt = function(idx) {
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('aura_custom_prompts') || '[]');
  } catch(e) { saved = []; }
  saved.splice(idx, 1);
  localStorage.setItem('aura_custom_prompts', JSON.stringify(saved));
  renderCustomPromptsList();
  renderDynamicChatPromptChips();
};

// ============================================================================
// 11. PESTAÑA DE NOTICIAS DE LA SEMANA & MACRO (TRADINGVIEW NEWS + CALENDARIO)
// ============================================================================
let currentWeeklyNews = null;

async function loadWeeklyNews() {
  try {
    const res = await fetch('/api/news/weekly');
    const data = await res.json();
    currentWeeklyNews = data;

    const weekBadge = document.getElementById('news-week-badge');
    if (weekBadge) weekBadge.innerText = data.week_label || 'Semana en Curso';

    const sentEl = document.getElementById('news-macro-sentiment');
    if (sentEl && data.macro_pulse) {
      sentEl.innerText = `${data.macro_pulse.greed_status} • VIX: ${data.macro_pulse.vix} • EUR/USD: ${data.macro_pulse.eur_usd}`;
    }

    const cardsContainer = document.getElementById('weekly-news-cards-container');
    if (cardsContainer && data.articles) {
      cardsContainer.innerHTML = '';
      data.articles.forEach(art => {
        const card = document.createElement('div');
        card.className = "bg-surface-container-low border border-outline-variant/50 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3 hover:border-primary/40 transition-all";
        card.innerHTML = `
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="text-[9px] font-mono px-2 py-0.5 rounded-full border ${art.tag_color}">${art.category}</span>
              <span class="text-[10px] font-mono font-semibold ${art.impact_color}">${art.impact}</span>
            </div>
            <h4 class="text-xs font-bold text-on-surface leading-snug">${escapeHtml(art.title)}</h4>
            <p class="text-[11px] text-on-surface-variant leading-relaxed">${escapeHtml(art.summary)}</p>
          </div>

          <div class="flex flex-col gap-2 pt-2 border-t border-outline-variant/30">
            <div class="flex items-center justify-between text-[10px] font-mono text-on-surface-variant">
              <div class="flex items-center gap-1">
                ${(art.asset_tags || []).map(t => `<span class="bg-surface-container px-1.5 py-0.5 rounded text-on-surface">${t}</span>`).join('')}
              </div>
              <span>${art.read_time}</span>
            </div>
            <button onclick="analyzeNewsInChat('${art.id}')" class="w-full py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface hover:text-primary transition-colors text-xs font-mono font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
              <span class="material-symbols-outlined text-[15px] text-primary">psychology</span>
              <span>Analizar Impacto en Chat</span>
            </button>
          </div>
        `;
        cardsContainer.appendChild(card);
      });
    }
  } catch (err) {
    console.warn("Error cargando noticias semanales:", err);
  }
}

window.analyzeNewsInChat = function(newsId) {
  if (!currentWeeklyNews || !currentWeeklyNews.articles) return;
  const art = currentWeeklyNews.articles.find(a => a.id === newsId);
  if (!art) return;

  const prompt = `Analiza el impacto de la siguiente noticia financiera en mi cartera de activos (VWCE, SMH, EUV, DRAM, BTC, AGGH) y en mi liquidez:
**Noticia:** ${art.title}
**Resumen:** ${art.summary}
**Enfoque:** ${art.analysis}
¿Qué medidas tácticas me recomiendas adoptar y qué riesgos debo vigilar?`;

  getOrCreateNewsChatSession(art.title).then(() => {
    insertPrompt(prompt);
  });
};

window.synthesizeWeeklyNewsImpactWithAI = function() {
  const prompt = "Sintetiza el impacto del pulso macroeconómico de esta semana (política del BCE/Fed, ciclo de litografía y memoria para SMH/EUV/DRAM, máximos en VWCE y marco MiCA de Bitcoin) directamente sobre mi patrimonio consolidado y liquidez en España.";
  getOrCreateNewsChatSession("Síntesis Semanal Macro").then(() => {
    insertPrompt(prompt);
  });
};

async function getOrCreateNewsChatSession(title) {
  switchTab('chat');
  try {
    const res = await fetch('/api/chat/sessions');
    const sessions = await res.json();
    const existing = sessions.find(s => s.project === 'Noticias & Macro' || s.title.includes('Noticias') || s.title.includes('Macro'));
    if (existing) {
      await switchChatSession(existing.id);
    } else {
      const createRes = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Macro • ${title.slice(0, 24)}...`,
          persona: 'inversiones',
          icon: 'newspaper',
          project: 'Noticias & Macro'
        })
      });
      const newSess = await createRes.json();
      await loadChatSessions();
      await switchChatSession(newSess.id);
    }
  } catch (e) {
    console.warn("Error abriendo sesión de noticias:", e);
  }
}

function renderTradingViewTimeline(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container w-full h-full';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  widget.style.width = '100%';
  widget.style.height = '100%';
  wrapper.appendChild(widget);

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-timeline.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "feedMode": "all_symbols",
    "isTransparent": true,
    "displayMode": "regular",
    "width": "100%",
    "height": "100%",
    "colorTheme": "dark",
    "locale": "es"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

function renderTradingViewEventsCalendar(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container w-full h-full';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  widget.style.width = '100%';
  widget.style.height = '100%';
  wrapper.appendChild(widget);

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "colorTheme": "dark",
    "isTransparent": true,
    "width": "100%",
    "height": "100%",
    "locale": "es",
    "importanceFilter": "-1,0,1"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

// ============================================================================
// 12. REPORTE MENSUAL FORENSE & CONSEJOS ESTRATÉGICOS DEL MES
// ============================================================================
let currentMonthlyReportData = null;

async function loadMonthlyReport(month, year) {
  try {
    let url = '/api/reports/monthly';
    if (month && year) url += `?month=${month}&year=${year}`;
    const res = await fetch(url);
    const data = await res.json();
    currentMonthlyReportData = data;

    // Actualizar Banner en Dashboard
    const dashBadge = document.getElementById('dash-report-month-badge');
    const dashText = document.getElementById('dash-report-summary-text');
    if (dashBadge) dashBadge.innerText = data.month_label;
    if (dashText) {
      dashText.innerText = `Tasa de ahorro del ${data.savings_rate}% (${fmt(data.net_savings)}€ ahorrados) • Autonomía en tesorería: ${data.runway_months} meses • ${data.tips.length} consejos estratégicos activos.`;
    }

    // Actualizar Modal de Reporte
    const modalBadge = document.getElementById('report-modal-month-badge');
    if (modalBadge) modalBadge.innerText = data.month_label;

    const elRate = document.getElementById('report-kpi-savings-rate');
    if (elRate) elRate.innerText = `${data.savings_rate}%`;

    const elNet = document.getElementById('report-kpi-net-savings');
    if (elNet) elNet.innerText = `+€${fmt(data.net_savings)} ahorrado`;

    const elInc = document.getElementById('report-kpi-income');
    if (elInc) elInc.innerText = `€${fmt(data.income)}`;

    const elExp = document.getElementById('report-kpi-expenses');
    if (elExp) elExp.innerText = `€${fmt(data.expenses)}`;

    const elTrend = document.getElementById('report-kpi-expense-trend');
    if (elTrend) elTrend.innerText = `Variación: ${data.expense_growth_pct > 0 ? '+' : ''}${data.expense_growth_pct}% vs anterior`;

    const elRun = document.getElementById('report-kpi-runway');
    if (elRun) elRun.innerText = `${data.runway_months} meses`;

    const elLiq = document.getElementById('report-kpi-liquidity');
    if (elLiq) elLiq.innerText = `€${fmt(data.total_liquidity)} en tesorería`;

    const elInvVal = document.getElementById('report-inv-val');
    if (elInvVal) elInvVal.innerText = `€${fmt(data.total_invested_val)}`;

    const elInvProf = document.getElementById('report-inv-profit');
    if (elInvProf) elInvProf.innerText = `+€${fmt(data.unrealized_profit)} (+${data.portfolio_return_pct}%)`;

    // Renderizar los 3 Consejos Estratégicos
    const tipsBox = document.getElementById('report-tips-container');
    if (tipsBox && data.tips) {
      tipsBox.innerHTML = '';
      data.tips.forEach((tip, idx) => {
        const priorityColors = {
          'Óptimo': 'text-primary bg-primary/10 border-primary/30',
          'Favorable': 'text-primary bg-primary/10 border-primary/30',
          'Atención': 'text-error bg-error/10 border-error/30',
          'Estratégico': 'text-secondary bg-secondary/10 border-secondary/30',
          'Seguridad': 'text-sky-400 bg-sky-400/10 border-sky-400/30',
          'Prioridad': 'text-amber-400 bg-amber-400/10 border-amber-400/30'
        };
        const pColor = priorityColors[tip.priority] || 'text-on-surface bg-surface-container';

        const div = document.createElement('div');
        div.className = "p-4 rounded-2xl bg-surface-container border border-outline-variant/50 flex flex-col justify-between gap-3 shadow-sm";
        div.innerHTML = `
          <div class="flex flex-col gap-1.5">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-full border ${pColor} font-semibold">${tip.priority}</span>
              <span class="text-[10px] font-mono text-on-surface-variant">${tip.tag}</span>
            </div>
            <h4 class="text-xs font-bold text-on-surface leading-snug mt-1">${idx+1}. ${escapeHtml(tip.title)}</h4>
            <p class="text-[11px] text-on-surface-variant leading-relaxed">${escapeHtml(tip.text)}</p>
          </div>
        `;
        tipsBox.appendChild(div);
      });
    }

    // Renderizar categorías de gastos con barras
    const catsBox = document.getElementById('report-categories-breakdown');
    if (catsBox && data.categories) {
      catsBox.innerHTML = '';
      if (data.categories.length === 0) {
        catsBox.innerHTML = '<span class="text-xs text-on-surface-variant">Sin gastos registrados este mes.</span>';
      } else {
        data.categories.forEach(c => {
          const row = document.createElement('div');
          row.className = "flex flex-col gap-1";
          row.innerHTML = `
            <div class="flex items-center justify-between text-xs">
              <span class="text-on-surface font-medium">${escapeHtml(c.category)}</span>
              <span class="font-mono text-on-surface-variant">€${fmt(c.amount)} (${c.pct}%)</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
              <div class="h-full bg-primary rounded-full" style="width: ${Math.min(100, c.pct)}%"></div>
            </div>
          `;
          catsBox.appendChild(row);
        });
      }
    }
  } catch (err) {
    console.warn("Error cargando reporte mensual:", err);
  }
}

window.openMonthlyReportModal = function() {
  const modal = document.getElementById('modal-monthly-report');
  if (modal) {
    modal.classList.remove('hidden');
    loadMonthlyReport();
  }
};

window.closeMonthlyReportModal = function() {
  const modal = document.getElementById('modal-monthly-report');
  if (modal) modal.classList.add('hidden');
};

window.printMonthlyReport = function() {
  window.print();
};

// --- Notificación Inteligente Quincenal y Cierre de Mes (Día 15 y Fin de Mes / Día 1) ---
window.checkMonthlyClosingNotification = function() {
  const banner = document.getElementById('banner-monthly-closing');
  if (!banner) return;

  const now = new Date();
  const day = now.getDate();
  const year = now.getFullYear();
  const month = now.getMonth();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const currentMonthKey = `${year}-${String(month + 1).padStart(2, '0')}`;

  const isMidMonth = (day === 15 || day === 16);
  const isMonthEndOrStart = (day === lastDayOfMonth || day === 1 || day === 2);

  const dismissedKey = localStorage.getItem('auravault_reminder_dismissed');
  const thisCycleKey = isMidMonth ? `${currentMonthKey}-15` : `${currentMonthKey}-end`;

  const tag = document.getElementById('banner-monthly-closing-tag');
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  if (isMidMonth && dismissedKey !== thisCycleKey) {
    banner.classList.remove('hidden');
    if (tag) tag.innerText = `Día ${day} • Revisión Quincenal (${monthNames[month]})`;
  } else if (isMonthEndOrStart && dismissedKey !== thisCycleKey) {
    banner.classList.remove('hidden');
    if (tag) {
      const closingMonthName = (day === 1 || day === 2) ? monthNames[(month + 11) % 12] : monthNames[month];
      tag.innerText = `Día ${day} • Cierre de Mes (${closingMonthName})`;
    }
  } else {
    banner.classList.add('hidden');
  }
};

window.dismissMonthlyClosingBanner = function() {
  const now = new Date();
  const day = now.getDate();
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentMonthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const thisCycleKey = (day >= 14 && day <= 20) ? `${currentMonthKey}-15` : `${currentMonthKey}-end`;
  localStorage.setItem('auravault_reminder_dismissed', thisCycleKey);
  localStorage.setItem('auravault_monthly_closing_dismissed', currentMonthKey);
  const banner = document.getElementById('banner-monthly-closing');
  if (banner) banner.classList.add('hidden');
};

// Función para testear y previsualizar la notificación quincenal / fin de mes
window.testMonthlyClosingBanner = function(forceShow = true) {
  const banner = document.getElementById('banner-monthly-closing');
  if (!banner) return;
  if (forceShow) {
    banner.classList.remove('hidden');
    const tag = document.getElementById('banner-monthly-closing-tag');
    if (tag) tag.innerText = "Simulación Día 15 / Fin de Mes • Actualización de Cuentas";
  } else {
    banner.classList.add('hidden');
  }
};

// Notificaciones nativas de Windows para Recordatorios Quincenales
window.testWindowsNotificationNow = async function() {
  try {
    const res = await fetch('/api/reminders/test', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      if (typeof showToast === 'function') {
        showToast('Notificación nativa de Windows enviada al Centro de Notificaciones', 'success');
      } else {
        alert('Notificación nativa enviada al Centro de Notificaciones de Windows.');
      }
    } else {
      alert('Error al emitir notificación: ' + (data.error || 'Desconocido'));
    }
  } catch (err) {
    console.error('Error probando notificación Windows:', err);
    alert('No se pudo comunicar con el servidor.');
  }
};

window.installWindowsSchedulerTask = async function() {
  try {
    const res = await fetch('/api/reminders/install-windows-task', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      const msg = `Tareas del Programador de Tareas de Windows registradas con éxito:\n\n• Día 15 (10:00 AM): ${data.tasks.day_15}\n• Fin de mes (18:00 PM): ${data.tasks.end_of_month}\n\nWindows te notificará directamente sin necesidad de tener la app abierta.`;
      alert(msg);
      const statusEl = document.getElementById('reminders-setting-status');
      if (statusEl) {
        statusEl.innerHTML = `
          <span class="material-symbols-outlined text-[13px] text-primary">task_alt</span>
          <span class="text-primary font-semibold">Tareas programadas de Windows registradas y activas</span>
        `;
      }
    } else {
      alert('Error registrando tareas en Windows: ' + (data.error || 'Permisos insuficientes'));
    }
  } catch (err) {
    console.error('Error instalando tarea de Windows:', err);
    alert('No se pudo programar la tarea en Windows.');
  }
};

// Obtener o crear una sesión de chat dedicada para el Reporte Mensual en la carpeta "Auditoría Mensual"
async function getOrCreateMonthlyReportChatSession(monthLabel, monthStr) {
  const cleanLabel = monthLabel || 'Noviembre 2026';
  const cleanStr = (monthStr || 'current').replace('-', '_');
  const targetId = `report_chat_${cleanStr}`;

  // 1. Buscar si ya existe la sesión en la lista actual
  let session = allSessions.find(s => s.id === targetId || (s.title && s.title.includes(`Reporte: ${cleanLabel}`)));

  if (!session) {
    // 2. Crear sesión en el backend vinculada a 'Auditoría Mensual'
    try {
      const resp = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: targetId,
          title: `Reporte: ${cleanLabel}`,
          persona: 'contable',
          icon: 'assessment',
          project: 'Auditoría Mensual'
        })
      });
      const res = await resp.json();
      if (res.success) {
        await loadChatSessions();
        session = allSessions.find(s => s.id === targetId) || { id: targetId, title: `Reporte: ${cleanLabel}` };
      }
    } catch (e) {
      console.error("Error creando sesión dedicada de reporte:", e);
    }
  }

  return session || { id: targetId };
}

window.askChatAboutMonthlyReport = async function() {
  closeMonthlyReportModal();

  // Si no tenemos cargado el reporte todavía, cargarlo primero
  if (!currentMonthlyReportData) {
    try {
      const res = await fetch('/api/reports/monthly');
      currentMonthlyReportData = await res.json();
    } catch(e) {}
  }

  const d = currentMonthlyReportData || {
    month_label: 'Noviembre 2026',
    month_str: '2026-11',
    savings_rate: 0,
    net_savings: 0,
    income: 0,
    expenses: 0,
    runway_months: 0,
    total_invested_val: 0,
    unrealized_profit: 0,
    tips: []
  };

  // 1. Obtener o crear la sesión de chat DEDICADA en la carpeta "Auditoría Mensual"
  const session = await getOrCreateMonthlyReportChatSession(d.month_label, d.month_str);
  activeSessionId = session.id;

  // 2. Navegar a la pestaña Chat y cargar la sesión dedicada
  switchTab('chat');
  await loadChatSessions();
  await loadChatHistory();

  // 3. Fijar el rol de Contable Forense
  const roleDropdown = document.getElementById('chat-persona-dropdown');
  if (roleDropdown) roleDropdown.value = 'contable';
  const roleBadge = document.getElementById('active-persona-label');
  if (roleBadge) roleBadge.innerText = 'Contable';

  // 4. Preparar el prompt forense
  const tip1 = d.tips && d.tips[0] ? `1. **${d.tips[0].title}** (${d.tips[0].tag}): ${d.tips[0].text}` : '';
  const tip2 = d.tips && d.tips[1] ? `2. **${d.tips[1].title}** (${d.tips[1].tag}): ${d.tips[1].text}` : '';
  const tip3 = d.tips && d.tips[2] ? `3. **${d.tips[2].title}** (${d.tips[2].tag}): ${d.tips[2].text}` : '';

  const prompt = `Realiza una auditoría forense a fondo de mi **Reporte Mensual de ${d.month_label}**. Mis cifras consolidadas son:
- **Tasa de Ahorro Real:** ${d.savings_rate}% (+€${fmt(d.net_savings)} de ahorro neto generado)
- **Flujo de Caja:** Ingresos €${fmt(d.income)} • Gastos €${fmt(d.expenses)}
- **Runway de Tesorería:** ${d.runway_months} meses de autonomía
- **Cartera Invertida:** €${fmt(d.total_invested_val)} (Plusvalía latente: +€${fmt(d.unrealized_profit)})

Mis 3 consejos estratégicos calculados son:
${tip1}
${tip2}
${tip3}

Por favor, actúa como mi auditor contable y asesor financiero personal: analiza la desviación de mis gastos, evalúa la solidez de mi tasa de ahorro frente a mi colchón de seguridad y dime qué medidas prioritarias debo tomar en las próximas dos semanas.`;

  // 5. Insertar el prompt en el input de la sesión recién abierta
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = prompt;
    input.focus();
  }
};

// ============================================================================
// 13. FUNCIONES & HERRAMIENTAS EJECUTABLES (TOOL CALLING & STEP WIZARD)
// ============================================================================

const CHAT_TOOLS_METADATA = {
  'create_transaction': {
    title: 'Registrar Transacción',
    desc: 'Registra un ingreso o gasto real o previsto con imputación contable directa.',
    icon: 'receipt_long',
    badge: 'Contable',
    color: 'text-primary',
    bg: 'bg-primary/15'
  },
  'dca_buy': {
    title: 'Aportación DCA a Activo',
    desc: 'Simula o ejecuta compra de títulos calculando nuevo precio medio ponderado.',
    icon: 'add_shopping_cart',
    badge: 'Inversión',
    color: 'text-secondary',
    bg: 'bg-secondary/15'
  },
  'simulate_compound': {
    title: 'Simular Interés Compuesto',
    desc: 'Proyección matemática de ahorro mensual, rentabilidad compuesta y tabla de hitos.',
    icon: 'trending_up',
    badge: 'Simulador',
    color: 'text-sky-400',
    bg: 'bg-sky-400/15'
  },
  'calculate_tax': {
    title: 'Calculadora IRPF del Ahorro',
    desc: 'Simulación fiscal con tramos progresivos (19%-28%) y compensación de minusvalías.',
    icon: 'calculate',
    badge: 'Fiscalidad',
    color: 'text-amber-400',
    bg: 'bg-amber-400/15'
  },
  'create_goal': {
    title: 'Nueva Meta de Ahorro',
    desc: 'Fija un objetivo financiero con importe, plazo y esfuerzo de ahorro mensual.',
    icon: 'savings',
    badge: 'Metas',
    color: 'text-tertiary',
    bg: 'bg-tertiary/15'
  },
  'generate_report': {
    title: 'Generar Reporte Forense',
    desc: 'Auditoría mensual completa con desglose de caja, tasa de ahorro y 3 consejos clave.',
    icon: 'assessment',
    badge: 'Auditoría',
    color: 'text-primary',
    bg: 'bg-primary/15'
  },
  'rebalancing_audit': {
    title: 'Rebalanceo (Regla 5/25)',
    desc: 'Comprobación de bandas de asignación y cálculo de aportaciones DCA sin ventas.',
    icon: 'balance',
    badge: 'Estrategia',
    color: 'text-secondary',
    bg: 'bg-secondary/15'
  },
  'cashflow_runrate': {
    title: 'Auditoría Runway & Colchón',
    desc: 'Meses de cobertura de emergencia frente a gastos reales en distintos escenarios.',
    icon: 'shield',
    badge: 'Tesorería',
    color: 'text-primary',
    bg: 'bg-primary/15'
  }
};

let activeToolWizard = {
  toolId: null,
  step: 1,
  data: {},
  generatedPrompt: ''
};

window.openChatToolsModal = function() {
  const modal = document.getElementById('modal-chat-tools');
  if (modal) modal.classList.remove('hidden');
  backToToolsCatalog();
};

window.closeChatToolsModal = function() {
  const modal = document.getElementById('modal-chat-tools');
  if (modal) modal.classList.add('hidden');
};

window.backToToolsCatalog = function() {
  const catalogView = document.getElementById('tools-catalog-view');
  const wizardView = document.getElementById('tools-wizard-view');
  if (catalogView) catalogView.classList.remove('hidden');
  if (wizardView) wizardView.classList.add('hidden');
  activeToolWizard = { toolId: null, step: 1, data: {}, generatedPrompt: '' };
};

window.triggerToolAction = function(toolId) {
  openToolWizard(toolId);
};

window.openToolWizard = function(toolId) {
  const meta = CHAT_TOOLS_METADATA[toolId];
  if (!meta) return;

  activeToolWizard.toolId = toolId;
  activeToolWizard.step = 1;
  activeToolWizard.data = {};
  activeToolWizard.generatedPrompt = '';

  const catalogView = document.getElementById('tools-catalog-view');
  const wizardView = document.getElementById('tools-wizard-view');
  if (catalogView) catalogView.classList.add('hidden');
  if (wizardView) wizardView.classList.remove('hidden');

  const iconEl = document.getElementById('tool-wizard-icon');
  const iconBox = document.getElementById('tool-wizard-icon-box');
  const titleEl = document.getElementById('tool-wizard-title');
  const descEl = document.getElementById('tool-wizard-desc');

  if (iconEl) iconEl.innerText = meta.icon;
  if (iconBox) {
    iconBox.className = `w-9 h-9 rounded-xl ${meta.bg} ${meta.color} flex items-center justify-center shrink-0`;
  }
  if (titleEl) titleEl.innerText = meta.title;
  if (descEl) descEl.innerText = meta.desc;

  renderToolWizardStep(1);
};

window.renderToolWizardStep = function(step) {
  activeToolWizard.step = step;
  const badge = document.getElementById('tool-wizard-step-badge');
  const step1El = document.getElementById('tool-wizard-step-1');
  const step2El = document.getElementById('tool-wizard-step-2');
  const btnBackText = document.getElementById('tool-wizard-btn-back-text');
  const btnNextText = document.getElementById('tool-wizard-btn-next-text');
  const btnNextIcon = document.getElementById('tool-wizard-btn-next-icon');
  const btnEditChat = document.getElementById('tool-wizard-btn-edit-chat');

  if (step === 1) {
    if (badge) badge.innerText = "Paso 1 de 2: Parámetros Clave";
    if (step1El) step1El.classList.remove('hidden');
    if (step2El) step2El.classList.add('hidden');
    if (btnBackText) btnBackText.innerText = "Catálogo";
    if (btnNextText) btnNextText.innerText = "Siguiente (Revisar)";
    if (btnNextIcon) btnNextIcon.innerText = "navigate_next";
    if (btnEditChat) btnEditChat.classList.add('hidden');

    renderToolWizardStep1Content(activeToolWizard.toolId);
  } else if (step === 2) {
    if (badge) badge.innerText = "Paso 2 de 2: Confirmación & Ejecución";
    if (step1El) step1El.classList.add('hidden');
    if (step2El) step2El.classList.remove('hidden');
    if (btnBackText) btnBackText.innerText = "Modificar Parámetros";
    if (btnNextText) btnNextText.innerText = "Ejecutar con IA";
    if (btnNextIcon) btnNextIcon.innerText = "rocket_launch";
    if (btnEditChat) btnEditChat.classList.remove('hidden');

    renderToolWizardStep2Content();
  }
};

window.prevToolWizardStep = function() {
  if (activeToolWizard.step === 2) {
    renderToolWizardStep(1);
  } else {
    backToToolsCatalog();
  }
};

window.nextToolWizardStep = function() {
  if (activeToolWizard.step === 1) {
    const success = collectToolWizardStep1Data(activeToolWizard.toolId);
    if (success) {
      renderToolWizardStep(2);
    }
  } else if (activeToolWizard.step === 2) {
    executeToolWizard(true);
  }
};

window.executeToolWizard = function(autoSend = true) {
  const promptPreview = document.getElementById('tool-wizard-prompt-preview');
  const prompt = promptPreview ? promptPreview.value.trim() : activeToolWizard.generatedPrompt;
  closeChatToolsModal();
  switchTab('chat');

  setTimeout(() => {
    const input = document.getElementById('chat-input');
    if (input) {
      input.value = prompt;
      input.dispatchEvent(new Event('input'));
      if (autoSend) {
        sendMessage();
      } else {
        input.focus();
      }
    }
  }, 200);
};

function renderToolWizardStep1Content(toolId) {
  const container = document.getElementById('tool-wizard-step-1');
  if (!container) return;
  container.innerHTML = '';

  try {
    const accountsOptions = (allAccounts && allAccounts.length > 0)
      ? allAccounts.map(a => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)} (${formatCurrency(a.balance)})</option>`).join('')
      : `<option value="Principal">Cuenta Principal</option>`;

  if (toolId === 'create_transaction') {
    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Tipo de Movimiento</label>
          <div class="grid grid-cols-2 gap-2 bg-surface-container-lowest p-1 rounded-xl border border-outline-variant/50">
            <button type="button" id="tw-tx-type-expense" onclick="setTwTxType('expense')" class="py-1.5 rounded-lg text-xs font-bold transition-all bg-error/15 text-error border border-error/30">Gasto</button>
            <button type="button" id="tw-tx-type-income" onclick="setTwTxType('income')" class="py-1.5 rounded-lg text-xs font-bold transition-all text-on-surface-variant hover:text-on-surface">Ingreso</button>
          </div>
          <input type="hidden" id="tw-tx-type-val" value="expense">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Importe (€)</label>
          <input type="number" id="tw-tx-amount" step="0.01" min="0.01" value="45.00" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors" placeholder="0.00">
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Concepto / Descripción</label>
        <input type="text" id="tw-tx-desc" value="Compra semanal alimentación" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors" placeholder="Ej: Compra supermercado, Cena, Gasolina...">
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Categoría</label>
          <select id="tw-tx-category" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            <option value="Alimentación">Alimentación</option>
            <option value="Vivienda">Vivienda</option>
            <option value="Transporte">Transporte</option>
            <option value="Ocio">Ocio</option>
            <option value="Suministros">Suministros (Luz, Agua, Gas)</option>
            <option value="Salud">Salud</option>
            <option value="Suscripciones">Suscripciones & Software</option>
            <option value="Nómina">Nómina / Salario</option>
            <option value="Inversión">Inversión / Transferencia Broker</option>
            <option value="Otros">Otros</option>
          </select>
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Cuenta Asociada</label>
          <select id="tw-tx-account" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            ${accountsOptions}
          </select>
        </div>
      </div>
    `;
  } else if (toolId === 'dca_buy') {
    const popularAssets = [
      { symbol: 'VWCE', name: 'Vanguard FTSE All-World (Acc)', price: 132.50 },
      { symbol: 'SMH', name: 'VanEck Semiconductor ETF', price: 248.80 },
      { symbol: 'DRAM', name: 'Defiance Memory & Storage ETF', price: 29.40 },
      { symbol: 'EUV', name: 'Defiance Lithography ETF', price: 34.20 },
      { symbol: 'AMEX:SPY', name: 'SPDR S&P 500 ETF Trust', price: 585.10 },
      { symbol: 'NASDAQ:QQQ', name: 'Invesco QQQ Trust (Nasdaq 100)', price: 508.30 },
      { symbol: 'BTC', name: 'Bitcoin (Spot)', price: 89500.00 },
      { symbol: 'AGGH', name: 'iShares Global Aggregate Bond', price: 4.85 }
    ];

    let combinedAssets = [...popularAssets];
    if (allInvestments && allInvestments.length > 0) {
      allInvestments.forEach(inv => {
        if (!combinedAssets.some(a => a.symbol === inv.symbol)) {
          combinedAssets.unshift({
            symbol: inv.symbol,
            name: inv.name,
            price: inv.current_price || inv.avg_buy_price || 100.0
          });
        }
      });
    }

    const assetOptionsHtml = combinedAssets.map(a => 
      `<option value="${escapeHtml(a.symbol)}" data-price="${a.price}" data-name="${escapeHtml(a.name)}">${escapeHtml(a.symbol)} - ${escapeHtml(a.name)} (~${formatCurrency(a.price)})</option>`
    ).join('');

    container.innerHTML = `
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Activo a Comprar (DCA)</label>
        <select id="tw-dca-asset" onchange="handleTwDcaAssetChange(this)" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
          ${assetOptionsHtml}
        </select>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Importe a Invertir (€)</label>
          <input type="number" id="tw-dca-amount" step="10" min="1" value="300" oninput="handleTwDcaAmountInput()" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Precio Estimado / Título (€)</label>
          <input type="number" id="tw-dca-price" step="0.01" min="0.01" value="132.50" oninput="handleTwDcaPriceInput()" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Títulos Resultantes (Estimado)</label>
          <input type="text" id="tw-dca-shares" value="2.26 títulos" readonly class="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-xl px-3 py-2 text-xs text-secondary font-mono">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Cuenta de Origen de Fondos</label>
          <select id="tw-dca-account" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            ${accountsOptions}
          </select>
        </div>
      </div>
    `;
    handleTwDcaAmountInput();
  } else if (toolId === 'simulate_compound') {
    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Capital Inicial (€)</label>
          <input type="number" id="tw-comp-init" step="100" min="0" value="1000" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Aportación Mensual (€)</label>
          <input type="number" id="tw-comp-monthly" step="25" min="1" value="300" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Rentabilidad Anual Estimada (%)</label>
          <input type="number" id="tw-comp-rate" step="0.5" min="0" max="100" value="7.0" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Horizonte Temporal (Años)</label>
          <input type="number" id="tw-comp-years" step="1" min="1" max="50" value="15" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
      </div>
    `;
  } else if (toolId === 'calculate_tax') {
    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Ganancia Patrimonial Bruta (€)</label>
          <input type="number" id="tw-tax-gain" step="500" min="0" value="10000" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Pérdidas Compensables Previas (€)</label>
          <input type="number" id="tw-tax-loss" step="250" min="0" value="0" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Tipo de Activo Fiscal</label>
        <select id="tw-tax-asset" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
          <option value="Fondos Indexados / ETFs">Fondos Indexados / ETFs</option>
          <option value="Acciones Individuales">Acciones Individuales</option>
          <option value="Criptomonedas / Activos Digitales">Criptomonedas / Activos Digitales (MiCA)</option>
          <option value="Dividendos y Rendimientos del Capital">Dividendos y Rendimientos del Capital Mobiliario</option>
          <option value="Transmisión Inmobiliaria">Transmisión Inmobiliaria</option>
        </select>
      </div>
    `;
  } else if (toolId === 'create_goal') {
    container.innerHTML = `
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Nombre del Objetivo</label>
        <input type="text" id="tw-goal-title" value="Fondo de Emergencia 6 Meses" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors" placeholder="Ej: Viaje a Japón, Entrada de Casa...">
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Meta (€)</label>
          <input type="number" id="tw-goal-target" step="100" min="1" value="6000" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Ahorro Actual (€)</label>
          <input type="number" id="tw-goal-current" step="50" min="0" value="1000" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Plazo (Meses)</label>
          <input type="number" id="tw-goal-months" step="1" min="1" max="120" value="12" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Categoría</label>
        <select id="tw-goal-category" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
          <option value="Seguridad">Seguridad / Colchón</option>
          <option value="Viajes">Viajes / Vacaciones</option>
          <option value="Vivienda">Vivienda / Reforma</option>
          <option value="Vehículo">Vehículo</option>
          <option value="Inversión">Inversión Patrimonial</option>
          <option value="Proyectos">Proyectos Personales</option>
        </select>
      </div>
    `;
  } else if (toolId === 'generate_report') {
    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Periodo Contable</label>
          <select id="tw-rep-period" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            <option value="Mes en curso (auditoría en tiempo real)">Mes en curso (auditoría en tiempo real)</option>
            <option value="Mes anterior (cierre definitivo consolidado)">Mes anterior (cierre definitivo consolidado)</option>
            <option value="Último trimestre móvil (90 días)">Último trimestre móvil (90 días)</option>
          </select>
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Enfoque Analítico Prioritario</label>
          <select id="tw-rep-focus" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            <option value="Diagnóstico 360° Integral">Diagnóstico 360° Integral</option>
            <option value="Detección de fugas de gasto y optimización">Detección de fugas de gasto y optimización</option>
            <option value="Tasa de ahorro y salud del colchón">Tasa de ahorro y salud del colchón</option>
            <option value="Rendimiento de cartera de inversión">Rendimiento de cartera de inversión</option>
          </select>
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Formato de Salida</label>
        <select id="tw-rep-format" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
          <option value="Resumen ejecutivo con 3 medidas directas de optimización">Resumen ejecutivo con 3 medidas directas de optimización</option>
          <option value="Auditoría forense exhaustiva partida a partida con tablas">Auditoría forense exhaustiva partida a partida con tablas</option>
        </select>
      </div>
    `;
  } else if (toolId === 'rebalancing_audit') {
    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Criterio de Tolerancia</label>
          <select id="tw-reb-rule" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            <option value="Regla 5/25 de David Swensen (5% absoluto o 25% relativo)">Regla 5/25 de David Swensen (5% abs. / 25% rel.)</option>
            <option value="Banda Estricta (±5% de desviación absoluta)">Banda Estricta (±5% de desviación absoluta)</option>
            <option value="Banda Moderada (±10% de desviación absoluta)">Banda Moderada (±10% de desviación absoluta)</option>
          </select>
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Capital Fresco Disponible para DCA (€)</label>
          <input type="number" id="tw-reb-capital" step="50" min="0" value="500" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Política de Rebalanceo</label>
        <select id="tw-reb-policy" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
          <option value="Solo compras DCA sin ventas (0% impacto fiscal de IRPF)">Solo compras DCA sin ventas (0% impacto fiscal IRPF)</option>
          <option value="Rebalanceo integral vendiendo activos sobreponderados">Rebalanceo integral vendiendo sobreponderados</option>
        </select>
      </div>
    `;
  } else if (toolId === 'cashflow_runrate') {
    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Colchón Objetivo Deseado (Meses)</label>
          <input type="number" id="tw-run-target" step="1" min="1" max="36" value="6" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
        </div>
        <div class="flex flex-col gap-1.5">
          <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Escenario de Gasto Base</label>
          <select id="tw-run-scenario" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
            <option value="Gasto medio real histórico de los últimos meses">Gasto medio real histórico</option>
            <option value="Gasto de subsistencia esencial (solo fijos, vivienda y comida)">Gasto de subsistencia esencial</option>
            <option value="Gasto del mes de máximo consumo">Gasto del mes de máximo consumo</option>
          </select>
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">Cuentas Líquidas Computadas</label>
        <select id="tw-run-accounts" class="w-full bg-surface-container border border-outline-variant/60 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary transition-colors">
          <option value="Todas las cuentas bancarias líquidas y remuneradas">Todas las cuentas bancarias líquidas y remuneradas</option>
          <option value="Solo cuentas corrientes operativas de gasto">Solo cuentas corrientes operativas</option>
          <option value="Solo cuentas de ahorro y depósitos de reserva">Solo cuentas de ahorro y depósitos</option>
        </select>
      </div>
    `;
  }
  } catch (err) {
    console.error("Error al renderizar el formulario del asistente de herramientas:", err);
    container.innerHTML = `
      <div class="p-4 rounded-xl bg-error/10 border border-error/30 text-xs text-error flex items-center gap-2">
        <span class="material-symbols-outlined text-[18px]">error</span>
        <span>Error cargando formulario: ${escapeHtml(err.message)}</span>
      </div>
    `;
  }
}

window.setTwTxType = function(type) {
  const btnExp = document.getElementById('tw-tx-type-expense');
  const btnInc = document.getElementById('tw-tx-type-income');
  const valInput = document.getElementById('tw-tx-type-val');
  if (valInput) valInput.value = type;

  if (type === 'expense') {
    if (btnExp) {
      btnExp.className = "py-1.5 rounded-lg text-xs font-bold transition-all bg-error/15 text-error border border-error/30";
    }
    if (btnInc) {
      btnInc.className = "py-1.5 rounded-lg text-xs font-bold transition-all text-on-surface-variant hover:text-on-surface";
    }
  } else {
    if (btnExp) {
      btnExp.className = "py-1.5 rounded-lg text-xs font-bold transition-all text-on-surface-variant hover:text-on-surface";
    }
    if (btnInc) {
      btnInc.className = "py-1.5 rounded-lg text-xs font-bold transition-all bg-primary/15 text-primary border border-primary/30";
    }
  }
};

window.handleTwDcaAssetChange = function(selectEl) {
  const opt = selectEl.options[selectEl.selectedIndex];
  if (!opt) return;
  const price = parseFloat(opt.getAttribute('data-price')) || 100;
  const priceInput = document.getElementById('tw-dca-price');
  if (priceInput) priceInput.value = price.toFixed(2);
  handleTwDcaAmountInput();
};

window.handleTwDcaAmountInput = function() {
  const amountInput = document.getElementById('tw-dca-amount');
  const priceInput = document.getElementById('tw-dca-price');
  const sharesInput = document.getElementById('tw-dca-shares');
  if (!amountInput || !priceInput || !sharesInput) return;

  const amount = parseFloat(amountInput.value) || 0;
  const price = parseFloat(priceInput.value) || 1;
  const shares = price > 0 ? (amount / price).toFixed(2) : '0';
  sharesInput.value = `~${shares} títulos`;
};

window.handleTwDcaPriceInput = function() {
  handleTwDcaAmountInput();
};

function collectToolWizardStep1Data(toolId) {
  const d = {};
  if (toolId === 'create_transaction') {
    d.type = document.getElementById('tw-tx-type-val')?.value || 'expense';
    d.typeLabel = d.type === 'expense' ? 'Gasto' : 'Ingreso';
    d.amount = parseFloat(document.getElementById('tw-tx-amount')?.value) || 0;
    d.desc = document.getElementById('tw-tx-desc')?.value.trim() || 'Movimiento contable';
    d.category = document.getElementById('tw-tx-category')?.value || 'Alimentación';
    d.account = document.getElementById('tw-tx-account')?.value || 'Principal';

    if (d.amount <= 0) {
      alert("Introduce un importe válido superior a 0 €.");
      return false;
    }

    activeToolWizard.generatedPrompt = `Registra una transacción contable de tipo ${d.typeLabel.toLowerCase()} por importe de ${d.amount.toFixed(2)} € con concepto "${d.desc}", categoría "${d.category}", imputada en la cuenta "${d.account}". Ejecuta la operación y confirma saldos.`;
  } else if (toolId === 'dca_buy') {
    const assetSelect = document.getElementById('tw-dca-asset');
    d.symbol = assetSelect?.value || 'VWCE';
    d.amount = parseFloat(document.getElementById('tw-dca-amount')?.value) || 0;
    d.price = parseFloat(document.getElementById('tw-dca-price')?.value) || 1;
    d.shares = d.price > 0 ? (d.amount / d.price).toFixed(2) : '0';
    d.account = document.getElementById('tw-dca-account')?.value || 'Principal';

    if (d.amount <= 0) {
      alert("Introduce un importe de aportación DCA superior a 0 €.");
      return false;
    }

    activeToolWizard.generatedPrompt = `Ejecuta una simulación de compra DCA del activo ${d.symbol} por un importe de ${d.amount.toFixed(2)} € (aproximadamente ${d.shares} títulos a ~${d.price.toFixed(2)} €/título), debitando los fondos de la cuenta "${d.account}". Modela el impacto en el precio medio ponderado y el nuevo peso en cartera.`;
  } else if (toolId === 'simulate_compound') {
    d.init = parseFloat(document.getElementById('tw-comp-init')?.value) || 0;
    d.monthly = parseFloat(document.getElementById('tw-comp-monthly')?.value) || 0;
    d.rate = parseFloat(document.getElementById('tw-comp-rate')?.value) || 7;
    d.years = parseInt(document.getElementById('tw-comp-years')?.value) || 15;

    activeToolWizard.generatedPrompt = `Simula una proyección cuantitativa de interés compuesto con un capital inicial de ${d.init.toFixed(0)} €, aportación mensual de ${d.monthly.toFixed(0)} € a una rentabilidad anual esperada del ${d.rate}% durante ${d.years} años. Desglosa los hitos en una tabla Markdown con total aportado, intereses generados y capital final.`;
  } else if (toolId === 'calculate_tax') {
    d.gain = parseFloat(document.getElementById('tw-tax-gain')?.value) || 0;
    d.loss = parseFloat(document.getElementById('tw-tax-loss')?.value) || 0;
    d.asset = document.getElementById('tw-tax-asset')?.value || 'Fondos Indexados / ETFs';

    activeToolWizard.generatedPrompt = `Calcula el escenario fiscal detallado del IRPF para una ganancia patrimonial bruta de ${d.gain.toFixed(0)} € en ${d.asset}, aplicando ${d.loss.toFixed(0)} € de pérdidas compensables previas. Desglosa los tramos del ahorro (19%, 21%, 23%, 27%, 28%), la cuota íntegra a pagar y el importe neto final libre de impuestos.`;
  } else if (toolId === 'create_goal') {
    d.title = document.getElementById('tw-goal-title')?.value.trim() || 'Meta de Ahorro';
    d.target = parseFloat(document.getElementById('tw-goal-target')?.value) || 1000;
    d.current = parseFloat(document.getElementById('tw-goal-current')?.value) || 0;
    d.months = parseInt(document.getElementById('tw-goal-months')?.value) || 12;
    d.category = document.getElementById('tw-goal-category')?.value || 'Seguridad';

    activeToolWizard.generatedPrompt = `Crea un objetivo financiero de ahorro titulado "${d.title}" con una meta de ${d.target.toFixed(0)} €, capital inicial acumulado de ${d.current.toFixed(0)} €, plazo estimado de ${d.months} meses y categoría "${d.category}". Calcula el esfuerzo de ahorro mensual requerido para alcanzarlo con éxito.`;
  } else if (toolId === 'generate_report') {
    d.period = document.getElementById('tw-rep-period')?.value || 'Mes en curso';
    d.focus = document.getElementById('tw-rep-focus')?.value || 'Diagnóstico 360° Integral';
    d.format = document.getElementById('tw-rep-format')?.value || 'Resumen ejecutivo';

    activeToolWizard.generatedPrompt = `Genera un informe forense mensual detallado del periodo '${d.period}' con enfoque prioritario en '${d.focus}'. Presenta el balance consolidado, la tasa de ahorro conseguida y 3 recomendaciones estratégicas directas para optimizar mis finanzas hoy.`;
  } else if (toolId === 'rebalancing_audit') {
    d.rule = document.getElementById('tw-reb-rule')?.value || 'Regla 5/25 de David Swensen';
    d.capital = parseFloat(document.getElementById('tw-reb-capital')?.value) || 0;
    d.policy = document.getElementById('tw-reb-policy')?.value || 'Solo compras DCA';

    activeToolWizard.generatedPrompt = `Realiza una auditoría cuantitativa de rebalanceo de mi cartera según el criterio '${d.rule}'. Con un capital disponible para aportación fresca de ${d.capital.toFixed(0)} € bajo la política '${d.policy}', calcula qué activos están infraponderados y la orden de compra DCA recomendada para rebalancear sin incurrir en ventas.`;
  } else if (toolId === 'cashflow_runrate') {
    d.target = parseInt(document.getElementById('tw-run-target')?.value) || 6;
    d.scenario = document.getElementById('tw-run-scenario')?.value || 'Gasto medio real histórico';
    d.accounts = document.getElementById('tw-run-accounts')?.value || 'Todas las cuentas';

    activeToolWizard.generatedPrompt = `Audita mi tesorería y liquidez disponible considerando '${d.accounts}'. Calcula el runway (meses de autonomía financiera) frente al '${d.scenario}', contrastándolo con mi objetivo de ${d.target} meses de colchón. Diagnostica si existe sobreliquidez o margen de contención.`;
  }

  activeToolWizard.data = d;
  return true;
}

function renderToolWizardStep2Content() {
  const summaryBox = document.getElementById('tool-wizard-params-summary');
  const promptPreview = document.getElementById('tool-wizard-prompt-preview');
  const d = activeToolWizard.data || {};
  const toolId = activeToolWizard.toolId;

  if (summaryBox) {
    let chipsHtml = '';
    const addChip = (label, value) => {
      chipsHtml += `
        <div class="p-2 rounded-xl bg-surface-container border border-outline-variant/30 flex flex-col gap-0.5">
          <span class="text-[10px] text-on-surface-variant font-medium">${escapeHtml(label)}</span>
          <span class="text-xs font-bold text-on-surface font-mono truncate">${escapeHtml(String(value))}</span>
        </div>
      `;
    };

    if (toolId === 'create_transaction') {
      addChip('Tipo', d.typeLabel);
      addChip('Importe', formatCurrency(d.amount));
      addChip('Concepto', d.desc);
      addChip('Categoría', d.category);
      addChip('Cuenta', d.account);
    } else if (toolId === 'dca_buy') {
      addChip('Activo', d.symbol);
      addChip('Aportación', formatCurrency(d.amount));
      addChip('Precio Est.', formatCurrency(d.price));
      addChip('Títulos Est.', `~${d.shares}`);
      addChip('Cuenta Cargo', d.account);
    } else if (toolId === 'simulate_compound') {
      addChip('Capital Inicial', formatCurrency(d.init));
      addChip('Aportación Mensual', formatCurrency(d.monthly));
      addChip('Rentabilidad', `${d.rate}% / año`);
      addChip('Horizonte', `${d.years} años`);
    } else if (toolId === 'calculate_tax') {
      addChip('Plusvalía Bruta', formatCurrency(d.gain));
      addChip('Pérdidas Previas', formatCurrency(d.loss));
      addChip('Tipo de Activo', d.asset);
    } else if (toolId === 'create_goal') {
      addChip('Meta', d.title);
      addChip('Importe Objetivo', formatCurrency(d.target));
      addChip('Ahorro Actual', formatCurrency(d.current));
      addChip('Plazo', `${d.months} meses`);
    } else if (toolId === 'generate_report') {
      addChip('Periodo', d.period);
      addChip('Enfoque', d.focus);
    } else if (toolId === 'rebalancing_audit') {
      addChip('Criterio', d.rule);
      addChip('Capital DCA', formatCurrency(d.capital));
      addChip('Política', d.policy);
    } else if (toolId === 'cashflow_runrate') {
      addChip('Objetivo Runway', `${d.target} meses`);
      addChip('Escenario', d.scenario);
      addChip('Cuentas', d.accounts);
    }

    summaryBox.innerHTML = chipsHtml;
  }

  if (promptPreview) {
    promptPreview.value = activeToolWizard.generatedPrompt;
  }
}

// ============================================================================
// VENTANA DE AYUDA Y GUÍA DE CAPACIDADES DE LA IA LOCAL
// ============================================================================
window.openAiHelpModal = function(initialTab = 'all') {
  const modal = document.getElementById('modal-ai-help');
  if (modal) {
    modal.classList.remove('hidden');
    switchAiHelpTab(initialTab);
  }
};

window.closeAiHelpModal = function() {
  const modal = document.getElementById('modal-ai-help');
  if (modal) modal.classList.add('hidden');
};

window.switchAiHelpTab = function(tabName) {
  const buttons = document.querySelectorAll('#ai-help-tabs-bar .ai-help-tab-btn');
  buttons.forEach(btn => {
    const isTarget = btn.getAttribute('data-tab') === tabName;
    if (isTarget) {
      btn.className = "ai-help-tab-btn active px-3 py-1.5 rounded-xl text-xs font-semibold bg-primary/20 text-primary border border-primary/30 transition-all cursor-pointer whitespace-nowrap";
    } else {
      btn.className = "ai-help-tab-btn px-3 py-1.5 rounded-xl text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all cursor-pointer whitespace-nowrap";
    }
  });

  const sections = {
    where: document.getElementById('ai-help-section-where'),
    tools: document.getElementById('ai-help-section-tools'),
    roles: document.getElementById('ai-help-section-roles'),
    privacy: document.getElementById('ai-help-section-privacy')
  };

  if (tabName === 'all') {
    Object.values(sections).forEach(sec => sec && sec.classList.remove('hidden'));
  } else {
    Object.entries(sections).forEach(([key, sec]) => {
      if (!sec) return;
      if (key === tabName) {
        sec.classList.remove('hidden');
      } else {
        sec.classList.add('hidden');
      }
    });
  }
};

window.tryAiPromptFromHelp = function(promptText) {
  closeAiHelpModal();
  switchTab('chat');
  setTimeout(() => {
    insertPrompt(promptText);
  }, 200);
};

// ============================================================================
// PROCESAMIENTO Y TARJETAS INTERACTIVAS DE TOOL CALLING EN EL CHAT
// ============================================================================
window.processChatToolCall = async function(callObj, contentBox) {
  if (!callObj || !callObj.tool) return;

  const cardContainer = document.createElement('div');
  cardContainer.className = "chat-tool-result-container mt-3 flex flex-col gap-2";
  cardContainer.innerHTML = `
    <div class="p-3 rounded-2xl bg-surface-container border border-outline-variant/40 flex items-center gap-2.5 text-xs text-on-surface-variant font-mono animate-pulse">
      <span class="material-symbols-outlined text-[18px] text-primary animate-spin">sync</span>
      <span>Procesando acción automática: ${escapeHtml(callObj.tool)}...</span>
    </div>
  `;
  contentBox.appendChild(cardContainer);

  try {
    const resp = await fetch('/api/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tool_id: callObj.tool,
        parameters: callObj.params || {}
      })
    });
    const res = await resp.json();
    renderToolResultCard(res, cardContainer, callObj);
    if (res.success) {
      loadAllData();
    }
  } catch(err) {
    cardContainer.innerHTML = `
      <div class="p-3 rounded-2xl bg-error/10 border border-error/30 text-xs text-error flex items-center gap-2">
        <span class="material-symbols-outlined text-[18px]">error</span>
        <span>Error ejecutando acción: ${escapeHtml(err.message)}</span>
      </div>
    `;
  }
};

window.renderToolResultCard = function(res, cardContainer, callObj) {
  if (!cardContainer) return;

  // CASO A: Requiere autorización explícita (Operación relevante > 300 €)
  if (res.requires_confirmation) {
    cardContainer.innerHTML = `
      <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex flex-col gap-2.5 shadow-md">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-amber-400 font-semibold text-xs">
            <span class="material-symbols-outlined text-[18px]">security</span>
            <span>${escapeHtml(res.warning_title || 'Autorización de Operación')}</span>
          </div>
          <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
            Importe: €${fmt(res.amount)}
          </span>
        </div>
        <p class="text-xs text-on-surface leading-relaxed">${escapeHtml(res.message)}</p>
        <div class="flex items-center gap-2.5 pt-1">
          <button type="button" class="btn-confirm-tool flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-on-primary text-xs font-semibold shadow-sm transition-all cursor-pointer">
            <span class="material-symbols-outlined text-[16px]">check_circle</span>
            <span>Confirmar y Ejecutar</span>
          </button>
          <button type="button" class="btn-cancel-tool px-3 py-1.5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface text-xs transition-colors cursor-pointer">
            <span>Cancelar</span>
          </button>
        </div>
      </div>
    `;

    const btnConfirm = cardContainer.querySelector('.btn-confirm-tool');
    const btnCancel = cardContainer.querySelector('.btn-cancel-tool');

    if (btnConfirm) {
      btnConfirm.onclick = async () => {
        btnConfirm.disabled = true;
        btnConfirm.innerHTML = `<span class="material-symbols-outlined text-[16px] animate-spin">sync</span><span>Ejecutando...</span>`;
        try {
          const resp = await fetch('/api/tools/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tool_id: res.tool,
              parameters: { ...(res.params || {}), confirmed: true }
            })
          });
          const confRes = await resp.json();
          renderToolResultCard(confRes, cardContainer, callObj);
          if (confRes.success) loadAllData();
        } catch(e) {
          cardContainer.innerHTML = `<div class="p-3 text-xs text-error">Error al autorizar: ${e.message}</div>`;
        }
      };
    }

    if (btnCancel) {
      btnCancel.onclick = () => {
        cardContainer.innerHTML = `
          <div class="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface-variant flex items-center gap-2">
            <span class="material-symbols-outlined text-[16px]">cancel</span>
            <span>Operación de €${fmt(res.amount)} cancelada por el usuario.</span>
          </div>
        `;
      };
    }
    return;
  }

  // CASO B: Error
  if (!res.success) {
    cardContainer.innerHTML = `
      <div class="p-3 rounded-2xl bg-error/10 border border-error/30 text-xs text-error flex items-center gap-2">
        <span class="material-symbols-outlined text-[18px]">error</span>
        <span>${escapeHtml(res.error || 'No se pudo completar la operación.')}</span>
      </div>
    `;
    return;
  }

  // CASO C: Éxito específico por herramienta
  const tid = res.tool || callObj?.tool;
  const d = res.details || {};

  if (tid === 'create_transaction') {
    const isIncome = d.type === 'income';
    const color = isIncome ? 'text-primary' : 'text-error';
    const border = isIncome ? 'border-primary/40' : 'border-error/40';
    const iconBg = isIncome ? 'bg-primary/20 text-primary' : 'bg-error/20 text-error';
    const icon = isIncome ? 'south_west' : 'payments';

    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border ${border} flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-lg ${iconBg} flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[16px]">${icon}</span>
            </div>
            <div class="flex flex-col">
              <span class="text-xs font-bold text-on-surface">${isIncome ? 'Ingreso Registrado' : 'Gasto Contabilizado'}</span>
              <span class="text-[10px] font-mono text-on-surface-variant">${d.date} • ${escapeHtml(d.account_name || 'Cuenta')}</span>
            </div>
          </div>
          <span class="text-sm font-bold font-mono ${color}">${isIncome ? '+' : '-'}€${fmt(d.amount)}</span>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-outline-variant/30 text-xs">
          <div class="flex items-center gap-2 flex-wrap min-w-0">
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">${escapeHtml(d.category)}</span>
            <span class="text-[10px] text-on-surface-variant truncate max-w-[200px]">${escapeHtml(d.description)}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button onclick="switchTab('cuentas')" class="text-xs text-primary hover:underline font-medium cursor-pointer">Ver en Cuentas</button>
            <button onclick="undoChatTransaction(${d.tx_id}, this)" class="text-xs text-error hover:underline flex items-center gap-0.5 cursor-pointer" title="Revertir este movimiento y reponer el saldo">
              <span class="material-symbols-outlined text-[14px]">undo</span>
              <span>Deshacer</span>
            </button>
          </div>
        </div>
      </div>
    `;
  } else if (tid === 'dca_buy') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-secondary/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-lg bg-secondary/20 text-secondary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[16px]">add_shopping_cart</span>
            </div>
            <div class="flex flex-col">
              <span class="text-xs font-bold text-on-surface">Aportación DCA Registrada</span>
              <span class="text-[10px] font-mono text-secondary">${escapeHtml(d.symbol)} • ${escapeHtml(d.asset_name || '')}</span>
            </div>
          </div>
          <span class="text-xs font-mono font-bold text-primary">+${d.units_added} uds (Total: ${d.new_total_units})</span>
        </div>
        <div class="grid grid-cols-2 gap-2 text-xs font-mono bg-surface-container-low p-2 rounded-xl border border-outline-variant/30">
          <div><span class="text-[10px] text-on-surface-variant block">PMC Anterior:</span> €${fmt(d.old_avg_price)}</div>
          <div><span class="text-[10px] text-secondary font-semibold block">Nuevo PMC Ponderado:</span> €${fmt(d.new_avg_price)}</div>
        </div>
        <div class="flex items-center justify-between text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/30">
          <span>Debitado de: <strong>${escapeHtml(d.account_name)}</strong> (Saldo restante: €${fmt(d.account_balance_remaining)})</span>
          <button onclick="switchTab('inversiones')" class="text-secondary hover:underline font-semibold flex items-center gap-1 cursor-pointer">
            <span>Ver Cartera</span>
            <span class="material-symbols-outlined text-[14px]">chevron_right</span>
          </button>
        </div>
      </div>
    `;
  } else if (tid === 'create_goal') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-tertiary/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-lg bg-tertiary/20 text-tertiary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[16px]">savings</span>
            </div>
            <div class="flex flex-col">
              <span class="text-xs font-bold text-on-surface">Nuevo Objetivo de Ahorro</span>
              <span class="text-[10px] font-mono text-on-surface-variant">${escapeHtml(d.title)}</span>
            </div>
          </div>
          <span class="text-sm font-bold font-mono text-primary">€${fmt(d.target_amount)}</span>
        </div>
        <div class="flex items-center justify-between text-xs bg-surface-container-low p-2 rounded-xl border border-outline-variant/30 font-mono">
          <span>Plazo: ${d.months_left} meses (${d.target_date})</span>
          <span class="text-primary font-bold">Cuota: €${fmt(d.monthly_required)}/mes</span>
        </div>
        <p class="text-[11px] text-on-surface-variant leading-relaxed">${escapeHtml(d.feasibility_desc)}</p>
        <div class="flex justify-end pt-1 border-t border-outline-variant/30">
          <button onclick="switchTab('dashboard')" class="text-xs text-primary hover:underline font-medium cursor-pointer">Ver Metas en Dashboard →</button>
        </div>
      </div>
    `;
  } else if (tid === 'simulate_compound_interest' || tid === 'simulate_compound') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-sky-400/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-sky-400 text-[18px]">trending_up</span>
            <span class="text-xs font-bold text-on-surface">Proyección Interés Compuesto (${d.years || 10} años al ${d.annual_return_pct || 7}%)</span>
          </div>
          <span class="text-xs font-mono font-bold text-sky-400 bg-sky-400/15 px-2 py-0.5 rounded-full">${d.multiplier || '2.0'}x Multiplicador</span>
        </div>
        <div class="overflow-x-auto text-xs">
          ${marked.parse(d.markdown_table || '')}
        </div>
      </div>
    `;
  } else if (tid === 'calculate_tax_scenario' || tid === 'calculate_tax') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-amber-400/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-amber-400 text-[18px]">calculate</span>
            <span class="text-xs font-bold text-on-surface">Liquidación Fiscal IRPF (Base del Ahorro)</span>
          </div>
          <span class="text-xs font-mono font-bold text-amber-400 bg-amber-400/15 px-2 py-0.5 rounded-full">Tipo Efectivo: ${d.effective_tax_rate || 19}%</span>
        </div>
        <div class="overflow-x-auto text-xs">
          ${marked.parse(d.markdown_table || '')}
        </div>
      </div>
    `;
  } else if (tid === 'portfolio_rebalancing_audit' || tid === 'rebalancing_audit') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-secondary/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-secondary text-[18px]">balance</span>
            <span class="text-xs font-bold text-on-surface">Auditoría Cuantitativa de Rebalanceo (Regla 5/25)</span>
          </div>
          <span class="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full ${d.rebalance_needed ? 'bg-amber-400/20 text-amber-300' : 'bg-primary/20 text-primary'}">
            ${d.rebalance_needed ? 'Ajustes DCA Recomendados' : 'Cartera Equilibrada'}
          </span>
        </div>
        <div class="overflow-x-auto text-xs">
          ${marked.parse(d.markdown_table || '')}
        </div>
        <div class="flex justify-end pt-1">
          <button onclick="switchTab('inversiones')" class="text-xs text-secondary hover:underline font-semibold cursor-pointer">Ir a Cartera de Inversiones →</button>
        </div>
      </div>
    `;
  } else if (tid === 'audit_cashflow_runrate' || tid === 'cashflow_runrate') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-primary/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-primary text-[18px]">shield</span>
            <span class="text-xs font-bold text-on-surface">Auditoría de Liquidez & Runway</span>
          </div>
          <span class="text-xs font-mono font-bold text-primary bg-primary/15 px-2 py-0.5 rounded-full">${d.runway_months || 6} meses de colchón</span>
        </div>
        <p class="text-xs text-on-surface-variant">Liquidez en cuentas: <strong class="text-on-surface">€${fmt(d.liquidity)}</strong> • Gasto medio mensual: <strong class="text-on-surface">€${fmt(d.avg_monthly_burn)}/mes</strong></p>
        <ul class="text-xs text-on-surface space-y-1 list-disc list-inside">
          ${(d.action_tips || []).map(tip => `<li>${escapeHtml(tip)}</li>`).join('')}
        </ul>
      </div>
    `;
  } else if (tid === 'generate_monthly_report' || tid === 'generate_report') {
    cardContainer.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-surface-container border border-primary/40 flex flex-col gap-2.5 shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-primary text-[18px]">assessment</span>
            <span class="text-xs font-bold text-on-surface">Informe Financiero Mensual Forense</span>
          </div>
          <span class="text-xs font-mono font-bold text-primary bg-primary/15 px-2 py-0.5 rounded-full">${d.month || 'Actual'}/${d.year || '2026'}</span>
        </div>
        <p class="text-xs text-on-surface leading-relaxed">${escapeHtml(res.message || 'Informe generado correctamente.')}</p>
        <div class="flex justify-end pt-1">
          <button onclick="switchTab('dashboard')" class="text-xs text-primary hover:underline font-medium cursor-pointer">Ver Dashboard Consolidado →</button>
        </div>
      </div>
    `;
  } else {
    cardContainer.innerHTML = `
      <div class="p-3 rounded-2xl bg-surface-container border border-primary/30 text-xs text-on-surface flex items-center gap-2">
        <span class="material-symbols-outlined text-primary text-[18px]">done_all</span>
        <span>${escapeHtml(res.message || 'Acción completada con éxito.')}</span>
      </div>
    `;
  }
};

window.undoChatTransaction = async function(txId, btnElement) {
  if (!confirm("¿Deseas revertir este movimiento y reponer el saldo en tu cuenta?")) return;
  try {
    const res = await fetch(`/api/transactions/${txId}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      if (btnElement) {
        const card = btnElement.closest('.chat-tool-result-container');
        if (card) {
          card.innerHTML = `
            <div class="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface-variant flex items-center gap-2">
              <span class="material-symbols-outlined text-[16px] text-primary">undo</span>
              <span>Movimiento revertido correctamente. Saldo restaurado en cuenta.</span>
            </div>
          `;
        }
      }
      loadAllData();
    } else {
      alert("No se pudo revertir el movimiento: " + (data.error || 'Error'));
    }
  } catch(e) {
    alert("Error al revertir: " + e.message);
  }
};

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
  switchTab('chat');
  setTimeout(() => {
    insertPrompt("Realiza una auditoría forense de mis gastos recurrentes: analiza el impacto de mi alquiler y las fluctuaciones que estoy experimentando en mis recibos variables (alimentación, luz, agua y gas). ¿Qué medidas de contención o presupuesto sobre cerrado me recomiendas para el próximo mes?");
  }, 300);
};

// =========================================================================
// --- MODAL DE AUDITORÍA DE SUMINISTRO (AGUA, LUZ, GAS, ETC.) & MINI-CHAT IA ---
// =========================================================================

let currentSupplyKey = 'agua';
let currentSupplyCustomConcept = '';
let currentSupplyData = null;
let supplyTimelineChartInstance = null;
let currentAttachedSupplyBillText = null;
let currentAttachedSupplyBillName = null;
let supplyChatHistory = [];

function detectSupplyKey(concept, category) {
  const text = `${concept || ''} ${category || ''}`.toLowerCase();

  // 1. Alquiler / Vivienda / Hipoteca
  if (text.includes('alquiler') || text.includes('renta') || text.includes('vivienda') || text.includes('arrendamiento') || text.includes('hipoteca') || text.includes('casero') || text.includes('inmobiliaria')) {
    return 'alquiler';
  }

  // 2. Wifi, Fibra, Internet & Telefonía móvil
  const telecomKeywords = [
    'wifi', 'wi-fi', 'fibra', 'internet', 'telefono', 'teléfono', 'movil', 'móvil', 
    'telecom', 'digi', 'pepephone', 'o2', 'vodafone', 'orange', 'movistar', 
    'masmovil', 'másmóvil', 'yoigo', 'lowi', 'finetwork', 'simyo', 'jazztel', 'adsl'
  ];
  if (telecomKeywords.some(k => text.includes(k))) {
    return 'telecom';
  }

  // 3. Luz & Electricidad
  if (text.includes('luz') || text.includes('electric') || text.includes('iberdrola') || text.includes('endesa') || text.includes('naturgy') || text.includes('energia') || text.includes('energía') || text.includes('totalenergies') || text.includes('holaluz') || text.includes('curenergia')) {
    return 'luz';
  }

  // 4. Gas & Calefacción
  if (text.includes('gas') || text.includes('butano') || text.includes('repsol gas') || text.includes('calefaccion') || text.includes('calefacción') || text.includes('bombona')) {
    return 'gas';
  }

  // 5. Agua & Saneamiento
  if (text.includes('agua') || text.includes('emasesa') || text.includes('canal') || text.includes('aqualia') || text.includes('agbar') || text.includes('sorea') || text.includes('hidralia') || text.includes('facsa')) {
    return 'agua';
  }

  // 6. Alimentación & Supermercado
  if (text.includes('super') || text.includes('mercadona') || text.includes('carrefour') || text.includes('dia') || text.includes('lidl') || text.includes('alimentacion') || text.includes('alimentación') || text.includes('comida') || text.includes('alcampo') || text.includes('eroski') || text.includes('consum') || text.includes('aldi')) {
    return 'alimentacion';
  }

  // Fallback inteligente según categoría
  if ((category || '').toLowerCase().includes('vivienda')) return 'alquiler';
  if ((category || '').toLowerCase().includes('suscripciones')) return 'telecom';

  return 'alquiler';
}

window.openSupplyAuditModal = async function(supplyKey, customConcept = '') {
  currentSupplyKey = supplyKey || 'agua';
  currentSupplyCustomConcept = customConcept || '';
  currentAttachedSupplyBillText = null;
  currentAttachedSupplyBillName = null;
  supplyChatHistory = [];

  const modal = document.getElementById('modal-supply-detail');
  if (!modal) return;

  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');

  // Reset tab to benchmark initially
  switchSupplyModalTab('benchmark');

  // Reset bill badge
  removeSupplyAttachedBill();

  // Show loading indicator in header and card areas
  const titleEl = document.getElementById('supply-modal-title');
  if (titleEl) titleEl.innerText = `Cargando auditoría de ${customConcept || supplyKey}...`;

  try {
    const q = customConcept ? `?concept=${encodeURIComponent(customConcept)}` : '';
    const res = await fetch(`/api/recurrent/supply/${encodeURIComponent(currentSupplyKey)}${q}`);
    const data = await res.json();

    if (!data.success) {
      throw new Error(data.error || 'Error al obtener datos del suministro');
    }

    currentSupplyData = data;
    renderSupplyDetailModal(data);
    initSupplyChat(data);
  } catch (err) {
    console.error('Error abriendo auditoría de suministro:', err);
    if (titleEl) titleEl.innerText = `Error al cargar auditoría`;
    alert('No se pudo cargar la auditoría del suministro: ' + err.message);
  }
};

window.closeSupplyAuditModal = function() {
  const modal = document.getElementById('modal-supply-detail');
  if (modal) modal.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');

  if (supplyTimelineChartInstance) {
    supplyTimelineChartInstance.destroy();
    supplyTimelineChartInstance = null;
  }
};

// Cerrar modales al hacer clic fuera del contenido (backdrop)
['modal-supply-detail', 'modal-ai-forecast', 'modal-investment-simulator'].forEach(modalId => {
  const el = document.getElementById(modalId);
  if (el) {
    el.addEventListener('click', (e) => {
      if (e.target === el) {
        if (modalId === 'modal-supply-detail') window.closeSupplyAuditModal();
        else if (modalId === 'modal-ai-forecast') window.closeAiForecastModal();
        else if (modalId === 'modal-investment-simulator') window.closeInvestmentSimulatorModal();
      }
    });
  }
});

window.switchSupplyModalTab = function(tab) {
  const btnBench = document.getElementById('supply-tab-btn-benchmark');
  const btnChat = document.getElementById('supply-tab-btn-chat');
  const viewBench = document.getElementById('supply-view-benchmark');
  const viewChat = document.getElementById('supply-view-chat');

  if (tab === 'benchmark') {
    if (btnBench) {
      btnBench.className = "px-3 py-1.5 rounded-xl text-xs font-semibold bg-primary/15 text-primary border border-primary/30 flex items-center gap-1.5 transition-all cursor-pointer";
    }
    if (btnChat) {
      btnChat.className = "px-3 py-1.5 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center gap-1.5 transition-all cursor-pointer";
    }
    if (viewBench) viewBench.classList.remove('hidden');
    if (viewChat) viewChat.classList.add('hidden');
  } else {
    if (btnBench) {
      btnBench.className = "px-3 py-1.5 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center gap-1.5 transition-all cursor-pointer";
    }
    if (btnChat) {
      btnChat.className = "px-3 py-1.5 rounded-xl text-xs font-semibold bg-secondary/15 text-secondary border border-secondary/30 flex items-center gap-1.5 transition-all cursor-pointer";
    }
    if (viewBench) viewBench.classList.add('hidden');
    if (viewChat) viewChat.classList.remove('hidden');

    // Descartar indicador de mensaje no leído
    const unreadDot = document.getElementById('supply-chat-unread-dot');
    if (unreadDot) unreadDot.classList.add('hidden');

    // Scroll to bottom of chat
    const chatBox = document.getElementById('supply-chat-messages');
    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
  }
};

function renderSupplyDetailModal(data) {
  const metrics = data.metrics || {};
  const benchmark = data.benchmark || {};
  const seasonality = benchmark.seasonality || {};
  const receipts = data.recent_receipts || data.receipts || [];
  const timeline = data.timeline || [];

  const userAvg = metrics.user_monthly_avg ?? data.user_avg ?? 0;
  const spainAnnualAvg = metrics.spain_monthly_avg ?? benchmark.national_avg_monthly ?? 20.0;
  const spainSeasonalAvg = metrics.spain_seasonal_avg ?? (seasonality.spain_seasonal_avg ?? spainAnnualAvg);
  const seasonalMonth = metrics.seasonal_month_name || seasonality.month_name || 'Mes actual';
  const seasonalFactor = metrics.seasonal_factor || seasonality.factor || 1.0;
  const seasonalFactorPct = metrics.seasonal_factor_pct || seasonality.factor_pct || 0;

  const lastReceipt = metrics.last_amount ?? data.last_receipt ?? 0;
  const lastDate = metrics.last_date ?? data.last_date ?? 'N/D';
  const unitCostStr = benchmark.avg_unit_cost ? `~${benchmark.avg_unit_cost} ${benchmark.unit_metric || ''}` : (benchmark.typical_consumption || 'N/D');

  // 1. Cabecera e Identidad Visual
  const titleEl = document.getElementById('supply-modal-title');
  if (titleEl) titleEl.innerText = `Auditoría Forense de ${data.label || 'Suministro'}`;

  const iconEl = document.getElementById('supply-modal-icon');
  if (iconEl) iconEl.innerText = data.icon || benchmark.icon || 'water_drop';

  const iconBox = document.getElementById('supply-modal-icon-box');
  const supplyColor = data.color || benchmark.color || '#38bdf8';
  if (iconBox) {
    iconBox.style.backgroundColor = `${supplyColor}20`;
    iconBox.style.color = supplyColor;
  }

  const badgeEl = document.getElementById('supply-modal-category-badge');
  const count = metrics.total_receipts_count ?? receipts.length;
  if (badgeEl) badgeEl.innerText = count ? `${count} recibos analizados` : 'Sin histórico';

  // 2. Métricas y Tarjetas Clave
  const elUserAvg = document.getElementById('supply-metric-user-avg');
  if (elUserAvg) elUserAvg.innerText = `€${fmt(userAvg)}`;

  const elLastReceipt = document.getElementById('supply-metric-last-receipt');
  if (elLastReceipt) elLastReceipt.innerText = `Último recibo: €${fmt(lastReceipt)} (${lastDate})`;

  // Media Oficial en España ajustada a la estacionalidad del mes analizado
  const elSpainAvg = document.getElementById('supply-metric-spain-avg');
  if (elSpainAvg) elSpainAvg.innerText = `€${fmt(spainSeasonalAvg)}`;

  const elUnitCost = document.getElementById('supply-metric-unit-cost');
  if (elUnitCost) elUnitCost.innerText = `Tarifa ref: ${unitCostStr}`;

  const elAnnualBaseline = document.getElementById('supply-metric-annual-baseline');
  if (elAnnualBaseline) elAnnualBaseline.innerText = `Anual: €${fmt(spainAnnualAvg)}`;

  const elSpainBadge = document.getElementById('supply-metric-spain-badge');
  if (elSpainBadge) {
    const src = benchmark.source ? benchmark.source.split('/')[0].split('(')[0].trim() : 'Media Oficial';
    elSpainBadge.innerText = `${src} • ${seasonalMonth}`;
  }

  const elSeasonText = document.getElementById('supply-metric-season-text');
  if (elSeasonText) {
    const sign = seasonalFactorPct > 0 ? '+' : '';
    elSeasonText.innerText = `${seasonalMonth}: Factor ${seasonalFactor.toFixed(2)}x (${sign}${seasonalFactorPct}%)`;
  }

  // 3. Diagnóstico de Eficiencia frente al mes estacional
  const effPill = document.getElementById('supply-efficiency-pill');
  const effDiff = document.getElementById('supply-efficiency-diff');
  const effDesc = document.getElementById('supply-efficiency-desc');
  if (effPill) {
    const effStatus = metrics.efficiency_status || (userAvg > spainSeasonalAvg ? 'sobrecoste' : 'optimo');
    const diffPct = metrics.diff_pct_seasonal ?? metrics.diff_pct ?? 0;
    
    if (effStatus === 'sobrecoste' || userAvg > spainSeasonalAvg) {
      effPill.innerText = `+${diffPct}% en ${seasonalMonth}`;
      effPill.className = "text-[10px] font-mono px-2 py-0.5 rounded-full font-bold border bg-amber-400/15 text-amber-300 border-amber-400/30";
    } else {
      effPill.innerText = `Eficiente (${diffPct}%)`;
      effPill.className = "text-[10px] font-mono px-2 py-0.5 rounded-full font-bold border bg-primary/15 text-primary border-primary/30";
    }
  }
  if (effDiff) {
    const diffAmount = metrics.diff_amount_seasonal ?? (userAvg - spainSeasonalAvg);
    const sign = diffAmount > 0 ? '+' : '';
    effDiff.innerText = `Diferencia: ${sign}€${fmt(diffAmount)}`;
  }
  if (effDesc) {
    effDesc.innerText = metrics.efficiency_desc || (userAvg > spainSeasonalAvg 
      ? `Gasto superior a la media de hogares en España para el mes de ${seasonalMonth}.` 
      : `Consumo alineado u optimizado respecto a la media de España para ${seasonalMonth}.`);
  }

  // 4. Barra Comparativa Visual Ajustada por Estacionalidad
  const barUserVal = document.getElementById('supply-bar-user-val');
  const barSpainVal = document.getElementById('supply-bar-spain-val');
  const barUser = document.getElementById('supply-bar-user');
  const compText = document.getElementById('supply-compare-text');
  if (barUserVal) barUserVal.innerText = `€${fmt(userAvg)}`;
  if (barSpainVal) barSpainVal.innerText = `€${fmt(spainSeasonalAvg)}`;
  if (compText) compText.innerText = `Tu gasto vs Media España en ${seasonalMonth} (${seasonalFactor.toFixed(2)}x factor estacional)`;
  if (barUser) {
    const refVal = spainSeasonalAvg || 1;
    const maxVal = Math.max(userAvg, refVal) * 1.25 || 1;
    const pct = Math.min(Math.max((userAvg / maxVal) * 100, 8), 100);
    barUser.style.width = `${pct}%`;
    barUser.style.backgroundColor = supplyColor;
  }

  // 5. Gráfica de Línea de Evolución Temporal con Curva Estacional Dinámica
  const monthsCountEl = document.getElementById('supply-chart-months-count');
  if (monthsCountEl) monthsCountEl.innerText = `${timeline.length} meses analizados`;

  const canvas = document.getElementById('supplyTimelineChart');
  if (canvas && window.Chart) {
    const ctx = canvas.getContext('2d');
    if (supplyTimelineChartInstance) {
      supplyTimelineChartInstance.destroy();
    }
    const labels = timeline.map(t => t.label || t.month);
    const amounts = timeline.map(t => t.amount);

    supplyTimelineChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels.length ? labels : ['Sin datos'],
        datasets: [
          {
            label: 'Tu Recibo (€)',
            data: amounts.length ? amounts : [0],
            borderColor: supplyColor,
            backgroundColor: `${supplyColor}1a`,
            borderWidth: 2.5,
            pointBackgroundColor: supplyColor,
            pointRadius: 4,
            tension: 0.3,
            fill: true
          },
          ...(timeline.length > 0 ? [{
            label: `Media España Estacional (€)`,
            data: timeline.map(t => t.spain_seasonal ?? spainSeasonalAvg),
            borderColor: '#94a3b8',
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 3,
            pointBackgroundColor: '#94a3b8',
            tension: 0.3,
            fill: false
          }] : [])
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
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
              callback: (v) => `€${v}`
            }
          }
        }
      }
    });
  }

  // 6. Lista de Recibos Históricos
  const receiptsCountEl = document.getElementById('supply-receipts-count');
  if (receiptsCountEl) receiptsCountEl.innerText = `${receipts.length} movimientos`;

  const receiptsList = document.getElementById('supply-receipts-list');
  if (receiptsList) {
    if (receipts.length === 0) {
      receiptsList.innerHTML = `<div class="py-6 text-center text-xs font-mono text-on-surface-variant">No hay recibos registrados para este suministro</div>`;
    } else {
      receiptsList.innerHTML = receipts.slice(0, 15).map(r => {
        const diffBadge = r.diff_prev !== undefined && r.diff_prev !== 0 && r.diff_prev !== null && !isNaN(r.diff_prev)
          ? (r.diff_prev > 0
              ? `<span class="text-[9px] font-mono text-error font-semibold">+€${fmt(r.diff_prev)}</span>`
              : `<span class="text-[9px] font-mono text-primary font-semibold">-€${fmt(Math.abs(r.diff_prev))}</span>`)
          : `<span class="text-[9px] font-mono text-on-surface-variant">Base</span>`;
        const concept = r.description || r.concept || 'Recibo';
        return `
          <div class="py-1.5 flex items-center justify-between text-xs font-mono">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-[10px] text-on-surface-variant shrink-0">${r.date || 'S/F'}</span>
              <span class="text-on-surface font-medium truncate text-[11px]" title="${escapeHtml(concept)}">${escapeHtml(concept)}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${diffBadge}
              <span class="font-bold text-on-surface">€${fmt(r.amount)}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // 7. Consejos Oficiales y Normativa de Ahorro
  const tips = benchmark.optimization_tips || benchmark.tips || [];
  const tipsList = document.getElementById('supply-tips-list');
  if (tipsList && tips.length) {
    tipsList.innerHTML = tips.map(tip => `<li>${escapeHtml(tip)}</li>`).join('');
  }
  const tipsTitle = document.getElementById('supply-tips-title');
  if (tipsTitle && (benchmark.source || benchmark.official_source)) {
    tipsTitle.innerText = `Medidas Oficiales (${benchmark.source || benchmark.official_source})`;
  }
}

function initSupplyChat(data) {
  const metrics = data.metrics || {};
  const benchmark = data.benchmark || {};
  const userAvg = metrics.user_monthly_avg ?? data.user_avg ?? 0;
  const spainAvg = benchmark.national_avg_monthly ?? metrics.spain_monthly_avg ?? 0;

  const chatTitle = document.getElementById('supply-chat-title');
  if (chatTitle) chatTitle.innerText = `Perito IA de Facturas • ${data.label}`;

  const chatContainer = document.getElementById('supply-chat-messages');
  if (!chatContainer) return;

  chatContainer.innerHTML = `
    <div class="flex items-start gap-2.5">
      <div class="w-7 h-7 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center shrink-0 mt-0.5">
        <span class="material-symbols-outlined text-[16px]">smart_toy</span>
      </div>
      <div class="bg-surface-container/70 border border-outline-variant/30 rounded-2xl p-3 text-xs leading-relaxed text-on-surface max-w-[90%]">
        <p>¡Hola! Soy tu <strong>Auditor Especialista en Facturas de ${escapeHtml(data.label)}</strong>.</p>
        <p class="mt-1.5 text-on-surface-variant">Tu gasto medio contabilizado es de <strong>€${fmt(userAvg)}/mes</strong> (frente a la media de hogares en España de <strong>€${fmt(spainAvg)}/mes</strong>).</p>
        <p class="mt-1.5 text-on-surface-variant">Puedes <strong>adjuntar una nueva factura</strong> (icono 📎) para comparar tramos, cargos fijos o penalizaciones, o hacerme una consulta directa.</p>
      </div>
    </div>
  `;
}

window.resetSupplyChat = function() {
  supplyChatHistory = [];
  removeSupplyAttachedBill();
  if (currentSupplyData) {
    initSupplyChat(currentSupplyData);
  }
};

window.handleSupplyFileUpload = async function(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const badge = document.getElementById('supply-attached-bill-badge');
  const badgeName = document.getElementById('supply-attached-bill-name');
  const badgeStatus = document.getElementById('supply-attached-bill-status');

  if (badge) {
    badge.classList.remove('hidden');
    badge.classList.add('flex');
  }
  if (badgeName) badgeName.innerText = file.name;
  if (badgeStatus) {
    badgeStatus.innerText = '(Leyendo documento...)';
    badgeStatus.className = 'text-[10px] font-mono text-amber-400 font-semibold';
  }

  try {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`/api/recurrent/supply/${encodeURIComponent(currentSupplyKey)}/parse-bill`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();

    if (data.success && data.text) {
      currentAttachedSupplyBillText = data.text;
      currentAttachedSupplyBillName = data.filename || file.name;
      if (badgeStatus) {
        badgeStatus.innerText = `(Factura procesada - ${data.pages || 1} pág.)`;
        badgeStatus.className = 'text-[10px] font-mono text-primary font-semibold';
      }

      // Cambiar a la pestaña del mini-chat
      switchSupplyModalTab('chat');

      // Añadir aviso en el chat
      appendSupplyChatNotice(`📄 **${escapeHtml(file.name)}** cargada correctamente (${data.chars_extracted} caracteres extraídos). Haz clic en enviar o pregúntame: *"Compara esta factura con mis recibos anteriores y dime si hay algún sobrecoste o error."*`);
    } else {
      throw new Error(data.error || 'No se pudo extraer texto del archivo');
    }
  } catch (err) {
    console.error('Error parseando factura:', err);
    alert('Error al leer la factura: ' + err.message);
    removeSupplyAttachedBill();
  } finally {
    event.target.value = '';
  }
};

window.removeSupplyAttachedBill = function() {
  currentAttachedSupplyBillText = null;
  currentAttachedSupplyBillName = null;
  const badge = document.getElementById('supply-attached-bill-badge');
  if (badge) {
    badge.classList.add('hidden');
    badge.classList.remove('flex');
  }
  const fileInput = document.getElementById('supply-file-input');
  if (fileInput) fileInput.value = '';
};

function appendSupplyChatNotice(markdownText) {
  const chatContainer = document.getElementById('supply-chat-messages');
  if (!chatContainer) return;

  const notice = document.createElement('div');
  notice.className = "flex items-start gap-2.5";
  notice.innerHTML = `
    <div class="w-7 h-7 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0 mt-0.5">
      <span class="material-symbols-outlined text-[16px]">description</span>
    </div>
    <div class="bg-primary/10 border border-primary/20 rounded-2xl p-2.5 text-xs text-on-surface max-w-[90%]">
      ${renderEnhancedMarkdown(markdownText)}
    </div>
  `;
  chatContainer.appendChild(notice);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

window.sendQuickSupplyPrompt = function(promptText) {
  const input = document.getElementById('supply-chat-input');
  if (input) {
    input.value = promptText;
    sendSupplyChatMessage();
  }
};

window.sendSupplyChatMessage = async function() {
  const input = document.getElementById('supply-chat-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text && !currentAttachedSupplyBillText) return;

  input.value = '';
  const messageToSend = text || "Analiza la factura adjunta y compárala con mis recibos históricos de este suministro.";

  const chatContainer = document.getElementById('supply-chat-messages');
  if (chatContainer) {
    // Añadir mensaje de usuario
    const userMsg = document.createElement('div');
    userMsg.className = "flex items-start justify-end gap-2.5";
    userMsg.innerHTML = `
      <div class="bg-secondary/20 border border-secondary/30 text-on-surface rounded-2xl p-3 text-xs leading-relaxed max-w-[85%] font-medium">
        ${escapeHtml(messageToSend)}
        ${currentAttachedSupplyBillName ? `<div class="mt-1.5 text-[10px] font-mono text-secondary flex items-center gap-1"><span class="material-symbols-outlined text-[12px]">attachment</span>${escapeHtml(currentAttachedSupplyBillName)}</div>` : ''}
      </div>
      <div class="w-7 h-7 rounded-lg bg-surface-container text-on-surface flex items-center justify-center shrink-0 mt-0.5">
        <span class="material-symbols-outlined text-[16px]">person</span>
      </div>
    `;
    chatContainer.appendChild(userMsg);

    // Indicador de escribiendo
    const typing = document.createElement('div');
    typing.id = 'supply-chat-typing';
    typing.className = "flex items-center gap-2 text-xs font-mono text-secondary py-1";
    typing.innerHTML = `<span class="animate-pulse">● ● ● Analizando consumo, histórico y tarifas oficiales...</span>`;
    chatContainer.appendChild(typing);
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }

  // Deshabilitar botón enviar
  const sendBtn = document.getElementById('btn-supply-chat-send');
  if (sendBtn) sendBtn.disabled = true;

  try {
    const res = await fetch(`/api/recurrent/supply/${encodeURIComponent(currentSupplyKey)}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: messageToSend,
        attached_doc_text: currentAttachedSupplyBillText,
        history: supplyChatHistory
      })
    });
    const data = await res.json();

    const typingEl = document.getElementById('supply-chat-typing');
    if (typingEl) typingEl.remove();

    const aiReply = data.answer || data.reply;
    if (data.success && aiReply) {
      // Guardar en historial
      supplyChatHistory.push({ role: 'user', content: messageToSend });
      supplyChatHistory.push({ role: 'assistant', content: aiReply });

      // Añadir mensaje de IA
      if (chatContainer) {
        const aiMsg = document.createElement('div');
        aiMsg.className = "flex items-start gap-2.5";
        aiMsg.innerHTML = `
          <div class="w-7 h-7 rounded-lg bg-secondary/15 text-secondary flex items-center justify-center shrink-0 mt-0.5">
            <span class="material-symbols-outlined text-[16px]">smart_toy</span>
          </div>
          <div class="bg-surface-container/80 border border-outline-variant/30 rounded-2xl p-3 text-xs leading-relaxed text-on-surface max-w-[90%] prose prose-invert prose-xs">
            ${renderEnhancedMarkdown(aiReply)}
          </div>
        `;
        chatContainer.appendChild(aiMsg);
        chatContainer.scrollTop = chatContainer.scrollHeight;
      }
    } else {
      throw new Error(data.error || 'Respuesta vacía');
    }
  } catch (err) {
    console.error('Error enviando mensaje al mini-chat:', err);
    const typingEl = document.getElementById('supply-chat-typing');
    if (typingEl) typingEl.remove();

    if (chatContainer) {
      const errMsg = document.createElement('div');
      errMsg.className = "flex items-start gap-2.5";
      errMsg.innerHTML = `
        <div class="w-7 h-7 rounded-lg bg-error/15 text-error flex items-center justify-center shrink-0 mt-0.5">
          <span class="material-symbols-outlined text-[16px]">error</span>
        </div>
        <div class="bg-error/10 border border-error/20 text-error rounded-2xl p-3 text-xs max-w-[85%]">
          No se pudo completar el peritaje con IA: ${escapeHtml(err.message)}
        </div>
      `;
      chatContainer.appendChild(errMsg);
      chatContainer.scrollTop = chatContainer.scrollHeight;
    }
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
};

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

window.openInvestmentSimulatorModal = function(options = {}) {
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

window.closeInvestmentSimulatorModal = function() {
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
