import sys
import os
import time
import socket
import threading
import asyncio
from aiohttp import web

# En Windows, fijar ID explícito de modelo de aplicación para que la barra de tareas
# muestre el icono propio de Aura Vault en lugar del icono genérico de Python
if sys.platform == "win32":
    try:
        import ctypes
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("auravault.contable.local.1.0")
    except Exception:
        pass

from server import create_app
from database.db import init_db

HOST = "127.0.0.1"
PORT = 5892

def is_port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex((HOST, port)) == 0

def run_server():
    """Ejecuta el servidor aiohttp local en segundo plano."""
    init_db()
    app = create_app()
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    
    runner = web.AppRunner(app)
    loop.run_until_complete(runner.setup())
    site = web.TCPSite(runner, HOST, PORT)
    loop.run_until_complete(site.start())
    loop.run_forever()

def launch_pywebview():
    """Lanzador nativo con PyWebView (Edge WebView2), maximizado al inicio con icono."""
    import webview
    webview.settings['ALLOW_DOWNLOADS'] = True

    try:
        import webview.platforms.edgechromium as ec
        orig_new_window = ec.EdgeChrome.on_new_window_request
        def safe_on_new_window_request(self, sender, args):
            uri = str(args.get_Uri() or "")
            if not uri or uri.startswith("about:") or uri.startswith("javascript:"):
                args.set_Handled(True)
                return
            orig_new_window(self, sender, args)
        ec.EdgeChrome.on_new_window_request = safe_on_new_window_request
    except Exception:
        pass

    icon_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icon.ico")
    window = webview.create_window(
        title="Aura Vault • Finanzas Soberanas",
        url=f"http://{HOST}:{PORT}",
        width=1440,
        height=920,
        min_size=(1024, 680),
        fullscreen=True,
        resizable=True,
        background_color="#0f131c"
    )
    webview.start(debug=False, icon=icon_path if os.path.exists(icon_path) else None)

def launch_pyside():
    """Lanzador de respaldo con PySide6 QWebEngine maximizado."""
    from PySide6.QtWidgets import QApplication, QMainWindow
    from PySide6.QtWebEngineWidgets import QWebEngineView
    from PySide6.QtCore import QUrl
    from PySide6.QtGui import QColor, QIcon

    icon_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icon.ico")

    class AuraDesktopWindow(QMainWindow):
        def __init__(self):
            super().__init__()
            self.setWindowTitle("Aura Vault • Finanzas Soberanas")
            if os.path.exists(icon_path):
                self.setWindowIcon(QIcon(icon_path))
            palette = self.palette()
            palette.setColor(self.backgroundRole(), QColor("#0f131c"))
            self.setPalette(palette)
            self.browser = QWebEngineView()
            self.browser.setUrl(QUrl(f"http://{HOST}:{PORT}"))
            self.setCentralWidget(self.browser)

    qt_app = QApplication(sys.argv)
    qt_app.setStyle("Fusion")
    if os.path.exists(icon_path):
        qt_app.setWindowIcon(QIcon(icon_path))
    win = AuraDesktopWindow()
    win.showFullScreen()
    sys.exit(qt_app.exec())

def launch_edge_app():
    """Lanzador nativo en modo aplicación mediante Microsoft Edge con ventana aislada."""
    import subprocess
    edge_candidates = [
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        "msedge"
    ]
    for ep in edge_candidates:
        if os.path.exists(ep) or ep == "msedge":
            try:
                proc = subprocess.Popen([ep, f"--app=http://{HOST}:{PORT}", "--start-fullscreen"])
                proc.wait()
                return True
            except Exception:
                pass
    return False

def main():
    # 1. Asegurar base de datos inicializada
    init_db()

    # 2. Arrancar servidor local si no está corriendo
    if not is_port_in_use(PORT):
        server_thread = threading.Thread(target=run_server, daemon=True)
        server_thread.start()

        for _ in range(30):
            if is_port_in_use(PORT):
                break
            time.sleep(0.1)

    # 3. Lanzar ventana nativa maximizada con PyWebView (o Edge App / PySide6 de respaldo)
    try:
        launch_pywebview()
    except Exception as e:
        print(f"[Aura] PyWebView no disponible o falló ({e}), intentando modo Edge App...")
        if not launch_edge_app():
            print("[Aura] Edge App no disponible, usando motor PySide6 Qt...")
            launch_pyside()

if __name__ == "__main__":
    main()
