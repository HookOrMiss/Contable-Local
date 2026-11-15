import os
from PIL import Image, ImageDraw

def generate_aura_icon():
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 1. Fondo Cuadrado Redondeado
    margin = 24
    radius = 110
    bg_color = (15, 19, 28, 255) # #0f131c
    draw.rounded_rectangle(
        [(margin, margin), (size - margin, size - margin)],
        radius=radius,
        fill=bg_color,
        outline=(56, 189, 248, 120), # Borde cian sutil
        width=4
    )

    # 2. Resplandor Interno (Glow)
    for i in range(1, 12):
        alpha = int(140 / i)
        draw.rounded_rectangle(
            [(margin + i, margin + i), (size - margin - i, size - margin - i)],
            radius=radius - i,
            outline=(78, 222, 163, alpha), # Neon emerald glow
            width=2
        )

    # 3. Escudo / Bóveda Geométrica Central
    cx, cy = size // 2, size // 2
    # Vértices del escudo protector
    shield_pts = [
        (cx, cy - 140),          # Pico superior
        (cx + 120, cy - 80),      # Esquina sup-der
        (cx + 120, cy + 30),      # Lateral der
        (cx, cy + 150),          # Punta inferior
        (cx - 120, cy + 30),      # Lateral izq
        (cx - 120, cy - 80),      # Esquina sup-izq
    ]
    # Relleno del escudo con degradado tonal
    draw.polygon(shield_pts, fill=(20, 26, 38, 240), outline=(78, 222, 163, 255), width=6)

    # 4. Núcleo Bóveda: Cerradura Cuántica / Diamante Central en Estilo 'A'
    diamond_outer = [
        (cx, cy - 85),
        (cx + 65, cy + 20),
        (cx, cy + 90),
        (cx - 65, cy + 20)
    ]
    draw.polygon(diamond_outer, fill=(30, 41, 59, 255), outline=(56, 189, 248, 255), width=5)

    # Barra horizontal de la "A" de Aura
    draw.line([(cx - 45, cy + 20), (cx + 45, cy + 20)], fill=(78, 222, 163, 255), width=6)

    # Punto central de la Bóveda (Quantum Core)
    core_r = 16
    draw.ellipse(
        [(cx - core_r, cy - 5 - core_r), (cx + core_r, cy - 5 + core_r)],
        fill=(78, 222, 163, 255),
        outline=(255, 255, 255, 255),
        width=2
    )

    # Rayo hacia el vértice inferior
    draw.line([(cx, cy + 20), (cx, cy + 70)], fill=(56, 189, 248, 255), width=4)

    # Guardar en rutas del proyecto
    assets_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend", "assets")
    os.makedirs(assets_dir, exist_ok=True)

    png_path = os.path.join(assets_dir, "icon.png")
    ico_path = os.path.join(assets_dir, "icon.ico")
    root_ico_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icon.ico")

    img.save(png_path, format="PNG")
    # Generar multi-size ICO
    icon_sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    img.save(ico_path, format="ICO", sizes=icon_sizes)
    img.save(root_ico_path, format="ICO", sizes=icon_sizes)

    print(f"Iconos generados exitosamente:\n- {png_path}\n- {ico_path}\n- {root_ico_path}")

if __name__ == "__main__":
    generate_aura_icon()
