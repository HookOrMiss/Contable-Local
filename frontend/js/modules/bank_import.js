// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, formatCompactDate, renderEnhancedMarkdown, showToast } from './utils.js';

if (typeof window.pendingBankImportData === 'undefined') {
  window.pendingBankImportData = null;
}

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
        window.pendingBankImportData = res;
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
    const ruleBadge = it.rule_matched ? '<span class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-primary/15 text-primary border border-primary/30 ml-1 font-semibold">Regla</span>' : '';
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
              ${ruleBadge}
              ${recBadge}
              ${dupBadge}
              ${warnBadge}
              <button type="button" onclick="quickCreateRuleFromTx('${escapeHtml(it.original_description || it.description).replace(/'/g, "\\'")}', '${escapeHtml(it.category).replace(/'/g, "\\'")}', '${escapeHtml(it.description).replace(/'/g, "\\'")}', '${escapeHtml(it.type)}')" class="text-[9px] font-mono px-1.5 py-0.2 rounded bg-surface-container-high hover:bg-primary/20 text-on-surface-variant hover:text-primary border border-outline-variant/40 ml-1 cursor-pointer" title="Crear regla automática desde este movimiento">+ Regla</button>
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
  if (!window.pendingBankImportData || !window.pendingBankImportData.items || window.pendingBankImportData.items.length === 0) return;

  const btn = document.getElementById('btn-bank-ai-enrich');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="material-symbols-outlined text-[16px] animate-spin">sync</span><span>Analizando con IA Local...</span>`;
  }

  try {
    const resp = await fetch('/api/bank/ai-enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: window.pendingBankImportData.items })
    });
    const res = await resp.json();
    if (res.success && res.items) {
      window.pendingBankImportData.items = res.items;
      if (res.recurrent_count !== undefined) {
        window.pendingBankImportData.recurrent_detected = res.recurrent_count;
      }
      if (res.summary) {
        window.pendingBankImportData.ai_summary = res.summary;
      }
      renderImportPreview(window.pendingBankImportData);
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
  if (window.pendingBankImportData && window.pendingBankImportData.items[idx]) {
    window.pendingBankImportData.items[idx].selected = isChecked;
    updateConfirmButtonText();
  }
};

window.updateImportRowCategory = function(idx, newCategory) {
  if (!window.pendingBankImportData || !window.pendingBankImportData.items || !window.pendingBankImportData.items[idx]) return;
  const targetItem = window.pendingBankImportData.items[idx];
  targetItem.category = newCategory;

  const normalize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const descNorm = normalize(targetItem.description);
  const origNorm = normalize(targetItem.original_description);

  let matchCount = 0;
  window.pendingBankImportData.items.forEach((item, i) => {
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
    renderImportPreview(window.pendingBankImportData);
    showImportToast(`Categoría "${newCategory}" sincronizada en ${matchCount + 1} movimientos recurrentes.`);
  }
};

window.handleImportCheckAll = function(isChecked) {
  if (!window.pendingBankImportData || !window.pendingBankImportData.items) return;
  window.pendingBankImportData.items.forEach((it, idx) => {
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
  if (!window.pendingBankImportData || !window.pendingBankImportData.items) return;
  const selectedCount = window.pendingBankImportData.items.filter(i => i.selected).length;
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
  if (!window.pendingBankImportData || !window.pendingBankImportData.items) return;
  const selectedItems = window.pendingBankImportData.items.filter(i => i.selected);
  if (selectedItems.length === 0) return;

  const accountId = window.pendingBankImportData.target_account_id;
  const btn = document.getElementById('btn-confirm-bank-import');
  if (btn) btn.innerHTML = `<span class="material-symbols-outlined text-[18px] animate-spin">sync</span><span>Guardando...</span>`;

  const chkSyncBal = document.getElementById('chk-sync-detected-balance');
  const shouldSyncBalance = chkSyncBal && chkSyncBal.checked && window.pendingBankImportData.detected_balance != null;

  const payload = {
    account_id: accountId,
    items: selectedItems
  };
  if (shouldSyncBalance) {
    payload.set_balance = window.pendingBankImportData.detected_balance;
  }

  try {
    const resp = await fetch('/api/bank/commit-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const res = await resp.json();

    if (res.success) {
      const detectedBal = window.pendingBankImportData ? window.pendingBankImportData.detected_balance : null;
      closeImportBankModal();
      const balMsg = (shouldSyncBalance && detectedBal != null)
        ? ` y se ha ajustado el saldo de la cuenta a €${fmt(detectedBal)}` 
        : '';
      alert(`¡Éxito! Se han importado ${res.imported_count} transacciones correctamente${balMsg}.`);
      await window.loadAllData();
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


window.initBankImportModal = initBankImportModal;
export { initBankImportModal };
