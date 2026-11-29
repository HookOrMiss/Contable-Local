// =========================================================================
// MÓDULO: Sincronización Bancaria Automática (Enable Banking PSD2 Local)
// =========================================================================

import { escapeHtml } from "./utils.js";

let bankSyncInitialized = false;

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
  if (!container) return;
  try {
    const res = await fetch('/api/banksync/connections');
    const data = await res.json();
    const conns = data.connections || [];

    if (conns.length === 0) {
      container.innerHTML = `<div class="text-[11px] font-mono text-on-surface-variant/70 italic py-2">Sin bancos vinculados todavía.</div>`;
      return;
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
          .concat(localAccounts.map(la => `<option value="${la.id}" ${String(la.id) === String(mappedId) ? 'selected' : ''}>${escapeHtml(la.name)} (€${la.balance})</option>`))
          .join('');
        mapRowsHtml += `
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex flex-col min-w-0">
              <span class="font-medium text-on-surface truncate">${escapeHtml(acc.name || acc.iban)}</span>
              <span class="text-[10px] font-mono text-on-surface-variant truncate">${escapeHtml(acc.iban || acc.uid)}</span>
            </div>
            <select data-eb-conn="${c.id}" data-eb-uid="${escapeHtml(acc.uid)}" class="eb-map-select bg-surface-container-low border border-outline-variant/60 rounded-lg px-2 py-1 text-[11px] text-on-surface focus:outline-none focus:border-primary max-w-[200px]">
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
              <span>Sincronizar</span>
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
  } catch (e) {
    console.warn("Error cargando conexiones bancarias:", e);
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

window.syncAllBanksNow = async function(connectionId = null) {
  const btn = document.getElementById('btn-cuentas-sync-banks');
  if (btn) {
    btn.disabled = true;
    btn.classList.add('opacity-60');
  }
  try {
    const res = await fetch('/api/banksync/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(connectionId ? { connection_id: connectionId } : {})
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'Error sincronizando bancos.');
      return;
    }
    if (typeof window.loadAllData === 'function') {
      await window.loadAllData();
    }
    await loadBankConnections();
    if (typeof window.showToast === 'function') {
      window.showToast(
        `Sync bancaria: ${data.inserted || 0} nuevos movimientos, ${data.updated_balances || 0} saldos actualizados.`,
        'success'
      );
    }
  } catch (err) {
    alert('Error sincronizando: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('opacity-60');
    }
  }
};

export async function autoSyncBanksIfEnabled() {
  const cfg = await loadBankSyncConfig();
  if (cfg && cfg.configured && cfg.auto_sync) {
    try {
      const res = await fetch('/api/banksync/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (data.success && (data.inserted > 0 || data.updated_balances > 0)) {
        if (typeof window.loadAllData === 'function') {
          await window.loadAllData();
        }
      }
    } catch (e) {
      console.debug('Auto-sync bancaria omitida:', e);
    }
  }
}
