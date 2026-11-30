"""New avatar pieces made from the artist's own lines (approved by Ari from new-outfits.png and new-options-2.png):
cropped pieces (her hem stroke moved up), patterns inside a piece's fill (colored with the Pattern picker), the goatee on
its own, the long coat's vest and tie as a piece, a flannel. Writes full-canvas layers to newparts/:
<id>_l.png line art (RGBA), _f.png fill mask, _p.png pattern mask, _b.png colored base (RGBA), _i.png inner mask."""
import os
os.environ.setdefault('LAYERS', 'layers2'); os.environ.setdefault('FILLDIR', 'v2fills')
import json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import fills2 as F
from gen_outfits import crop, line_and_fill, pattern, region_lines

OUT = 'newparts'; os.makedirs(OUT, exist_ok=True)
CROSS = 0.16  # gingham: where the checks cross, the line art adds this much black (a darker shade of the Pattern color)

def mask_img(m): return Image.fromarray((m * 255).astype(np.uint8))

def write(pid, L, M, P=None, cross=None, base=None, inner=None):
    L = L.copy()
    if cross is not None:
        a = (cross * CROSS * 255).astype(np.uint8)
        under = L[..., 3] == 0
        L[under & cross, 3] = a[under & cross]
    Image.fromarray(L, 'RGBA').save(f'{OUT}/{pid}_l.png'); mask_img(M).save(f'{OUT}/{pid}_f.png')
    if P is not None: mask_img(P).save(f'{OUT}/{pid}_p.png')
    if base is not None: Image.fromarray(base, 'RGBA').save(f'{OUT}/{pid}_b.png')
    if inner is not None: mask_img(inner).save(f'{OUT}/{pid}_i.png')

def patterned(pid, LM, kind):
    L, M = LM
    if kind == 'gingham':
        P, X = pattern(kind, M); write(pid, L, M, P, cross=X)
    else:
        write(pid, L, M, pattern(kind, M))

tee, sweater, hoodie, tank = (line_and_fill(i) for i in (22, 26, 24, 27))
tee_c, sweater_c = crop(22, 150, 40), crop(26, 160, 70)
shorts, capri, cutoffs = crop(36, 300, 40), crop(36, 150, 40), crop(37, 290, 40)
skirt, dress = line_and_fill(41), line_and_fill(33)

# (new id, slot): order = picker order, appended after the artist's pieces
NEW = []
def add(pid, slot): NEW.append((pid, slot))
write('crop_tee', *tee_c); add('crop_tee', 'top')
write('crop_sweater', *sweater_c); add('crop_sweater', 'top')
patterned('stripe_tee', tee, 'stripes'); add('stripe_tee', 'top')
patterned('dot_tee', tee, 'dots'); add('dot_tee', 'top')
patterned('star_sweater', sweater, 'stars'); add('star_sweater', 'top')
patterned('heart_hoodie', hoodie, 'hearts'); add('heart_hoodie', 'top')
patterned('stripe_tank', tank, 'stripes'); add('stripe_tank', 'top')
patterned('stripe_crop', tee_c, 'stripes'); add('stripe_crop', 'top')
write('jean_shorts', *shorts); add('jean_shorts', 'bottom')
write('capris', *capri); add('capris', 'bottom')
write('cutoffs', *cutoffs); add('cutoffs', 'bottom')
patterned('gingham_shorts', shorts, 'gingham'); add('gingham_shorts', 'bottom')
patterned('gingham_skirt', skirt, 'gingham'); add('gingham_skirt', 'bottom')
patterned('star_capris', capri, 'stars'); add('star_capris', 'bottom')
patterned('dot_dress', dress, 'dots'); add('dot_dress', 'dress')

# the goatee: the chin part of the mustache-and-goatee piece
gL, gM = line_and_fill(67); gL = gL.copy(); gL[:1380] = 0; gM = gM.copy(); gM[:1380] = False
write('goatee', gL, gM); add('goatee', 'facialHair')

# the long coat's vest, white shirt collar and black tie, worn over a top (jacket slot: the vest takes the Jacket color)
TIE_S = [(1015, 1546), (1015, 1652)]; WHITE_S = [(972, 1521), (1058, 1521), (966, 1594), (1065, 1594)]; VEST_S = [(963, 1808), (1067, 1808)]
tie = F.regions_at(30, TIE_S); shirt = F.regions_at(30, WHITE_S) & ~tie; vest = F.regions_at(30, VEST_S) & ~shirt & ~tie
base = np.zeros((F.H, F.W, 4), np.uint8); base[shirt] = (255, 255, 255, 255); base[tie] = (43, 43, 51, 255)
write('vest_tie', region_lines(30, shirt | tie | vest, grow=5), vest, base=base); add('vest_tie', 'outer')

# flannel: the open jacket in gingham, its shirt underneath in Under the jacket
fL, fM = line_and_fill(25)
fM, fin = F.split_inner(25, fM); fin &= ~F.neck_region(25)
P, X = pattern('gingham', fM, size=0.8)
write('flannel', fL, fM, P, cross=X, inner=fin); add('flannel', 'outer')

# a cute triangle nose, drawn in the artist's line color and width (her noses are line-only)
def triangle_nose():
    S, ox, oy = 4, 960, 1190
    pts = [(1016, 1216), (1000, 1246), (1032, 1246)]
    img = Image.new('L', (120 * S, 80 * S), 0)
    from PIL import ImageDraw
    d = ImageDraw.Draw(img)
    P = [((x - ox) * S, (y - oy) * S) for x, y in pts]
    w = int(4.5 * S)
    for a, b in zip(P, P[1:] + P[:1]):
        d.line([a, b], fill=255, width=w)
    for x, y in P:
        d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255)
    rgba = np.zeros((F.H, F.W, 4), np.uint8)
    rgba[oy:oy + 80, ox:ox + 120, :3] = (33, 40, 42)
    rgba[oy:oy + 80, ox:ox + 120, 3] = np.array(img.resize((120, 80), Image.LANCZOS))
    Image.fromarray(rgba, 'RGBA').save(f'{OUT}/triangle_nose_l.png')
triangle_nose(); add('triangle_nose', 'nose')

json.dump(NEW, open(f'{OUT}/new.json', 'w'))
print(len(NEW), 'new pieces')
