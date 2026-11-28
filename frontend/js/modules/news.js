// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, renderEnhancedMarkdown, showToast } from './utils.js';

// ============================================================================
// 11. PESTAÑA DE NOTICIAS DE LA SEMANA & MACRO (TRADINGVIEW NEWS + CALENDARIO)
// ============================================================================
let currentWeeklyNews = null;

async function loadWeeklyNews() {
  try {
    const res = await fetch('/api/news/weekly');
    const data = await res.json();
    currentWeeklyNews = data;

    const weekBadge = document.getElementById('news-week-badge');
    if (weekBadge) weekBadge.innerText = data.week_label || 'Semana en Curso';

    const sentEl = document.getElementById('news-macro-sentiment');
    if (sentEl && data.macro_pulse) {
      sentEl.innerText = `${data.macro_pulse.greed_status} • VIX: ${data.macro_pulse.vix} • EUR/USD: ${data.macro_pulse.eur_usd}`;
    }

    const cardsContainer = document.getElementById('weekly-news-cards-container');
    if (cardsContainer && data.articles) {
      cardsContainer.innerHTML = '';
      // Renderizar 6 análisis destacados (2 filas de 3) para completar todo el espacio inferior
      const mainArticles = data.articles.slice(0, 6);
      mainArticles.forEach(art => {
        const card = document.createElement('div');
        card.className = "bg-surface-container-low border border-outline-variant/50 rounded-2xl p-2.5 shadow-sm flex flex-col justify-between hover:border-primary/40 transition-all overflow-hidden";
        card.innerHTML = `
          <div class="flex flex-col gap-1 min-h-0">
            <div class="flex items-center justify-between shrink-0 gap-1.5">
              <span class="text-[9px] font-mono px-2 py-0.5 rounded-full border truncate max-w-[150px] whitespace-nowrap ${art.tag_color}">${escapeHtml(art.category)}</span>
              <span class="text-[10px] font-mono font-semibold shrink-0 ${art.impact_color}">${escapeHtml(art.impact)}</span>
            </div>
            <h4 class="text-xs font-bold text-on-surface leading-tight line-clamp-1 shrink-0" title="${escapeHtml(art.title)}">${escapeHtml(art.title)}</h4>
            <p class="text-[11px] text-on-surface-variant leading-snug line-clamp-2">${escapeHtml(art.summary)}</p>
          </div>

          <div class="flex flex-col gap-1 pt-1.5 border-t border-outline-variant/30 shrink-0 mt-1">
            <div class="flex items-center justify-between text-[10px] font-mono text-on-surface-variant">
              <div class="flex items-center gap-1 overflow-hidden">
                ${(art.asset_tags || []).map(t => `<span class="bg-surface-container px-1 py-0.5 rounded text-on-surface text-[9px] font-mono whitespace-nowrap">${t}</span>`).join('')}
              </div>
              <span class="shrink-0 text-[10px]">${art.read_time || '3 min'}</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              ${art.url ? `
                <button type="button" onclick="window.open('${art.url}', '_blank')" class="py-1 px-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface hover:text-primary transition-colors text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer" title="Abrir fuente original en navegador">
                  <span class="material-symbols-outlined text-[13px]">open_in_new</span>
                  <span>Navegador</span>
                </button>
              ` : ''}
              <button type="button" onclick="analyzeNewsInChat('${art.id}')" class="py-1 px-2 rounded-lg bg-primary/15 hover:bg-primary/25 text-primary transition-colors text-[10px] font-medium flex items-center justify-center gap-1 cursor-pointer ${!art.url ? 'col-span-2' : ''}" title="Analizar impacto en mi cartera con IA">
                <span class="material-symbols-outlined text-[13px]">psychology</span>
                <span>Analizar IA</span>
              </button>
            </div>
          </div>
        `;
        cardsContainer.appendChild(card);
      });
    }
  } catch (err) {
    console.warn("Error cargando noticias semanales:", err);
  }
}

window.openFullWeeklyNewsModal = function() {
  const modal = document.getElementById('modal-weekly-news-full');
  const container = document.getElementById('modal-weekly-news-articles-container');
  if (!modal || !container || !currentWeeklyNews || !currentWeeklyNews.articles) return;

  // Ocultar temporalmente el grid de TradingView con display: none para desenlazar los iframes OOPIF
  const suite = document.getElementById('tradingview-suite-grid');
  if (suite) suite.style.display = 'none';

  container.innerHTML = '';
  currentWeeklyNews.articles.forEach((art, index) => {
    const item = document.createElement('div');
    item.className = "bg-surface-container border border-outline-variant/50 rounded-2xl p-4 flex flex-col gap-3 shadow-sm hover:border-primary/40 transition-all";
    item.innerHTML = `
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div class="flex items-center gap-2">
          <span class="text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${art.tag_color}">${escapeHtml(art.category)}</span>
          <div class="flex items-center gap-1">
            ${(art.asset_tags || []).map(t => `<span class="bg-surface-container-high text-on-surface px-1.5 py-0.5 rounded text-[10px] font-mono font-medium">${t}</span>`).join('')}
          </div>
        </div>
        <div class="flex items-center gap-3 text-xs font-mono">
          <span class="text-on-surface-variant">${art.date || ''} • ${art.read_time || '3 min'}</span>
          <span class="font-semibold ${art.impact_color}">${escapeHtml(art.impact)}</span>
        </div>
      </div>

      <div>
        <h4 class="text-sm font-bold text-on-surface mb-1.5">${escapeHtml(art.title)}</h4>
        <p class="text-xs text-on-surface-variant leading-relaxed mb-3">${escapeHtml(art.summary)}</p>
        
        <div class="p-3 rounded-xl bg-surface-container-lowest/50 border border-outline-variant/40 flex flex-col gap-1.5">
          <div class="flex items-center gap-1.5 text-primary text-[11px] font-bold uppercase tracking-wider font-mono">
            <span class="material-symbols-outlined text-[15px]">psychology</span>
            <span>Dictamen Estratégico Aura Finance</span>
          </div>
          <p class="text-xs text-on-surface leading-relaxed">${escapeHtml(art.analysis)}</p>
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/30">
        ${art.url ? `
          <button type="button" onclick="window.open('${art.url}', '_blank')" class="px-3 py-1.5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface hover:text-primary transition-all text-xs font-medium flex items-center gap-1.5 cursor-pointer">
            <span class="material-symbols-outlined text-[15px]">open_in_new</span>
            <span>Abrir en Navegador</span>
          </button>
        ` : ''}
        <button type="button" onclick="closeFullWeeklyNewsModal(); analyzeNewsInChat('${art.id}');" class="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary hover:bg-primary/90 font-medium text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm">
          <span class="material-symbols-outlined text-[15px]">chat</span>
          <span>Analizar en Chat IA</span>
        </button>
      </div>
    `;
    container.appendChild(item);
  });

  modal.classList.remove('hidden');
};

window.closeFullWeeklyNewsModal = function() {
  const modal = document.getElementById('modal-weekly-news-full');
  if (modal) modal.classList.add('hidden');

  // Restaurar el grid de TradingView
  const suite = document.getElementById('tradingview-suite-grid');
  if (suite) suite.style.display = '';
};

window.analyzeNewsInChat = function(newsId) {
  if (!currentWeeklyNews || !currentWeeklyNews.articles) return;
  const art = currentWeeklyNews.articles.find(a => a.id === newsId);
  if (!art) return;

  const prompt = `Analiza el impacto de la siguiente noticia financiera en mi cartera de activos (VWCE, SMH, EUV, DRAM, BTC, AGGH) y en mi liquidez:
**Noticia:** ${art.title}
**Resumen:** ${art.summary}
**Enfoque:** ${art.analysis}
¿Qué medidas tácticas me recomiendas adoptar y qué riesgos debo vigilar?`;

  getOrCreateNewsChatSession(art.title).then(() => {
    insertPrompt(prompt);
  });
};

window.synthesizeWeeklyNewsImpactWithAI = function() {
  const prompt = "Sintetiza el impacto del pulso macroeconómico de esta semana (política del BCE/Fed, ciclo de litografía y memoria para SMH/EUV/DRAM, máximos en VWCE y marco MiCA de Bitcoin) directamente sobre mi patrimonio consolidado y liquidez en España.";
  getOrCreateNewsChatSession("Síntesis Semanal Macro").then(() => {
    insertPrompt(prompt);
  });
};

async function getOrCreateNewsChatSession(title) {
  window.switchTab('chat');
  try {
    const res = await fetch('/api/chat/sessions');
    const sessions = await res.json();
    const existing = sessions.find(s => s.project === 'Noticias & Macro' || s.title.includes('Noticias') || s.title.includes('Macro'));
    if (existing) {
      await switchChatSession(existing.id);
    } else {
      const createRes = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Macro • ${title.slice(0, 24)}...`,
          persona: 'inversiones',
          icon: 'newspaper',
          project: 'Noticias & Macro'
        })
      });
      const newSess = await createRes.json();
      await window.loadChatSessions();
      await switchChatSession(newSess.id);
    }
  } catch (e) {
    console.warn("Error abriendo sesión de noticias:", e);
  }
}

function renderTradingViewTimeline(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container w-full h-full';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  widget.style.width = '100%';
  widget.style.height = '100%';
  wrapper.appendChild(widget);

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-timeline.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "feedMode": "all_symbols",
    "isTransparent": true,
    "displayMode": "regular",
    "width": "100%",
    "height": "100%",
    "colorTheme": "dark",
    "locale": "es"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

function renderTradingViewEventsCalendar(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'tradingview-widget-container w-full h-full';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  widget.style.width = '100%';
  widget.style.height = '100%';
  wrapper.appendChild(widget);

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "colorTheme": "dark",
    "isTransparent": true,
    "width": "100%",
    "height": "100%",
    "locale": "es",
    "importanceFilter": "-1,0,1"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}


window.loadWeeklyNews = loadWeeklyNews;
window.renderTradingViewTimeline = renderTradingViewTimeline;
window.renderTradingViewEventsCalendar = renderTradingViewEventsCalendar;
export { loadWeeklyNews, renderTradingViewTimeline, renderTradingViewEventsCalendar };
