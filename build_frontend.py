import re
import os

def extract_main_inner(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    # Extraer lo que hay dentro de <main ...> ... </main>
    match = re.search(r'<main[^>]*>(.*?)</main>', content, re.DOTALL)
    if match:
        inner = match.group(1).strip()
        # Envolver en un div con id de tab
        return inner
    return ""

def build():
    dashboard_inner = extract_main_inner('code&images/Dashboard/code.html')
    cuentas_inner = extract_main_inner('code&images/Cuentas/code.html')
    inversiones_inner = extract_main_inner('code&images/Inversiones/code.html')
    chat_inner = extract_main_inner('code&images/Chat/code.html')

    # Base HTML template con Tailwind, Fonts y Material Symbols
    html = f"""<!DOCTYPE html>
<html class="dark" lang="es">
<head>
  <meta charset="utf-8"/>
  <meta content="width=device-width, initial-scale=1.0" name="viewport"/>
  <title>Aura Vault • Sovereign Finance Desktop</title>
  <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" rel="stylesheet"/>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@100..900&family=JetBrains+Mono:wght@100..900&display=swap" rel="stylesheet"/>
  <style>
    @layer base {{
      html, body {{ margin: 0; padding: 0; }}
      body {{ overscroll-behavior: none; user-select: none; }}
      main > :first-child {{ margin-top: 0 !important; }}
      main > :last-child {{ margin-bottom: 0 !important; }}
    }}
    ::-webkit-scrollbar {{ width: 6px; height: 6px; }}
    ::-webkit-scrollbar-track {{ background: #0f131c; }}
    ::-webkit-scrollbar-thumb {{ background: #262a34; border-radius: 4px; }}
    ::-webkit-scrollbar-thumb:hover {{ background: #31353f; }}
    .hidden {{ display: none !important; }}
    .tab-content {{ animation: fadeIn 0.18s ease-in-out; }}
    @keyframes fadeIn {{
      from {{ opacity: 0; transform: translateY(3px); }}
      to {{ opacity: 1; transform: translateY(0); }}
    }}
  </style>
  <script src="https://cdn.tailwindcss.com"></script>
  <script id="tailwind-config">
    tailwind.config = {{
      darkMode: "class",
      theme: {{
        extend: {{
          colors: {{
            "on-surface-variant": "#bbcabf",
            "inverse-surface": "#dfe2ef",
            "on-secondary": "#3c0091",
            "surface-variant": "#31353f",
            "surface-container-high": "#262a34",
            "surface-dim": "#0f131c",
            "tertiary-fixed": "#c4e7ff",
            "primary": "#4edea3",
            "error": "#ffb4ab",
            "outline": "#86948a",
            "on-secondary-fixed-variant": "#5516be",
            "on-error-container": "#ffdad6",
            "surface-tint": "#4edea3",
            "secondary": "#d0bcff",
            "primary-fixed-dim": "#4edea3",
            "primary-fixed": "#6ffbbe",
            "on-primary-fixed-variant": "#005236",
            "on-tertiary-fixed": "#001e2c",
            "secondary-container": "#571bc1",
            "on-background": "#dfe2ef",
            "tertiary": "#7bd0ff",
            "background": "#0f131c",
            "on-secondary-container": "#c4abff",
            "on-primary-container": "#00422b",
            "inverse-primary": "#006c49",
            "on-primary-fixed": "#002113",
            "surface-container": "#1c1f29",
            "surface": "#0f131c",
            "on-error": "#690005",
            "on-primary": "#003824",
            "tertiary-fixed-dim": "#7bd0ff",
            "on-tertiary-container": "#003e55",
            "secondary-fixed-dim": "#d0bcff",
            "surface-container-lowest": "#0a0e17",
            "surface-container-highest": "#31353f",
            "tertiary-container": "#19aee8",
            "surface-bright": "#353943",
            "on-tertiary": "#00354a",
            "on-surface": "#dfe2ef",
            "inverse-on-surface": "#2c303a",
            "on-tertiary-fixed-variant": "#004c69",
            "error-container": "#93000a",
            "secondary-fixed": "#e9ddff",
            "primary-container": "#10b981",
            "outline-variant": "#3c4a42",
            "on-secondary-fixed": "#23005c",
            "surface-container-low": "#181b25"
          }},
          borderRadius: {{
            "DEFAULT": "0.125rem",
            "lg": "0.25rem",
            "xl": "0.5rem",
            "full": "0.75rem"
          }},
          spacing: {{
            "space-sm": "0.5rem",
            "space-xs": "0.25rem",
            "space-xl": "2.5rem",
            "margin-desktop": "2.5rem",
            "gutter-desktop": "2rem",
            "gutter": "1.25rem",
            "margin": "1rem",
            "space-lg": "1.5rem",
            "space-md": "1rem"
          }},
          fontFamily: {{
            "label-mono-lg": ["JetBrains Mono"],
            "label-mono-sm": ["JetBrains Mono"],
            "headline-lg": ["Geist"],
            "display-hero-mobile": ["Geist"],
            "body-sm": ["Geist"],
            "body-md": ["Geist"],
            "display-hero": ["Geist"],
            "headline-lg-mobile": ["Geist"],
            "headline-md": ["Geist"],
            "label-caps": ["Geist"],
            "headline-sm": ["Geist"],
            "body-lg": ["Geist"]
          }},
          fontSize: {{
            "label-mono-lg": ["14px", {{ lineHeight: "20px", letterSpacing: "-0.01em", fontWeight: "500" }}],
            "label-mono-sm": ["11px", {{ lineHeight: "16px", letterSpacing: "0.04em", fontWeight: "500" }}],
            "headline-lg": ["32px", {{ lineHeight: "40px", letterSpacing: "-0.02em", fontWeight: "500" }}],
            "display-hero-mobile": ["36px", {{ lineHeight: "44px", letterSpacing: "-0.02em", fontWeight: "600" }}],
            "body-sm": ["12px", {{ lineHeight: "18px", letterSpacing: "0.01em", fontWeight: "400" }}],
            "body-md": ["14px", {{ lineHeight: "22px", letterSpacing: "0em", fontWeight: "400" }}],
            "display-hero": ["56px", {{ lineHeight: "64px", letterSpacing: "-0.03em", fontWeight: "600" }}],
            "headline-lg-mobile": ["24px", {{ lineHeight: "32px", letterSpacing: "-0.015em", fontWeight: "500" }}],
            "headline-md": ["20px", {{ lineHeight: "28px", letterSpacing: "-0.01em", fontWeight: "500" }}],
            "label-caps": ["11px", {{ lineHeight: "14px", letterSpacing: "0.08em", fontWeight: "600" }}],
            "headline-sm": ["16px", {{ lineHeight: "24px", letterSpacing: "-0.005em", fontWeight: "500" }}],
            "body-lg": ["16px", {{ lineHeight: "26px", letterSpacing: "0em", fontWeight: "400" }}]
          }}
        }}
      }}
    }};
  </script>
  <!-- TradingView Widget Script -->
  <script type="text/javascript" src="https://s3.tradingview.com/tv.js"></script>
</head>
<body class="bg-surface font-body-md text-on-surface antialiased flex h-screen overflow-hidden">

  <!-- SIDEBAR NAVEGACIÓN -->
  <aside class="fixed left-0 top-0 h-full w-72 bg-surface-container-lowest/90 backdrop-blur-xl z-50 flex flex-col justify-between p-space-md border-r border-outline-variant/30">
    <div class="flex flex-col gap-space-lg">
      <!-- Logo Brand -->
      <div class="flex items-center gap-space-sm px-space-xs">
        <div class="flex items-center justify-center w-9 h-9 rounded-xl bg-primary/10 border border-primary/30 text-primary">
          <span class="material-symbols-outlined text-[24px]">account_balance</span>
        </div>
        <div class="flex flex-col">
          <span class="font-headline-sm text-headline-sm text-on-surface tracking-tight font-medium">Aura Vault</span>
          <span class="font-label-caps text-label-caps text-primary uppercase tracking-wider">Sovereign Finance</span>
        </div>
      </div>

      <!-- Links de Pestañas -->
      <nav class="flex flex-col gap-space-xs" id="nav-tabs">
        <a class="nav-tab-btn flex items-center gap-space-sm px-space-md py-space-sm transition-all bg-surface-container-high text-primary font-medium rounded-xl cursor-pointer" data-tab="dashboard">
          <span class="material-symbols-outlined text-[20px]">grid_view</span>
          <span class="font-body-md text-body-md">Dashboard</span>
        </a>
        <a class="nav-tab-btn flex items-center gap-space-sm px-space-md py-space-sm rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all cursor-pointer" data-tab="inversiones">
          <span class="material-symbols-outlined text-[20px]">monitoring</span>
          <span class="font-body-md text-body-md">Inversiones</span>
        </a>
        <a class="nav-tab-btn flex items-center gap-space-sm px-space-md py-space-sm rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all cursor-pointer" data-tab="cuentas">
          <span class="material-symbols-outlined text-[20px]">account_balance_wallet</span>
          <span class="font-body-md text-body-md">Cuentas & Gastos</span>
        </a>
        <a class="nav-tab-btn flex items-center justify-between px-space-md py-space-sm rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all cursor-pointer" data-tab="chat">
          <div class="flex items-center gap-space-sm">
            <span class="material-symbols-outlined text-[20px] text-secondary">neurology</span>
            <span class="font-body-md text-body-md">Chat IA Local</span>
          </div>
          <span class="font-label-mono-sm text-label-mono-sm px-space-xs py-0.5 rounded-full bg-secondary-container text-on-secondary-container">AURA 8B</span>
        </a>
      </nav>
    </div>

    <!-- Status Hardware & IA Local -->
    <div class="flex flex-col gap-space-md">
      <div class="bg-surface-container-low rounded-xl p-space-sm flex flex-col gap-space-xs border border-outline-variant/30">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <span id="ollama-status-dot" class="h-2 w-2 rounded-full bg-primary animate-pulse"></span>
            <span class="font-label-caps text-label-caps text-on-surface font-semibold uppercase tracking-wider">IA Local Offline</span>
          </div>
          <span id="ollama-privacy-badge" class="font-label-mono-sm text-label-mono-sm text-primary bg-on-primary-container/40 px-1.5 py-0.5 rounded-full">100% Privado</span>
        </div>
        <div class="flex flex-col">
          <span id="ollama-model-name" class="font-label-mono-sm text-label-mono-sm text-on-surface truncate font-semibold">Ollama: aura-finance:8b</span>
          <span class="font-body-sm text-body-sm text-on-surface-variant">RTX 5060 8GB VRAM • Zero Cloud</span>
        </div>
      </div>

      <div class="flex flex-col gap-space-xs">
        <button id="btn-open-quick-ai-sidebar" class="flex items-center justify-between px-space-md py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface transition-all border border-outline-variant/40 group">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-secondary text-[20px] group-hover:scale-110 transition-transform">bolt</span>
            <span class="font-body-sm text-body-sm font-medium">Quick AI</span>
          </div>
          <kbd class="font-label-mono-sm text-label-mono-sm bg-surface-container-high px-1.5 py-0.5 rounded text-on-surface-variant">Alt+Q</kbd>
        </button>

        <div class="flex items-center justify-between px-space-sm py-space-xs rounded-xl bg-surface-container-low">
          <div class="flex items-center gap-space-sm">
            <div class="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm">
              A
            </div>
            <div class="flex flex-col">
              <span class="font-body-sm text-body-sm text-on-surface font-medium truncate w-24">Alejandro</span>
              <span class="font-label-mono-sm text-label-mono-sm text-on-surface-variant">Bóveda Privada</span>
            </div>
          </div>
          <span class="material-symbols-outlined text-[18px] text-primary">verified_user</span>
        </div>
      </div>
    </div>
  </aside>

  <!-- CONTENIDO PRINCIPAL -->
  <div class="pl-72 flex-1 flex flex-col h-screen overflow-hidden">
    <!-- Topbar Header -->
    <header class="h-16 bg-surface/80 backdrop-blur-xl z-40 flex items-center justify-between px-gutter-desktop border-b border-outline-variant/30 flex-shrink-0">
      <div class="flex items-center gap-space-sm">
        <span class="material-symbols-outlined text-primary text-[20px]">shield</span>
        <span class="font-label-mono-sm text-label-mono-sm text-on-surface-variant tracking-wider uppercase">Bóveda Cifrada Local • Memoria Zero-Cloud</span>
      </div>
      <div class="flex items-center gap-space-md">
        <!-- Quick AI Search Bar Trigger -->
        <div id="topbar-search-btn" class="flex items-center gap-space-xs px-space-sm py-1.5 rounded-xl bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer border border-outline-variant/20 hover:border-primary/40">
          <span class="material-symbols-outlined text-[18px] text-primary">search</span>
          <span class="font-body-sm text-body-sm hidden md:inline">Consultar a la IA o buscar patrimonio...</span>
          <kbd class="font-label-mono-sm text-label-mono-sm bg-surface-container-high px-1.5 py-0.5 rounded text-on-surface-variant">/</kbd>
        </div>

        <!-- Botón Acción Rápida: Nuevo Movimiento -->
        <button id="btn-open-tx-modal" class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-on-primary hover:bg-primary-fixed transition-all font-body-sm text-body-sm font-medium shadow-sm">
          <span class="material-symbols-outlined text-[18px]">add</span>
          <span>Nuevo Movimiento</span>
        </button>

        <!-- Botón Quick AI flotante en cabecera -->
        <button id="btn-topbar-quick-ai" title="Abrir Asistente Rápido (Alt+Q)" class="p-2 text-secondary hover:text-primary hover:bg-surface-container rounded-xl transition-colors border border-outline-variant/30">
          <span class="material-symbols-outlined text-[20px]">psychology_alt</span>
        </button>
      </div>
    </header>

    <!-- Scrollable Main Container -->
    <main class="flex-1 overflow-y-auto bg-surface px-gutter-desktop py-space-lg">
      <!-- TAB 1: DASHBOARD -->
      <section id="tab-dashboard" class="tab-content">
        {dashboard_inner}
      </section>

      <!-- TAB 2: INVERSIONES -->
      <section id="tab-inversiones" class="tab-content hidden">
        {inversiones_inner}
      </section>

      <!-- TAB 3: CUENTAS -->
      <section id="tab-cuentas" class="tab-content hidden">
        {cuentas_inner}
      </section>

      <!-- TAB 4: CHAT IA LOCAL -->
      <section id="tab-chat" class="tab-content hidden">
        {chat_inner}
      </section>
    </main>
  </div>

  <!-- MODAL: NUEVA TRANSACCIÓN (INGRESO / GASTO) -->
  <div id="modal-transaction" class="fixed inset-0 bg-surface-container-lowest/80 backdrop-blur-md z-50 flex items-center justify-center p-4 hidden">
    <div class="bg-surface-container-low border border-outline-variant/50 rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col gap-4">
      <div class="flex items-center justify-between">
        <h3 class="font-headline-sm text-on-surface font-semibold flex items-center gap-2">
          <span class="material-symbols-outlined text-primary">add_card</span>
          Nuevo Movimiento
        </h3>
        <button id="btn-close-tx-modal" class="text-on-surface-variant hover:text-on-surface">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>

      <form id="form-transaction" class="flex flex-col gap-3">
        <div class="flex gap-2">
          <button type="button" id="tx-type-expense" class="flex-1 py-2 rounded-xl bg-error/20 text-error border border-error/40 font-medium text-sm transition-all">Gasto</button>
          <button type="button" id="tx-type-income" class="flex-1 py-2 rounded-xl bg-surface-container text-on-surface-variant hover:text-on-surface font-medium text-sm transition-all">Ingreso</button>
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-label-caps text-on-surface-variant">Importe (€)</label>
          <input type="number" step="0.01" id="tx-amount" required placeholder="0.00" class="bg-surface-container border border-outline-variant/50 rounded-xl px-3 py-2 text-on-surface font-headline-sm focus:outline-none focus:border-primary"/>
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-label-caps text-on-surface-variant">Cuenta Destino / Origen</label>
          <select id="tx-account" class="bg-surface-container border border-outline-variant/50 rounded-xl px-3 py-2 text-on-surface focus:outline-none focus:border-primary">
            <!-- Rellenado dinámicamente con las cuentas -->
          </select>
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-label-caps text-on-surface-variant">Categoría</label>
          <input type="text" id="tx-category" required placeholder="Nómina, Vivienda, Alimentación, Ocio..." class="bg-surface-container border border-outline-variant/50 rounded-xl px-3 py-2 text-on-surface focus:outline-none focus:border-primary"/>
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-label-caps text-on-surface-variant">Concepto / Descripción</label>
          <input type="text" id="tx-desc" placeholder="Supermercado Mercadona, Alquiler..." class="bg-surface-container border border-outline-variant/50 rounded-xl px-3 py-2 text-on-surface focus:outline-none focus:border-primary"/>
        </div>

        <button type="submit" class="mt-2 py-2.5 rounded-xl bg-primary text-on-primary font-medium text-sm hover:bg-primary-fixed transition-all flex items-center justify-center gap-2">
          <span class="material-symbols-outlined text-[18px]">check</span>
          Guardar en Bóveda
        </button>
      </form>
    </div>
  </div>

  <!-- DRAWER: QUICK AI FLOTANTE (Consciente de la Pantalla Activa) -->
  <div id="quick-ai-drawer" class="fixed right-0 top-0 bottom-0 w-96 bg-surface-container-low/95 backdrop-blur-2xl z-50 border-l border-outline-variant/40 shadow-2xl flex flex-col justify-between transform translate-x-full transition-transform duration-300 ease-in-out">
    <div class="flex flex-col h-full">
      <!-- Drawer Header -->
      <div class="p-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-lowest/60">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-secondary/15 flex items-center justify-center text-secondary">
            <span class="material-symbols-outlined text-[20px]">bolt</span>
          </div>
          <div class="flex flex-col">
            <span class="font-headline-sm text-sm font-semibold text-on-surface flex items-center gap-1.5">
              Quick AI FinLLM
              <span id="quick-ai-screen-badge" class="font-label-mono-sm text-[10px] px-1.5 py-0.2 rounded-full bg-secondary-container text-on-secondary-container">Dashboard</span>
            </span>
            <span class="font-body-sm text-[11px] text-on-surface-variant">Inferencia local • Sin persistencia</span>
          </div>
        </div>
        <button id="btn-close-quick-ai" class="text-on-surface-variant hover:text-on-surface p-1 rounded-lg">
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      <!-- Quick AI Conversation Stream -->
      <div id="quick-ai-messages" class="flex-1 p-4 overflow-y-auto flex flex-col gap-3 font-body-sm">
        <div class="bg-surface-container p-3 rounded-xl border border-outline-variant/30 text-on-surface-variant">
          <p class="text-xs leading-relaxed text-on-surface">
            💡 <strong>Asistente rápido de pantalla</strong>. Pregúntame sobre tus números actuales, distribución de cartera, o cálculos rápidos sin abrir un chat largo.
          </p>
        </div>
      </div>

      <!-- Quick Chips según Pantalla -->
      <div id="quick-ai-chips" class="px-4 py-2 flex flex-wrap gap-1.5 border-t border-outline-variant/20 bg-surface-container-lowest/40">
        <!-- Renderizado dinámico según pantalla -->
      </div>

      <!-- Quick AI Input Bar -->
      <div class="p-3 border-t border-outline-variant/30 bg-surface-container-lowest/70">
        <form id="form-quick-ai" class="flex items-center gap-2">
          <input type="text" id="input-quick-ai" placeholder="Pregunta rápida..." class="flex-1 bg-surface-container border border-outline-variant/40 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-secondary"/>
          <button type="submit" class="p-2 rounded-xl bg-secondary text-on-secondary hover:bg-secondary-fixed transition-colors">
            <span class="material-symbols-outlined text-[18px]">send</span>
          </button>
        </form>
      </div>
    </div>
  </div>

  <!-- JAVASCRIPT PRINCIPAL -->
  <script src="/js/app.js"></script>
</body>
</html>
"""

    with open('frontend/index.html', 'w', encoding='utf-8') as f:
        f.write(html)
    print("frontend/index.html generated successfully!")

if __name__ == "__main__":
    build()
