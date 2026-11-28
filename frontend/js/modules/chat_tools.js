// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, renderEnhancedMarkdown, showToast } from './utils.js';

// ============================================================================
// 10. MENSAJES RÁPIDOS DINÁMICOS ACORDE AL USUARIO & PERSONALIZACIÓN DE PROMPTS
// ============================================================================
function renderDynamicChatPromptChips() {
  const container = document.getElementById('chat-prompt-chips');
  if (!container) return;
  container.innerHTML = '';

  const symbols = (window.allInvestments || []).map(i => i.symbol).filter(Boolean);
  const totalLiq = (window.allAccounts || []).reduce((acc, a) => acc + (parseFloat(a.balance) || 0), 0);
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
    btn.onclick = () => window.insertPrompt(p.prompt, true);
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
  window.switchTab('chat');

  setTimeout(() => {
    const input = document.getElementById('chat-input');
    if (input) {
      input.value = prompt;
      input.dispatchEvent(new Event('input'));
      if (autoSend) {
        window.sendMessage();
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
    const accountsOptions = (window.allAccounts && window.allAccounts.length > 0)
      ? window.allAccounts.map(a => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)} (${formatCurrency(a.balance)})</option>`).join('')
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
    if (window.allInvestments && window.allInvestments.length > 0) {
      window.allInvestments.forEach(inv => {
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
  window.switchTab('chat');
  setTimeout(() => {
    window.insertPrompt(promptText, true);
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
      window.loadAllData();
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
          if (confRes.success) window.loadAllData();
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
      window.loadAllData();
    } else {
      alert("No se pudo revertir el movimiento: " + (data.error || 'Error'));
    }
  } catch(e) {
    alert("Error al revertir: " + e.message);
  }
};


window.renderDynamicChatPromptChips = renderDynamicChatPromptChips;
export { renderDynamicChatPromptChips };
