// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, formatCompactDate, renderEnhancedMarkdown, showToast } from './utils.js';

// --- 4. Metas y Objetivos Dinámicos con Auditoría IA ---
let lastGoalCalibration = null;

function getEstimatedMonthlySavingsCapacity() {
  if (window.allTransactions && window.allTransactions.length > 0) {
    let inc = 0, exp = 0;
    window.allTransactions.forEach(t => {
      const amt = parseFloat(t.amount) || 0;
      if (t.type === 'income') inc += amt;
      else if (t.type === 'expense') exp += amt;
    });
    const est = (inc - exp) / Math.max(1, Math.min(3, window.allTransactions.length / 10));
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
  const g = (window.allGoals || []).find(x => x.id === goalId);
  if (!g) return;

  // Buscar si existe una cuenta asociada a esta meta
  const matchingAcc = (window.allAccounts || []).find(a => 
    (a.name && a.name.toLowerCase() === g.title.toLowerCase()) ||
    (a.type === 'savings' && a.name && (a.name.toLowerCase().includes(g.title.toLowerCase()) || g.title.toLowerCase().includes(a.name.toLowerCase())))
  );

  if (matchingAcc) {
    window.switchTab('cuentas');
    window.openAccountDetail(matchingAcc.id);
  } else {
    window.auditGoalWithAI(goalId);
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
          await window.loadAllData();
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
  const g = window.allGoals.find(x => x.id === goalId);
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
  const netSavings = window.getEstimatedMonthlySavingsCapacity();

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

  await window.openFloatingAudit({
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
  const g = window.allGoals.find(x => x.id === goalId);
  if (!g) return;

  const chatPrompt = `Realiza una auditoría forense en curso de mi objetivo de ahorro "${g.title}" (Categoría: ${g.category || 'Ahorro'}):
- Meta Objetivo: €${fmt(g.target_amount)}
- Ahorrado Acumulado: €${fmt(g.current_amount)} (${Math.round((g.current_amount / g.target_amount) * 100)}%)
- Fecha Límite: ${g.target_date || 'Sin fecha'}.
Evalúa el ritmo de cumplimiento frente al tiempo transcurrido, si voy adelantado o retrasado y qué medidas tomar en mis cuentas para alcanzarlo a tiempo.`;

  await window.openFloatingAudit({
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
              await window.loadAllData();
            },
            onApplyReduce: async (newTarget) => {
              await fetch(`/api/goals/${g.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ target_amount: newTarget })
              });
              g.target_amount = newTarget;
              await window.loadAllData();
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
      await window.loadAllData();
    }
  } catch (err) {
    alert("Error aportando: " + err.message);
  }
};

window.deleteGoalAction = async function(goalId) {
  if (!confirm("¿Deseas eliminar este objetivo de ahorro y desvincular sus cuentas asociadas?")) return;
  try {
    const res = await fetch(`/api/goals/${goalId}`, { method: 'DELETE' });
    const data = await res.json();
    await window.loadAllData();
    if (typeof loadAccounts === 'function') await loadAccounts();
  } catch (err) {
    alert("Error eliminando objetivo: " + err.message);
  }
};


window.renderGoals = renderGoals;
window.initGoalModal = initGoalModal;
window.getEstimatedMonthlySavingsCapacity = getEstimatedMonthlySavingsCapacity;
export { renderGoals, initGoalModal, getEstimatedMonthlySavingsCapacity };
