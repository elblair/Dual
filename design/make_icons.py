"""Draws the Dual logo mark ("dot buddies", as in app/src/components/Logo.tsx: two rounded pills, you blue and them
maroon-bright, each with two eyes and a smile) into every icon the app and the web build need.
Run from the repo root: python design/make_icons.py   (needs Pillow). Colors are the brand colors from app/src/theme/theme.ts."""
from PIL import Image, ImageDraw

WHITE = (255, 255, 255, 255)
BLUE, MAROON_BRIGHT = (74, 98, 134, 255), (168, 32, 58, 255)
OUT = 'app/assets/images/'
WEB = 'app/public/'  # the web build serves these (favicon, home-screen icons, manifest)
WEB_ICONS = {'favicon.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'}
SS = 4  # supersampling for smooth edges


def mark(size, scale, bg, colors=(BLUE, MAROON_BRIGHT), face=WHITE):
    """Square canvas, the two buddies centred; `scale` = buddy height as a share of the canvas."""
    s = size * SS
    img = Image.new('RGBA', (s, s), bg)
    d = ImageDraw.Draw(img)
    h = s * scale
    w, gap = h * 14 / 22, h * 3 / 22  # Logo 'lg' is 14 x 22 with a gap of 3
    x0, y0 = (s - (2 * w + gap)) / 2, (s - h) / 2
    for k, color in enumerate(colors):
        x = x0 + k * (w + gap)
        d.rounded_rectangle([x, y0, x + w, y0 + h], w / 2, fill=color)
        if face is None:
            continue
        eye = w * 0.12
        ey = y0 + h * 0.5 + h * 0.04
        for ex in (x + w * 0.34, x + w * 0.66):
            d.ellipse([ex - eye / 2, ey - eye / 2, ex + eye / 2, ey + eye / 2], fill=face)
        sw = w * 0.34
        sy = ey + h * 0.04
        d.arc([x + (w - sw) / 2, sy - sw / 2, x + (w + sw) / 2, sy + sw / 2], 15, 165, fill=face, width=max(2, int(w * 0.07)))
    return img.resize((size, size), Image.LANCZOS)


def save(img, name):
    img.save(OUT + name)
    if name in WEB_ICONS:
        img.save(WEB + name)
    print(name, img.size)


save(mark(1024, 0.46, WHITE), 'icon.png')                  # app icon / iOS home screen (full bleed, iOS rounds it)
save(mark(180, 0.46, WHITE), 'apple-touch-icon.png')
save(mark(192, 0.46, WHITE), 'icon-192.png')
save(mark(512, 0.46, WHITE), 'icon-512.png')
save(mark(512, 0.34, WHITE), 'icon-maskable-512.png')    # extra margin: Android crops maskable icons to a circle
save(mark(48, 0.62, (0, 0, 0, 0)), 'favicon.png')
save(mark(1024, 0.30, (0, 0, 0, 0)), 'android-icon-foreground.png')  # adaptive icon: buddies inside the safe zone
save(Image.new('RGBA', (1024, 1024), WHITE), 'android-icon-background.png')
save(mark(1024, 0.30, (0, 0, 0, 0), colors=(WHITE, WHITE), face=None), 'android-icon-monochrome.png')
save(mark(1024, 0.22, (0, 0, 0, 0)), 'splash-icon.png')  # on a white splash
