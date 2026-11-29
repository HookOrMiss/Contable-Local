// =========================================================================
// MÓDULO EXTRAÍDO DE app.js (ES Module)
// =========================================================================
import { fmt, escapeHtml, formatCompactDate, renderEnhancedMarkdown, showToast } from './utils.js';

// --- 5. Inversiones (Nivel 1: Lista Compacta + Explorador Dinámico; Nivel 2: Ficha con IA Local) ---
let currentDetailAsset = null;
let currentDcaAsset = null;

async function loadPortfolioAnalytics() {
  try {
    const res = await fetch('/api/investments/analytics');
    const data = await res.json();
    if (!data.success) return;

    const sharpeEl = document.getElementById('inv-sharpe-value');
    const sharpeSub = document.getElementById('inv-sharpe-sub');
    const volEl = document.getElementById('inv-quant-vol');
    const twrEl = document.getElementById('inv-quant-twr');
    const xirrEl = document.getElementById('inv-quant-xirr');
    const divEl = document.getElementById('inv-quant-dividend');
    const yieldEl = document.getElementById('inv-quant-yield');
    const hhiEl = document.getElementById('inv-quant-hhi');
    const topEl = document.getElementById('inv-quant-top');
    const allocEl = document.getElementById('inv-quant-allocation');

    if (!data.has_positions) {
      if (sharpeEl) sharpeEl.innerText = '--';
      if (sharpeSub) sharpeSub.innerText = 'Sin posiciones activas';
      if (volEl) volEl.innerText = 'Volatilidad est.: --';
      if (twrEl) twrEl.innerText = '0.0%';
      if (xirrEl) xirrEl.innerText = 'XIRR: --';
      if (divEl) divEl.innerText = '€0,00';
      if (yieldEl) yieldEl.innerText = 'Yield: 0.0% · YoC: 0.0%';
      if (hhiEl) hhiEl.innerText = '0';
      if (topEl) topEl.innerText = 'Sin posiciones';
      if (allocEl) allocEl.innerHTML = '<span class="text-on-surface-variant">--</span>';
      return;
    }

    if (sharpeEl) sharpeEl.innerText = data.estimated_sharpe !== null ? data.estimated_sharpe.toFixed(2) : '--';
    if (sharpeSub) {
      const s = data.estimated_sharpe ?? 0;
      sharpeSub.innerText = s >= 1.0 ? 'Óptimo riesgo/retorno' : (s >= 0.3 ? 'Moderado riesgo/retorno' : 'Retorno bajo vs riesgo');
    }
    if (volEl) volEl.innerText = `Volatilidad est.: ${data.estimated_volatility_pct}%`;

    const twrSign = data.twr_pct >= 0 ? '+' : '';
    if (twrEl) {
      twrEl.innerText = `${twrSign}${data.twr_pct.toFixed(2)}%`;
      twrEl.className = `text-sm font-bold font-mono mt-0.5 ${data.twr_pct >= 0 ? 'text-primary' : 'text-error'}`;
    }
    if (xirrEl) {
      xirrEl.innerText = data.xirr_pct !== null
        ? `XIRR: ${data.xirr_pct >= 0 ? '+' : ''}${data.xirr_pct.toFixed(2)}%`
        : 'XIRR: sin flujos fechados';
    }

    if (divEl) divEl.innerText = `€${fmt(data.annual_dividend_eur)}/año`;
    if (yieldEl) yieldEl.innerText = `Yield: ${data.portfolio_yield_pct}% · YoC: ${data.yield_on_cost_pct}%`;

    if (hhiEl) hhiEl.innerText = `${Math.round(data.hhi_index)} (${data.diversification_label})`;
    if (topEl) {
      topEl.innerText = data.top_holding
        ? `Top: ${data.top_holding.symbol} (${data.top_holding.weight_pct}%)`
        : 'Sin posiciones';
    }

    if (allocEl && Array.isArray(data.by_asset_type)) {
      allocEl.innerHTML = data.by_asset_type.map(item => `
        <span class="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant/40 text-on-surface">
          ${escapeHtml(item.asset_type.toUpperCase())} ${item.weight_pct}%
        </span>
      `).join('');
    }
  } catch (e) {
    console.warn('Error cargando analítica cuantitativa de cartera:', e);
  }
}

function renderInvestments(summary, investments) {
  document.getElementById('inv-total-value').innerText = `€${fmt(summary.invested_value)}`;
  document.getElementById('inv-total-cost').innerText = `Coste: €${fmt(summary.invested_cost)}`;
  document.getElementById('inv-total-profit').innerText = `+€${fmt(summary.unrealized_profit)}`;
  document.getElementById('inv-total-return').innerText = `+${summary.profit_pct}% retorno`;
  document.getElementById('inv-assets-count').innerText = `${investments.length}`;

  loadPortfolioAnalytics();

  const badgeCount = document.getElementById('inv-badge-count');
  if (badgeCount) badgeCount.innerText = `${investments.length} posiciones`;

  const tbody = document.getElementById('inv-table-body');
  if (tbody) {
    tbody.innerHTML = '';
    if (investments.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-6 text-xs text-on-surface-variant">No hay activos registrados en tu cartera. Pulsa "Añadir Activo" para empezar.</td></tr>`;
    } else {
      investments.forEach(inv => {
        const isProfitable = inv.profit >= 0;
        const pnlColor = isProfitable ? 'text-primary' : 'text-error';
        const sign = isProfitable ? '+' : '';

        const tr = document.createElement('tr');
        tr.className = "hover:bg-surface-container-high/40 transition-colors cursor-pointer group";
        tr.onclick = (e) => {
          if (!e.target.closest('button')) {
            openInvestmentDetail(inv.symbol);
          }
        };
        tr.innerHTML = `
          <td class="py-2 px-3">
            <div class="flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full ${isProfitable ? 'bg-primary' : 'bg-error'}"></span>
              <div class="flex flex-col min-w-0">
                <span class="font-mono font-bold text-xs text-on-surface group-hover:text-primary transition-colors">${escapeHtml(inv.symbol)}</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[160px]">${escapeHtml(inv.name)}</span>
              </div>
            </div>
          </td>
          <td class="py-2 px-3">
            <span class="text-[9px] font-mono px-2 py-0.5 rounded-md border uppercase bg-surface-container border-outline-variant/50 text-on-surface-variant">${inv.asset_type}</span>
          </td>
          <td class="py-2 px-3 text-right font-mono text-xs text-on-surface">${inv.quantity}</td>
          <td class="py-2 px-3 text-right font-mono text-xs text-on-surface-variant">€${fmt(inv.avg_buy_price)}</td>
          <td class="py-2 px-3 text-right font-mono text-xs font-semibold text-on-surface">€${fmt(inv.current_price)}</td>
          <td class="py-2 px-3 text-right font-mono text-xs font-bold text-primary">€${fmt(inv.current_val)}</td>
          <td class="py-2 px-3 text-right font-mono text-xs font-bold ${pnlColor}">
            ${sign}${inv.return_pct.toFixed(1)}%
          </td>
          <td class="py-2 px-3 text-center">
            <div class="flex items-center justify-center gap-1.5">
              <button onclick="event.stopPropagation(); switchMarketExplorerSymbol('${inv.symbol}')" class="px-2 py-0.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors text-[10px] font-mono flex items-center gap-1 cursor-pointer" title="Ver en gráfico interactivo inferior">
                <span class="material-symbols-outlined text-[13px]">show_chart</span>
                <span>Gráfico</span>
              </button>
              <button onclick="openInvestmentDetail('${inv.symbol}')" class="px-2 py-0.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary transition-colors text-[10px] font-mono flex items-center gap-1 cursor-pointer font-semibold" title="Abrir análisis y recomendaciones IA">
                <span class="material-symbols-outlined text-[13px]">psychology</span>
                <span>IA & Detalle</span>
              </button>
              <button onclick="event.stopPropagation(); deleteInvestment(${inv.id})" class="p-1 text-on-surface-variant hover:text-error transition-colors rounded cursor-pointer" title="Eliminar posición">
                <span class="material-symbols-outlined text-[14px]">delete</span>
              </button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  }

  // Actualizar píldoras interactivas de TradingView dinámicamente
  const pillsContainer = document.getElementById('tv-market-pills');
  if (pillsContainer) {
    pillsContainer.innerHTML = '';
    // Benchmarks globales y ETFs líderes con símbolos 100% compatibles con widgets
    const benchmarks = [
      { sym: 'AMEX:SPY', label: 'S&P 500' },
      { sym: 'NASDAQ:QQQ', label: 'NASDAQ' },
      { sym: 'TVC:IBEX35', label: 'IBEX 35' },
      { sym: 'XETR:VWCE', label: 'VWCE' },
      { sym: 'NASDAQ:SMH', label: 'SMH (Semis)' },
      { sym: 'CBOE:EUV', label: 'EUV (Litografía)' },
      { sym: 'CBOE:DRAM', label: 'DRAM (Memoria)' }
    ];

    benchmarks.forEach(bm => {
      const btn = document.createElement('button');
      const isActive = window.currentMarketSymbol === bm.sym || resolveTradingViewSymbol(window.currentMarketSymbol) === resolveTradingViewSymbol(bm.sym);
      btn.setAttribute('data-symbol', bm.sym);
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${isActive ? 'bg-primary/20 text-primary border border-primary/30 font-bold' : 'bg-surface-container/60 text-on-surface-variant hover:text-on-surface'}`;
      btn.innerText = bm.label;
      btn.onclick = () => switchMarketExplorerSymbol(bm.sym);
      pillsContainer.appendChild(btn);
    });

    // Activos de la cartera del usuario (evitando duplicar los que ya están en benchmarks)
    const benchmarkSymbols = new Set(benchmarks.map(b => resolveTradingViewSymbol(b.sym).toUpperCase()));
    investments.forEach(inv => {
      const resolved = resolveTradingViewSymbol(inv.symbol).toUpperCase();
      if (benchmarkSymbols.has(resolved) || benchmarkSymbols.has(inv.symbol.toUpperCase())) {
        return; // Ya está disponible en la barra de exploración
      }
      const btn = document.createElement('button');
      const isActive = window.currentMarketSymbol === inv.symbol || window.currentMarketSymbol === resolved;
      btn.setAttribute('data-symbol', inv.symbol);
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer flex items-center gap-1 ${isActive ? 'bg-secondary/20 text-secondary border border-secondary/40 font-bold' : 'bg-surface-container/60 text-on-surface-variant hover:text-on-surface'}`;
      btn.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full ${inv.profit >= 0 ? 'bg-primary' : 'bg-error'}"></span>
        <span>${escapeHtml(inv.symbol)}</span>
      `;
      btn.onclick = () => switchMarketExplorerSymbol(inv.symbol);
      pillsContainer.appendChild(btn);
    });
  }

  // Iniciar explorador de mercado si estamos en la pestaña inversiones y no en detalle
  const invTab = document.getElementById('tab-inversiones');
  const invDetail = document.getElementById('inv-level-detail');
  if (invTab && !invTab.classList.contains('hidden') && (!invDetail || invDetail.classList.contains('hidden'))) {
    initTradingViewWidget(window.currentMarketSymbol, 'tradingview_market_container');
  }
}

// Mapeo exhaustivo de símbolos para TradingView (evita errores de símbolos restringidos o no encontrados)
function resolveTradingViewSymbol(rawSymbol) {
  if (!rawSymbol) return 'AMEX:SPY';
  const clean = rawSymbol.trim().toUpperCase();

  const symbolMap = {
    // Benchmarks mundiales e índices
    'SP:SPX': 'AMEX:SPY',
    'SPX': 'AMEX:SPY',
    'S&P 500': 'AMEX:SPY',
    'S&P500': 'AMEX:SPY',
    'SP500': 'AMEX:SPY',
    'SPY': 'AMEX:SPY',
    'AMEX:SPY': 'AMEX:SPY',
    'FOREXCOM:SPXUSD': 'FOREXCOM:SPXUSD',
    'NASDAQ:NDX': 'NASDAQ:QQQ',
    'NDX': 'NASDAQ:QQQ',
    'NASDAQ': 'NASDAQ:QQQ',
    'NASDAQ 100': 'NASDAQ:QQQ',
    'NASDAQ100': 'NASDAQ:QQQ',
    'QQQ': 'NASDAQ:QQQ',
    'NASDAQ:QQQ': 'NASDAQ:QQQ',
    'BME:IBEX': 'TVC:IBEX35',
    'IBEX': 'TVC:IBEX35',
    'IBEX 35': 'TVC:IBEX35',
    'IBEX35': 'TVC:IBEX35',
    'BME:IBC': 'TVC:IBEX35',
    'IBC': 'TVC:IBEX35',
    'TVC:IBEX35': 'TVC:IBEX35',
    // ETFs y fondos habituales
    'VWCE': 'XETR:VWCE',
    'VWCE (GLOBAL)': 'XETR:VWCE',
    'VWCE(GLOBAL)': 'XETR:VWCE',
    'XETR:VWCE': 'XETR:VWCE',
    'IWDA': 'XETR:IWDA',
    'CSPX': 'LSE:CSPX',
    'SXR8': 'XETR:SXR8',
    'AGGH': 'XETR:AGGH',
    'XETR:AGGH': 'XETR:AGGH',
    'EUNL': 'XETR:EUNL',
    'VUAA': 'XETR:VUAA',
    'SMH': 'NASDAQ:SMH',
    'NASDAQ:SMH': 'NASDAQ:SMH',
    'EUV': 'CBOE:EUV',
    'CBOE:EUV': 'CBOE:EUV',
    'DRAM': 'CBOE:DRAM',
    'CBOE:DRAM': 'CBOE:DRAM',
    // Criptoactivos
    'BTC': 'BINANCE:BTCEUR',
    'BTC/EUR': 'BINANCE:BTCEUR',
    'BTC / EUR': 'BINANCE:BTCEUR',
    'BTCEUR': 'BINANCE:BTCEUR',
    'BTCUSD': 'BINANCE:BTCUSDT',
    'BTC/USD': 'BINANCE:BTCUSDT',
    'ETH': 'BINANCE:ETHEUR',
    'ETH/EUR': 'BINANCE:ETHEUR',
    'ETHEUR': 'BINANCE:ETHEUR',
    // Acciones principales
    'AAPL': 'NASDAQ:AAPL',
    'MSFT': 'NASDAQ:MSFT',
    'GOOGL': 'NASDAQ:GOOGL',
    'GOOG': 'NASDAQ:GOOG',
    'AMZN': 'NASDAQ:AMZN',
    'NVDA': 'NASDAQ:NVDA',
    'TSLA': 'NASDAQ:TSLA',
    'META': 'NASDAQ:META'
  };

  if (symbolMap[clean]) {
    return symbolMap[clean];
  }

  if (clean.includes(':')) {
    const [exchange, ticker] = clean.split(':');
    if (exchange === 'SP') return 'AMEX:SPY';
    if (exchange === 'BME' && (ticker === 'IBEX' || ticker === 'IBC')) return 'TVC:IBEX35';
    if (exchange === 'NASDAQ' && ticker === 'NDX') return 'NASDAQ:QQQ';
    return clean;
  }

  return `NASDAQ:${clean}`;
}

// Widget Pro: Velocímetro de Análisis Técnico (26 Indicadores de TradingView)
function renderTradingViewTechAnalysis(symbol, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const tvSymbol = resolveTradingViewSymbol(symbol);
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
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "interval": "1D",
    "width": "100%",
    "isTransparent": true,
    "height": "100%",
    "symbol": tvSymbol,
    "showIntervalTabs": true,
    "displayMode": "single",
    "locale": "es",
    "colorTheme": "dark"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

// Widget Pro: Perfil Fundamental & Resumen de Empresa / Fondo
function renderTradingViewSymbolProfile(symbol, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const tvSymbol = resolveTradingViewSymbol(symbol);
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
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js';
  script.async = true;
  script.innerHTML = JSON.stringify({
    "width": "100%",
    "height": "100%",
    "isTransparent": true,
    "colorTheme": "dark",
    "symbol": tvSymbol,
    "locale": "es"
  });

  wrapper.appendChild(script);
  container.appendChild(wrapper);
}

window.switchMarketExplorerSymbol = function(symbol) {
  window.currentMarketSymbol = symbol;
  const targetResolved = resolveTradingViewSymbol(symbol).toUpperCase();
  const pills = document.querySelectorAll('#tv-market-pills button');
  pills.forEach(b => {
    const btnSym = b.getAttribute('data-symbol');
    const btnResolved = btnSym ? resolveTradingViewSymbol(btnSym).toUpperCase() : '';
    const isTarget = (btnSym && (btnSym.toUpperCase() === symbol.toUpperCase() || btnResolved === targetResolved)) ||
                     b.innerText.trim().toUpperCase() === symbol.toUpperCase() ||
                     b.getAttribute('onclick')?.includes(symbol);

    if (isTarget) {
      b.classList.add('bg-primary/20', 'text-primary', 'border', 'border-primary/30', 'font-bold');
      b.classList.remove('bg-surface-container/60', 'text-on-surface-variant');
    } else {
      b.classList.remove('bg-primary/20', 'text-primary', 'border', 'border-primary/30', 'font-bold');
      b.classList.add('bg-surface-container/60', 'text-on-surface-variant');
    }
  });
  initTradingViewWidget(symbol, 'tradingview_market_container');
};

// Navegación Nivel 2: Ficha del Activo con IA Local
window.openInvestmentDetail = function(symbol) {
  window.currentTradingViewSymbol = symbol;
  const asset = window.allInvestments.find(i => i.symbol.toUpperCase() === symbol.toUpperCase()) || {
    symbol: symbol,
    name: symbol,
    current_price: 150.0,
    current_val: 0,
    return_pct: 0,
    avg_buy_price: 150.0,
    quantity: 0
  };
  currentDetailAsset = asset;

  const hub = document.getElementById('inv-level-hub');
  const detail = document.getElementById('inv-level-detail');
  if (hub && detail) {
    hub.classList.add('hidden');
    detail.classList.remove('hidden');
  }

  document.getElementById('inv-detail-ticker').innerText = asset.symbol;
  document.getElementById('inv-detail-name').innerText = asset.name;
  document.getElementById('inv-detail-position-value').innerText = `Valor en cartera: €${fmt(asset.current_val)}`;

  const isProf = (asset.return_pct || 0) >= 0;
  const elRet = document.getElementById('inv-detail-return');
  if (elRet) {
    elRet.className = `text-xs font-mono px-2.5 py-1 rounded-full font-semibold ${isProf ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-error/10 text-error border border-error/20'}`;
    elRet.innerText = `${isProf ? '+' : ''}${(asset.return_pct || 0).toFixed(1)}%`;
  }

  // Métricas Técnicas y Rangos Estimados
  const cur = asset.current_price || 100;
  const highEst = (cur * 1.12).toFixed(2);
  const lowEst = (cur * 0.88).toFixed(2);
  const distHigh = (((cur - highEst) / highEst) * 100).toFixed(1);
  const distLow = (((cur - lowEst) / lowEst) * 100).toFixed(1);

  document.getElementById('inv-detail-high').innerText = `€${fmt(highEst)}`;
  document.getElementById('inv-detail-high-dist').innerText = `A ${distHigh}% de techos anuales`;
  document.getElementById('inv-detail-low').innerText = `€${fmt(lowEst)}`;
  document.getElementById('inv-detail-low-dist').innerText = `+${distLow}% sobre suelo técnico`;

  const trendEl = document.getElementById('inv-detail-trend');
  const signalEl = document.getElementById('inv-detail-signal');
  if (trendEl) trendEl.innerText = isProf ? "Alcista (Momentum Positivo)" : "Consolidación / Soporte";
  if (signalEl) signalEl.innerText = isProf ? "Mantener / Vigilar Peso" : "Zona Aportación DCA";

  const badgeEl = document.getElementById('inv-chat-folder-badge');
  if (badgeEl) badgeEl.innerText = "Estrategia Inversión";

  // Cargar suite Pro TradingView del activo (Gráfico interactivo + Termómetro técnico + Perfil fundamental)
  setTimeout(() => {
    initTradingViewWidget(symbol, 'tradingview_detail_container');
    renderTradingViewTechAnalysis(symbol, 'tradingview_detail_gauge');
    renderTradingViewSymbolProfile(symbol, 'tradingview_detail_profile');
  }, 80);

  // Historial de compras de este activo
  const txTable = document.getElementById('inv-asset-tx-table');
  if (txTable) {
    txTable.innerHTML = '';
    const buys = window.allTransactions.filter(t => t.description && t.description.toLowerCase().includes(asset.symbol.toLowerCase()));
    if (buys.length === 0) {
      txTable.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-xs text-on-surface-variant">Posición consolidada inicial (${asset.quantity} uds registradas a precio medio de €${fmt(asset.avg_buy_price)}).</td></tr>`;
    } else {
      buys.forEach(b => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-surface-container-high/40 transition-colors";
        tr.innerHTML = `
          <td class="py-2.5 px-3 font-mono text-xs text-on-surface-variant">${b.date}</td>
          <td class="py-2.5 px-3 text-xs text-primary font-medium">Compra de Títulos</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs">${asset.quantity}</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs">€${fmt(asset.avg_buy_price)}</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs font-semibold text-on-surface">€${fmt(b.amount)}</td>
        `;
        txTable.appendChild(tr);
      });
    }
  }
};

// Obtener o crear una sesión de chat dedicada para el activo en la carpeta "Estrategia Inversión"
async function getOrCreateInvestmentChatSession(symbol, name) {
  const symUpper = (symbol || '').toUpperCase().trim();
  const cleanName = name || symUpper;
  const targetId = `inv_chat_${symUpper.toLowerCase()}`;

  // 1. Buscar si ya existe la sesión en la lista actual
  let session = window.allSessions.find(s => s.id === targetId || (s.title && s.title.includes(`Inversión: ${symUpper}`)));

  if (!session) {
    // 2. Crear sesión en el backend vinculada a 'Estrategia Inversión'
    try {
      const resp = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: targetId,
          title: `Inversión: ${symUpper} (${cleanName})`,
          persona: 'inversiones',
          icon: 'monitoring',
          project: 'Estrategia Inversión'
        })
      });
      const res = await resp.json();
      if (res.success) {
        await window.loadChatSessions();
        session = window.allSessions.find(s => s.id === targetId) || { id: targetId, title: `Inversión: ${symUpper}` };
      }
    } catch (e) {
      console.error("Error creando sesión dedicada de inversión:", e);
    }
  }

  return session || { id: targetId };
}

// Disparar auditoría de la IA mandándola directamente al Chat del activo
window.runInvestmentAiAnalysis = async function() {
  if (!currentDetailAsset) return;
  const asset = currentDetailAsset;
  const isProf = (asset.return_pct || 0) >= 0;

  // 1. Obtener o crear sesión dedicada de la inversión
  const session = await getOrCreateInvestmentChatSession(asset.symbol, asset.name);
  window.activeSessionId = session.id;

  // 2. Navegar directamente a la pestaña de Chat y cargar la sesión
  window.switchTab('chat');
  await window.loadChatSessions();
  await window.loadChatHistory();

  // 3. Fijar el especialista en Inversiones
  const roleDropdown = document.getElementById('chat-persona-dropdown');
  if (roleDropdown) roleDropdown.value = 'inversiones';
  selectRole('inversiones');

  // 4. Preparar el prompt forense institucional completo y enviarlo inmediatamente
  const auditPrompt = `Realiza un informe forense y estratégico institucional completo para mi posición en ${asset.symbol} (${asset.name}). Tengo ${asset.quantity} títulos comprados a un precio medio de €${fmt(asset.avg_buy_price)} (cotización actual €${fmt(asset.current_price)}, rentabilidad acumulada ${isProf ? '+' : ''}${(asset.return_pct || 0).toFixed(1)}%).

CRITERIOS OBLIGATORIOS PARA TU ANÁLISIS:
1. Recuerda que en España los ETFs NO son traspasables (tributan al 19%-28% en el IRPF por cualquier venta). Evalúa si compensa vender o si el rebalanceo debe hacerse mediante aportaciones de ahorro nuevo (DCA).
2. Analiza el riesgo divisa real (las empresas subyacentes cotizan en USD y otras divisas, aunque el ETF cotice en EUR).
3. No confundas mi precio medio personal de compra con una sobrevaloración del mercado global.
4. Diferencia estrictamente entre activos seguros/defensivos (renta fija de calidad, fondos monetarios) y activos especulativos de alta volatilidad (criptomonedas).
5. Ten en cuenta la liquidez disponible real en mis cuentas antes de sugerir aportaciones.`;

  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.value = auditPrompt;
    window.sendMessage();
  }
};

// Abrir la conversación dedicada del activo para hacer consultas libres
window.askChatAboutCurrentInvestment = async function() {
  if (!currentDetailAsset) return;
  const asset = currentDetailAsset;

  // 1. Obtener o crear la misma sesión dedicada de esta inversión
  const session = await getOrCreateInvestmentChatSession(asset.symbol, asset.name);
  window.activeSessionId = session.id;

  // 2. Navegar directamente al Chat
  window.switchTab('chat');
  await window.loadChatSessions();
  await window.loadChatHistory();

  // 3. Fijar especialista inversiones
  const roleDropdown = document.getElementById('chat-persona-dropdown');
  if (roleDropdown) roleDropdown.value = 'inversiones';
  selectRole('inversiones');

  // 4. Dejar el input listo y enfocado para el usuario
  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.value = `¿Cuál es la estrategia óptima para ampliar o rebalancear mi posición en ${asset.symbol} (${asset.name}) según el ciclo actual?`;
    chatInput.focus();
  }
};

// Modal de Aportación Rápida DCA
window.openDcaModal = function(symbol) {
  const asset = window.allInvestments.find(i => i.symbol.toUpperCase() === (symbol || '').toUpperCase()) || currentDetailAsset;
  if (!asset) return;
  currentDcaAsset = asset;

  document.getElementById('dca-modal-ticker').innerText = asset.symbol;
  document.getElementById('dca-modal-name').innerText = asset.name;
  document.getElementById('dca-buy-price').value = asset.current_price || 0;
  document.getElementById('dca-buy-qty').value = '';

  // Cargar cuentas bancarias disponibles
  const accSelect = document.getElementById('dca-buy-account');
  if (accSelect) {
    accSelect.innerHTML = `<option value="">Sin cargo en cuenta (solo registrar compra)</option>`;
    window.allAccounts.forEach(a => {
      accSelect.innerHTML += `<option value="${a.id}">${escapeHtml(a.name)} (Saldo: €${fmt(a.balance)})</option>`;
    });
  }

  updateDcaSimulation();
  const modal = document.getElementById('modal-add-dca');
  if (modal) modal.classList.remove('hidden');
};

window.openDcaModalCurrent = function() {
  if (currentDetailAsset) {
    openDcaModal(currentDetailAsset.symbol);
  }
};

window.closeDcaModal = function() {
  const modal = document.getElementById('modal-add-dca');
  if (modal) modal.classList.add('hidden');
};

window.updateDcaSimulation = function() {
  if (!currentDcaAsset) return;
  const addQty = parseFloat(document.getElementById('dca-buy-qty').value) || 0;
  const buyPrice = parseFloat(document.getElementById('dca-buy-price').value) || 0;

  const oldQty = parseFloat(currentDcaAsset.quantity) || 0;
  const oldAvg = parseFloat(currentDcaAsset.avg_buy_price) || 0;

  const newQty = oldQty + addQty;
  const newAvg = newQty > 0 ? ((oldQty * oldAvg) + (addQty * buyPrice)) / newQty : oldAvg;
  const totalCost = addQty * buyPrice;

  document.getElementById('dca-sim-cost').innerText = `€${fmt(totalCost)}`;
  document.getElementById('dca-sim-new-qty').innerText = `${oldQty} ➔ ${newQty.toFixed(4)} títulos`;
  
  const avgDiff = newAvg - oldAvg;
  const avgDiffStr = avgDiff <= 0 ? `(${fmt(avgDiff)} €)` : `(+${fmt(avgDiff)} €)`;
  document.getElementById('dca-sim-new-avg').innerText = `€${fmt(newAvg)} ${avgDiffStr}`;
};

// Formulario de confirmación DCA
function initDcaForm() {
  const form = document.getElementById('form-dca-buy');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentDcaAsset) return;

    const qty = parseFloat(document.getElementById('dca-buy-qty').value);
    const price = parseFloat(document.getElementById('dca-buy-price').value);
    const accountId = document.getElementById('dca-buy-account').value || null;

    if (!qty || qty <= 0 || !price || price <= 0) {
      alert("Por favor introduce una cantidad y precio válidos.");
      return;
    }

    const btn = document.getElementById('btn-submit-dca');
    if (btn) btn.disabled = true;

    try {
      const resp = await fetch(`/api/investments/${encodeURIComponent(currentDcaAsset.symbol)}/dca-buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quantity: qty,
          buy_price: price,
          account_id: accountId
        })
      });
      const res = await resp.json();

      if (res.success) {
        closeDcaModal();
        await window.loadAllData();
        if (currentDetailAsset && currentDetailAsset.symbol === currentDcaAsset.symbol) {
          openInvestmentDetail(currentDcaAsset.symbol);
        }
        alert(`¡Aportación registrada! Nueva posición: ${res.new_quantity} títulos a un precio medio ponderado de €${fmt(res.new_avg_price)}.`);
      } else {
        alert("Error al registrar aportación: " + (res.error || "Error desconocido"));
      }
    } catch (err) {
      alert("Error de conexión: " + err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ============================================================================
// ALTA INTELIGENTE Y AUTOMATIZADA DE INVERSIONES
// ============================================================================

const ASSETS_LOCAL_CATALOG = {
  'VWCE': { name: 'Vanguard FTSE All-World UCITS ETF (Acc)', asset_type: 'etf', price: 132.50 },
  'SMH': { name: 'VanEck Semiconductor ETF', asset_type: 'etf', price: 248.80 },
  'DRAM': { name: 'Defiance Memory & Storage ETF', asset_type: 'etf', price: 29.40 },
  'EUV': { name: 'Defiance Lithography & Semi Equip ETF', asset_type: 'etf', price: 34.20 },
  'SPY': { name: 'SPDR S&P 500 ETF Trust', asset_type: 'etf', price: 585.10 },
  'QQQ': { name: 'Invesco QQQ Trust (Nasdaq 100)', asset_type: 'etf', price: 508.30 },
  'VUAA': { name: 'Vanguard S&P 500 UCITS ETF (Acc)', asset_type: 'etf', price: 104.20 },
  'EQAC': { name: 'Amundi Nasdaq 100 UCITS ETF', asset_type: 'etf', price: 45.60 },
  'AGGH': { name: 'iShares Global Aggregate Bond (EUR Hedged)', asset_type: 'bond', price: 4.85 },
  'IWDA': { name: 'iShares Core MSCI World UCITS ETF', asset_type: 'etf', price: 98.40 },
  'EMIM': { name: 'iShares Core MSCI Emerging Markets IMI', asset_type: 'etf', price: 34.10 },
  'QDVE': { name: 'iShares S&P 500 Information Technology Sector', asset_type: 'etf', price: 28.50 },
  'VVSM': { name: 'VanEck Semiconductor UCITS ETF EUR', asset_type: 'etf', price: 44.20 },
  'IBEX': { name: 'IBEX 35 TR ETF', asset_type: 'etf', price: 11600.00 },
  'BTC': { name: 'Bitcoin (Spot / MiCA)', asset_type: 'crypto', price: 89500.00 },
  'ETH': { name: 'Ethereum (Spot / MiCA)', asset_type: 'crypto', price: 3150.00 },
  'SOL': { name: 'Solana (Spot / MiCA)', asset_type: 'crypto', price: 215.00 },
  'NVDA': { name: 'NVIDIA Corporation', asset_type: 'stock', price: 138.25 },
  'AAPL': { name: 'Apple Inc.', asset_type: 'stock', price: 210.50 },
  'MSFT': { name: 'Microsoft Corporation', asset_type: 'stock', price: 395.00 },
  'GOOGL': { name: 'Alphabet Inc. (Google)', asset_type: 'stock', price: 165.40 },
  'AMZN': { name: 'Amazon.com Inc.', asset_type: 'stock', price: 192.10 },
  'META': { name: 'Meta Platforms Inc.', asset_type: 'stock', price: 545.00 },
  'TSLA': { name: 'Tesla Inc.', asset_type: 'stock', price: 295.00 },
  'ASML': { name: 'ASML Holding N.V.', asset_type: 'stock', price: 680.00 },
  'TSM': { name: 'Taiwan Semiconductor Manufacturing Co.', asset_type: 'stock', price: 175.00 },
  'SAN': { name: 'Banco Santander S.A.', asset_type: 'stock', price: 4.45 },
  'BBVA': { name: 'Banco Bilbao Vizcaya Argentaria S.A.', asset_type: 'stock', price: 9.20 },
  'ITX': { name: 'Inditex S.A. (Zara)', asset_type: 'stock', price: 51.50 },
  'IBE': { name: 'Iberdrola S.A.', asset_type: 'stock', price: 13.80 }
};

let invCurrentCalcMode = 'amount'; // 'amount' | 'qty'

window.openInvestmentModal = function(preselectedSymbol = null) {
  const modalInv = document.getElementById('modal-investment');
  if (!modalInv) return;

  // 1. Resetear fecha a hoy por defecto
  const today = new Date().toISOString().split('T')[0];
  const dateInput = document.getElementById('inv-purchase-date');
  if (dateInput) {
    dateInput.value = today;
    handleInvDateChange(today);
  }

  // 2. Poblar opciones de datalist de catálogo
  const datalist = document.getElementById('inv-catalog-list');
  if (datalist) {
    let optionsHtml = '';
    Object.entries(ASSETS_LOCAL_CATALOG).forEach(([sym, info]) => {
      optionsHtml += `<option value="${sym}">${sym} - ${info.name}</option>`;
    });
    datalist.innerHTML = optionsHtml;
  }

  // 3. Poblar cuentas de cargo disponibles
  const accountSelect = document.getElementById('inv-charge-account');
  if (accountSelect) {
    let accHtml = '<option value="">No descontar (solo registrar activo en cartera)</option>';
    if (window.allAccounts && window.allAccounts.length > 0) {
      window.allAccounts.forEach(acc => {
        accHtml += `<option value="${acc.id}">Descontar de ${escapeHtml(acc.name)} (${formatCurrency(acc.balance)})</option>`;
      });
    }
    accountSelect.innerHTML = accHtml;
  }

  // 4. Modo por defecto: Por Importe
  setInvCalcMode('amount');

  // 5. Preseleccionar símbolo si se indicó, o por defecto VWCE
  if (preselectedSymbol) {
    selectAssetPreset(preselectedSymbol);
  } else {
    const symInput = document.getElementById('inv-symbol');
    if (!symInput || !symInput.value) {
      selectAssetPreset('VWCE');
    } else {
      updateInvCalculations();
    }
  }

  modalInv.classList.remove('hidden');
};

window.closeInvestmentModal = function() {
  const modalInv = document.getElementById('modal-investment');
  if (modalInv) modalInv.classList.add('hidden');
};

window.setInvCalcMode = function(mode) {
  invCurrentCalcMode = mode;
  const btnAmount = document.getElementById('inv-mode-amount-btn');
  const btnQty = document.getElementById('inv-mode-qty-btn');
  const lblAmount = document.getElementById('lbl-inv-total-amount');
  const lblQty = document.getElementById('lbl-inv-qty');

  if (mode === 'amount') {
    if (btnAmount) btnAmount.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all bg-secondary/15 text-secondary border border-secondary/30";
    if (btnQty) btnQty.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all text-on-surface-variant hover:text-on-surface";
    if (lblAmount) lblAmount.className = "text-[11px] font-mono text-secondary uppercase font-bold";
    if (lblQty) lblQty.className = "text-[11px] font-mono text-on-surface-variant uppercase";
    handleInvTotalAmountInput();
  } else {
    if (btnAmount) btnAmount.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all text-on-surface-variant hover:text-on-surface";
    if (btnQty) btnQty.className = "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all bg-secondary/15 text-secondary border border-secondary/30";
    if (lblAmount) lblAmount.className = "text-[11px] font-mono text-on-surface-variant uppercase";
    if (lblQty) lblQty.className = "text-[11px] font-mono text-secondary uppercase font-bold";
    handleInvQtyInput();
  }
};

window.handleInvDateChange = function(dateStr) {
  const badge = document.getElementById('inv-date-badge');
  const expl = document.getElementById('inv-date-explanation');
  const btnSync = document.getElementById('btn-sync-current-price');
  if (!dateStr) return;

  const today = new Date().toISOString().split('T')[0];
  const isToday = dateStr === today;

  if (isToday) {
    if (badge) {
      badge.innerText = "Hoy (Mercado en vivo)";
      badge.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30 font-medium";
    }
    if (expl) {
      expl.innerText = "Compra en tiempo real: precio de adquisición sincronizado con mercado actual.";
    }
    if (btnSync) btnSync.classList.add('hidden');
    syncCurrentWithBuyPrice();
  } else {
    const dateBuy = new Date(dateStr);
    const dateNow = new Date(today);
    const diffTime = dateNow - dateBuy;
    const diffDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    
    if (badge) {
      badge.innerText = diffDays > 0 ? `Histórica (hace ${diffDays} d)` : "Fecha seleccionada";
      badge.className = "text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 border border-amber-400/30 font-medium";
    }
    if (expl) {
      expl.innerText = diffDays > 0 
        ? `Compra registrada hace ${diffDays} días. Fija tu precio histórico de compra para calcular plusvalía con la cotización actual.`
        : "Fecha seleccionada.";
    }
    if (btnSync) btnSync.classList.remove('hidden');
  }
  updateInvCalculations();
};

window.handleInvTotalAmountInput = function() {
  const totalInput = document.getElementById('inv-total-amount');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const qtyInput = document.getElementById('inv-qty');
  if (!totalInput || !buyPriceInput || !qtyInput) return;

  const total = parseFloat(totalInput.value) || 0;
  const price = parseFloat(buyPriceInput.value) || 1;
  if (price > 0) {
    const qty = total / price;
    qtyInput.value = qty > 0 ? (qty % 1 === 0 ? qty : qty.toFixed(4)) : '0';
  }
  updateInvCalculations();
};

window.handleInvQtyInput = function() {
  const totalInput = document.getElementById('inv-total-amount');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const qtyInput = document.getElementById('inv-qty');
  if (!totalInput || !buyPriceInput || !qtyInput) return;

  const qty = parseFloat(qtyInput.value) || 0;
  const price = parseFloat(buyPriceInput.value) || 0;
  const total = qty * price;
  totalInput.value = total > 0 ? total.toFixed(2) : '';
  updateInvCalculations();
};

window.handleInvBuyPriceInput = function() {
  const dateInput = document.getElementById('inv-purchase-date');
  const today = new Date().toISOString().split('T')[0];
  const isToday = !dateInput || dateInput.value === today;

  if (isToday) {
    const buyPriceInput = document.getElementById('inv-buy-price');
    const currentPriceInput = document.getElementById('inv-current-price');
    if (buyPriceInput && currentPriceInput) {
      currentPriceInput.value = buyPriceInput.value;
    }
  }

  if (invCurrentCalcMode === 'amount') {
    handleInvTotalAmountInput();
  } else {
    handleInvQtyInput();
  }
};

window.handleInvCurrentPriceInput = function() {
  updateInvCalculations();
};

window.syncCurrentWithBuyPrice = function() {
  const buyPriceInput = document.getElementById('inv-buy-price');
  const currentPriceInput = document.getElementById('inv-current-price');
  if (buyPriceInput && currentPriceInput) {
    currentPriceInput.value = buyPriceInput.value;
  }
  updateInvCalculations();
};

window.updateInvCalculations = function() {
  const qtyInput = document.getElementById('inv-qty');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const currentPriceInput = document.getElementById('inv-current-price');
  const valEl = document.getElementById('inv-pos-value');
  const returnEl = document.getElementById('inv-pos-return');

  if (!qtyInput || !buyPriceInput || !currentPriceInput || !valEl || !returnEl) return;

  const qty = parseFloat(qtyInput.value) || 0;
  const buyPrice = parseFloat(buyPriceInput.value) || 0;
  const currentPrice = parseFloat(currentPriceInput.value) || buyPrice;

  const cost = qty * buyPrice;
  const currentVal = qty * currentPrice;
  const profit = currentVal - cost;
  const returnPct = cost > 0 ? ((profit / cost) * 100) : 0;

  valEl.innerText = formatCurrency(currentVal);
  if (profit >= 0) {
    returnEl.className = "text-xs font-bold font-mono text-secondary";
    returnEl.innerText = `+${formatCurrency(profit)} (+${returnPct.toFixed(2)}%)`;
  } else {
    returnEl.className = "text-xs font-bold font-mono text-error";
    returnEl.innerText = `${formatCurrency(profit)} (${returnPct.toFixed(2)}%)`;
  }
};

window.selectAssetPreset = function(symbol) {
  const sym = symbol.toUpperCase().trim();
  const info = ASSETS_LOCAL_CATALOG[sym] || (window.allInvestments ? window.allInvestments.find(i => i.symbol === sym) : null);

  const symInput = document.getElementById('inv-symbol');
  const nameInput = document.getElementById('inv-name');
  const typeSelect = document.getElementById('inv-type');
  const buyPriceInput = document.getElementById('inv-buy-price');
  const currentPriceInput = document.getElementById('inv-current-price');
  const totalInput = document.getElementById('inv-total-amount');

  if (symInput) symInput.value = sym;
  if (info) {
    if (nameInput) nameInput.value = info.name || sym;
    if (typeSelect) typeSelect.value = info.asset_type || 'stock';
    const p = info.price || info.current_price || info.avg_buy_price || 100.0;
    if (buyPriceInput) buyPriceInput.value = p.toFixed(2);
    if (currentPriceInput) currentPriceInput.value = p.toFixed(2);
  }

  if (totalInput && !totalInput.value) {
    totalInput.value = '500.00';
  }

  handleInvTotalAmountInput();
};

window.handleInvSymbolInput = function(rawVal) {
  const sym = rawVal.toUpperCase().trim();
  const info = ASSETS_LOCAL_CATALOG[sym] || (window.allInvestments ? window.allInvestments.find(i => i.symbol === sym) : null);
  if (info) {
    const nameInput = document.getElementById('inv-name');
    const typeSelect = document.getElementById('inv-type');
    const buyPriceInput = document.getElementById('inv-buy-price');
    const currentPriceInput = document.getElementById('inv-current-price');

    if (nameInput) nameInput.value = info.name || sym;
    if (typeSelect) typeSelect.value = info.asset_type || 'stock';
    const p = info.price || info.current_price || info.avg_buy_price;
    if (p) {
      if (buyPriceInput && (!buyPriceInput.value || parseFloat(buyPriceInput.value) === 0)) {
        buyPriceInput.value = p.toFixed(2);
      }
      if (currentPriceInput && (!currentPriceInput.value || parseFloat(currentPriceInput.value) === 0)) {
        currentPriceInput.value = p.toFixed(2);
      }
    }
    handleInvTotalAmountInput();
  }
};

window.closeInvestmentDetail = function() {
  const hub = document.getElementById('inv-level-hub');
  const detail = document.getElementById('inv-level-detail');
  if (hub && detail) {
    detail.classList.add('hidden');
    hub.classList.remove('hidden');
  }
};

function initTradingViewWidget(symbol, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  // Reintento resiliente si la librería externa aún no ha terminado de cargar en el navegador
  if (!window.TradingView) {
    setTimeout(() => initTradingViewWidget(symbol, containerId), 200);
    return;
  }

  container.innerHTML = '';
  const tvSymbol = resolveTradingViewSymbol(symbol);

  new TradingView.widget({
    "autosize": true,
    "symbol": tvSymbol,
    "interval": "D",
    "timezone": "Europe/Madrid",
    "theme": "dark",
    "style": "1",
    "locale": "es",
    "toolbar_bg": "#0f131c",
    "enable_publishing": false,
    "hide_top_toolbar": false,
    "hide_legend": false,
    "save_image": false,
    "container_id": containerId,
    "studies": [
      "STD;SMA",
      "STD;RSI"
    ],
    "withdateranges": true,
    "details": true,
    "allow_symbol_change": true,
    "show_popup_button": true,
    "popup_width": "1000",
    "popup_height": "650"
  });
}


window.renderInvestments = renderInvestments;
window.initDcaForm = initDcaForm;
window.initTradingViewWidget = initTradingViewWidget;
window.renderTradingViewTechAnalysis = renderTradingViewTechAnalysis;
window.renderTradingViewSymbolProfile = renderTradingViewSymbolProfile;
export {
  renderInvestments,
  initDcaForm,
  initTradingViewWidget,
  renderTradingViewTechAnalysis,
  renderTradingViewSymbolProfile
};
