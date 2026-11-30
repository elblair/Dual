"""New clothes made from the artist's own lines: cropped versions (cut higher, her hem stroke moved up) and patterns
clipped inside a piece's fill. Writes full-canvas layers to newparts/<name>_{l,f,p}.png and a numbered sample sheet."""
import os, sys
os.environ.setdefault('LAYERS', 'layers2'); os.environ.setdefault('FILLDIR', 'v2fills')
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
import fills2 as F
import export_assets_lib as E  # export_assets.py up to the export itself (make it with: head of export_assets.py)

W, H = F.W, F.H
OUT = 'newparts'; os.makedirs(OUT, exist_ok=True)

def line_and_fill(i):
    if F.painted(i):
        l, m = F.painted_parts(i)
        l = np.array(l)
    else:
        l, m = np.array(E.full(i)), E.fill_mask(i)
    return l, m & ~F.neck_region(i)  # the neck above a collar stays skin, as in the export

def crop(i, cut_up, band, keep_neck=True):
    """Cut the piece `cut_up` px higher: drop everything below the new bottom, move the bottom `band` px of line art
    (the hem, in the artist's stroke) up to it."""
    L, M = line_and_fill(i)
    a = L[..., 3] > 0; ys = np.nonzero(a.any(axis=1))[0]; y1 = ys.max() + 1
    hem = L[y1 - band:y1].copy()
    new = L.copy(); new[y1 - cut_up - band // 3:] = 0
    top = y1 - cut_up - band
    dst = new[top:top + band]
    al = hem[..., 3:4] / 255.0
    dst[...] = (dst * (1 - al) + hem * al).astype(np.uint8)
    dst[..., 3] = np.maximum(new[top:top + band, ..., 3], hem[..., 3])
    M = M.copy(); M[y1 - cut_up - band // 3:] = False
    return new, M

def pattern(kind, M, size=1.0):
    img = Image.new('L', (W, H), 0); d = ImageDraw.Draw(img)
    ys, xs = np.nonzero(M)
    if not len(ys): return M
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    s = int(46 * size)
    if kind == 'stripes':
        for y in range(y0, y1, s): d.rectangle((x0, y, x1, y + s * 0.42), fill=255)
    elif kind == 'dots':
        for r, y in enumerate(range(y0, y1 + s, s)):
            for x in range(x0 + (s // 2 if r % 2 else 0), x1 + s, s): d.ellipse((x - 9, y - 9, x + 9, y + 9), fill=255)
    elif kind == 'gingham':
        for y in range(y0, y1, s): d.rectangle((x0, y, x1, y + s // 2), fill=150)
        for x in range(x0, x1, s): d.rectangle((x, y0, x + s // 2, y1), fill=150)
        arr = np.array(img); hv = np.zeros_like(arr)
        for y in range(y0, y1, s): hv[y:y + s // 2, x0:x1] += 1
        for x in range(x0, x1, s): hv[y0:y1, x:x + s // 2] += 1
        return M & (hv >= 1), M & (hv >= 2)
    elif kind in ('hearts', 'stars'):
        for r, y in enumerate(range(y0, y1 + s * 2, int(s * 1.5))):
            for x in range(x0 + (int(s * .75) if r % 2 else 0), x1 + s, int(s * 1.5)):
                if kind == 'hearts':
                    k = 10; d.ellipse((x - 2 * k, y - k, x, y + k), fill=255); d.ellipse((x, y - k, x + 2 * k, y + k), fill=255)
                    d.polygon([(x - 2 * k + 1, y + 3), (x + 2 * k - 1, y + 3), (x, y + 2.6 * k)], fill=255)
                else:
                    pts = []
                    for t in range(10):
                        rr = 18 if t % 2 == 0 else 8; ang = -np.pi / 2 + t * np.pi / 5
                        pts.append((x + rr * np.cos(ang), y + rr * np.sin(ang)))
                    d.polygon(pts, fill=255)
    return M & (np.array(img) > 0)

def save(name, L, M, P=None, P2=None):
    Image.fromarray(L, 'RGBA').save(f'{OUT}/{name}_l.png')
    Image.fromarray((M * 255).astype(np.uint8)).save(f'{OUT}/{name}_f.png')
    if P is not None: Image.fromarray((P * 255).astype(np.uint8)).save(f'{OUT}/{name}_p.png')
    if P2 is not None: Image.fromarray((P2 * 255).astype(np.uint8)).save(f'{OUT}/{name}_q.png')

def small(arr_or_img):
    im = arr_or_img if isinstance(arr_or_img, Image.Image) else Image.fromarray(arr_or_img)
    return im.crop(E.CROP).resize((E.CW, E.CH), Image.LANCZOS)

def tint(mask, hexs):
    m = small(Image.fromarray((mask * 255).astype(np.uint8)))
    c = Image.new('RGBA', m.size, '#' + hexs); c.putalpha(m); return c

if __name__ == '__main__':
    os.environ['OUTD'] = 'out3'
    from preview_v3 import doll
    PINK, BLUE, MINT, LAV, CREAM, WHITE, YEL = 'f4c2cc', 'c3d9f2', 'bfe3df', 'd7c9ef', 'f7f1e8', 'ffffff', 'fbecb0'
    face = {'body': 'body', 'eyes': 'eyes1', 'brows': 'brows1', 'nose': 'nose1', 'mouth': 'mouth1', 'hair': 'hair1', 'bangs': 'bangs3', 'shoes': 'shoes2'}
    cols = {'skin': 'f6d3bd', 'hair': '6b4f3f', 'eyes': '8fb3de', 'shoes': WHITE, 'bottom': BLUE, 'top': CREAM}
    # name, label, base layer + how, colors (fill, pattern), worn with
    items = []
    tee_c = crop(22, 150, 40); sweater_c = crop(26, 160, 70); shorts = crop(36, 300, 40); capri = crop(36, 150, 40)
    wide_sh = crop(37, 290, 40)
    tee = line_and_fill(22); sweater = line_and_fill(26); hoodie = line_and_fill(24); tank = line_and_fill(27)
    skirt = line_and_fill(41); dress = line_and_fill(33)  # bottom8 (the long skirt), dress1; dress = line_and_fill(33)
    items = [
        ('crop_tee', 'Cropped tee', 'top', tee_c, None, PINK, None),
        ('crop_sweater', 'Cropped sweater', 'top', sweater_c, None, LAV, None),
        ('jean_shorts', 'Jean shorts', 'bottom', shorts, None, BLUE, None),
        ('capris', 'Capris', 'bottom', capri, None, MINT, None),
        ('cutoffs', 'Cutoff shorts', 'bottom', wide_sh, None, YEL, None),
        ('stripe_tee', 'Striped tee', 'top', tee, 'stripes', WHITE, BLUE),
        ('dot_tee', 'Polka-dot tee', 'top', tee, 'dots', PINK, WHITE),
        ('star_sweater', 'Star sweater', 'top', sweater, 'stars', LAV, YEL),
        ('heart_hoodie', 'Heart hoodie', 'top', hoodie, 'hearts', CREAM, PINK),
        ('stripe_tank', 'Striped tank', 'top', tank, 'stripes', MINT, WHITE),
        ('stripe_crop', 'Striped cropped tee', 'top', tee_c, 'stripes', YEL, WHITE),
        ('gingham_shorts', 'Gingham shorts', 'bottom', shorts, 'gingham', WHITE, PINK),
        ('gingham_skirt', 'Gingham skirt', 'bottom', skirt, 'gingham', WHITE, BLUE),
        ('dot_dress', 'Polka-dot dress', 'dress', dress, 'dots', BLUE, WHITE),
        ('star_capris', 'Star capris', 'bottom', capri, 'stars', LAV, WHITE),
    ]
    font = ImageFont.load_default(size=26) if hasattr(ImageFont, 'load_default') else None
    cells = []
    for n, (name, label, slot, (L, M), pat, c1, c2) in enumerate(items, 1):
        P = P2 = None
        if pat == 'gingham': P, P2 = pattern(pat, M)
        elif pat: P = pattern(pat, M)
        save(name, L, M, P, P2)
        parts = dict(face)
        if slot == 'top': parts['bottom'] = 'bottom1'
        if slot == 'bottom': parts['top'] = 'top5'
        c = dict(cols); 
        im = doll(parts, c)
        # the new piece: drawn where its slot would be (tops over bottoms here, both over the body)
        im.alpha_composite(tint(M, c1))
        if P is not None: im.alpha_composite(tint(P, c2 if pat != 'gingham' else c2))
        if P2 is not None:
            darker = ''.join(f'{max(0, int(c2[k:k+2], 16) - 40):02x}' for k in (0, 2, 4))
            im.alpha_composite(tint(P2, darker))
        im.alpha_composite(small(L))
        # bangs/hair over the top again isn't needed for these crops
        body = im.convert('RGB').crop((40, 150, 452, 621))
        im = Image.new('RGB', (body.size[0], body.size[1] + 44), 'white'); im.paste(body, (0, 44))
        dd = ImageDraw.Draw(im); dd.text((12, 8), f'{n}. {label}', fill=(110, 16, 35), font=font)
        cells.append(im)
    w, h = cells[0].size; cn = 5; rows = (len(cells) + cn - 1) // cn
    sheet = Image.new('RGB', (w * cn, h * rows), 'white')
    for k, c in enumerate(cells): sheet.paste(c, ((k % cn) * w, (k // cn) * h))
    sheet.save(sys.argv[1] if len(sys.argv) > 1 else 'outfits.png'); print(sheet.size)


def stubble(mask, density=0.22, seed=3, r=3):
    """Short hair stubble: a fine grain of dots in the hair color, thinning out toward the edges."""
    rng = np.random.default_rng(seed)
    edge = ndi.distance_transform_edt(mask)
    p = np.clip(edge / 25.0, 0, 1) * density
    dots = (rng.random(mask.shape) < p / (r * r)) & mask
    return ndi.binary_dilation(dots, structure=F.disk(r)) & mask


def region_lines(i, region, grow=6):
    """The piece's line art only where it touches `region` (a vest lifted out of the coat)."""
    L, _ = line_and_fill(i)
    keep = ndi.binary_dilation(region, iterations=grow)
    L = L.copy(); L[~keep] = 0
    return L
