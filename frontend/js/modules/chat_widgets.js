// =========================================================================
// MÓDULO: Motor de Generative UI para el Chat IA (ES Module)
// =========================================================================
import { escapeHtml, fmt, renderEnhancedMarkdown } from "./utils.js?v=24";

const COLOR_MAP = {
  blue: '#38bdf8',
  green: '#4edea3',
  emerald: '#4edea3',
  purple: '#d0bcff',
  amber: '#fbbf24',
  red: '#f87171',
  slate: '#94a3b8',
  indigo: '#818cf8'
};

function resolveColor(c, fallback = '#38bdf8') {
  if (!c) return fallback;
  return COLOR_MAP[String(c).toLowerCase()] || c;
}

/**
 * Evalúa fórmulas aritméticas simples de forma segura usando un diccionario de variables numéricas.
 * Solo permite identificadores, números, operadores (+ - * / ? : < > = ! & |), paréntesis y Math.min/max/round.
 */
function evalSafeFormula(formula, scope) {
  if (typeof formula === 'number') return formula;
  if (!formula || typeof formula !== 'string') return 0;
  try {
    // Reemplazar Math.min / Math.max / Math.round temporalmente para validar caracteres
    const stripped = formula
      .replace(/Math\.(min|max|round|floor|ceil|abs)/g, '')
      .replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, '');
    if (!/^[\d\s.+\-*/()?:<>=!&|,%]*$/.test(stripped)) {
      return 0;
    }
    const keys = Object.keys(scope);
    const vals = keys.map(k => scope[k]);
    const fn = new Function(...keys, `"use strict"; return Number(${formula}) || 0;`);
    const res = fn(...vals);
    return Number.isFinite(res) ? res : 0;
  } catch (e) {
    return 0;
  }
}

/**
 * 1. Tarjeta bancaria / producto con barras de progreso (Img 2)
 */
function buildBankBreakdownCard(data) {
  const wrap = document.createElement('div');
  wrap.className = "my-3 flex flex-col gap-2.5";

  const badgeBg = resolveColor(data.badge_color, '#1d4ed8');
  const badgeText = escapeHtml(data.badge_text || (data.title || 'B').slice(0, 2).toUpperCase());

  let headerHtml = '';
  if (data.title) {
    headerHtml = `
      <div class="flex items-center gap-2.5">
        <div class="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm" style="background-color: ${badgeBg}">
          ${badgeText}
        </div>
        <h4 class="text-sm font-bold text-on-surface">${escapeHtml(data.title)}</h4>
      </div>
    `;
  }

  const itemsHtml = (data.items || []).map(item => {
    const pct = Math.max(0, Math.min(100, Number(item.pct ?? item.percent ?? 50)));
    const barColor = resolveColor(item.color, '#38bdf8');
    return `
      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <span class="text-on-surface/90">${escapeHtml(item.label || '')}</span>
          <span class="font-mono font-semibold text-on-surface">${escapeHtml(item.amount_label || String(item.amount ?? ''))}</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-surface-container-highest/70 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-500" style="width: ${pct}%; background-color: ${barColor}"></div>
        </div>
      </div>
    `;
  }).join('');

  wrap.innerHTML = `
    ${headerHtml}
    ${data.intro ? `<p class="text-xs text-on-surface/85 leading-relaxed">${escapeHtml(data.intro)}</p>` : ''}
    <div class="rounded-2xl bg-surface-container-lowest/90 border border-outline-variant/60 p-4 shadow-md flex flex-col gap-3">
      <div class="flex flex-col gap-0.5 pb-3 border-b border-outline-variant/40">
        ${data.headline_label ? `<span class="text-[11px] text-on-surface-variant">${escapeHtml(data.headline_label)}</span>` : ''}
        <span class="text-2xl font-extrabold text-primary tracking-tight">${escapeHtml(data.headline_value || '')}</span>
        ${data.sub_value ? `<span class="text-xs font-mono text-on-surface-variant">${escapeHtml(data.sub_value)}</span>` : ''}
      </div>
      <div class="flex flex-col gap-2.5">
        ${itemsHtml}
      </div>
    </div>
  `;
  return wrap;
}

/**
 * 2. Mini-simulador interactivo dentro del chat (Img 3)
 */
function buildInteractiveSimulatorCard(data) {
  const card = document.createElement('div');
  card.className = "my-3 rounded-2xl bg-surface-container-lowest/90 border border-outline-variant/60 p-4 shadow-md flex flex-col gap-3.5";

  const state = {};
  (data.controls || []).forEach(c => {
    if (c.type === 'checkbox') {
      state[c.id] = c.default ? 1 : 0;
    } else {
      state[c.id] = Number(c.default ?? c.min ?? 0);
    }
  });

  if (data.title) {
    const titleEl = document.createElement('div');
    titleEl.className = "flex items-center justify-between pb-2 border-b border-outline-variant/40";
    titleEl.innerHTML = `
      <span class="text-xs font-bold text-on-surface flex items-center gap-1.5">
        <span class="material-symbols-outlined text-[16px] text-primary">tune</span>
        ${escapeHtml(data.title)}
      </span>
      <span class="text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/25">Interactivo</span>
    `;
    card.appendChild(titleEl);
  }

  const controlsWrap = document.createElement('div');
  controlsWrap.className = "flex flex-col gap-3";
  card.appendChild(controlsWrap);

  const outputsWrap = document.createElement('div');
  outputsWrap.className = "pt-3 border-t border-outline-variant/40 flex flex-col gap-2.5";

  const updateOutputs = () => {
    const computed = (data.outputs || []).map(out => ({
      ...out,
      val: evalSafeFormula(out.formula, state)
    }));
    const maxVal = Math.max(1, ...computed.map(o => Math.max(0, o.val)), Number(data.max_ref || 0));

    outputsWrap.innerHTML = `
      <span class="text-xs font-bold text-on-surface">${escapeHtml(data.result_title || 'Resultado estimado')}</span>
      <div class="flex flex-col gap-2.5">
        ${computed.map(o => {
          const pct = Math.max(4, Math.min(100, Math.round((Math.max(0, o.val) / maxVal) * 100)));
          const barColor = resolveColor(o.color, '#4edea3');
          const unit = escapeHtml(o.unit || '€');
          return `
            <div class="flex flex-col gap-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold text-on-surface">${escapeHtml(o.label || '')}</span>
                <span class="font-mono font-bold" style="color: ${barColor}">${fmt(o.val)} ${unit}</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-surface-container-highest/70 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background-color: ${barColor}"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  };

  (data.controls || []).forEach(ctrl => {
    const row = document.createElement('div');
    if (ctrl.type === 'radio_pills') {
      row.className = "flex flex-col gap-1.5";
      row.innerHTML = `<span class="text-[11px] text-on-surface-variant">${escapeHtml(ctrl.label || '')}</span>`;
      const pillsRow = document.createElement('div');
      pillsRow.className = "flex items-center gap-2 flex-wrap";
      const opts = ctrl.options || [];
      opts.forEach(optVal => {
        const btn = document.createElement('button');
        btn.type = "button";
        const isActive = Number(optVal) === state[ctrl.id];
        btn.className = `px-2.5 py-1 rounded-full text-[11px] font-mono border transition-all cursor-pointer flex items-center gap-1.5 ${
          isActive
            ? 'bg-on-surface text-surface-container-lowest border-on-surface font-bold'
            : 'bg-surface-container text-on-surface-variant border-outline-variant/60 hover:border-primary/50'
        }`;
        btn.innerHTML = `<span class="w-2 h-2 rounded-full ${isActive ? 'bg-surface-container-lowest' : 'border border-on-surface-variant'}"></span><span>${optVal} ${escapeHtml(ctrl.unit || '€')}</span>`;
        btn.onclick = () => {
          state[ctrl.id] = Number(optVal);
          Array.from(pillsRow.children).forEach((b, idx) => {
            const active = Number(opts[idx]) === state[ctrl.id];
            b.className = `px-2.5 py-1 rounded-full text-[11px] font-mono border transition-all cursor-pointer flex items-center gap-1.5 ${
              active
                ? 'bg-on-surface text-surface-container-lowest border-on-surface font-bold'
                : 'bg-surface-container text-on-surface-variant border-outline-variant/60 hover:border-primary/50'
            }`;
            const dot = b.querySelector('span');
            if (dot) dot.className = `w-2 h-2 rounded-full ${active ? 'bg-surface-container-lowest' : 'border border-on-surface-variant'}`;
          });
          updateOutputs();
        };
        pillsRow.appendChild(btn);
      });
      row.appendChild(pillsRow);
    } else if (ctrl.type === 'checkbox') {
      row.className = "flex items-center gap-2 cursor-pointer select-none";
      const cb = document.createElement('input');
      cb.type = "checkbox";
      cb.checked = !!state[ctrl.id];
      cb.className = "w-4 h-4 accent-primary rounded cursor-pointer";
      cb.onchange = () => {
        state[ctrl.id] = cb.checked ? 1 : 0;
        updateOutputs();
      };
      const lbl = document.createElement('span');
      lbl.className = "text-xs text-on-surface/90";
      lbl.innerText = ctrl.label || '';
      lbl.onclick = () => { cb.checked = !cb.checked; cb.onchange(); };
      row.appendChild(cb);
      row.appendChild(lbl);
    } else {
      // Slider por defecto
      row.className = "flex flex-col gap-1";
      const valSpan = document.createElement('span');
      valSpan.className = "font-mono text-xs font-semibold text-on-surface";
      valSpan.innerText = `${fmt(state[ctrl.id])} ${ctrl.unit || '€'}`;

      const topRow = document.createElement('div');
      topRow.className = "flex items-center justify-between text-[11px] text-on-surface-variant";
      const labelSpan = document.createElement('span');
      labelSpan.innerText = ctrl.label || '';
      topRow.appendChild(labelSpan);
      topRow.appendChild(valSpan);

      const slider = document.createElement('input');
      slider.type = "range";
      slider.min = ctrl.min ?? 0;
      slider.max = ctrl.max ?? 10000;
      slider.step = ctrl.step ?? 10;
      slider.value = state[ctrl.id];
      slider.className = "w-full h-1.5 bg-surface-container-highest rounded-lg appearance-none cursor-pointer accent-on-surface";
      slider.oninput = () => {
        state[ctrl.id] = Number(slider.value);
        valSpan.innerText = `${fmt(state[ctrl.id])} ${ctrl.unit || '€'}`;
        updateOutputs();
      };
      row.appendChild(topRow);
      row.appendChild(slider);
    }
    controlsWrap.appendChild(row);
  });

  card.appendChild(outputsWrap);
  updateOutputs();
  return card;
}

/**
 * 3. Tarjeta de estrategia multicuenta (Img 4)
 */
function buildStrategyCard(data) {
  const wrap = document.createElement('div');
  wrap.className = "my-3 flex flex-col gap-2";

  const srcBadgeColor = resolveColor(data.source?.badge_color, '#1d4ed8');
  const srcBadge = escapeHtml(data.source?.badge || 'A');
  const targets = data.targets || [];
  const colsClass = targets.length >= 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2';

  const targetsHtml = targets.map(t => {
    const tColor = resolveColor(t.badge_color, '#ea580c');
    const metricColor = resolveColor(t.metric_color, '#4edea3');
    return `
      <div class="rounded-xl bg-surface-container-low border border-outline-variant/60 p-3.5 flex flex-col items-center text-center gap-1.5">
        <div class="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm" style="background-color: ${tColor}">
          ${escapeHtml(t.badge || '★')}
        </div>
        <span class="text-xs font-bold text-on-surface">${escapeHtml(t.name || '')}</span>
        <span class="text-sm font-extrabold" style="color: ${metricColor}">${escapeHtml(t.metric || '')}</span>
        <span class="text-[11px] text-on-surface-variant">${escapeHtml(t.subtitle || '')}</span>
      </div>
    `;
  }).join('');

  wrap.innerHTML = `
    ${data.title ? `<h4 class="text-xs font-bold text-on-surface">${escapeHtml(data.title)}</h4>` : ''}
    <div class="rounded-2xl bg-surface-container-lowest/90 border border-outline-variant/60 p-4 shadow-md flex flex-col gap-3">
      <div class="flex items-center gap-2.5">
        <div class="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0" style="background-color: ${srcBadgeColor}">
          ${srcBadge}
        </div>
        <div class="flex flex-col">
          <span class="text-xs font-bold text-on-surface">${escapeHtml(data.source?.name || '')}</span>
          <span class="text-[11px] text-on-surface-variant">${escapeHtml(data.source?.subtitle || '')}</span>
        </div>
      </div>

      <div class="flex justify-center text-on-surface-variant/80">
        <span class="material-symbols-outlined text-[18px]">arrow_downward</span>
      </div>

      <div class="grid ${colsClass} gap-2.5">
        ${targetsHtml}
      </div>

      ${data.footer_value ? `
        <div class="pt-3 border-t border-outline-variant/40 flex flex-col gap-0.5">
          <span class="text-[11px] text-on-surface-variant">${escapeHtml(data.footer_label || 'Beneficio neto estimado')}</span>
          <span class="text-lg font-extrabold text-on-surface">${escapeHtml(data.footer_value)}</span>
        </div>
      ` : ''}
    </div>
  `;
  return wrap;
}

/**
 * 4. Diagrama conceptual de flujo de nómina (Img 5)
 */
function buildFlowDiagramCard(data) {
  const card = document.createElement('div');
  card.className = "my-3 rounded-2xl bg-surface-container-lowest/90 border border-outline-variant/60 p-4 shadow-md flex flex-col gap-3";

  const hubColor = resolveColor(data.hub_badge_color, '#1d4ed8');
  const branches = data.branches || [];
  const colsClass = branches.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-3';

  const branchesHtml = branches.map(b => {
    const bColor = resolveColor(b.badge_color, '#4edea3');
    return `
      <div class="rounded-xl bg-surface-container-low border border-outline-variant/60 p-3 flex flex-col items-center text-center gap-1">
        <div class="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[11px] shadow-sm" style="background-color: ${bColor}">
          ${escapeHtml(b.badge || '€')}
        </div>
        <span class="text-[11px] text-on-surface-variant mt-0.5">${escapeHtml(b.name || '')}</span>
        <span class="text-sm font-extrabold text-on-surface">${escapeHtml(b.amount || '')}</span>
        <span class="text-[10px] text-on-surface-variant">${escapeHtml(b.subtitle || '')}</span>
      </div>
    `;
  }).join('');

  const stackedSegmentsHtml = branches.map(b => {
    const pct = Math.max(0, Math.min(100, Number(b.pct || 0)));
    const barColor = resolveColor(b.bar_color || b.badge_color, '#4edea3');
    return `<div class="h-full transition-all duration-500" style="width: ${pct}%; background-color: ${barColor}" title="${escapeHtml(b.name || '')}: ${pct}%"></div>`;
  }).join('');

  card.innerHTML = `
    <div class="flex flex-col items-center text-center gap-0.5">
      <span class="text-[11px] text-on-surface-variant">${escapeHtml(data.root_label || 'Ejemplo de nómina mensual')}</span>
      <span class="text-lg font-extrabold text-on-surface">${escapeHtml(data.root_value || '')}</span>
      <span class="material-symbols-outlined text-[16px] text-on-surface-variant/80 mt-0.5">arrow_downward</span>
    </div>

    <div class="rounded-xl bg-surface-container-low border border-outline-variant/60 p-3 flex flex-col items-center text-center gap-1">
      <div class="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm" style="background-color: ${hubColor}">
        ${escapeHtml(data.hub_badge || 'B')}
      </div>
      <span class="text-xs font-bold text-on-surface">${escapeHtml(data.hub_title || '')}</span>
      <span class="text-[11px] text-on-surface-variant">${escapeHtml(data.hub_subtitle || '')}</span>
    </div>

    <div class="flex flex-col items-center">
      <div class="w-px h-3 bg-outline-variant"></div>
      <div class="w-2/3 h-px bg-outline-variant"></div>
      <div class="w-2/3 flex justify-between text-on-surface-variant/80">
        <span class="material-symbols-outlined text-[14px] -ml-1.5">south</span>
        ${branches.length >= 3 ? '<span class="material-symbols-outlined text-[14px]">south</span>' : ''}
        <span class="material-symbols-outlined text-[14px] -mr-1.5">south</span>
      </div>
    </div>

    <div class="grid ${colsClass} gap-2.5">
      ${branchesHtml}
    </div>

    ${branches.length > 0 ? `
      <div class="flex flex-col gap-1.5 pt-1">
        <div class="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden flex">
          ${stackedSegmentsHtml}
        </div>
        ${data.summary_text ? `<span class="text-[11px] text-on-surface-variant">${escapeHtml(data.summary_text)}</span>` : ''}
      </div>
    ` : ''}
  `;
  return card;
}

function mountUiComponent(rawJson, container) {
  try {
    const obj = JSON.parse(rawJson);
    const type = obj.type;
    const data = obj.data || obj;
    if (type === 'bank_breakdown') {
      container.appendChild(buildBankBreakdownCard(data));
    } else if (type === 'interactive_simulator') {
      container.appendChild(buildInteractiveSimulatorCard(data));
    } else if (type === 'strategy_card') {
      container.appendChild(buildStrategyCard(data));
    } else if (type === 'flow_diagram') {
      container.appendChild(buildFlowDiagramCard(data));
    } else {
      container.innerHTML = `<pre class="text-xs text-on-surface-variant">${escapeHtml(rawJson)}</pre>`;
    }
  } catch (e) {
    console.warn("Error renderizando :::ui_component:", e);
  }
}

/**
 * Renderiza un mensaje del asistente mezclando Markdown + KaTeX + bloques :::ui_component ... :::
 * También oculta bloques :::ui_component incompletos durante el streaming.
 */
export function renderRichChatContent(rawText, targetEl) {
  if (!targetEl) return;
  if (!rawText) {
    targetEl.innerHTML = '';
    return;
  }

  // Ocultar bloque :::tool_call final para que no se muestre en crudo
  let text = rawText.replace(/:::tool_call\s*\{[\s\S]*?\}\s*:::/g, '');
  // Si hay un :::tool_call abierto en streaming, ocultarlo temporalmente
  const openToolIdx = text.indexOf(':::tool_call');
  if (openToolIdx !== -1) {
    text = text.slice(0, openToolIdx);
  }

  const regex = /:::ui_component\s*(\{[\s\S]*?\})\s*:::/g;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ kind: 'markdown', content: text.slice(lastIndex, match.index) });
    }
    parts.push({ kind: 'widget', content: match[1] });
    lastIndex = regex.lastIndex;
  }

  let trailing = text.slice(lastIndex);
  let hasPendingWidget = false;
  const openWidgetIdx = trailing.indexOf(':::ui_component');
  if (openWidgetIdx !== -1) {
    hasPendingWidget = true;
    trailing = trailing.slice(0, openWidgetIdx);
  }
  if (trailing.trim()) {
    parts.push({ kind: 'markdown', content: trailing });
  }

  targetEl.innerHTML = '';
  parts.forEach(part => {
    if (part.kind === 'markdown') {
      const mdDiv = document.createElement('div');
      mdDiv.innerHTML = renderEnhancedMarkdown(part.content);
      targetEl.appendChild(mdDiv);
    } else {
      const widgetHost = document.createElement('div');
      mountUiComponent(part.content, widgetHost);
      targetEl.appendChild(widgetHost);
    }
  });

  if (hasPendingWidget) {
    const skeleton = document.createElement('div');
    skeleton.className = "my-2 p-3.5 rounded-2xl bg-surface-container-lowest/70 border border-outline-variant/50 flex items-center gap-2.5 text-xs text-on-surface-variant animate-pulse";
    skeleton.innerHTML = `<span class="material-symbols-outlined text-[16px] text-primary animate-spin">progress_activity</span><span>Generando componente visual interactivo...</span>`;
    targetEl.appendChild(skeleton);
  }
}

window.renderRichChatContent = renderRichChatContent;
