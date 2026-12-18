# Generuje ikony i ekran startowy (uruchamiane lokalnie, wyniki są w repozytorium).
import math, os
from PIL import Image, ImageDraw, ImageFont

NAVY = (11, 15, 29)
CREAM = (241, 232, 210)
AMBER = (255, 179, 71)
TEAL = (102, 217, 200)
SS = 4  # supersampling

def draw_symbol(d, cx, cy, S, bg=None):
    """S = promień bezpiecznego koła (większy = większy symbol)."""
    # planeta
    pr = S * 0.34
    px, py = cx - S * 0.12, cy + S * 0.14
    # orbita: elipsa obrócona, apogeum w prawym górnym rogu
    ang = math.radians(-32)
    a, b = S * 0.95, S * 0.42
    ox, oy = px + S * 0.28, py - S * 0.12   # środek elipsy przesunięty (ognisko = planeta)
    def pt(deg):
        t = math.radians(deg)
        x, y = a * math.cos(t), b * math.sin(t)
        return (ox + x * math.cos(ang) - y * math.sin(ang), oy + x * math.sin(ang) + y * math.cos(ang))
    w = max(2, int(S * 0.06))
    back = [pt(i) for i in range(180, 361, 2)]
    front = [pt(i) for i in range(0, 181, 2)]
    d.line(back, fill=AMBER, width=w, joint='curve')
    d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=CREAM)
    d.line(front, fill=AMBER, width=w, joint='curve')
    # punkt apogeum
    t = math.radians(0)
    x, y = a * math.cos(t), b * math.sin(t)
    X = ox + x * math.cos(ang) - y * math.sin(ang)
    Y = oy + x * math.sin(ang) + y * math.cos(ang)
    r = S * 0.1
    d.ellipse([X - r, Y - r, X + r, Y + r], fill=TEAL, outline=NAVY, width=max(1, int(S * 0.03)))

def render(size, mode):
    big = size * SS
    img = Image.new('RGBA', (big, big), NAVY + (255,) if mode != 'fg' else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = big / 2
    if mode == 'fg':      # warstwa adaptacyjna 108dp, bezpieczna strefa ~ 66%
        S = big * 0.30
    elif mode == 'round':
        S = big * 0.36
    else:
        S = big * 0.40
    draw_symbol(d, c, c, S)
    img = img.resize((size, size), Image.LANCZOS)
    if mode == 'round':
        m = Image.new('L', (size * SS, size * SS), 0)
        ImageDraw.Draw(m).ellipse([0, 0, size * SS - 1, size * SS - 1], fill=255)
        m = m.resize((size, size), Image.LANCZOS)
        img.putalpha(m)
    return img

dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
out = 'assets/android'
for name, k in dens.items():
    render(int(48 * k), 'square').save(f'{out}/ic_launcher-{name}.png')
    render(int(48 * k), 'round').save(f'{out}/ic_launcher_round-{name}.png')
    render(int(108 * k), 'fg').save(f'{out}/ic_launcher_foreground-{name}.png')

# ekran startowy
W, H = 720, 1600
sp = Image.new('RGB', (W * 2, H * 2), NAVY)
d = ImageDraw.Draw(sp)
draw_symbol(d, W, H * 0.9, W * 0.5)
font = None
for path in ['/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSansMono-Bold.ttf']:
    if os.path.exists(path):
        font = ImageFont.truetype(path, 110); break
if font:
    txt = 'APOGEUM'
    # rozstrzelone litery
    sp_w = sum(d.textlength(ch, font=font) for ch in txt) + 40 * (len(txt) - 1)
    x = W - sp_w / 2
    for ch in txt:
        d.text((x, H * 1.28), ch, font=font, fill=AMBER)
        x += d.textlength(ch, font=font) + 40
sp = sp.resize((W, H), Image.LANCZOS)
sp.save(f'{out}/splash.png')
print('ok')
