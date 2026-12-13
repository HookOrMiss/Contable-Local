// =========================================================================
// MÓDULO: Auditoría de Suministros, Benchmarks España & Mini-Chat IA (ES Module)
// =========================================================================

import { fmt, escapeHtml, renderEnhancedMarkdown } from "./utils.js";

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

async function openSupplyAuditModal(supplyKey, customConcept = '') {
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

function closeSupplyAuditModal() {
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

function switchSupplyModalTab(tab) {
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

function resetSupplyChat() {
  supplyChatHistory = [];
  removeSupplyAttachedBill();
  if (currentSupplyData) {
    initSupplyChat(currentSupplyData);
  }
}

async function handleSupplyFileUpload(event) {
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
    const extractedText = data.text || data.extracted_content || '';
    const charsExtracted = data.chars_extracted ?? data.total_chars ?? extractedText.length;

    if (data.success && extractedText.trim()) {
      currentAttachedSupplyBillText = extractedText;
      currentAttachedSupplyBillName = data.filename || file.name;
      if (badgeStatus) {
        badgeStatus.innerText = `(Factura procesada - ${data.pages || 1} pág.)`;
        badgeStatus.className = 'text-[10px] font-mono text-primary font-semibold';
      }

      // Cambiar a la pestaña del mini-chat
      switchSupplyModalTab('chat');

      // Añadir aviso en el chat
      appendSupplyChatNotice(`📄 **${escapeHtml(file.name)}** cargada correctamente (${charsExtracted} caracteres extraídos). Haz clic en enviar o pregúntame: *"Compara esta factura con mis recibos anteriores y dime si hay algún sobrecoste o error."*`);
    } else if (data.success && !extractedText.trim()) {
      throw new Error('El PDF no contiene texto seleccionable (puede ser un documento escaneado como imagen).');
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

function removeSupplyAttachedBill() {
  currentAttachedSupplyBillText = null;
  currentAttachedSupplyBillName = null;
  const badge = document.getElementById('supply-attached-bill-badge');
  if (badge) {
    badge.classList.add('hidden');
    badge.classList.remove('flex');
  }
  const fileInput = document.getElementById('supply-file-input');
  if (fileInput) fileInput.value = '';
}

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

function sendQuickSupplyPrompt(promptText) {
  const input = document.getElementById('supply-chat-input');
  if (input) {
    input.value = promptText;
    sendSupplyChatMessage();
  }
}

async function sendSupplyChatMessage() {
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
}

window.openSupplyAuditModal = openSupplyAuditModal;
window.closeSupplyAuditModal = closeSupplyAuditModal;
window.switchSupplyModalTab = switchSupplyModalTab;
window.resetSupplyChat = resetSupplyChat;
window.handleSupplyFileUpload = handleSupplyFileUpload;
window.removeSupplyAttachedBill = removeSupplyAttachedBill;
window.sendQuickSupplyPrompt = sendQuickSupplyPrompt;
window.sendSupplyChatMessage = sendSupplyChatMessage;
window.detectSupplyKey = detectSupplyKey;
window.renderSupplyDetailModal = renderSupplyDetailModal;
window.initSupplyChat = initSupplyChat;
window.appendSupplyChatNotice = appendSupplyChatNotice;

export {
  detectSupplyKey,
  openSupplyAuditModal,
  closeSupplyAuditModal,
  switchSupplyModalTab,
  resetSupplyChat,
  handleSupplyFileUpload,
  removeSupplyAttachedBill,
  sendQuickSupplyPrompt,
  sendSupplyChatMessage,
  renderSupplyDetailModal,
  initSupplyChat,
  appendSupplyChatNotice
};
