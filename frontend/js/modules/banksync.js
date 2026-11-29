// =========================================================================
// MÓDULO: Sincronización Bancaria Automática (Enable Banking PSD2 + IA)
// =========================================================================

import { fmt, escapeHtml } from "./utils.js";

let bankSyncInitialized = false;
let pendingSyncData = null;

export async function initBankSyncUI() {
  if (!bankSyncInitialized) {
    bankSyncInitialized = true;
    const pemFileInput = document.getElementById('eb-pem-file-input');
    const pemFileName = document.getElementById('eb-pem-file-name');
    if (pemFileInput) {
      pemFileInput.addEventListener('change', () => {
        const f = pemFileInput.files?.[0];
        if (pemFileName) {
          pemFileName.innerText = f ? `Seleccionado: ${f.name}` : '';
        }
      });
    }
  }
  await Promise.all([loadBankSyncConfig(), loadBankConnections()]);
}

export async function loadBankSyncConfig() {
  try {
    const res = await fetch('/api/banksync/config');
    if (!res.ok) return null;
    const cfg = await res.json();

    const inpAppId = document.getElementById('eb-app-id');
    const inpRedir = document.getElementById('eb-redirect-url');
    const chkAuto = document.getElementById('eb-auto-sync');
    const badge = document.getElementById('eb-config-status-badge');

    if (inpAppId) inpAppId.value = cfg.app_id || '';
    if (inpRedir) inpRedir.value = cfg.redirect_url || 'https://localhost:5892/api/banksync/callback';
    if (chkAuto) chkAuto.checked = !!cfg.auto_sync;

    if (badge) {
      if (cfg.configured) {
        badge.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 font-semibold";
        badge.innerText = "Credenciales Listas";
      } else {
        badge.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/50";
        badge.innerText = "Pendiente Configurar";
      }
    }
    return cfg;
  } catch (e) {
    console.warn("Error cargando config BankSync:", e);
    return null;
  }
}

window.saveBankSyncConfig = async function() {
  const appId = document.getElementById('eb-app-id')?.value.trim() || '';
  const redirectUrl = document.getElementById('eb-redirect-url')?.value.trim() || '';
  const autoSync = !!document.getElementById('eb-auto-sync')?.checked;
  const pemFile = document.getElementById('eb-pem-file-input')?.files?.[0];

  let pemText = null;
  if (pemFile) {
    pemText = await pemFile.text();
  }

  try {
    const res = await fetch('/api/banksync/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: appId,
        private_key_pem: pemText,
        redirect_url: redirectUrl,
        auto_sync: autoSync
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'No se pudo guardar la configuración.');
      return;
    }
    if (typeof window.showToast === 'function') {
      window.showToast('Credenciales Enable Banking guardadas en bóveda local.', 'success');
    }
    await loadBankSyncConfig();
  } catch (err) {
    alert('Error guardando configuración: ' + err.message);
  }
};

window.loadSpanishBanksList = async function() {
  const sel = document.getElementById('eb-bank-select');
  const btn = document.getElementById('btn-eb-load-banks');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/banksync/banks?country=ES');
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'Error listando bancos. Revisa tu Application ID y archivo .pem.');
      return;
    }
    if (sel) {
      sel.innerHTML = '<option value="">Selecciona tu banco en España...</option>';
      (data.banks || []).forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.name;
        opt.innerText = b.name;
        sel.appendChild(opt);
      });
    }
    if (typeof window.showToast === 'function') {
      window.showToast(`${(data.banks || []).length} bancos españoles cargados.`, 'success');
    }
  } catch (err) {
    alert('Error cargando bancos: ' + err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.startBankLinkFlow = async function() {
  const bankSelect = document.getElementById('eb-bank-select')?.value.trim();
  const bankCustom = document.getElementById('eb-bank-custom')?.value.trim();
  const bankName = bankSelect || bankCustom;

  if (!bankName) {
    alert('Selecciona un banco de la lista o escribe su nombre exacto (ej: BBVA, ING, Santander).');
    return;
  }

  try {
    const res = await fetch('/api/banksync/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bank_name: bankName, country: 'ES' })
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.url) {
      alert(data.error || 'No se pudo iniciar la autorización bancaria.');
      return;
    }
    document.getElementById('eb-callback-step')?.classList.remove('hidden');
    window.open(data.url, '_blank');
  } catch (err) {
    alert('Error iniciando autorización: ' + err.message);
  }
};

window.completeBankLinkFlow = async function() {
  const codeOrUrl = document.getElementById('eb-callback-code-input')?.value.trim();
  if (!codeOrUrl) {
    alert('Pega la URL completa de redirección o el parámetro code=.');
    return;
  }
  const bankName = document.getElementById('eb-bank-select')?.value.trim() || document.getElementById('eb-bank-custom')?.value.trim() || '';

  try {
    const res = await fetch('/api/banksync/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code_or_url: codeOrUrl, bank_name: bankName, country: 'ES' })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'No se pudo completar la vinculación.');
      return;
    }
    document.getElementById('eb-callback-code-input').value = '';
    document.getElementById('eb-callback-step')?.classList.add('hidden');
    if (typeof window.showToast === 'function') {
      window.showToast(`Banco "${data.bank_name}" vinculado (${(data.accounts || []).length} cuentas).`, 'success');
    }
    await loadBankConnections();
  } catch (err) {
    alert('Error completando sesión: ' + err.message);
  }
};

export async function loadBankConnections() {
  const container = document.getElementById('eb-connections-list');
  if (!container) return [];
  try {
    const res = await fetch('/api/banksync/connections');
    const data = await res.json();
    const conns = data.connections || [];

    if (conns.length === 0) {
      container.innerHTML = `<div class="text-[11px] font-mono text-on-surface-variant/70 italic py-2">Sin bancos vinculados todavía.</div>`;
      return conns;
    }

    const localAccounts = window.allAccounts || [];
    container.innerHTML = '';

    conns.forEach(c => {
      const card = document.createElement('div');
      card.className = "p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40 flex flex-col gap-2";

      const validStr = c.valid_until ? c.valid_until.slice(0, 10) : '90 días';
      const lastSyncStr = c.last_sync_at ? c.last_sync_at.replace('T', ' ').slice(0, 16) : 'Nunca';

      let mapRowsHtml = '';
      (c.accounts || []).forEach(acc => {
        const mappedId = c.account_map?.[acc.uid] || '';
        const optionsHtml = ['<option value="">— No sincronizar —</option>']
          .concat(localAccounts.map(la => `<option value="${la.id}" ${String(la.id) === String(mappedId) ? 'selected' : ''}>${escapeHtml(la.name)} (€${fmt(la.balance)})</option>`))
          .join('');
        mapRowsHtml += `
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex flex-col min-w-0">
              <span class="font-medium text-on-surface truncate">${escapeHtml(acc.name || acc.iban)}</span>
              <span class="text-[10px] font-mono text-on-surface-variant truncate">${escapeHtml(acc.iban || acc.uid)}</span>
            </div>
            <select data-eb-conn="${c.id}" data-eb-uid="${escapeHtml(acc.uid)}" class="eb-map-select bg-surface-container-low border border-outline-variant/60 rounded-lg px-2 py-1 text-[11px] text-on-surface focus:outline-none focus:border-primary max-w-[220px]">
              ${optionsHtml}
            </select>
          </div>
        `;
      });

      card.innerHTML = `
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-[16px] text-primary">account_balance</span>
            <span class="text-xs font-bold text-on-surface">${escapeHtml(c.bank_name)}</span>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/10 text-secondary border border-secondary/25">Válido hasta ${escapeHtml(validStr)}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-mono text-on-surface-variant">Últ. sync: ${escapeHtml(lastSyncStr)}</span>
            <button type="button" onclick="syncAllBanksNow(${c.id})" class="px-2.5 py-1 rounded-lg bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
              <span class="material-symbols-outlined text-[14px]">sync</span>
              <span>Revisar y Sincronizar</span>
            </button>
            <button type="button" onclick="deleteBankConnection(${c.id})" class="p-1 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 cursor-pointer" title="Desvincular banco">
              <span class="material-symbols-outlined text-[15px]">delete</span>
            </button>
          </div>
        </div>
        <div class="flex flex-col gap-1.5 pt-2 border-t border-outline-variant/30">
          ${mapRowsHtml || '<span class="text-[11px] text-on-surface-variant">Sin cuentas devueltas por el banco.</span>'}
        </div>
        ${(c.accounts || []).length ? `
          <div class="flex justify-end pt-1">
            <button type="button" onclick="saveBankAccountMapping(${c.id})" class="px-3 py-1 rounded-lg bg-surface-container-high hover:bg-primary/20 hover:text-primary text-on-surface text-[11px] font-medium border border-outline-variant/50 cursor-pointer">
              Guardar mapeo de cuentas
            </button>
          </div>
        ` : ''}
      `;
      container.appendChild(card);
    });
    return conns;
  } catch (e) {
    console.warn("Error cargando conexiones bancarias:", e);
    return [];
  }
}

window.saveBankAccountMapping = async function(connId) {
  const selects = document.querySelectorAll(`.eb-map-select[data-eb-conn="${connId}"]`);
  const accountMap = {};
  selects.forEach(sel => {
    const uid = sel.getAttribute('data-eb-uid');
    if (uid && sel.value) {
      accountMap[uid] = parseInt(sel.value, 10);
    }
  });
  try {
    const res = await fetch(`/api/banksync/connections/${connId}/map`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account_map: accountMap })
    });
    const data = await res.json();
    if (data.success && typeof window.showToast === 'function') {
      window.showToast('Mapeo de cuentas guardado.', 'success');
    }
  } catch (err) {
    alert('Error guardando mapeo: ' + err.message);
  }
};

window.deleteBankConnection = async function(connId) {
  if (!confirm('¿Desvincular esta conexión bancaria? Tus movimientos ya importados se mantendrán intactos.')) return;
  try {
    await fetch(`/api/banksync/connections/${connId}`, { method: 'DELETE' });
    await loadBankConnections();
  } catch (err) {
    alert('Error desvinculando: ' + err.message);
  }
};

// =========================================================================
// POPUP DE REVISIÓN BANCARIA (PREVIEW + DEDUPLICACIÓN .XLS + PULIDO IA)
// =========================================================================

window.closeBankSyncReviewModal = function() {
  document.getElementById('modal-banksync-review')?.classList.add('hidden');
};

function renderBankSyncReviewModal() {
  if (!pendingSyncData) return;

  const summaryGrid = document.getElementById('banksync-review-accounts-summary');
  const tbody = document.getElementById('banksync-review-tbody');
  const statsEl = document.getElementById('banksync-review-stats');
  const selectAllEl = document.getElementById('banksync-select-all');

  if (summaryGrid) {
    summaryGrid.innerHTML = '';
    const updates = pendingSyncData.account_updates || [];
    if (updates.length === 0) {
      summaryGrid.innerHTML = `<div class="col-span-full text-xs text-on-surface-variant italic">No hay cuentas vinculadas configuradas todavía.</div>`;
    } else {
      updates.forEach((u, uIdx) => {
        const hasNewBal = u.new_balance !== null && u.new_balance !== undefined;
        const diff = hasNewBal ? (u.new_balance - u.old_balance) : 0;
        const card = document.createElement('div');
        card.className = "p-3 rounded-2xl bg-surface-container/70 border border-outline-variant/50 flex flex-col gap-1";
        card.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-on-surface truncate">${escapeHtml(u.account_name)}</span>
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-secondary/15 text-secondary">${escapeHtml(u.bank_name)}</span>
          </div>
          <div class="flex items-baseline justify-between text-[11px] font-mono pt-1">
            <span class="text-on-surface-variant">€${fmt(u.old_balance)} → <strong class="text-secondary">€${hasNewBal ? fmt(u.new_balance) : fmt(u.old_balance)}</strong></span>
            <span class="${diff >= 0 ? 'text-primary' : 'text-error'}">${diff >= 0 ? '+' : ''}€${fmt(diff)}</span>
          </div>
          <div class="flex items-center justify-between text-[10px] font-mono text-on-surface-variant pt-0.5">
            <span>+${u.new_count} nuevos${u.dup_count ? ` • ${u.dup_count} posibles dup. (.xls)` : ''}</span>
            <label class="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" ${u.apply_balance !== false ? 'checked' : ''} onchange="toggleBankSyncAccountBalance(${uIdx}, this.checked)" class="w-3 h-3 accent-primary"/>
              <span>Actualizar saldo</span>
            </label>
          </div>
        `;
        summaryGrid.appendChild(card);
      });
    }
  }

  const items = pendingSyncData.items || [];
  const localAccounts = window.allAccounts || [];

  if (tbody) {
    tbody.innerHTML = '';
    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-xs text-on-surface-variant">No hay movimientos nuevos por importar. Puedes actualizar los saldos confirmando abajo.</td></tr>`;
    } else {
      items.forEach((it, idx) => {
        const isInc = it.type === 'income';
        const accOpts = localAccounts.map(la =>
          `<option value="${la.id}" ${Number(la.id) === Number(it.account_id) ? 'selected' : ''}>${escapeHtml(la.name)}</option>`
        ).join('');
        const dupBadge = it.is_possible_duplicate
          ? `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/20 text-amber-300 border border-amber-400/40">Posible duplicado (.xls)</span>`
          : '';
        const ruleBadge = it.rule_matched
          ? `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-mono bg-primary/15 text-primary border border-primary/30">Regla</span>`
          : '';
        const origHtml = it.original_description && it.original_description !== it.description
          ? `<div class="text-[10px] font-mono text-on-surface-variant/70 truncate" title="${escapeHtml(it.original_description)}">Banco: ${escapeHtml(it.original_description)}</div>`
          : '';

        const tr = document.createElement('tr');
        tr.className = `hover:bg-surface-container-high/40 transition-colors ${it.is_possible_duplicate ? 'bg-amber-500/5' : ''}`;
        tr.innerHTML = `
          <td class="py-2 px-3 text-center">
            <input type="checkbox" ${it.selected !== false ? 'checked' : ''} onchange="updateBankSyncItem(${idx}, 'selected', this.checked)" class="w-3.5 h-3.5 accent-primary rounded cursor-pointer"/>
          </td>
          <td class="py-2 px-2">
            <select onchange="updateBankSyncItem(${idx}, 'account_id', parseInt(this.value, 10))" class="w-full bg-surface-container border border-outline-variant/50 rounded-lg px-2 py-1 text-[11px] text-secondary font-medium focus:outline-none focus:border-primary">
              ${accOpts}
            </select>
          </td>
          <td class="py-2 px-2 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">${escapeHtml(it.date)}</td>
          <td class="py-2 px-2 min-w-[200px]">
            <div class="flex items-center gap-1">
              <input type="text" value="${escapeHtml(it.description)}" onchange="updateBankSyncItem(${idx}, 'description', this.value)" class="flex-1 bg-surface-container/60 border border-outline-variant/40 rounded-lg px-2 py-1 text-xs text-on-surface focus:outline-none focus:border-primary"/>
              <button type="button" onclick="quickCreateRuleFromTx('${escapeHtml(it.original_description || it.description).replace(/'/g, "\\'")}', '${escapeHtml(it.category || 'General').replace(/'/g, "\\'")}', '${escapeHtml(it.description).replace(/'/g, "\\'")}', '${escapeHtml(it.type)}')" class="px-1.5 py-1 rounded-lg bg-surface-container-high hover:bg-primary/20 text-[10px] font-mono text-on-surface-variant hover:text-primary border border-outline-variant/40 cursor-pointer shrink-0" title="Crear regla automática">+ Regla</button>
            </div>
            ${ruleBadge}${dupBadge}${origHtml}
          </td>
          <td class="py-2 px-2">
            <input type="text" value="${escapeHtml(it.category || 'General')}" onchange="updateBankSyncItem(${idx}, 'category', this.value)" class="w-full bg-surface-container/60 border border-outline-variant/40 rounded-lg px-2 py-1 text-[11px] text-on-surface focus:outline-none focus:border-primary"/>
          </td>
          <td class="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap ${isInc ? 'text-primary' : 'text-error'}">
            ${isInc ? '+' : '-'}€${fmt(it.amount)}
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  }

  const selectedCount = items.filter(x => x.selected !== false).length;
  if (selectAllEl) {
    selectAllEl.checked = items.length > 0 && selectedCount === items.length;
  }
  if (statsEl) {
    const exactInfo = pendingSyncData.skipped_exact ? ` • ${pendingSyncData.skipped_exact} ya sincronizados omitidos` : '';
    statsEl.innerText = `${selectedCount} de ${items.length} seleccionados${exactInfo}`;
  }
  const commitBtn = document.getElementById('btn-banksync-commit');
  if (commitBtn) {
    commitBtn.querySelector('span:last-child').innerText = `Confirmar e Importar (${selectedCount})`;
  }
}

window.toggleBankSyncAccountBalance = function(uIdx, checked) {
  if (pendingSyncData?.account_updates?.[uIdx]) {
    pendingSyncData.account_updates[uIdx].apply_balance = checked;
  }
};

window.updateBankSyncItem = function(idx, field, val) {
  if (!pendingSyncData?.items?.[idx]) return;
  pendingSyncData.items[idx][field] = val;
  if (field === 'selected') renderBankSyncReviewModal();
};

window.toggleAllBankSyncRows = function(checked) {
  if (!pendingSyncData?.items) return;
  pendingSyncData.items.forEach(it => { it.selected = checked; });
  renderBankSyncReviewModal();
};

window.enrichBankSyncWithAI = async function() {
  if (!pendingSyncData?.items?.length) return;
  const pill = document.getElementById('banksync-ai-status-pill');
  const btn = document.getElementById('btn-banksync-repolish');
  if (pill) {
    pill.innerHTML = `<span class="material-symbols-outlined text-[13px] animate-spin">sync</span><span>Puliendo con Aura 8B...</span>`;
  }
  if (btn) btn.disabled = true;

  try {
    const res = await fetch('/api/bank/ai-enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: pendingSyncData.items })
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.items)) {
      pendingSyncData.items = data.items.map((enriched, i) => ({
        ...pendingSyncData.items[i],
        ...enriched,
        selected: pendingSyncData.items[i]?.selected ?? true,
        account_id: pendingSyncData.items[i]?.account_id,
        account_name: pendingSyncData.items[i]?.account_name,
        original_description: pendingSyncData.items[i]?.original_description || pendingSyncData.items[i]?.description,
        is_possible_duplicate: pendingSyncData.items[i]?.is_possible_duplicate || false,
      }));
      renderBankSyncReviewModal();
      if (pill) {
        pill.className = "text-[10px] font-mono px-2.5 py-1 rounded-full bg-primary/15 text-primary border border-primary/30 flex items-center gap-1.5";
        pill.innerHTML = `<span class="material-symbols-outlined text-[13px]">check_circle</span><span>Pulido por Aura 8B</span>`;
      }
    } else if (pill) {
      pill.innerHTML = `<span class="material-symbols-outlined text-[13px]">warning</span><span>IA sin cambios</span>`;
    }
  } catch (err) {
    if (pill) {
      pill.innerHTML = `<span class="material-symbols-outlined text-[13px]">error</span><span>IA offline (sin pulir)</span>`;
    }
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.commitBankSyncReview = async function() {
  if (!pendingSyncData) return;
  const btn = document.getElementById('btn-banksync-commit');
  if (btn) btn.disabled = true;

  try {
    const res = await fetch('/api/banksync/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: pendingSyncData.items || [],
        account_updates: pendingSyncData.account_updates || []
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'Error guardando la sincronización.');
      return;
    }
    window.closeBankSyncReviewModal();
    pendingSyncData = null;
    if (typeof window.loadAllData === 'function') {
      await window.loadAllData();
    }
    await loadBankConnections();
    if (typeof window.showToast === 'function') {
      window.showToast(
        `Importados ${data.inserted || 0} movimientos y ${data.updated_balances || 0} saldos actualizados.`,
        'success'
      );
    }
  } catch (err) {
    alert('Error confirmando sincronización: ' + err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
};

export async function openBankSyncReviewModal(connectionId = null, isAutoOnLogin = false, onModalReady = null) {
  let timeoutId = null;
  try {
    const controller = new AbortController();
    if (isAutoOnLogin) {
      timeoutId = setTimeout(() => controller.abort(), 12000);
    }
    const res = await fetch('/api/banksync/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(connectionId ? { connection_id: connectionId } : {})
    });
    if (timeoutId) clearTimeout(timeoutId);
    const data = await res.json();
    if (!res.ok || !data.success) {
      if (!isAutoOnLogin) alert(data.error || 'Error consultando tus bancos.');
      return;
    }
    if (isAutoOnLogin && !data.has_changes) {
      return;
    }
    if (!isAutoOnLogin && !data.has_changes) {
      if (typeof window.showToast === 'function') {
        window.showToast('Tus cuentas y movimientos ya están al día.', 'success');
      }
      return;
    }

    pendingSyncData = data;
    renderBankSyncReviewModal();
    document.getElementById('modal-banksync-review')?.classList.remove('hidden');
    if (typeof onModalReady === 'function') onModalReady();

    if ((data.items || []).length > 0) {
      await window.enrichBankSyncWithAI();
    }
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    if (!isAutoOnLogin) alert('Error consultando Enable Banking: ' + err.message);
  }
}

window.syncAllBanksNow = async function(connectionId = null) {
  const btn = document.getElementById('btn-cuentas-sync-banks');
  if (btn) {
    btn.disabled = true;
    btn.classList.add('opacity-60');
  }
  try {
    await openBankSyncReviewModal(connectionId, false);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('opacity-60');
    }
  }
};

export async function autoSyncBanksIfEnabled(onProgress = null, onModalReady = null) {
  const cfg = await loadBankSyncConfig();
  if (!cfg || !cfg.configured || !cfg.auto_sync) return;
  const conns = await loadBankConnections();
  const hasMapped = (conns || []).some(c => Object.keys(c.account_map || {}).length > 0);
  if (!hasMapped) return;
  if (typeof onProgress === 'function') {
    onProgress(88, 'Consultando movimientos bancarios (PSD2)...');
  }
  await openBankSyncReviewModal(null, true, onModalReady);
}
