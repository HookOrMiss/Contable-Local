import os
import subprocess

desktop_dir = os.path.join(os.environ["USERPROFILE"], "Desktop")
project_dir = os.path.dirname(os.path.abspath(__file__))
shortcut_path = os.path.join(desktop_dir, "Aura Vault.lnk")
vbs_path = os.path.join(project_dir, "iniciar_silencioso.vbs")
ico_path = os.path.join(project_dir, "icon.ico")

ps_script = f"""
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut('{shortcut_path}')
$Shortcut.TargetPath = 'wscript.exe'
$Shortcut.Arguments = '"{vbs_path}"'
$Shortcut.WorkingDirectory = '{project_dir}'
$Shortcut.IconLocation = '{ico_path}, 0'
$Shortcut.Description = 'Aura Vault - Finanzas Soberanas y Auditoria con IA Local'
$Shortcut.Save()
"""

ps_file = os.path.join(project_dir, "temp_create_shortcut.ps1")
with open(ps_file, "w", encoding="utf-8") as f:
    f.write(ps_script)

res = subprocess.run(["powershell", "-ExecutionPolicy", "Bypass", "-File", ps_file], capture_output=True, text=True)
if os.path.exists(ps_file):
    os.remove(ps_file)

if os.path.exists(shortcut_path):
    print("Acceso directo creado correctamente en:", shortcut_path)
else:
    print("Error creando acceso directo:", res.stderr)
