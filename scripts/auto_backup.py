"""
Script de Backup Automático Rotativo de Bóveda Contable.
Permite ejecutar copias de seguridad automáticas rotativas de forma manual,
programada (Windows Task Scheduler) o desde otros servicios.
"""
import os
import sys

# Asegurar path raíz
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from database.db import create_backup, list_backups

def run():
    print("Iniciando copia de seguridad rotativa de la Bóveda Contable...")
    res = create_backup(manual=False)
    if res.get("success"):
        if res.get("created"):
            print(f"Copia creada exitosamente: {res.get('filename')} ({res.get('size_kb')} KB)")
        else:
            print(f"Información: {res.get('message', 'Copia al día.')}")
    else:
        print(f"Error al generar copia: {res.get('error')}")

    print("\nCopias de seguridad disponibles:")
    for b in list_backups():
        tag = "[MANUAL]" if b.get("is_manual") else "[AUTO]  "
        print(f" - {tag} {b['filename']} | {b['size_kb']} KB | {b['modified']}")

if __name__ == "__main__":
    run()
