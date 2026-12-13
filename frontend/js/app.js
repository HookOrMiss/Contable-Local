// Aura Vault • Sovereign Finance Desktop Client
// 100% Local AI & Private Financial Management (ES Modules Architecture)

import { 
  fmt, 
  escapeHtml, 
  formatCompactDate, 
  renderEnhancedMarkdown, 
  showToast 
} from './modules/utils.js';

import {
  initBankSyncUI,
  autoSyncBanksIfEnabled
} from './modules/banksync.js';

import './modules/rules.js';

import { 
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
} from './modules/accounts.js';

import { 
  initQuickAI, 
  updateQuickAIScreen, 
  initShortcuts, 
  initChat, 
  populateProjectsDropdown, 
  loadChatSessions, 
  initChatEditModal, 
  initProjectModal, 
  loadChatHistory, 
  initFileAttachment 
} from './modules/ai_chat.js';

import { 
  detectSupplyKey,
  openSupplyAuditModal,
  closeSupplyAuditModal,
  switchSupplyModalTab
} from './modules/recurrents.js';

import { 
  openInvestmentSimulatorModal,
  closeInvestmentSimulatorModal
} from './modules/simulator.js';

import { 
  switchSimSubTab, 
  setHousingMode,
  setCarMode,
  setCarScaleMode,
  updateHousingSimulation, 
  updateCarSimulation, 
  updateTravelSimulation, 
  updateInvestHubSimulation, 
  sendSimChatMessage,
  triggerSimAiAudit,
  applySimProposal,
  createGoalFromSimulation,
  exportSimulationReportPDF,
  updateIrpfSimulation
} from './modules/simulators_hub.js';

import { loadWeeklyNews, renderTradingViewTimeline, renderTradingViewEventsCalendar } from './modules/news.js';
import { loadMonthlyReport } from './modules/reports.js';
import { renderDynamicChatPromptChips } from './modules/chat_tools.js';
import { loadRecurrentView } from './modules/recurrent_charts.js';
import { renderGoals, initGoalModal, getEstimatedMonthlySavingsCapacity } from './modules/goals.js';
import {
  renderInvestments,
  initDcaForm,
  initTradingViewWidget,
  renderTradingViewTechAnalysis,
  renderTradingViewSymbolProfile
} from './modules/investments.js';
import { initBankImportModal } from './modules/bank_import.js';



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
let cachedCategoryExpenses = null;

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

// Formateador de moneda derivado
const formatCurrency = (num) => `€${fmt(num)}`;
window.formatCurrency = formatCurrency;


// Sincronización reactiva bidireccional de variables de estado con window
const syncProps = {
  currentScreen: () => currentScreen,
  currentPersona: () => currentPersona,
  currentProject: () => currentProject,
  activeSessionId: () => activeSessionId,
  txCurrentFilter: () => txCurrentFilter,
  timelineCurrentView: () => timelineCurrentView,
  accountTimelineCurrentView: () => accountTimelineCurrentView,
  activeAccountId: () => activeAccountId,
  activeAccount: () => activeAccount,
  allTransactions: () => allTransactions,
  allInvestments: () => allInvestments,
  allAccounts: () => allAccounts,
  allGoals: () => allGoals,
  allSettings: () => allSettings,
  allProjects: () => allProjects,
  allSessions: () => allSessions,
  accountAiAnalysisCache: () => accountAiAnalysisCache,
  cachedCategoryExpenses: () => cachedCategoryExpenses,
  categoryDonutChartInstance: () => categoryDonutChartInstance,
  currentTradingViewSymbol: () => currentTradingViewSymbol,
  currentMarketSymbol: () => currentMarketSymbol
};

const syncSetters = {
  currentScreen: (v) => { currentScreen = v; },
  currentPersona: (v) => { currentPersona = v; },
  currentProject: (v) => { currentProject = v; },
  activeSessionId: (v) => { activeSessionId = v; },
  txCurrentFilter: (v) => { txCurrentFilter = v; },
  timelineCurrentView: (v) => { timelineCurrentView = v; },
  accountTimelineCurrentView: (v) => { accountTimelineCurrentView = v; },
  activeAccountId: (v) => { activeAccountId = v; },
  activeAccount: (v) => { activeAccount = v; },
  allTransactions: (v) => { allTransactions = v; },
  allInvestments: (v) => { allInvestments = v; },
  allAccounts: (v) => { allAccounts = v; },
  allGoals: (v) => { allGoals = v; },
  allSettings: (v) => { allSettings = v; },
  allProjects: (v) => { allProjects = v; },
  allSessions: (v) => { allSessions = v; },
  accountAiAnalysisCache: (v) => { accountAiAnalysisCache = v; },
  cachedCategoryExpenses: (v) => { cachedCategoryExpenses = v; },
  categoryDonutChartInstance: (v) => { categoryDonutChartInstance = v; },
  currentTradingViewSymbol: (v) => { currentTradingViewSymbol = v; },
  currentMarketSymbol: (v) => { currentMarketSymbol = v; }
};

Object.keys(syncProps).forEach(key => {
  Object.defineProperty(window, key, {
    get: syncProps[key],
    set: syncSetters[key],
    configurable: true
  });
});

window.switchTab = switchTab;
window.loadAllData = loadAllData;
window.runVaultInit = runVaultInit;
window.detectSupplyKey = detectSupplyKey;
window.openAccountDetail = openAccountDetail;
window.closeAccountDetail = closeAccountDetail;
window.openSupplyAuditModal = openSupplyAuditModal;
window.closeSupplyAuditModal = closeSupplyAuditModal;
window.switchSupplyModalTab = switchSupplyModalTab;
window.openInvestmentSimulatorModal = openInvestmentSimulatorModal;
window.closeInvestmentSimulatorModal = closeInvestmentSimulatorModal;

let bootDisplayedPct = 0;
let bootTargetPct = 0;
let bootAnimRaf = null;
let bootCompleteResolvers = [];

function startBootProgressLoop() {
  if (bootAnimRaf) return;
  let lastTs = performance.now();
  const step = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const diff = bootTargetPct - bootDisplayedPct;
    if (diff > 0.05) {
      // Velocidad continua proporcional + mínimo constante para que nunca frene en seco entre etapas
      const speed = Math.max(42, diff * 4.2);
      bootDisplayedPct = Math.min(bootTargetPct, bootDisplayedPct + speed * dt);
    } else {
      bootDisplayedPct = bootTargetPct;
    }
    const bar = document.getElementById('boot-loader-bar');
    if (bar) bar.style.width = `${bootDisplayedPct.toFixed(2)}%`;

    if (bootTargetPct >= 100 && bootDisplayedPct >= 99.8) {
      bootDisplayedPct = 100;
      if (bar) bar.style.width = '100%';
      bootAnimRaf = null;
      const resolvers = bootCompleteResolvers.splice(0);
      resolvers.forEach(r => r());
      return;
    }
    bootAnimRaf = requestAnimationFrame(step);
  };
  bootAnimRaf = requestAnimationFrame(step);
}

function resetBootLoaderProgress(text) {
  if (bootAnimRaf) {
    cancelAnimationFrame(bootAnimRaf);
    bootAnimRaf = null;
  }
  bootDisplayedPct = 0;
  bootTargetPct = 0;
  bootCompleteResolvers = [];
  const bar = document.getElementById('boot-loader-bar');
  const status = document.getElementById('boot-loader-status');
  if (bar) bar.style.width = '0%';
  if (status && text) status.innerText = text;
}

function setBootLoaderProgress(pct, text) {
  const status = document.getElementById('boot-loader-status');
  if (status && text) status.innerText = text;
  bootTargetPct = Math.max(bootTargetPct, Math.min(100, Number(pct) || 0));
  startBootProgressLoop();
}

function waitForBootProgressComplete() {
  if (bootTargetPct >= 100 && bootDisplayedPct >= 99.8) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    bootCompleteResolvers.push(resolve);
  });
}

function hideBootLoader() {
  const loader = document.getElementById('vault-boot-loader');
  if (!loader) return;
  loader.style.opacity = '0';
  setTimeout(() => {
    loader.style.display = 'none';
  }, 300);
}

function showLockScreen() {
  const lock = document.getElementById('vault-lock-screen');
  if (lock) {
    lock.classList.remove('hidden');
    setTimeout(() => document.getElementById('vault-lock-input')?.focus(), 50);
  }
}

window.toggleLockPasswordVisibility = function() {
  const inp = document.getElementById('vault-lock-input');
  const eye = document.getElementById('vault-lock-eye');
  if (!inp) return;
  if (inp.type === 'password') {
    inp.type = 'text';
    if (eye) eye.innerText = 'visibility_off';
  } else {
    inp.type = 'password';
    if (eye) eye.innerText = 'visibility';
  }
};

window.lockVaultNow = function() {
  sessionStorage.removeItem('aura_vault_unlocked');
  const inp = document.getElementById('vault-lock-input');
  const err = document.getElementById('vault-lock-error');
  if (inp) inp.value = '';
  if (err) err.classList.add('hidden');
  showLockScreen();
};

window.submitVaultUnlock = async function(e) {
  if (e) e.preventDefault();
  const inp = document.getElementById('vault-lock-input');
  const errEl = document.getElementById('vault-lock-error');
  const btn = document.getElementById('btn-vault-unlock');
  const pwd = inp ? inp.value : '';
  if (!pwd) return;

  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pwd })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      sessionStorage.setItem('aura_vault_unlocked', '1');
      if (errEl) errEl.classList.add('hidden');
      document.getElementById('vault-lock-screen')?.classList.add('hidden');
      const loader = document.getElementById('vault-boot-loader');
      if (loader) {
        loader.style.display = 'flex';
        loader.style.opacity = '1';
      }
      resetBootLoaderProgress('Desbloqueando bóveda...');
      await new Promise(r => requestAnimationFrame(r));
      await startUnlockedVault();
      // Precargar modelo IA en GPU en segundo plano al entrar en la app
      fetch('/api/ai/warmup', { method: 'POST' }).catch(() => {});
    } else {
      if (errEl) {
        errEl.innerText = data.error || 'Contraseña o PIN incorrecto';
        errEl.classList.remove('hidden');
      }
      if (inp) {
        inp.value = '';
        inp.focus();
      }
    }
  } catch (err) {
    if (errEl) {
      errEl.innerText = 'Error de conexión con la bóveda local';
      errEl.classList.remove('hidden');
    }
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.changeVaultPassword = async function() {
  const curEl = document.getElementById('vault-pass-current');
  const newEl = document.getElementById('vault-pass-new');
  const current_password = curEl ? curEl.value : '';
  const new_password = newEl ? newEl.value.trim() : '';

  if (!current_password || new_password.length < 4) {
    if (typeof showToast === 'function') showToast('Introduce la contraseña actual y una nueva (mín. 4 caracteres)', 'error');
    return;
  }

  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_password, new_password })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      if (curEl) curEl.value = '';
      if (newEl) newEl.value = '';
      if (typeof showToast === 'function') showToast('Contraseña / PIN de acceso actualizado', 'success');
    } else {
      if (typeof showToast === 'function') showToast(data.error || 'No se pudo cambiar la contraseña', 'error');
    }
  } catch (err) {
    if (typeof showToast === 'function') showToast('Error comunicando con el servidor', 'error');
  }
};

let vaultCoreInitialized = false;
let inactivityTimerId = null;
let lastActivityAt = Date.now();
const INACTIVITY_LOCK_MS = 5 * 60 * 1000; // 5 minutos

function resetInactivityTimer() {
  lastActivityAt = Date.now();
  if (inactivityTimerId) clearTimeout(inactivityTimerId);
  if (sessionStorage.getItem('aura_vault_unlocked') === '1') {
    inactivityTimerId = setTimeout(() => {
      if (sessionStorage.getItem('aura_vault_unlocked') === '1') {
        window.lockVaultNow();
      }
    }, INACTIVITY_LOCK_MS);
  }
}

function initInactivityAutoLock() {
  let lastThrottle = 0;
  const onActivity = () => {
    const now = Date.now();
    if (now - lastThrottle < 2000) return;
    lastThrottle = now;
    resetInactivityTimer();
  };
  ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, onActivity, { passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && sessionStorage.getItem('aura_vault_unlocked') === '1') {
      if (Date.now() - lastActivityAt >= INACTIVITY_LOCK_MS) {
        window.lockVaultNow();
      } else {
        resetInactivityTimer();
      }
    }
  });
  resetInactivityTimer();
}

async function startUnlockedVault() {
  setBootLoaderProgress(25, 'Inicializando módulos de la interfaz...');
  if (!vaultCoreInitialized) {
    vaultCoreInitialized = true;
    initTabs();
    initShortcuts();
    initInactivityAutoLock();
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
  }
  setBootLoaderProgress(55, 'Sincronizando cuentas, cartera y gráficas...');
  await loadAllData();
  setBootLoaderProgress(78, 'Comprobando conexiones bancarias...');
  await initBankSyncUI();
  let bankModalOpened = false;
  await autoSyncBanksIfEnabled(setBootLoaderProgress, async () => {
    bankModalOpened = true;
    setBootLoaderProgress(100, 'Revisión bancaria lista');
    await waitForBootProgressComplete();
    hideBootLoader();
  });
  if (!bankModalOpened) {
    setBootLoaderProgress(100, 'Bóveda lista');
    await waitForBootProgressComplete();
    setTimeout(hideBootLoader, 90);
  }
}

async function runVaultInit() {
  resetBootLoaderProgress('Iniciando bóveda soberana...');
  setBootLoaderProgress(20, 'Verificando seguridad de la bóveda...');
  const isUnlocked = sessionStorage.getItem('aura_vault_unlocked') === '1';
  if (!isUnlocked) {
    setBootLoaderProgress(100, 'Bóveda protegida');
    await waitForBootProgressComplete();
    setTimeout(() => {
      hideBootLoader();
      showLockScreen();
    }, 80);
    return;
  }
  await startUnlockedVault();
}

window.exitVaultApp = async function() {
  const btn = document.getElementById('btn-exit-vault-app');
  if (btn) {
    btn.disabled = true;
    btn.classList.add('opacity-60');
  }
  try {
    await fetch('/api/system/exit', { method: 'POST' });
  } catch (e) {}
  try { window.close(); } catch (e) {}
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', runVaultInit);
} else {
  runVaultInit();
}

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

  const tabs = ['dashboard', 'inversiones', 'cuentas', 'recurrentes', 'calendario', 'simulaciones', 'noticias', 'chat', 'perfil', 'ajustes'];
  tabs.forEach(t => {
    const el = document.getElementById(`tab-${t}`);
    if (el) {
      if (t === tabName) {
        el.classList.remove('hidden');
        // Reiniciar transición fluida al cambiar de pantalla
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
      } else {
        el.classList.add('hidden');
      }
    }
  });

  const tabTitles = {
    dashboard: 'Dashboard Patrimonial',
    inversiones: 'Cartera de Inversión',
    cuentas: 'Cuentas & Gastos',
    recurrentes: 'Gastos Recurrentes & Suministros',
    calendario: 'Calendario de Tesorería & Cashflow',
    simulaciones: 'Hub de Simulaciones Financieras',
    noticias: 'Noticias & Análisis Macro',
    chat: 'Chat con IA Soberana (Aura 8B)',
    perfil: 'Perfil Patrimonial',
    ajustes: 'Ajustes de la Bóveda'
  };
  const titleEl = document.getElementById('header-active-tab-title');
  if (titleEl && tabTitles[tabName]) titleEl.innerText = tabTitles[tabName];

  if (tabName === 'calendario') {
    if (window.initCashflowModule) window.initCashflowModule();
  }

  if (tabName === 'simulaciones') {
    setTimeout(() => {
      if (typeof switchSimSubTab === 'function') {
        switchSimSubTab(window.currentSimSubTab || 'housing');
      }
    }, 50);
  }

  if (tabName === 'cuentas') {
    if (typeof closeAccountDetail === 'function') {
      closeAccountDetail();
    }
    setTimeout(() => {
      if (categoryDonutChartInstance) {
        categoryDonutChartInstance.resize();
        categoryDonutChartInstance.update();
      }
      if (window.categoryIncomeDonutChartInstance) {
        window.categoryIncomeDonutChartInstance.resize();
        window.categoryIncomeDonutChartInstance.update();
      }
      if (cachedCategoryExpenses || window.cachedCategoryIncomes) {
        renderCategoryExpenses(cachedCategoryExpenses, window.cachedCategoryIncomes);
      }
    }, 50);
  }

  if (tabName === 'recurrentes') {
    if (window.loadRecurrentView) window.loadRecurrentView();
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
    const [summaryRes, accountsRes, investmentsRes, txRes, statusRes, catRes, catIncRes, settingsRes, goalsRes, projectsRes] = await Promise.all([
      fetch('/api/summary'),
      fetch('/api/accounts'),
      fetch('/api/investments'),
      fetch('/api/transactions?limit=100'),
      fetch('/api/status'),
      fetch('/api/expenses/by-category'),
      fetch('/api/income/by-category'),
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
    const catIncomes = await catIncRes.json();
    cachedCategoryExpenses = catExpenses;
    window.cachedCategoryIncomes = catIncomes;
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
    renderAccountGoals(allGoals);
    renderCategoryExpenses(catExpenses, catIncomes);
    renderTransactions(allTransactions);
    populateAccountsDropdown(allAccounts);
    loadTimelineChart(timelineCurrentView);
    populateProjectsDropdown();
    loadChatSessions();
    loadProfileData();
    loadMonthlyReport();
    checkMonthlyClosingNotification();
    if (typeof window.loadNotificationSettings === 'function') window.loadNotificationSettings();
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

  // Top Navbar Ollama Status
  const topDot = document.getElementById('top-ollama-dot');
  const topModel = document.getElementById('top-ollama-model-name');
  const topBadge = document.getElementById('top-ollama-badge');
  const topSelect = document.getElementById('top-ollama-select');

  const activeModel = status.active_model || 'aura-finance:8b';

  if (topDot) topDot.className = status.online ? "h-2 w-2 rounded-full bg-primary animate-pulse" : "h-2 w-2 rounded-full bg-error";
  if (topModel) topModel.innerText = status.online ? activeModel : "Desconectado";
  if (topBadge) {
    topBadge.className = status.online ? "px-2 py-0.5 rounded-full text-[10px] font-mono bg-primary/20 text-primary border border-primary/30 font-bold" : "px-2 py-0.5 rounded-full text-[10px] font-mono bg-error/20 text-error border border-error/30 font-bold";
    topBadge.innerText = status.online ? "ONLINE" : "OFFLINE";
  }

  if (status.online) {
    if (dot) dot.className = "h-2 w-2 rounded-full bg-primary animate-pulse";
    if (modelName) modelName.innerText = activeModel;
    if (badge) badge.innerText = "Privado";
    if (rightModel) rightModel.innerText = activeModel;

    const populateSelect = (sel) => {
      if (!sel || !status.models || !status.models.length) return;
      sel.innerHTML = '';
      status.models.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.innerText = m === activeModel ? `${m} (Activo)` : m;
        if (m === activeModel) opt.selected = true;
        sel.appendChild(opt);
      });
    };

    populateSelect(document.getElementById('setting-model-select'));
    populateSelect(topSelect);
  } else {
    if (dot) dot.className = "h-2 w-2 rounded-full bg-error";
    if (modelName) modelName.innerText = "Ollama: Desconectado";
    if (badge) {
      badge.className = "text-[10px] font-mono text-error bg-error/15 px-2 py-0.5 rounded-full border border-error/30";
      badge.innerText = "Reconectar";
    }
  }
}

window.toggleOllamaDropdown = function(e) {
  if (e) e.stopPropagation();
  const dd = document.getElementById('top-ollama-dropdown');
  if (dd) dd.classList.toggle('hidden');
};

document.addEventListener('click', (e) => {
  const dd = document.getElementById('top-ollama-dropdown');
  if (dd && !dd.contains(e.target) && !e.target.closest('#top-ollama-pill')) {
    dd.classList.add('hidden');
  }
});

window.switchOllamaModelFromTop = async function(model) {
  try {
    const res = await fetch('/api/set-model', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model })
    });
    const data = await res.json();
    if (data.success) {
      if (window.showToast) window.showToast(`Modelo cambiado a ${model}`, 'success');
      pollOllamaStatus();
    }
  } catch (err) {
    if (window.showToast) window.showToast(`Error al cambiar modelo: ${err.message}`, 'error');
  }
};

window.recheckOllamaStatus = async function() {
  await pollOllamaStatus();
  if (window.showToast) window.showToast('Comprobación de Ollama finalizada', 'info');
};

async function pollOllamaStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    updateHardwareStatus(data);
  } catch (err) {
    updateHardwareStatus({ online: false });
  }
}

// Iniciar sondeo periódico cada 30s
setInterval(pollOllamaStatus, 30000);

function renderAvatarContainer(container, avatarValue, userName) {
  if (!container) return;
  const initial = (userName || 'A').trim().charAt(0).toUpperCase() || 'A';
  if (avatarValue && typeof avatarValue === 'string' && avatarValue.startsWith('data:image/')) {
    container.innerHTML = `<img src="${avatarValue}" alt="${escapeHtml(userName || 'Perfil')}" class="w-full h-full object-cover" />`;
  } else {
    container.innerText = initial;
  }
}

function applyVaultSettings(settings) {
  const userName = settings.user_name || 'Alejandro';
  const userAvatar = settings.user_avatar || '';
  const currency = settings.currency || 'EUR';
  const emergencyMonths = settings.emergency_months || '6';

  const elName = document.getElementById('sidebar-user-name');
  const elAvatar = document.getElementById('sidebar-user-avatar');
  if (elName) elName.innerText = userName;
  if (elAvatar) renderAvatarContainer(elAvatar, userAvatar, userName);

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
  const momPct = Number(summary.net_worth_mom_pct ?? 0);
  const momSign = momPct >= 0 ? '+' : '';
  const elNwChange = document.getElementById('dash-net-worth-change');
  const elNwPct = document.getElementById('dash-net-worth-pct');
  if (elNwPct) elNwPct.innerText = `${momSign}${momPct.toFixed(1)}% vs mes ant.`;
  if (elNwChange) {
    const isPos = momPct >= 0;
    elNwChange.className = `flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-xs font-semibold ${isPos ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'}`;
    const nwIcon = elNwChange.querySelector('.material-symbols-outlined');
    if (nwIcon) nwIcon.innerText = isPos ? 'trending_up' : 'trending_down';
  }
  document.getElementById('dash-liquidity').innerText = `€${fmt(summary.liquidity)}`;
  document.getElementById('dash-accounts-count').innerText = `${accounts.length} cuentas activas`;
  document.getElementById('dash-invested').innerText = `€${fmt(summary.invested_value)}`;
  const invRatio = summary.net_worth > 0 ? ((summary.invested_value / summary.net_worth) * 100).toFixed(1) : 0;
  document.getElementById('dash-invested-pct').innerText = `${invRatio}% del patrimonio`;

  document.getElementById('dash-kpi-income').innerText = `€${fmt(summary.monthly_income)}`;
  document.getElementById('dash-kpi-expense').innerText = `€${fmt(summary.monthly_expense)}`;
  const elSavings = document.getElementById('dash-kpi-savings');
  const elSavingsRate = document.getElementById('dash-kpi-savings-rate');
  const elSavingsBox = document.getElementById('dash-kpi-savings-icon-box');
  const isNegSavings = Number(summary.monthly_savings || 0) < 0;
  if (elSavings) {
    elSavings.innerText = `€${fmt(summary.monthly_savings)}`;
    elSavings.classList.toggle('text-error', isNegSavings);
    elSavings.classList.toggle('text-primary', !isNegSavings);
  }
  if (elSavingsRate) {
    elSavingsRate.innerText = `${summary.savings_rate}%`;
    elSavingsRate.classList.toggle('text-error', isNegSavings);
    elSavingsRate.classList.toggle('text-primary', !isNegSavings);
  }
  if (elSavingsBox) {
    elSavingsBox.className = `p-2 rounded-xl ${isNegSavings ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'}`;
  }
  const elProfit = document.getElementById('dash-kpi-profit');
  const elProfitPct = document.getElementById('dash-kpi-profit-pct');
  const elProfitBox = document.getElementById('dash-kpi-profit-icon-box');
  const profVal = Number(summary.unrealized_profit || 0);
  const isNegProfit = profVal < 0;
  if (elProfit) {
    elProfit.innerText = `${profVal >= 0 ? '+' : ''}€${fmt(profVal)}`;
    elProfit.classList.toggle('text-error', isNegProfit);
    elProfit.classList.toggle('text-primary', !isNegProfit);
  }
  if (elProfitPct) {
    elProfitPct.innerText = `${profVal >= 0 ? '+' : ''}${summary.profit_pct}%`;
    elProfitPct.classList.toggle('text-error', isNegProfit);
    elProfitPct.classList.toggle('text-primary', !isNegProfit);
  }
  if (elProfitBox) {
    elProfitBox.className = `p-2 rounded-xl ${isNegProfit ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'}`;
  }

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
    card.className = "p-2.5 rounded-xl bg-surface-container border border-outline-variant/40 flex items-center justify-between hover:border-primary/40 transition-all cursor-pointer group";
    card.onclick = () => {
      switchTab('cuentas');
      openAccountDetail(acc.id);
    };
    const accColor = acc.color || '#4edea3';
    const accIcon = acc.icon || 'account_balance';
    const catLabel = categoryLabels[acc.type] || (acc.type ? acc.type.toUpperCase() : 'CUENTA');
    card.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        <div class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform" style="background-color: ${accColor}22; color: ${accColor};">
          <span class="material-symbols-outlined text-[16px]">${escapeHtml(accIcon)}</span>
        </div>
        <div class="flex flex-col min-w-0 flex-1">
          <span class="text-xs font-semibold text-on-surface truncate" title="${escapeHtml(acc.name)}">${escapeHtml(acc.name)}</span>
          <span class="text-[9px] font-mono text-on-surface-variant truncate">${catLabel}</span>
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0 ml-2">
        <span class="text-xs font-bold font-sans text-secondary">€${fmt(acc.balance)}</span>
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
  gradientNW.addColorStop(0, 'rgba(208, 188, 255, 0.25)'); // Lavanda secundario Aura Vault
  gradientNW.addColorStop(1, 'rgba(208, 188, 255, 0.0)');

  timelineChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: [
        {
          label: 'Patrimonio',
          data: data.net_worth,
          borderColor: '#d0bcff', // Lavanda tendencia
          backgroundColor: gradientNW,
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
          spanGaps: false,
          pointBackgroundColor: '#d0bcff',
          pointBorderColor: '#0f131c',
          pointBorderWidth: 1.5,
          pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 3),
          pointHoverRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 6),
          yAxisID: 'yNetWorth'
        },
        {
          label: 'Ingresos',
          data: data.income,
          borderColor: '#4edea3', // Verde
          backgroundColor: 'transparent',
          borderWidth: 2,
          tension: 0.3,
          spanGaps: false,
          pointBackgroundColor: '#4edea3',
          pointBorderColor: '#0f131c',
          pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 2.5),
          yAxisID: 'yCashFlow'
        },
        {
          label: 'Gastos',
          data: data.expense,
          borderColor: '#f87171', // Rojo
          backgroundColor: 'transparent',
          borderWidth: 2,
          tension: 0.3,
          spanGaps: false,
          pointBackgroundColor: '#f87171',
          pointBorderColor: '#0f131c',
          pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 2.5),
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
            color: '#d0bcff',
            maxTicksLimit: 5,
            font: { family: 'JetBrains Mono', size: 9 },
            callback: (val) => {
              if (Math.abs(val) >= 1000) {
                const k = val / 1000;
                return '€' + (Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)) + 'k';
              }
              return '€' + Math.round(val);
            }
          }
        },
        yCashFlow: {
          position: 'left',
          grid: { display: false },
          ticks: {
            color: '#8e9099',
            maxTicksLimit: 5,
            font: { family: 'JetBrains Mono', size: 9 },
            callback: (val) => {
              if (Math.abs(val) >= 1000) {
                const k = val / 1000;
                return '€' + (Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)) + 'k';
              }
              return '€' + Math.round(val);
            }
          }
        }
      }
    }
  });
}

// [MÓDULO EXTRAÍDO] Cuentas y Tesorería -> frontend/js/modules/accounts.js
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
    const acc = activeAccount || (allAccounts || []).find(a => a.id === accountId);
    const matchingGoal = (allGoals || []).find(g => 
      (g.title && acc && acc.name && g.title.toLowerCase() === acc.name.toLowerCase()) ||
      (g.title && acc && acc.name && (acc.name.toLowerCase().includes(g.title.toLowerCase()) || g.title.toLowerCase().includes(acc.name.toLowerCase())))
    );
    const isGoal = (acc && acc.type === 'savings' && parseFloat(acc.goal_amount) > 0) || !!matchingGoal;
    const res = await fetch(`/api/timeline?view=${view}&account_id=${accountId}&is_goal=${isGoal ? 'true' : 'false'}`);
    const data = await res.json();
    renderAccountTimelineChart(data);
  } catch (e) {
    console.error("Error timeline cuenta:", e);
  }
}
window.loadAccountTimelineChart = loadAccountTimelineChart;

function renderAccountTimelineChart(data) {
  const canvas = document.getElementById('accountTimelineChart');
  if (!canvas || !window.Chart) return;
  const ctx = canvas.getContext('2d');

  if (accountChartInstance) {
    accountChartInstance.destroy();
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, 220);
  gradient.addColorStop(0, 'rgba(208, 188, 255, 0.25)');
  gradient.addColorStop(1, 'rgba(208, 188, 255, 0.0)');

  const datasets = [
    {
      label: 'Saldo de Cuenta',
      data: data.net_worth,
      borderColor: '#d0bcff',
      backgroundColor: gradient,
      borderWidth: 2.5,
      tension: 0.35,
      fill: true,
      spanGaps: false,
      pointBackgroundColor: '#d0bcff',
      pointBorderColor: '#0f131c',
      pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 3),
      pointHoverRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 5)
    },
    {
      label: 'Ingresos',
      data: data.income,
      borderColor: '#4edea3',
      borderWidth: 1.5,
      borderDash: [4, 4],
      spanGaps: false,
      pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 2)
    },
    {
      label: 'Gastos',
      data: data.expense,
      borderColor: '#f87171',
      borderWidth: 1.5,
      borderDash: [4, 4],
      spanGaps: false,
      pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 2)
    }
  ];

  // Línea de Referencia y Proyección Futura del Objetivo
  if (activeAccount) {
    const matchingGoal = (allGoals || []).find(g => 
      (g.title && activeAccount.name && g.title.toLowerCase() === activeAccount.name.toLowerCase()) ||
      (g.title && activeAccount.name && (activeAccount.name.toLowerCase().includes(g.title.toLowerCase()) || g.title.toLowerCase().includes(activeAccount.name.toLowerCase())))
    );
    const isGoal = activeAccount.type === 'savings' || !!matchingGoal;
    const targetAmt = (matchingGoal ? parseFloat(matchingGoal.target_amount) : 0) || parseFloat(activeAccount.goal_amount) || 0;

    if (isGoal && targetAmt > 0) {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const currentDay = now.getDate();
      const startDt = (matchingGoal && matchingGoal.created_at) ? new Date(matchingGoal.created_at) : new Date(currentYear, 0, 1);
      const targetDt = (matchingGoal && matchingGoal.target_date) ? new Date(matchingGoal.target_date) : new Date(currentYear, 11, 31);
      const t0 = startDt.getTime();
      const t1 = targetDt.getTime() > t0 ? targetDt.getTime() : (t0 + 365 * 86400000);
      const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

      // 1. Línea teórica requerida por la meta (Ritmo Teórico) a lo largo de todo el periodo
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

      // 2. Línea discontinua de avance proyectado desde el saldo actual hacia el futuro
      const currentBal = parseFloat(activeAccount.balance) || 0;
      const daysLeftInMonth = Math.max(1, 30 - currentDay);
      const monthsLeftInYear = Math.max(1, 12 - currentMonth);
      const remainingToTarget = Math.max(0, targetAmt - currentBal);
      const monthlyStep = remainingToTarget / (Math.max(1, (targetDt.getFullYear() - currentYear) * 12 + (targetDt.getMonth() - currentMonth + 1)));
      const dailyStep = monthlyStep / 30;

      const projectedTrajectory = (data.labels || []).map((label, idx) => {
        if (accountTimelineCurrentView === 'daily') {
          const dayNum = parseInt(label) || (idx + 1);
          if (dayNum < currentDay) return null;
          if (dayNum === currentDay) return currentBal;
          return Math.round((currentBal + dailyStep * (dayNum - currentDay)) * 100) / 100;
        } else if (accountTimelineCurrentView === 'monthly') {
          const mIdx = monthNames.indexOf(label) >= 0 ? monthNames.indexOf(label) + 1 : (idx + 1);
          if (mIdx < currentMonth) return null;
          if (mIdx === currentMonth) return currentBal;
          return Math.round((currentBal + monthlyStep * (mIdx - currentMonth)) * 100) / 100;
        } else if (accountTimelineCurrentView === 'annual') {
          const yr = parseInt(label) || (currentYear + idx);
          if (yr < currentYear) return null;
          if (yr === currentYear) return currentBal;
          return Math.round((currentBal + (monthlyStep * 12) * (yr - currentYear)) * 100) / 100;
        }
        return null;
      });

      datasets.push({
        label: 'Proyección de Avance',
        data: projectedTrajectory,
        borderColor: '#4edea3',
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderDash: [3, 3],
        spanGaps: true,
        pointRadius: (ctx) => (ctx.raw === null || ctx.raw === undefined ? 0 : 2.5),
        pointBackgroundColor: '#4edea3',
        fill: false,
        tension: 0.15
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
        x: { grid: { color: 'rgba(255, 255, 255, 0.04)' }, ticks: { color: '#8e9099', font: { family: 'JetBrains Mono', size: 9 } } },
        y: { 
          grid: { color: 'rgba(255, 255, 255, 0.06)' }, 
          ticks: { 
            color: '#8e9099', 
            font: { family: 'JetBrains Mono', size: 9 }, 
            count: 7,
            callback: (v) => '€' + (v >= 1000 ? (v % 1000 === 0 ? (v / 1000).toFixed(0) + 'k' : (v / 1000).toFixed(1) + 'k') : Math.round(v)) 
          } 
        }
      }
    }
  });
  window.accountChartInstance = accountChartInstance;
  setTimeout(() => {
    if (accountChartInstance) accountChartInstance.resize();
  }, 50);
}
window.renderAccountTimelineChart = renderAccountTimelineChart;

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

// [MÓDULO EXTRAÍDO] Chat IA Local y Quick Drawer -> frontend/js/modules/ai_chat.js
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

// [MÓDULO EXTRAÍDO] Utilidades y Markdown -> frontend/js/modules/utils.js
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
  renderAvatarContainer(sideAvatar, u.avatar, u.name || 'Alejandro');

  // 2. Hero Card Perfil
  const profName = document.getElementById('profile-user-name');
  if (profName) profName.innerText = u.name || 'Alejandro';
  const profBio = document.getElementById('profile-user-bio');
  if (profBio) profBio.innerText = u.bio || 'Inversor Bogleheads a largo plazo y optimización fiscal soberana.';
  const profBadge = document.getElementById('profile-level-badge-text');
  if (profBadge) profBadge.innerText = `Nivel ${lvl.current || 1} • ${lvl.title || 'Iniciado'}`;
  const profAchCount = document.getElementById('profile-hero-achievements-count');
  if (profAchCount) profAchCount.innerText = `${data.unlocked_count || 0} de ${data.total_achievements || 12} Logros Desbloqueados`;

  const heroAvatarWrap = document.getElementById('profile-hero-avatar-wrap');
  renderAvatarContainer(heroAvatarWrap, u.avatar, u.name || 'Alejandro');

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
  const preview = document.getElementById('profile-edit-avatar-preview');

  const uName = allProfileData?.user?.name || 'Alejandro';
  const uAvatar = (allProfileData?.user?.avatar || '').startsWith('data:image/')
    ? allProfileData.user.avatar
    : '';

  if (nameInput) nameInput.value = uName;
  if (bioInput) bioInput.value = allProfileData?.user?.bio || '';
  if (avatarInput) avatarInput.value = uAvatar;
  renderAvatarContainer(preview, uAvatar, uName);

  modal.classList.remove('hidden');
};

window.closeEditProfileModal = function() {
  const modal = document.getElementById('modal-edit-profile');
  if (modal) modal.classList.add('hidden');
};

function resizeImageFileToDataUrl(file, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function initProfileModal() {
  const form = document.getElementById('form-edit-profile');
  const avatarInput = document.getElementById('profile-edit-avatar-icon');
  const fileInput = document.getElementById('profile-edit-photo-file');
  const btnUpload = document.getElementById('btn-upload-profile-photo');
  const btnClear = document.getElementById('btn-clear-profile-photo');
  const preview = document.getElementById('profile-edit-avatar-preview');
  const nameInput = document.getElementById('profile-edit-name');

  if (btnUpload && fileInput) {
    btnUpload.addEventListener('click', () => fileInput.click());
  }

  if (fileInput && avatarInput) {
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await resizeImageFileToDataUrl(file, 256);
        avatarInput.value = dataUrl;
        renderAvatarContainer(preview, dataUrl, nameInput?.value || 'Alejandro');
      } catch (err) {
        alert('No se pudo procesar la imagen seleccionada.');
      } finally {
        fileInput.value = '';
      }
    });
  }

  if (btnClear && avatarInput) {
    btnClear.addEventListener('click', () => {
      avatarInput.value = '';
      renderAvatarContainer(preview, '', nameInput?.value || 'Alejandro');
    });
  }

  if (nameInput && preview && avatarInput) {
    nameInput.addEventListener('input', () => {
      if (!avatarInput.value) {
        renderAvatarContainer(preview, '', nameInput.value || 'Alejandro');
      }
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
window.pendingBankImportData = null;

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
  window.pendingBankImportData = null;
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

