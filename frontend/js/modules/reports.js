// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, renderEnhancedMarkdown, showToast } from './utils.js';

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

// Notificaciones nativas de Windows y estado en Ajustes
function updateReminderStatusBanner(data) {
  const statusEl = document.getElementById('reminders-setting-status');
  if (!statusEl || !data) return;
  const masterOn = data.notifications_enabled !== false;
  const schedOn = data.scheduled_reminders_enabled !== false;
  const t15 = data.day_15_time || '10:00';
  const tend = data.end_time || '18:00';

  if (!masterOn) {
    statusEl.innerHTML = `<span class="material-symbols-outlined text-[13px] text-on-surface-variant">notifications_off</span><span>Todas las notificaciones están desactivadas</span>`;
  } else if (!schedOn) {
    statusEl.innerHTML = `<span class="material-symbols-outlined text-[13px] text-amber-400">pause_circle</span><span>Avisos IA activos • Recordatorios programados pausados</span>`;
  } else {
    statusEl.innerHTML = `<span class="material-symbols-outlined text-[13px] text-primary">task_alt</span><span class="text-primary font-semibold">Programado: Día 15 (${t15}) y Fin de mes (${tend})</span>`;
  }
}

window.loadNotificationSettings = async function() {
  try {
    const res = await fetch('/api/reminders/status');
    const data = await res.json();
    if (!data.success) return;
    const masterEl = document.getElementById('toggle-notifications-enabled');
    const schedEl = document.getElementById('toggle-scheduled-reminders');
    const t15El = document.getElementById('reminder-time-15');
    const tendEl = document.getElementById('reminder-time-end');
    if (masterEl) masterEl.checked = data.notifications_enabled !== false;
    if (schedEl) schedEl.checked = data.scheduled_reminders_enabled !== false;
    if (t15El && data.day_15_time) t15El.value = data.day_15_time;
    if (tendEl && data.end_time) tendEl.value = data.end_time;
    updateReminderStatusBanner(data);
  } catch (e) {
    console.warn('No se pudo cargar estado de notificaciones:', e);
  }
};

window.saveNotificationSettings = async function() {
  const masterEl = document.getElementById('toggle-notifications-enabled');
  const schedEl = document.getElementById('toggle-scheduled-reminders');
  const notifications_enabled = masterEl ? masterEl.checked : true;
  const scheduled_reminders_enabled = schedEl ? schedEl.checked : true;
  try {
    const res = await fetch('/api/reminders/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notifications_enabled, scheduled_reminders_enabled })
    });
    const data = await res.json();
    if (window.allSettings) {
      window.allSettings.notifications_enabled = notifications_enabled ? '1' : '0';
      window.allSettings.scheduled_reminders_enabled = scheduled_reminders_enabled ? '1' : '0';
    }
    updateReminderStatusBanner(data);
    if (typeof showToast === 'function') showToast('Preferencias de notificación actualizadas', 'success');
  } catch (e) {
    console.error('Error guardando preferencias de notificación:', e);
  }
};

window.testWindowsNotificationNow = async function() {
  try {
    const res = await fetch('/api/reminders/test', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      if (typeof showToast === 'function') {
        showToast('Notificación nativa de Aura Vault enviada a Windows', 'success');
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
  const day_15_time = document.getElementById('reminder-time-15')?.value || '10:00';
  const end_time = document.getElementById('reminder-time-end')?.value || '18:00';
  const enabled = document.getElementById('toggle-scheduled-reminders')?.checked ?? true;
  try {
    const res = await fetch('/api/reminders/install-windows-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day_15_time, end_time, enabled })
    });
    const data = await res.json();
    if (data.success) {
      if (typeof showToast === 'function') {
        showToast(data.message || 'Horario de recordatorios guardado y programado en Windows', 'success');
      }
      updateReminderStatusBanner({
        notifications_enabled: document.getElementById('toggle-notifications-enabled')?.checked ?? true,
        scheduled_reminders_enabled: enabled,
        day_15_time,
        end_time
      });
    } else {
      alert('Error registrando tareas en Windows: ' + (data.error || 'Error desconocido'));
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
  let session = window.allSessions.find(s => s.id === targetId || (s.title && s.title.includes(`Reporte: ${cleanLabel}`)));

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
        await window.loadChatSessions();
        session = window.allSessions.find(s => s.id === targetId) || { id: targetId, title: `Reporte: ${cleanLabel}` };
      }
    } catch (e) {
      console.error("Error creando sesión dedicada de reporte:", e);
    }
  }

  return session || { id: targetId };
}

window.askChatAboutMonthlyReport = async function(useCurrentMonth = true) {
  closeMonthlyReportModal();

  let d = null;
  // La auditoría desde la Dashboard analiza por defecto el mes actual en curso
  if (useCurrentMonth) {
    const now = new Date();
    try {
      const res = await fetch(`/api/reports/monthly?year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
      d = await res.json();
    } catch(e) {}
  }

  // Si no se pudo obtener o se pide el reporte consolidado cerrado, usar el mes anterior
  if (!d) {
    if (!currentMonthlyReportData) {
      try {
        const res = await fetch('/api/reports/monthly');
        currentMonthlyReportData = await res.json();
      } catch(e) {}
    }
    d = currentMonthlyReportData;
  }

  const reportData = d || {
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
  const session = await getOrCreateMonthlyReportChatSession(reportData.month_label, reportData.month_str);
  window.activeSessionId = session.id;

  // 2. Navegar a la pestaña Chat y cargar la sesión dedicada
  window.switchTab('chat');
  await window.loadChatSessions();
  await window.loadChatHistory();

  // 3. Fijar el rol de Contable Forense
  const roleDropdown = document.getElementById('chat-persona-dropdown');
  if (roleDropdown) roleDropdown.value = 'contable';
  const roleBadge = document.getElementById('active-persona-label');
  if (roleBadge) roleBadge.innerText = 'Contable';

  // 4. Preparar el prompt forense
  const tip1 = reportData.tips && reportData.tips[0] ? `1. **${reportData.tips[0].title}** (${reportData.tips[0].tag}): ${reportData.tips[0].text}` : '';
  const tip2 = reportData.tips && reportData.tips[1] ? `2. **${reportData.tips[1].title}** (${reportData.tips[1].tag}): ${reportData.tips[1].text}` : '';
  const tip3 = reportData.tips && reportData.tips[2] ? `3. **${reportData.tips[2].title}** (${reportData.tips[2].tag}): ${reportData.tips[2].text}` : '';

  const isLive = useCurrentMonth ? 'Mes Actual en Curso' : 'Mes Anterior Cerrado';
  const prompt = `Realiza una auditoría forense a fondo de mi **${isLive} (${reportData.month_label})**. Mis cifras consolidadas son:
- **Tasa de Ahorro:** ${reportData.savings_rate}% (+€${fmt(reportData.net_savings)} de ahorro neto generado)
- **Flujo de Caja:** Ingresos €${fmt(reportData.income)} • Gastos €${fmt(reportData.expenses)}
- **Runway de Tesorería:** ${reportData.runway_months} meses de autonomía
- **Cartera Invertida:** €${fmt(reportData.total_invested_val)} (Plusvalía latente: +€${fmt(reportData.unrealized_profit)})

Mis 3 consejos estratégicos calculados son:
${tip1}
${tip2}
${tip3}

Por favor, actúa como mi auditor contable y asesor financiero personal: analiza la desviación de mis gastos, evalúa la solidez de mi tasa de ahorro frente a mi colchón de seguridad y dime qué medidas prioritarias debo tomar en las próximas dos semanas.`;

  // 5. Insertar el prompt en el input de la sesión recién abierta y auto-expandir
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = prompt;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 180) + 'px';
    input.focus();
  }
};


window.loadMonthlyReport = loadMonthlyReport;
export { loadMonthlyReport };
