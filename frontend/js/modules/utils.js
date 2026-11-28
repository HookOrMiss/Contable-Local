// =========================================================================
// MÓDULO: Utilidades Generales y Formateo Financiero (ES Module)
// =========================================================================

export const fmt = (num) => new Intl.NumberFormat('es-ES', { 
  minimumFractionDigits: 2, 
  maximumFractionDigits: 2 
}).format(Number(num) || 0);

export function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return (text || '').replace(/[&<>"']/g, m => map[m]);
}

export function formatCompactDate(dateStr) {
  if (!dateStr) return '';
  const m = String(dateStr).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const yr = m[1].slice(-2);
    const mo = m[2].padStart(2, '0');
    const da = m[3].padStart(2, '0');
    return `${da}/${mo}/${yr}`;
  }
  const m2 = String(dateStr).match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m2) {
    const da = m2[1].padStart(2, '0');
    const mo = m2[2].padStart(2, '0');
    const yr = m2[3].slice(-2);
    return `${da}/${mo}/${yr}`;
  }
  return String(dateStr);
}

export function postProcessMarkdownHtml(html) {
  html = html.replace(/<table>/g, '<div class="overflow-x-auto my-3 rounded-xl border border-outline-variant/60 bg-surface-container/60 shadow-sm"><table class="w-full text-left text-xs border-collapse">');
  html = html.replace(/<\/table>/g, '</table></div>');
  html = html.replace(/<thead>/g, '<thead class="bg-surface-container-high/90 text-on-surface-variant font-mono text-[11px] uppercase tracking-wider">');
  html = html.replace(/<th/g, '<th class="py-2.5 px-3 border-b border-outline-variant/40 font-semibold"');
  html = html.replace(/<td/g, '<td class="py-2 px-3 border-b border-outline-variant/30 text-on-surface/90 hover:bg-surface-container-high/30 transition-colors"');

  html = html.replace(/<h1>(.*?)<\/h1>/g, '<h2 class="text-lg font-extrabold text-on-surface mt-4 mb-2.5 tracking-tight">$1</h2>');
  html = html.replace(/<h2>(.*?)<\/h2>/g, '<h3 class="text-base font-bold text-on-surface mt-5 mb-2.5 pb-1.5 border-b border-outline-variant/40 flex items-center gap-2"><span class="w-1.5 h-4 rounded-full bg-primary inline-block shrink-0"></span><span>$1</span></h3>');
  html = html.replace(/<h3>(.*?)<\/h3>/g, '<h4 class="text-sm font-semibold text-primary mt-3.5 mb-1.5 flex items-center gap-1.5"><span class="material-symbols-outlined text-[16px] text-primary">arrow_right</span><span>$1</span></h4>');
  html = html.replace(/<h4>(.*?)<\/h4>/g, '<h5 class="text-xs font-semibold text-secondary mt-2.5 mb-1 uppercase tracking-wide">$1</h5>');

  html = html.replace(/<blockquote>/g, '<blockquote class="border-l-4 border-primary/60 bg-primary/5 px-3.5 py-2.5 rounded-r-xl my-3 text-xs text-on-surface/90">');
  html = html.replace(/<p>/g, '<p class="text-[13px] leading-relaxed text-on-surface/90 mb-2.5">');
  html = html.replace(/<strong>(.*?)<\/strong>/g, '<strong class="font-semibold text-on-surface">$1</strong>');

  html = html.replace(/<ul>/g, '<ul class="space-y-1.5 my-2.5 pl-5 list-disc text-on-surface/90 text-[13px]">');
  html = html.replace(/<ol>/g, '<ol class="space-y-1.5 my-2.5 pl-5 list-decimal text-on-surface/90 text-[13px]">');
  html = html.replace(/<li>/g, '<li class="leading-relaxed">');

  html = html.replace(/<hr\s*\/?>/g, '<hr class="border-t border-outline-variant/40 my-4"/>');

  html = html.replace(/<pre><code>/g, '<pre class="bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/40 font-mono text-xs overflow-x-auto my-2.5 text-on-surface"><code>');
  html = html.replace(/<code>(.*?)<\/code>/g, '<code class="bg-surface-container-high px-1.5 py-0.5 rounded text-secondary font-mono text-[11px]">$1</code>');

  html = html.replace(/(€[\d,.]+\s*\/\s*€[\d,.]+\s*=\s*[\d,.]+%\s*(?:\([^)]+\))?)/g, '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary font-mono text-xs font-bold my-0.5">$1</span>');

  return html;
}

export function formatInline(str) {
  if (!str) return '';
  str = str.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-on-surface">$1</strong>');
  str = str.replace(/\*(.*?)\*/g, '<em class="text-secondary">$1</em>');
  str = str.replace(/`(.*?)`/g, '<code class="bg-surface-container-high px-1.5 py-0.5 rounded text-secondary font-mono text-[11px]">$1</code>');
  str = str.replace(/(€[\d,.]+\s*\/\s*€[\d,.]+\s*=\s*[\d,.]+%\s*(?:\([^)]+\))?)/g, '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary font-mono text-xs font-bold my-0.5">$1</span>');
  return str;
}

export function fallbackMarkdownParser(md) {
  let text = escapeHtml(md);
  const blocks = text.split(/\n\s*\n/);
  const parsedBlocks = blocks.map(block => {
    block = block.trim();
    if (!block) return '';

    if (/^---|\*\*\*|___$/.test(block)) {
      return '<hr class="border-t border-outline-variant/40 my-3"/>';
    }

    if (block.startsWith('#### ')) {
      return `<h5 class="text-xs font-semibold text-secondary mt-2.5 mb-1">${formatInline(block.slice(5))}</h5>`;
    }
    if (block.startsWith('### ')) {
      return `<h4 class="text-xs font-semibold text-primary mt-3 mb-1.5 flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px] text-primary">arrow_right</span><span>${formatInline(block.slice(4))}</span></h4>`;
    }
    if (block.startsWith('## ')) {
      return `<h3 class="text-sm font-bold text-on-surface mt-4 mb-2 pb-1.5 border-b border-outline-variant/40 flex items-center gap-2"><span class="w-1.5 h-3.5 rounded-full bg-primary inline-block"></span><span>${formatInline(block.slice(3))}</span></h3>`;
    }
    if (block.startsWith('# ')) {
      return `<h2 class="text-base font-bold text-on-surface mt-4 mb-2">${formatInline(block.slice(2))}</h2>`;
    }

    const lines = block.split('\n');
    if (lines.length >= 2 && lines[0].includes('|') && lines[1].includes('|') && lines[1].includes('-')) {
      const headerCols = lines[0].split('|').map(c => c.trim()).filter(c => c !== '');
      let tableHtml = '<div class="overflow-x-auto my-3 rounded-xl border border-outline-variant/60 bg-surface-container/60 shadow-sm"><table class="w-full text-left text-xs border-collapse">';
      tableHtml += '<thead class="bg-surface-container-high/90 text-on-surface-variant font-mono text-[11px] uppercase tracking-wider"><tr>';
      headerCols.forEach(col => {
        tableHtml += `<th class="py-2.5 px-3 border-b border-outline-variant/40 font-semibold">${formatInline(col)}</th>`;
      });
      tableHtml += '</tr></thead><tbody>';

      for (let i = 2; i < lines.length; i++) {
        const rowCols = lines[i].split('|').map(c => c.trim()).filter(c => c !== '');
        if (rowCols.length > 0) {
          tableHtml += '<tr class="hover:bg-surface-container-high/30 transition-colors">';
          rowCols.forEach(col => {
            tableHtml += `<td class="py-2 px-3 border-b border-outline-variant/30 text-on-surface/90">${formatInline(col)}</td>`;
          });
          tableHtml += '</tr>';
        }
      }
      tableHtml += '</tbody></table></div>';
      return tableHtml;
    }

    if (lines.every(l => /^\s*[-*•]\s+/.test(l))) {
      let listHtml = '<ul class="space-y-1.5 my-2.5 pl-4 list-disc text-on-surface/90 text-xs">';
      lines.forEach(l => {
        const itemText = l.replace(/^\s*[-*•]\s+/, '');
        listHtml += `<li class="leading-normal">${formatInline(itemText)}</li>`;
      });
      listHtml += '</ul>';
      return listHtml;
    }

    const singlePara = lines.map(l => l.trim()).join(' ');
    return `<p class="text-xs leading-relaxed text-on-surface/90 mb-2.5">${formatInline(singlePara)}</p>`;
  });

  return parsedBlocks.join('');
}

function protectMathExpressions(md) {
  const mathTokens = [];
  const addToken = (expr, displayMode) => {
    const idx = mathTokens.length;
    mathTokens.push({ expr: expr.trim(), displayMode });
    return `@@AURA_MATH_${idx}@@`;
  };

  // 1. Bloque $$ ... $$
  let out = md.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => addToken(expr, true));
  // 2. Bloque \[ ... \]
  out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => addToken(expr, true));
  // 3. Inline \( ... \)
  out = out.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => addToken(expr, false));
  // 4. Inline $ ... $ (evitando confundir importes monetarios como $100)
  out = out.replace(/(?<![\\$\d])\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/g, (full, expr) => {
    if (/^[\d.,\s]+$/.test(expr)) return full;
    return addToken(expr, false);
  });

  return { text: out, mathTokens };
}

function restoreMathExpressions(html, mathTokens) {
  if (!mathTokens || mathTokens.length === 0) return html;
  return html.replace(/@@AURA_MATH_(\d+)@@/g, (_, idxStr) => {
    const item = mathTokens[Number(idxStr)];
    if (!item) return '';
    if (window.katex && typeof window.katex.renderToString === 'function') {
      try {
        const rendered = window.katex.renderToString(item.expr, {
          displayMode: item.displayMode,
          throwOnError: false,
          strict: false
        });
        return item.displayMode
          ? `<div class="my-3 px-4 py-2.5 rounded-xl bg-surface-container-lowest/70 border border-outline-variant/40 overflow-x-auto text-center">${rendered}</div>`
          : `<span class="inline-block align-middle px-0.5 text-on-surface">${rendered}</span>`;
      } catch (e) {
        console.warn("KaTeX error:", e);
      }
    }
    return `<code class="bg-surface-container-high px-1.5 py-0.5 rounded text-secondary font-mono text-xs">${escapeHtml(item.expr)}</code>`;
  });
}

export function renderEnhancedMarkdown(md) {
  if (!md) return '';
  const { text: protectedMd, mathTokens } = protectMathExpressions(md);
  if (window.marked && typeof window.marked.parse === 'function') {
    try {
      window.marked.setOptions({
        gfm: true,
        breaks: false
      });
      const rawHtml = window.marked.parse(protectedMd);
      return restoreMathExpressions(postProcessMarkdownHtml(rawHtml), mathTokens);
    } catch (e) {
      console.warn("Fallo en marked.js, usando parser interno:", e);
    }
  }
  return restoreMathExpressions(fallbackMarkdownParser(protectedMd), mathTokens);
}

export function parseSimpleMarkdown(md) {
  return renderEnhancedMarkdown(md);
}

export function showToast(msg, type = 'info') {
  let toast = document.getElementById('bank-import-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'bank-import-toast';
    toast.className = "fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl text-xs font-medium border transition-all duration-300 pointer-events-none hidden opacity-0";
    document.body.appendChild(toast);
  }
  
  const icon = type === 'success' ? 'check_circle' : (type === 'error' ? 'error' : 'info');
  const bgClass = type === 'success' ? 'bg-primary/20 border-primary/40 text-primary' : (type === 'error' ? 'bg-error/20 border-error/40 text-error' : 'bg-surface-container-high border-outline-variant text-on-surface');
  
  toast.className = `fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl text-xs font-medium border transition-all duration-300 pointer-events-none ${bgClass}`;
  toast.innerHTML = `<span class="material-symbols-outlined text-[16px]">${icon}</span><span>${escapeHtml(msg)}</span>`;
  toast.classList.remove('hidden');
  toast.classList.add('opacity-100');
  
  if (window._globalToastTimer) clearTimeout(window._globalToastTimer);
  window._globalToastTimer = setTimeout(() => {
    toast.classList.remove('opacity-100');
    toast.classList.add('opacity-0');
    setTimeout(() => toast.classList.add('hidden'), 300);
  }, 3500);
}

// Bindeo global para máxima compatibilidad con código existente y atributos HTML
window.fmt = fmt;
window.escapeHtml = escapeHtml;
window.formatCompactDate = formatCompactDate;
window.renderEnhancedMarkdown = renderEnhancedMarkdown;
window.parseSimpleMarkdown = parseSimpleMarkdown;
window.postProcessMarkdownHtml = postProcessMarkdownHtml;
window.fallbackMarkdownParser = fallbackMarkdownParser;
window.formatInline = formatInline;
window.showToast = showToast;
