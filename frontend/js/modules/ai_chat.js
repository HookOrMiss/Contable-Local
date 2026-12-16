// =========================================================================
// MÓDULO: Chat IA Local Central, Proyectos & Drawer Rápido (ES Module)
// =========================================================================

import { fmt, escapeHtml, renderEnhancedMarkdown } from "./utils.js";
import { renderRichChatContent } from "./chat_widgets.js";

let collapsedProjects = {};
let draggedSessionId = null;
let lastUserMessageText = '';
let currentAttachedDocument = null;
let quickMsgSeq = 0;
let activeChatAbortController = null;

// --- 10. Quick AI Drawer (`local_quick_ai`) ---
function initQuickAI() {
  const drawer = document.getElementById('quick-ai-drawer');
  const btnClose = document.getElementById('btn-close-quick-ai');
  const btnTrigger1 = document.getElementById('btn-open-quick-ai-sidebar');
  const form = document.getElementById('form-quick-ai');
  const input = document.getElementById('input-quick-ai');

  const toggleDrawer = () => {
    if (drawer.classList.contains('translate-x-full')) {
      drawer.classList.remove('translate-x-full');
      updateQuickAIScreen(window.currentScreen);
      setTimeout(() => input?.focus(), 150);
    } else {
      drawer.classList.add('translate-x-full');
    }
  };

  if (btnTrigger1) btnTrigger1.addEventListener('click', toggleDrawer);
  if (btnClose) btnClose.addEventListener('click', toggleDrawer);

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const query = input.value.trim();
      if (!query) return;

      appendQuickAIMessage('user', query);
      input.value = '';

      const loadingId = appendQuickAIMessage('assistant', '<span class="animate-pulse">Consultando Strata IA...</span>');

      try {
        const res = await fetch('/api/quick-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: query,
            screen: window.currentScreen
          })
        });
        const data = await res.json();
        const msgEl = document.getElementById(loadingId);
        if (msgEl) {
          msgEl.innerHTML = parseSimpleMarkdown(data.reply || "Sin respuesta.");
        }
      } catch (err) {
        const msgEl = document.getElementById(loadingId);
        if (msgEl) msgEl.innerText = "Error: " + err.message;
      }
    });
  }
}

function updateQuickAIScreen(screen) {
  const badge = document.getElementById('quick-ai-screen-badge');
  const chipsContainer = document.getElementById('quick-ai-chips');
  if (badge) {
    badge.innerText = screen.charAt(0).toUpperCase() + screen.slice(1);
  }
  if (!chipsContainer) return;
  chipsContainer.innerHTML = '';

  const promptChips = {
    'dashboard': ['¿Cuál es mi tasa de ahorro?', '¿Liquidez vs Inversiones?', 'Auditoría rápida de gastos'],
    'inversiones': ['¿Cuál es mi activo más rentable?', 'Simular rebalanceo Bogleheads', '¿Tengo riesgo de concentración?'],
    'cuentas': ['¿Cuánto me da el depósito al 3.25%?', 'Comprobar fondo de emergencia', '¿En qué categoría gasto más?'],
    'chat': ['Auditar patrimonio global', 'Plan de aportación mensual DCA'],
    'ajustes': ['¿Cómo optimizar mi modelo local?', 'Buenas prácticas de seguridad']
  };

  const list = promptChips[screen] || promptChips['dashboard'];
  list.forEach(txt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = "text-[10px] font-mono px-2 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors border border-outline-variant/40 text-left truncate";
    btn.innerText = txt;
    btn.onclick = () => {
      const input = document.getElementById('input-quick-ai');
      if (input) {
        input.value = txt;
        document.getElementById('form-quick-ai').dispatchEvent(new Event('submit'));
      }
    };
    chipsContainer.appendChild(btn);
  });
}

function appendQuickAIMessage(role, content) {
  const container = document.getElementById('quick-ai-messages');
  if (!container) return;
  const msgId = 'qmsg_' + Date.now() + '_' + (++quickMsgSeq);
  const div = document.createElement('div');
  div.id = msgId;

  if (role === 'user') {
    div.className = "self-end max-w-[85%] bg-primary/15 text-primary border border-primary/30 p-2.5 rounded-xl rounded-tr-none text-xs";
    div.innerText = content;
  } else {
    div.className = "self-start max-w-[95%] bg-surface-container text-on-surface border border-outline-variant/50 p-2.5 rounded-xl rounded-tl-none text-xs leading-relaxed space-y-1";
    div.innerHTML = content;
  }
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return msgId;
}

// --- 11. Atajos Globales ---
function initShortcuts() {
  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'q' || e.key === 'Q')) {
      e.preventDefault();
      const drawer = document.getElementById('quick-ai-drawer');
      if (drawer) {
        drawer.classList.toggle('translate-x-full');
        if (!drawer.classList.contains('translate-x-full')) {
          document.getElementById('input-quick-ai')?.focus();
        }
      }
    }
    if (e.altKey && (e.key === 'w' || e.key === 'W')) {
      e.preventDefault();
      if (typeof window.lockVaultNow === 'function') {
        window.lockVaultNow();
      }
    }
    if (e.key === 'Escape') {
      const floatAudit = document.getElementById('modal-floating-audit');
      if (floatAudit && !floatAudit.classList.contains('hidden')) {
        minimizeFloatingAudit();
        return;
      }
      const aiHelp = document.getElementById('modal-ai-help');
      if (aiHelp && !aiHelp.classList.contains('hidden')) {
        closeAiHelpModal();
        return;
      }
    }
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      const globalSearch = document.getElementById('global-search-input');
      if (globalSearch) globalSearch.focus();
    }
  });
}

// --- 12. Chat IA Local Central (Con Proyectos, Desplegables, Copiar y Reformular) ---
function initChat() {
  const input = document.getElementById('chat-input');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Auto-ajustar altura suavemente manteniendo alineación centrada
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 180) + 'px';
    });
  }

  loadChatHistory();
}

window.onPersonaDropdownChange = function(val) {
  selectRole(val);
};

window.toggleRoleDropdownMenu = function() {
  const menu = document.getElementById('custom-role-menu');
  const arrow = document.getElementById('custom-role-arrow');
  if (!menu) return;
  const isHidden = menu.classList.contains('hidden');
  if (isHidden) {
    menu.classList.remove('hidden');
    if (arrow) arrow.classList.add('rotate-180');
  } else {
    menu.classList.add('hidden');
    if (arrow) arrow.classList.remove('rotate-180');
  }
};

window.selectRole = function(roleKey) {
  window.currentPersona = roleKey;
  const menu = document.getElementById('custom-role-menu');
  const arrow = document.getElementById('custom-role-arrow');
  if (menu) menu.classList.add('hidden');
  if (arrow) arrow.classList.remove('rotate-180');

  const roleMeta = {
    'auto': { label: 'Auto-Detect Inteligente', icon: 'bolt', color: 'text-secondary' },
    'contable': { label: 'Contable Personal', icon: 'receipt_long', color: 'text-primary' },
    'inversiones': { label: 'Broker & Inversiones', icon: 'trending_up', color: 'text-sky-400' },
    'fiscal': { label: 'Estratega Fiscal IRPF', icon: 'gavel', color: 'text-amber-400' },
    'trading': { label: 'Tutor Trading & Estrategia', icon: 'candlestick_chart', color: 'text-secondary' },
    'general': { label: 'General / Macro', icon: 'public', color: 'text-teal-400' }
  };

  const meta = roleMeta[roleKey] || roleMeta['auto'];
  const iconEl = document.getElementById('custom-role-icon');
  const labelEl = document.getElementById('custom-role-label');
  if (iconEl) {
    iconEl.innerText = meta.icon;
    iconEl.className = `material-symbols-outlined text-[16px] ${meta.color}`;
  }
  if (labelEl) labelEl.innerText = meta.label;

  const headerLabel = document.getElementById('active-persona-label');
  if (headerLabel) {
    headerLabel.innerText = meta.label.split(' ')[0];
  }

  const sel = document.getElementById('chat-persona-dropdown');
  if (sel && sel.value !== roleKey) sel.value = roleKey;
};

// Listener global para cerrar desplegable al hacer clic fuera
document.addEventListener('click', (e) => {
  const container = document.getElementById('custom-role-dropdown-container');
  const menu = document.getElementById('custom-role-menu');
  const arrow = document.getElementById('custom-role-arrow');
  if (container && !container.contains(e.target) && menu && !menu.classList.contains('hidden')) {
    menu.classList.add('hidden');
    if (arrow) arrow.classList.remove('rotate-180');
  }
});

function populateProjectsDropdown() {
  const dropdown = document.getElementById('chat-project-dropdown');
  if (!dropdown) return;
  dropdown.innerHTML = '';

  if (!window.allProjects || window.allProjects.length === 0) {
    window.allProjects = [{ id: 'proj_general', name: 'General' }];
  }

  window.allProjects.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.innerText = `📁 ${p.name}`;
    if (p.name === window.currentProject) opt.selected = true;
    dropdown.appendChild(opt);
  });
}

window.onProjectDropdownChange = function(val) {
  window.currentProject = val;
  const tag = document.getElementById('chat-active-project-name');
  if (tag) tag.innerText = val;
};

// Carga de Sesiones y Árbol de Proyectos
async function loadChatSessions() {
  try {
    const [sessRes, projRes] = await Promise.all([
      fetch('/api/chat/sessions'),
      fetch('/api/chat/projects')
    ]);
    window.allSessions = await sessRes.json();
    window.allProjects = await projRes.json();
    if (!window.allProjects || window.allProjects.length === 0) {
      window.allProjects = [{ id: 'proj_general', name: 'General' }];
    }

    renderChatProjectsTree();

    const active = window.allSessions.find(s => s.id === window.activeSessionId);
    if (active) {
      const headerTitle = document.getElementById('chat-header-title');
      const headerIcon = document.getElementById('chat-header-icon');
      const activeProjName = document.getElementById('chat-active-project-name');
      if (headerTitle) headerTitle.innerText = active.title || 'Aura FinLLM';
      if (headerIcon) headerIcon.innerText = active.icon || 'smart_toy';
      if (activeProjName) {
        if (active.project && active.project.trim() !== '') {
          activeProjName.innerText = active.project;
        } else {
          activeProjName.innerText = 'Chat Individual';
        }
      }
      window.currentProject = active.project || '';
      if (active.persona) selectRole(active.persona);
    }
  } catch (err) {
    console.warn("Error cargando sesiones y proyectos:", err);
  }
}

// Renderizar el árbol organizado de Proyectos y Chats Individuales
function renderChatProjectsTree() {
  const container = document.getElementById('chat-projects-tree');
  if (!container) return;
  container.innerHTML = '';

  // 1. Separar sesiones entre proyectos y chats individuales
  const projectGroups = {};
  window.allProjects.forEach(p => {
    projectGroups[p.name] = [];
  });

  const individualSessions = [];

  window.allSessions.forEach(s => {
    const pName = (s.project || '').trim();
    if (pName && projectGroups[pName]) {
      projectGroups[pName].push(s);
    } else {
      individualSessions.push(s);
    }
  });

  // 2. Sección: Carpetas y Proyectos
  const projectsWrapper = document.createElement('div');
  projectsWrapper.className = "flex flex-col gap-1.5";

  window.allProjects.forEach(p => {
    const pName = p.name;
    const sessionsInProj = projectGroups[pName] || [];
    const isCollapsed = collapsedProjects[pName] === true;

    const folderWrap = document.createElement('div');
    folderWrap.className = "flex flex-col rounded-xl transition-all select-none";
    folderWrap.setAttribute('data-project', pName);

    // HTML5 Drag and Drop - Drop Zone sobre Carpeta
    folderWrap.ondragover = (e) => handleProjectDragOver(e, pName);
    folderWrap.ondragleave = (e) => handleProjectDragLeave(e);
    folderWrap.ondrop = (e) => handleProjectDrop(e, pName);
    folderWrap.addEventListener('drop', (e) => handleProjectDrop(e, pName));

    // Cabecera limpia y estilizada de la Carpeta
    const header = document.createElement('div');
    header.className = "flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-surface-container/40 hover:bg-surface-container/80 cursor-pointer group transition-all";
    header.innerHTML = `
      <div class="flex items-center gap-1.5 flex-1 min-w-0" onclick="toggleProjectCollapse('${escapeHtml(pName)}')">
        <span class="material-symbols-outlined text-[15px] text-on-surface-variant group-hover:text-primary transition-transform duration-200 ${isCollapsed ? '' : 'rotate-90'}">chevron_right</span>
        <span class="material-symbols-outlined text-[17px] ${isCollapsed ? 'text-on-surface-variant' : 'text-primary'}">${isCollapsed ? 'folder' : 'folder_open'}</span>
        <span class="text-xs font-semibold text-on-surface truncate">${escapeHtml(pName)}</span>
        <span class="text-[10px] font-mono text-on-surface-variant/70 px-1.5 py-0.2 rounded-full bg-surface-container-high">${sessionsInProj.length}</span>
      </div>
      <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onclick="event.stopPropagation(); openEditProjectModal('${p.id}', '${escapeHtml(pName)}')" class="p-1 text-on-surface-variant hover:text-primary rounded transition-colors" title="Renombrar carpeta">
          <span class="material-symbols-outlined text-[14px]">edit</span>
        </button>
        <button onclick="event.stopPropagation(); deleteProjectAction('${p.id}', '${escapeHtml(pName)}')" class="p-1 text-on-surface-variant hover:text-error rounded transition-colors" title="Eliminar carpeta">
          <span class="material-symbols-outlined text-[14px]">delete</span>
        </button>
      </div>
    `;

    // Rama o sub-árbol de chats de la carpeta
    const listBody = document.createElement('div');
    listBody.className = `ml-3 pl-2.5 my-1 border-l border-outline-variant/40 flex flex-col gap-1 transition-all ${isCollapsed ? 'hidden' : ''}`;

    if (sessionsInProj.length === 0) {
      listBody.innerHTML = `
        <div class="py-1.5 px-2 text-[11px] text-on-surface-variant/40 italic flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[14px]">drive_file_move</span>
          <span>Carpeta vacía (arrastra aquí)</span>
        </div>
      `;
    } else {
      sessionsInProj.forEach(s => {
        listBody.appendChild(createChatItemEl(s));
      });
    }

    folderWrap.appendChild(header);
    folderWrap.appendChild(listBody);
    projectsWrapper.appendChild(folderWrap);
  });

  container.appendChild(projectsWrapper);

  // 3. Sección: Chats Individuales (Sin Proyecto)
  const individualSection = document.createElement('div');
  individualSection.className = "flex flex-col gap-1.5 pt-3 mt-1 border-t border-outline-variant/40";

  const indHeader = document.createElement('div');
  indHeader.className = "flex items-center justify-between px-1 text-on-surface-variant select-none";
  indHeader.innerHTML = `
    <span class="text-[10px] font-mono uppercase tracking-wider font-bold flex items-center gap-1 text-on-surface-variant">
      <span class="material-symbols-outlined text-[14px] text-secondary">forum</span>
      <span>Chats Individuales</span>
    </span>
    <span class="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-surface-container-high">${individualSessions.length}</span>
  `;
  individualSection.appendChild(indHeader);

  // Drop zone para sacar un chat de un proyecto y dejarlo como Individual
  const indDropZone = document.createElement('div');
  indDropZone.id = "individual-chats-dropzone";
  indDropZone.className = "flex flex-col gap-1 rounded-xl transition-all p-0.5";
  indDropZone.ondragover = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    indDropZone.classList.add('ring-2', 'ring-secondary', 'bg-secondary/10');
  };
  indDropZone.ondragleave = (e) => {
    indDropZone.classList.remove('ring-2', 'ring-secondary', 'bg-secondary/10');
  };
  indDropZone.ondrop = async (e) => {
    e.preventDefault();
    indDropZone.classList.remove('ring-2', 'ring-secondary', 'bg-secondary/10');
    const sessionId = e.dataTransfer.getData('text/plain') || draggedSessionId;
    if (!sessionId) return;
    await handleProjectDrop(e, '');
  };

  if (individualSessions.length === 0) {
    indDropZone.innerHTML = `
      <div class="py-2 px-2 text-[11px] text-on-surface-variant/40 italic flex items-center gap-1.5">
        <span class="material-symbols-outlined text-[14px]">chat_bubble_outline</span>
        <span>Sin chats sueltos. Pulsa "+ Nueva Conversación"</span>
      </div>
    `;
  } else {
    individualSessions.forEach(s => {
      indDropZone.appendChild(createChatItemEl(s));
    });
  }

  individualSection.appendChild(indDropZone);
  container.appendChild(individualSection);
}

function createChatItemEl(s) {
  const isActive = s.id === window.activeSessionId;
  const chatItem = document.createElement('div');
  chatItem.draggable = true;
  chatItem.ondragstart = (e) => handleChatDragStart(e, s.id);
  chatItem.ondragend = (e) => handleChatDragEnd(e);

  chatItem.className = `w-full px-2.5 py-2 rounded-lg text-xs transition-all flex items-center justify-between group cursor-grab active:cursor-grabbing ${
    isActive 
      ? 'bg-primary/15 text-primary font-medium border border-primary/30 shadow-xs' 
      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface border border-transparent'
  }`;

  chatItem.innerHTML = `
    <div class="flex items-center gap-2 truncate flex-1 cursor-pointer min-w-0" onclick="switchChatSession('${s.id}')">
      <span class="material-symbols-outlined text-[16px] shrink-0 ${isActive ? 'text-primary' : 'text-on-surface-variant/80'}">${s.icon || 'chat_bubble'}</span>
      <span class="truncate font-sans">${escapeHtml(s.title || 'Consulta')}</span>
    </div>
    <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1">
      <button onclick="event.stopPropagation(); window.openEditChatModal('${s.id}')" class="p-1 text-on-surface-variant/70 hover:text-primary rounded transition-colors" title="Editar título o icono">
        <span class="material-symbols-outlined text-[14px]">edit</span>
      </button>
      <button onclick="event.stopPropagation(); deleteChatSessionAction('${s.id}')" class="p-1 text-on-surface-variant/70 hover:text-error rounded transition-colors" title="Eliminar">
        <span class="material-symbols-outlined text-[14px]">delete</span>
      </button>
    </div>
  `;
  return chatItem;
}

window.toggleProjectCollapse = function(projectName) {
  collapsedProjects[projectName] = !collapsedProjects[projectName];
  renderChatProjectsTree();
};

// Handlers de Arrastre (Drag and Drop)
window.handleChatDragStart = function(e, sessionId) {
  draggedSessionId = sessionId;
  e.dataTransfer.setData('text/plain', sessionId);
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.classList.add('opacity-40');
};

window.handleChatDragEnd = function(e) {
  e.currentTarget.classList.remove('opacity-40');
};

window.handleProjectDragOver = function(e, projectName) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const target = e.currentTarget;
  target.classList.add('ring-2', 'ring-primary', 'bg-primary/10', 'rounded-xl');
};

window.handleProjectDragLeave = function(e) {
  const target = e.currentTarget;
  target.classList.remove('ring-2', 'ring-primary', 'bg-primary/10', 'rounded-xl');
};

window.handleProjectDrop = async function(e, projectName) {
  e.preventDefault();
  const target = e.currentTarget;
  target.classList.remove('ring-2', 'ring-primary', 'bg-primary/10', 'rounded-xl');

  const sessionId = e.dataTransfer.getData('text/plain') || draggedSessionId;
  if (!sessionId) return;

  try {
    await fetch(`/api/chat/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: projectName })
    });
    if (sessionId === window.activeSessionId) {
      window.currentProject = projectName;
      const tag = document.getElementById('chat-active-project-name');
      if (tag) tag.innerText = projectName;
    }
    await loadChatSessions();
  } catch (err) {
    console.error("Error moviendo chat a proyecto:", err);
  }
};

// Modal: Editar Conversación (Título, Icono y Proyecto)
window.window.openEditChatModal = function(sessionId) {
  const s = window.allSessions.find(x => x.id === sessionId);
  if (!s) return;

  document.getElementById('edit-chat-id').value = s.id;
  document.getElementById('edit-chat-title').value = s.title || '';
  
  const selProj = document.getElementById('edit-chat-project');
  if (selProj) {
    selProj.innerHTML = '<option value="">-- Sin Proyecto (Chat Individual) --</option>';
    window.allProjects.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.innerText = `📁 ${p.name}`;
      if (p.name === (s.project || '')) opt.selected = true;
      selProj.appendChild(opt);
    });
  }

  const currentIcon = s.icon || 'smart_toy';
  document.getElementById('edit-chat-selected-icon').value = currentIcon;
  highlightSelectedChatIcon(currentIcon);

  document.getElementById('modal-edit-chat')?.classList.remove('hidden');
};

function highlightSelectedChatIcon(iconName) {
  const grid = document.getElementById('edit-chat-icons-grid');
  if (!grid) return;
  const btns = grid.querySelectorAll('button');
  btns.forEach(btn => {
    if (btn.getAttribute('data-icon') === iconName) {
      btn.className = "p-2 rounded-lg bg-primary/20 border-2 border-primary flex items-center justify-center text-primary";
    } else {
      btn.className = "p-2 rounded-lg hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant border border-transparent";
    }
  });
}

function initChatEditModal() {
  const modal = document.getElementById('modal-edit-chat');
  const btnClose = document.getElementById('btn-close-edit-chat-modal');
  const form = document.getElementById('form-edit-chat');
  const grid = document.getElementById('edit-chat-icons-grid');

  if (btnClose && modal) {
    btnClose.addEventListener('click', () => modal.classList.add('hidden'));
  }

  if (grid) {
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const icon = btn.getAttribute('data-icon');
      if (icon) {
        document.getElementById('edit-chat-selected-icon').value = icon;
        highlightSelectedChatIcon(icon);
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sessionId = document.getElementById('edit-chat-id').value;
      const title = document.getElementById('edit-chat-title').value.trim();
      const project = document.getElementById('edit-chat-project').value;
      const icon = document.getElementById('edit-chat-selected-icon').value;

      try {
        await fetch(`/api/chat/sessions/${sessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, project, icon })
        });
        modal.classList.add('hidden');
        await loadChatSessions();
      } catch (err) {
        alert("Error actualizando conversación: " + err.message);
      }
    });
  }
}

// Modal: Gestión de Proyectos / Carpetas
window.openNewProjectModal = function() {
  document.getElementById('project-edit-id').value = '';
  document.getElementById('modal-project-title').innerText = "Nuevo Proyecto";
  document.getElementById('project-name-input').value = '';
  document.getElementById('modal-project')?.classList.remove('hidden');
};

window.openEditProjectModal = function(projectId, projectName) {
  document.getElementById('project-edit-id').value = projectId;
  document.getElementById('modal-project-title').innerText = "Renombrar Proyecto";
  document.getElementById('project-name-input').value = projectName;
  document.getElementById('modal-project')?.classList.remove('hidden');
};

function initProjectModal() {
  const modal = document.getElementById('modal-project');
  const btnClose = document.getElementById('btn-close-project-modal');
  const form = document.getElementById('form-project');

  if (btnClose && modal) {
    btnClose.addEventListener('click', () => modal.classList.add('hidden'));
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('project-edit-id').value;
      const name = document.getElementById('project-name-input').value.trim();
      if (!name) return;

      try {
        if (id) {
          await fetch(`/api/chat/projects/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
          });
        } else {
          await fetch('/api/chat/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
          });
        }
        modal.classList.add('hidden');
        await loadChatSessions();
      } catch (err) {
        alert("Error guardando proyecto: " + err.message);
      }
    });
  }
}

window.deleteProjectAction = async function(projectId, projectName) {
  if (!confirm(`¿Eliminar la carpeta "${projectName}"?\n\nLas conversaciones no se borrarán: pasarán a ser Chats Individuales.`)) return;

  try {
    await fetch(`/api/chat/projects/${projectId}`, { method: 'DELETE' });
    await loadChatSessions();
  } catch (err) {
    alert("Error eliminando carpeta: " + err.message);
  }
};

window.switchChatSession = function(sessionId) {
  window.activeSessionId = sessionId;
  loadChatSessions();
  loadChatHistory();
};

window.startNewChatSession = async function() {
  const sessionId = 'session_' + Date.now();
  try {
    await fetch('/api/chat/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: sessionId,
        title: 'Nueva Consulta',
        persona: window.currentPersona,
        icon: 'smart_toy',
        project: ''
      })
    });
    window.activeSessionId = sessionId;
    await loadChatSessions();
    const container = document.getElementById('chat-messages-scroll');
    if (container) container.innerHTML = '';
    appendChatMessage('assistant', '¡Hola! He abierto una nueva sesión privada. ¿En qué aspecto de tus finanzas o inversiones te gustaría profundizar hoy?');
  } catch (e) {
    console.error("Error creando sesión:", e);
  }
};

window.renameChatSessionPrompt = function() {
  window.openEditChatModal(window.activeSessionId);
};

window.changeChatIconPrompt = function() {
  window.openEditChatModal(window.activeSessionId);
};

window.deleteChatSessionAction = async function(sessionId) {
  if (!confirm("¿Deseas eliminar permanentemente esta conversación de la bóveda?")) return;
  try {
    await fetch(`/api/chat/sessions/${sessionId}`, { method: 'DELETE' });
    if (window.activeSessionId === sessionId) {
      window.activeSessionId = 'welcome_session';
    }
    await loadChatSessions();
    await loadChatHistory();
  } catch (e) {
    alert("Error eliminando chat: " + e.message);
  }
};

async function loadChatHistory() {
  try {
    const res = await fetch(`/api/chat/messages?session_id=${window.activeSessionId}`);
    const raw = await res.json();
    const messages = Array.isArray(raw) ? raw : (raw?.messages || []);
    const container = document.getElementById('chat-messages-scroll');
    if (!container) return;
    container.innerHTML = '';

    if (messages.length === 0) {
      appendChatMessage('assistant', '¡Hola! Soy tu asistente financiero y patrimonial local con motor **Aura-Finance IA (Strata)**.\n\nTengo acceso a tus cuentas, inversiones y objetivos para ayudarte a planificar tu futuro económico con total privacidad y rigor.');
      if (new URLSearchParams(window.location.search).get('demo_chat_widgets') === '1') {
        appendChatMessage('assistant', `## Análisis Comparativo & Generative UI

Para calcular la rentabilidad compuesta usamos $TAE = (1 + r/n)^n - 1$, con un capital inicial de $100 de ejemplo y proyección:

$$C_f = C_0 \\cdot (1 + r)^t$$

:::ui_component {"type":"bank_breakdown","data":{"title":"BBVA — Cuenta Online Sin Comisiones","badge_text":"BB","badge_color":"blue","headline_label":"Bonificación máxima primer año","headline_value":"1.060 € brutos","sub_value":"858,60 € netos","items":[{"label":"Domiciliar nómina","amount_label":"400 €","pct":100,"color":"blue"},{"label":"Compras con tarjeta","amount_label":"120 €","pct":30,"color":"blue"},{"label":"Mantener 10.000 € de saldo","amount_label":"300 €","pct":75,"color":"blue"}]}} :::

:::ui_component {"type":"interactive_simulator","data":{"title":"Simulador Interactivo Multicuenta","controls":[{"id":"nomina","type":"radio_pills","label":"Nómina neta mensual","options":[1000,1200,1500,2000],"default":1200,"unit":"€"},{"id":"saldo","type":"slider","label":"Saldo medio ahorrado","min":0,"max":15000,"step":500,"default":4000,"unit":"€"},{"id":"promo","type":"checkbox","label":"Conseguir promoción adicional (+50 €)","default":true}],"result_title":"Resultado neto estimado del primer año","outputs":[{"label":"1. BBVA + Bankinter","formula":"nomina * 0.4 + saldo * 0.03 + promo * 111.5","color":"green","unit":"€"},{"label":"2. Unicaja","formula":"nomina * 0.3 + saldo * 0.015 + promo * 20","color":"blue","unit":"€"}]}} :::

:::ui_component {"type":"strategy_card","data":{"title":"Estrategia A: Máxima rentabilidad y flexibilidad","source":{"badge":"BB","badge_color":"blue","name":"BBVA — Cuenta Online","subtitle":"Nómina, gastos, tarjeta y Bizum"},"targets":[{"badge":"bk","badge_color":"amber","name":"Bankinter Digital","metric":"3% TAE","metric_color":"green","subtitle":"Ahorros y fondo de emergencia"},{"badge":"my","badge_color":"slate","name":"MyInvestor","metric":"Fondos","metric_color":"blue","subtitle":"Inversión periódica a largo plazo"}],"footer_label":"Beneficio neto estimado","footer_value":"663,55 €/año"}} :::

:::ui_component {"type":"flow_diagram","data":{"root_label":"Ejemplo de nómina mensual","root_value":"1.200 €","hub_badge":"BB","hub_badge_color":"blue","hub_title":"BBVA — Cuenta principal","hub_subtitle":"Recepción de ingresos y distribución mensual","branches":[{"badge":"G","badge_color":"slate","name":"BBVA","amount":"800 €","subtitle":"Gastos y liquidez","pct":66.7,"bar_color":"slate"},{"badge":"bk","badge_color":"amber","name":"Bankinter","amount":"300 €","subtitle":"Ahorro al 3%","pct":25,"bar_color":"green"},{"badge":"my","badge_color":"indigo","name":"MyInvestor","amount":"100 €","subtitle":"Fondos indexados","pct":8.3,"bar_color":"blue"}],"summary_text":"Distribución ilustrativa: 66,7% para gastos, 25% para ahorro y 8,3% para inversión."}} :::`);
      }
      return;
    }

    messages.forEach(m => {
      appendChatMessage(m.role, m.content);
    });
    scrollChatToBottom(container);
  } catch (err) {
    console.warn("No se pudo cargar historial de chat:", err);
  }
}

function scrollChatToBottom(container) {
  if (!container) return;
  container.scrollTop = container.scrollHeight;
  requestAnimationFrame(() => {
    container.scrollTop = container.scrollHeight;
  });
  setTimeout(() => {
    container.scrollTop = container.scrollHeight;
  }, 80);
}

window.insertPrompt = function(promptText, autoSend = true) {
  window.switchTab('chat');
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = promptText;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 180) + 'px';
    input.dispatchEvent(new Event('input'));
    if (autoSend && typeof window.sendMessage === 'function') {
      window.sendMessage();
    } else {
      input.focus();
    }
  }
};

window.cancelChatGeneration = function() {
  if (activeChatAbortController) {
    activeChatAbortController.abort();
  }
};

function setChatGeneratingState(isGenerating) {
  const btnSend = document.getElementById('btn-chat-send');
  const btnCancel = document.getElementById('btn-chat-cancel');
  if (btnSend) btnSend.classList.toggle('hidden', isGenerating);
  if (btnCancel) btnCancel.classList.toggle('hidden', !isGenerating);
}

window.sendMessage = async function() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  let text = input.value.trim();
  if (!text && !currentAttachedDocument) return;

  lastUserMessageText = text;

  let attachedDocForRequest = currentAttachedDocument;
  let userDisplayMessage = text;

  if (attachedDocForRequest) {
    userDisplayMessage = `📎 **[Archivo adjunto: ${attachedDocForRequest.filename}]**\n` + (text || "¿Puedes analizar y auditar detalladamente los datos de este documento?");
    if (!text) text = "¿Puedes analizar y auditar detalladamente los datos de este documento adjunto?";
    removeAttachedDocument();
  }

  input.value = '';
  input.style.height = 'auto';

  let effectivePersona = window.currentPersona;
  if (window.currentPersona === 'auto') {
    try {
      const detectRes = await fetch('/api/auto-detect-persona', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const detectData = await detectRes.json();
      effectivePersona = detectData.persona;
      const label = document.getElementById('active-persona-label');
      if (label) label.innerText = `Auto: ${detectData.name || effectivePersona}`;
    } catch (e) {
      effectivePersona = 'general';
    }
  }

  // Recoger skills activas en la interfaz
  const activeSkills = [];
  if (document.getElementById('skill-tax-toggle')?.checked) activeSkills.push('tax_spain');
  if (document.getElementById('skill-math-toggle')?.checked) activeSkills.push('math_finance');
  if (document.getElementById('skill-budget-toggle')?.checked) activeSkills.push('treasury_budget');
  if (document.getElementById('skill-fundamental-toggle')?.checked) activeSkills.push('fundamental_analysis');

  appendChatMessage('user', userDisplayMessage);

  const startTime = Date.now();
  const streamId = 'stream_' + startTime;
  appendChatMessage('assistant', `
    <span class="animate-pulse text-on-surface-variant text-xs flex items-center gap-2">
      <span class="h-2 w-2 rounded-full bg-primary animate-ping"></span>
      Iniciando inferencia local en GPU...
    </span>
  `, streamId);

  const contentBox = document.getElementById(streamId);
  const scrollContainer = document.getElementById('chat-messages-scroll');

  if (window.Notification && Notification.permission === 'default') {
    try { Notification.requestPermission(); } catch (e) {}
  }

  if (activeChatAbortController) {
    activeChatAbortController.abort();
  }
  activeChatAbortController = new AbortController();
  setChatGeneratingState(true);
  let fullText = '';

  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: activeChatAbortController.signal,
      body: JSON.stringify({
        session_id: window.activeSessionId,
        message: text,
        persona: effectivePersona,
        skills: activeSkills,
        attached_document: attachedDocForRequest
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al iniciar el stream`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let tokenCount = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.replace('data: ', '').trim());
            if (data.token) {
              fullText += data.token;
              tokenCount++;
              if (contentBox) {
                renderRichChatContent(fullText, contentBox);
              }
              if (scrollContainer) scrollContainer.scrollTop = scrollContainer.scrollHeight;
            }
          } catch (e) {
            // Ignorar
          }
        }
      }
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const speed = elapsed > 0 ? Math.round(tokenCount / elapsed) : tokenCount;

    // Actualizar pie del mensaje con telemetría y botones de copiar/reformular
    const metaBox = contentBox?.parentElement?.querySelector('.chat-msg-meta');
    if (metaBox) {
      metaBox.innerHTML = `
        <div class="flex items-center justify-between w-full pt-1.5 border-t border-outline-variant/30 text-[10px] font-mono text-on-surface-variant">
          <span class="inline-flex items-center gap-1 text-primary font-semibold"><span class="material-symbols-outlined text-[13px]">bolt</span><span>${elapsed}s • ${speed} tok/s • RTX 5060</span></span>
          <div class="flex items-center gap-2">
            <button onclick="copyMsgText('${streamId}')" class="hover:text-primary transition-colors flex items-center gap-0.5">
              <span class="material-symbols-outlined text-[13px]">content_copy</span>
              <span>Copiar</span>
            </button>
            <button onclick="regenerateLastResponse()" class="hover:text-secondary transition-colors flex items-center gap-0.5">
              <span class="material-symbols-outlined text-[13px]">refresh</span>
              <span>Reformular</span>
            </button>
          </div>
        </div>
      `;
    }

    loadChatSessions();

    // Detección y ejecución automática de tool_call si la IA emitió una directiva
    if (fullText.includes(':::tool_call')) {
      try {
        const match = fullText.match(/:::tool_call\s*(\{.*?\})\s*:::/s);
        if (match && match[1]) {
          const callObj = JSON.parse(match[1]);
          // 1. Re-renderizar el mensaje completo ocultando :::tool_call pero conservando ecuaciones y Generative UI
          if (contentBox) renderRichChatContent(fullText, contentBox);
          // 2. Procesar la herramienta y renderizar la tarjeta interactiva
          processChatToolCall(callObj, contentBox);
        }
      } catch(e) {
        console.warn("Tool call parse error:", e);
      }
    }

    // Notificación de escritorio si el usuario está en otra pestaña o en otra app
    if (document.hidden || window.currentScreen !== 'chat') {
      const unreadDot = document.getElementById('chat-tab-unread-dot');
      if (unreadDot) unreadDot.classList.remove('hidden');

      const notifsEnabled = !window.allSettings || window.allSettings.notifications_enabled !== '0';
      if (notifsEnabled) {
        const previewText = fullText.slice(0, 110).replace(/[#*`|:]/g, '').trim() || 'Tu respuesta financiera está lista.';
        if (!document.hidden && typeof window.showToast === 'function') {
          window.showToast('Aura FinLLM ha terminado de responder', 'success');
        }
        // Disparar Toast nativo de Windows (funciona aunque estés en otra app o ventana minimizada)
        if (document.hidden) {
          fetch('/api/reminders/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Aura Vault • Respuesta IA lista',
              message: previewText
            })
          }).catch(() => {});
        }
      }
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      if (contentBox) {
        if (fullText) {
          renderRichChatContent(fullText + '\n\n*[Respuesta cancelada por el usuario]*', contentBox);
        } else {
          contentBox.innerHTML = `<span class="text-on-surface-variant italic text-xs">Respuesta cancelada por el usuario.</span>`;
        }
      }
    } else if (contentBox) {
      contentBox.innerHTML = `<span class="text-error font-semibold">Error al conectar con el motor local: ${escapeHtml(err.message)}</span>`;
    }
  } finally {
    activeChatAbortController = null;
    setChatGeneratingState(false);
  }
};

window.copyMsgText = function(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const text = el.innerText;
  navigator.clipboard.writeText(text).then(() => {
    alert("Respuesta copiada al portapapeles.");
  });
};

window.regenerateLastResponse = function() {
  if (!lastUserMessageText) return;
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = lastUserMessageText;
    sendMessage();
  }
};

function appendChatMessage(role, content, customId = null) {
  const container = document.getElementById('chat-messages-scroll');
  if (!container) return;

  const wrapper = document.createElement('div');
  const isUser = role === 'user';
  const msgId = customId || 'msg_' + Date.now();

  if (isUser) {
    wrapper.className = "flex items-start justify-end gap-2.5 max-w-4xl ml-auto w-full";
    wrapper.innerHTML = `
      <div class="flex flex-col items-end gap-1 max-w-[85%]">
        <div class="p-3.5 rounded-2xl rounded-tr-none bg-surface-container text-on-surface border border-outline-variant/60 text-sm leading-relaxed shadow-sm">
          ${escapeHtml(content)}
        </div>
        <span class="text-[10px] font-mono text-on-surface-variant flex items-center gap-1">
          <span>Tú</span> • <span class="material-symbols-outlined text-[12px] text-primary">done_all</span>
        </span>
      </div>
      <div class="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs shrink-0 mt-1">
        A
      </div>
    `;
  } else {
    wrapper.className = "flex items-start gap-3 w-full";
    wrapper.innerHTML = `
      <div class="w-8 h-8 rounded-full bg-secondary/15 border border-secondary/30 flex items-center justify-center text-secondary shrink-0 mt-1">
        <span class="material-symbols-outlined text-[18px]">smart_toy</span>
      </div>
      <div class="flex flex-col gap-1 w-full min-w-0">
        <div class="p-4 rounded-2xl rounded-tl-none bg-surface-container-low border border-outline-variant/60 text-on-surface text-sm leading-relaxed shadow-sm flex flex-col gap-2 w-full chat-msg-content overflow-x-auto" id="${msgId}">
          <div>${customId ? content : ''}</div>
        </div>
        <div class="chat-msg-meta px-1">
          <span class="text-[10px] font-mono text-on-surface-variant">
            <strong class="text-primary font-semibold">Aura-Finance IA</strong> • Strata Local
          </span>
        </div>
      </div>
    `;
  }

  container.appendChild(wrapper);
  if (!isUser && !customId) {
    const contentEl = wrapper.querySelector(`#${msgId}`);
    if (contentEl) renderRichChatContent(content, contentEl);
  }
  container.scrollTop = container.scrollHeight;
}

// Adjuntos en Chat y Lector de Documentos Financieros (PDF, CSV, Excel, TXT)
function initFileAttachment() {
  const fileInput = document.getElementById('chat-file-input');
  if (!fileInput) return;

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const badge = document.getElementById('chat-attached-doc-badge');
    const nameEl = document.getElementById('chat-attached-doc-name');
    const detailsEl = document.getElementById('chat-attached-doc-details');
    const iconEl = document.getElementById('chat-attached-doc-icon');

    if (badge && nameEl && detailsEl) {
      badge.classList.remove('hidden');
      badge.classList.add('flex');
      nameEl.innerText = file.name;
      detailsEl.innerText = '(Extrayendo datos estructurados...)';
      if (iconEl) iconEl.innerText = 'sync';
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      const resp = await fetch('/api/chat/parse-document', {
        method: 'POST',
        body: formData
      });
      const res = await resp.json();

      if (res.success) {
        currentAttachedDocument = res;
        let desc = 'Listo para auditoría';
        if (res.file_type === 'pdf') desc = `${res.pages} pág(s) leídas`;
        else if (res.file_type === 'csv') desc = `${res.total_rows} filas estructuradas`;
        else if (res.file_type === 'excel') desc = `${res.sheets?.length || 1} hoja(s) analizadas`;

        if (detailsEl) detailsEl.innerText = `(${desc})`;
        if (iconEl) {
          if (res.file_type === 'pdf') iconEl.innerText = 'picture_as_pdf';
          else if (res.file_type === 'csv' || res.file_type === 'excel') iconEl.innerText = 'table_chart';
          else iconEl.innerText = 'description';
        }
      } else {
        alert('No se pudo procesar el documento: ' + (res.error || 'Formato incompatible'));
        removeAttachedDocument();
      }
    } catch (err) {
      alert('Error de conexión al extraer el documento: ' + err.message);
      removeAttachedDocument();
    }
  });
}

window.removeAttachedDocument = function() {
  currentAttachedDocument = null;
  const fileInput = document.getElementById('chat-file-input');
  if (fileInput) fileInput.value = '';
  const badge = document.getElementById('chat-attached-doc-badge');
  if (badge) {
    badge.classList.add('hidden');
    badge.classList.remove('flex');
  }
};



// Bindeo global para funciones de inicialización
window.initQuickAI = initQuickAI;
window.updateQuickAIScreen = updateQuickAIScreen;
window.appendQuickAIMessage = appendQuickAIMessage;
window.initShortcuts = initShortcuts;
window.initChat = initChat;
window.populateProjectsDropdown = populateProjectsDropdown;
window.loadChatSessions = loadChatSessions;
window.renderChatProjectsTree = renderChatProjectsTree;
window.initChatEditModal = initChatEditModal;
window.initProjectModal = initProjectModal;
window.loadChatHistory = loadChatHistory;
window.appendChatMessage = appendChatMessage;
window.initFileAttachment = initFileAttachment;

export {
  initQuickAI,
  updateQuickAIScreen,
  appendQuickAIMessage,
  initShortcuts,
  initChat,
  populateProjectsDropdown,
  loadChatSessions,
  renderChatProjectsTree,
  initChatEditModal,
  initProjectModal,
  loadChatHistory,
  appendChatMessage,
  initFileAttachment
};
