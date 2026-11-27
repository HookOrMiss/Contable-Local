// =========================================================================
// MÓDULO DE GESTIÓN DE COPIAS DE SEGURIDAD FÍSICAS (SQLITE)
// =========================================================================

export async function openBackupsModal() {
  const modal = document.getElementById('modal-backups');
  if (modal) {
    modal.classList.remove('hidden');
    await loadBackupsList();
  }
}

export function closeBackupsModal() {
  const modal = document.getElementById('modal-backups');
  if (modal) {
    modal.classList.add('hidden');
  }
}

export async function loadBackupsList() {
  const tbody = document.getElementById('backups-table-body');
  const countBadge = document.getElementById('backups-count-badge');
  const lastBackupLabel = document.getElementById('backups-last-label');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-xs text-on-surface-variant font-mono">Cargando copias de seguridad...</td></tr>';

  try {
    const res = await fetch('/api/system/backups');
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Error al obtener copias');

    const backups = data.backups || [];
    if (countBadge) countBadge.innerText = `${backups.length} disponibles`;

    if (backups.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center py-6 text-xs text-on-surface-variant">No hay copias disponibles en database/backups/.</td></tr>';
      if (lastBackupLabel) lastBackupLabel.innerText = 'Sin copias registradas';
      return;
    }

    if (lastBackupLabel) {
      lastBackupLabel.innerText = `${backups[0].filename} (${backups[0].size_kb} KB • ${backups[0].modified})`;
    }

    // Actualizar badge en el header si existe
    const topBadge = document.getElementById('top-backup-badge');
    if (topBadge && backups[0]) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const isToday = backups[0].modified.startsWith(todayStr);
      topBadge.innerText = isToday ? `Backup: Hoy (${backups[0].modified.slice(11, 16)})` : `Backup: ${backups[0].modified.slice(5, 10)}`;
    }

    tbody.innerHTML = '';
    backups.forEach(b => {
      const tr = document.createElement('tr');
      tr.className = "hover:bg-surface-container-high/40 transition-colors text-xs border-b border-outline-variant/30";
      const tag = b.is_manual ?
        '<span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-primary/15 text-primary border border-primary/30">Manual</span>' :
        '<span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-surface-container text-on-surface-variant border border-outline-variant/60">Automático</span>';

      tr.innerHTML = `
        <td class="py-2.5 px-3 whitespace-nowrap">${tag}</td>
        <td class="py-2.5 px-3 font-mono font-medium text-on-surface truncate max-w-[200px]" title="${b.filename}">${b.filename}</td>
        <td class="py-2.5 px-3 font-mono text-on-surface-variant whitespace-nowrap">${b.size_kb} KB</td>
        <td class="py-2.5 px-3 font-mono text-on-surface-variant whitespace-nowrap">${b.modified}</td>
        <td class="py-2.5 px-3 text-right whitespace-nowrap">
          <div class="flex items-center justify-end gap-1.5">
            <button onclick="restoreSelectedBackup('${b.filename}')" class="p-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 text-[11px] font-medium flex items-center gap-1 cursor-pointer" title="Restaurar base de datos desde esta copia">
              <span class="material-symbols-outlined text-[14px]">settings_backup_restore</span>
              <span>Restaurar</span>
            </button>
            <a href="/api/system/backup/download/${b.filename}" download="${b.filename}" class="p-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/50 text-[11px] flex items-center gap-1 cursor-pointer" title="Descargar archivo .db">
              <span class="material-symbols-outlined text-[14px]">download</span>
            </a>
            ${b.is_manual ? `
            <button onclick="deleteSelectedBackup('${b.filename}')" class="p-1 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors cursor-pointer" title="Eliminar copia">
              <span class="material-symbols-outlined text-[15px]">delete</span>
            </button>` : ''}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-xs text-error font-mono">${err.message}</td></tr>`;
  }
}

export async function createManualBackup() {
  const btn = document.getElementById('btn-create-manual-backup');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/system/backup', { method: 'POST' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'No se pudo crear la copia');
    if (window.showToast) window.showToast(`Copia creada: ${data.filename} (${data.size_kb} KB)`, 'success');
    await loadBackupsList();
  } catch (err) {
    if (window.showToast) window.showToast(`Error al crear copia: ${err.message}`, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

export async function restoreSelectedBackup(filename) {
  const confirmMsg = `¿Deseas restaurar la base de datos desde "${filename}"?\n\nSe generará automáticamente un punto de seguridad previo para proteger tus datos actuales.`;
  if (!confirm(confirmMsg)) return;

  try {
    const res = await fetch('/api/system/backup/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Fallo al restaurar');

    alert(`¡Base de datos restaurada con éxito!\n\nPunto de seguridad creado: ${data.safety_backup || 'OK'}\nLa página se recargará para refrescar saldos y movimientos.`);
    window.location.reload();
  } catch (err) {
    alert(`Error al restaurar: ${err.message}`);
  }
}

export async function deleteSelectedBackup(filename) {
  if (!confirm(`¿Eliminar la copia de seguridad "${filename}"?`)) return;
  try {
    const res = await fetch(`/api/system/backup/${encodeURIComponent(filename)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'No se pudo eliminar');
    if (window.showToast) window.showToast(`Copia ${filename} eliminada`, 'info');
    await loadBackupsList();
  } catch (err) {
    if (window.showToast) window.showToast(`Error: ${err.message}`, 'error');
  }
}

window.openBackupsModal = openBackupsModal;
window.closeBackupsModal = closeBackupsModal;
window.createManualBackup = createManualBackup;
window.restoreSelectedBackup = restoreSelectedBackup;
window.deleteSelectedBackup = deleteSelectedBackup;
