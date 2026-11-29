// =========================================================================
// MÓDULO: Reglas Automáticas de Categorización (Estilo Firefly III)
// =========================================================================

import { escapeHtml } from "./utils.js";

window.openRulesModal = async function(prefill = null) {
  const modal = document.getElementById('modal-categorization-rules');
  if (!modal) return;
  modal.classList.remove('hidden');

  if (prefill) {
    const patEl = document.getElementById('rule-input-pattern');
    const catEl = document.getElementById('rule-input-category');
    const cleanEl = document.getElementById('rule-input-clean');
    const typeEl = document.getElementById('rule-input-type');
    if (patEl) patEl.value = prefill.pattern || '';
    if (catEl && prefill.category) catEl.value = prefill.category;
    if (cleanEl) cleanEl.value = prefill.clean_description || '';
    if (typeEl && prefill.tx_type) typeEl.value = prefill.tx_type;
  }

  await loadRulesList();
};

window.closeRulesModal = function() {
  document.getElementById('modal-categorization-rules')?.classList.add('hidden');
};

window.quickCreateRuleFromTx = function(rawPattern, category, cleanDescription, txType) {
  const basePattern = (rawPattern || cleanDescription || '').trim().slice(0, 40);
  window.openRulesModal({
    pattern: basePattern,
    category: category || 'General',
    clean_description: cleanDescription || '',
    tx_type: txType || 'any'
  });
};

export async function loadRulesList() {
  const listEl = document.getElementById('rules-list-container');
  const countEl = document.getElementById('rules-count-badge');
  if (!listEl) return;

  try {
    const res = await fetch('/api/rules');
    const data = await res.json();
    const rules = data.rules || [];
    if (countEl) countEl.innerText = `${rules.length} regla(s)`;

    if (rules.length === 0) {
      listEl.innerHTML = `
        <div class="py-6 text-center text-xs text-on-surface-variant italic">
          No tienes reglas creadas todavía. Crea una arriba (ej. "netflix" → "Suscripciones") para clasificar al instante sin gastar IA.
        </div>
      `;
      return;
    }

    const matchLabels = { contains: 'Contiene', starts_with: 'Empieza por', exact: 'Exacto' };
    const typeLabels = { any: 'Todos', expense: 'Gasto', income: 'Ingreso' };

    listEl.innerHTML = '';
    rules.forEach(r => {
      const row = document.createElement('div');
      row.className = `flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all ${
        r.is_active
          ? 'bg-surface-container/70 border-outline-variant/50'
          : 'bg-surface-container-lowest/40 border-outline-variant/25 opacity-60'
      }`;
      row.innerHTML = `
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <input type="checkbox" ${r.is_active ? 'checked' : ''} onchange="toggleRuleActive(${r.id}, this.checked)" class="w-3.5 h-3.5 accent-primary rounded cursor-pointer shrink-0" title="Activar / Desactivar regla"/>
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap text-xs">
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">${escapeHtml(matchLabels[r.match_type] || r.match_type)}</span>
              <span class="font-mono font-bold text-on-surface">"${escapeHtml(r.pattern)}"</span>
              <span class="text-on-surface-variant">→</span>
              <span class="px-2 py-0.5 rounded-full bg-primary/15 text-primary font-semibold text-[11px]">${escapeHtml(r.category)}</span>
              ${r.clean_description ? `<span class="text-[10px] font-mono text-secondary">Nombre: "${escapeHtml(r.clean_description)}"</span>` : ''}
            </div>
            <div class="flex items-center gap-2 text-[10px] font-mono text-on-surface-variant mt-0.5">
              <span>Tipo: ${escapeHtml(typeLabels[r.tx_type] || 'Todos')}</span>
              <span>• Prioridad: ${r.priority}</span>
              ${r.mark_recurrent ? '<span class="text-secondary">• Recurrente</span>' : ''}
            </div>
          </div>
        </div>
        <button type="button" onclick="deleteRuleById(${r.id})" class="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 cursor-pointer shrink-0" title="Eliminar regla">
          <span class="material-symbols-outlined text-[16px]">delete</span>
        </button>
      `;
      listEl.appendChild(row);
    });
  } catch (err) {
    listEl.innerHTML = `<div class="text-xs text-error py-3">Error cargando reglas: ${escapeHtml(err.message)}</div>`;
  }
}

window.createRuleFromModal = async function(e) {
  if (e) e.preventDefault();
  const pattern = document.getElementById('rule-input-pattern')?.value.trim() || '';
  const match_type = document.getElementById('rule-input-match')?.value || 'contains';
  const tx_type = document.getElementById('rule-input-type')?.value || 'any';
  const category = document.getElementById('rule-input-category')?.value.trim() || 'General';
  const clean_description = document.getElementById('rule-input-clean')?.value.trim() || '';
  const priority = parseInt(document.getElementById('rule-input-priority')?.value || '10', 10);
  const mark_recurrent = !!document.getElementById('rule-input-recurrent')?.checked;

  if (!pattern) {
    alert('Escribe un texto/patrón a buscar.');
    return;
  }

  try {
    const res = await fetch('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pattern,
        match_type,
        tx_type,
        category,
        clean_description,
        priority,
        mark_recurrent
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'Error creando regla.');
      return;
    }
    document.getElementById('form-create-rule')?.reset();
    const prioEl = document.getElementById('rule-input-priority');
    if (prioEl) prioEl.value = '10';
    if (typeof window.showToast === 'function') {
      window.showToast(`Regla "${pattern}" → ${category} guardada.`, 'success');
    }
    await loadRulesList();
  } catch (err) {
    alert('Error guardando regla: ' + err.message);
  }
};

window.toggleRuleActive = async function(ruleId, isActive) {
  try {
    await fetch(`/api/rules/${ruleId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: isActive })
    });
    await loadRulesList();
  } catch (err) {
    alert('Error actualizando regla: ' + err.message);
  }
};

window.deleteRuleById = async function(ruleId) {
  try {
    await fetch(`/api/rules/${ruleId}`, { method: 'DELETE' });
    await loadRulesList();
  } catch (err) {
    alert('Error eliminando regla: ' + err.message);
  }
};
