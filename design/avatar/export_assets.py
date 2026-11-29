"""Export the avatar parts for the app: per part a line PNG and (if it takes a color) a fill-mask PNG, cropped and scaled,
plus app/src/avatar/parts.ts (positions, slots, requires). Fill layers named '<layer> fill' in the PSD win over auto fills."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import fills2 as F
LAY = F.d; FILLDIR = F.FILLDIR; OUT_IMG = sys.argv[1]; OUT_TS = sys.argv[2]
info = json.load(open(f'{LAY}/info.json')); W, H = info['size']
by = {x['i']: x for x in info['layers']}
CROP = (200, 470, 1840, 2540)   # the character, in PSD pixels
SCALE = 0.3
CW, CH = round((CROP[2] - CROP[0]) * SCALE), round((CROP[3] - CROP[1]) * SCALE)

# slot, PSD layer index; order inside a slot = order in the picker
SLOTS = {
    'hair': [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    'bangs': [113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126],
    'eyes': [97, 98, 99, 100, 101, 102],
    'brows': [109, 105, 106, 107, 108, 110],
    'nose': [91, 92, 93, 94],
    'mouth': [83, 84, 85, 86, 87, 88],
    'top': [22, 24, 26, 21, 20, 27, 28, 29],
    'outer': [25, 23, 30],
    'dress': [33, 31, 35, 34, 32],
    'bottom': [36, 37, 38, 44, 45, 40, 39, 41, 42, 43],
    'shoes': [47, 48, 49, 46, 50, 51],
    'hat': [74, 75, 76, 69, 70, 52, 64],
    'glasses': [60, 61, 62, 65],
    'earrings': [53, 54, 55, 57, 71],
    'piercings': [59, 73, 56, 58],
    'facialHair': [66, 67, 68],
    'freckles': [72],
    'scarf': [63],
    'held': [80, 77, 79, 78],
}
# which slots take a color, and from which picker (hair color is shared by hair, bangs and facial hair)
COLOR_OF = {'hair': 'hair', 'bangs': 'hair', 'facialHair': 'hair', 'eyes': 'eyes', 'top': 'top', 'outer': 'outer',
            'dress': 'dress', 'bottom': 'bottom', 'shoes': 'shoes', 'hat': 'hat', 'scarf': 'scarf', 'held': 'held'}
# glasses (clear lenses), earrings, piercings and freckles are line art only

def full(i):
    x = by[i]; c = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    c.alpha_composite(Image.open(f"{LAY}/{x['file']}"), (x['box'][0], x['box'][1])); return c

# hand-painted fills: a layer named '<name> fill' right next to (above or below) the line layer in the same group
painted = {}
layers = info['layers']
for k, x in enumerate(layers):
    if x['kind'] == 'layer' and x['name'].strip().lower().endswith(' fill') and x.get('file'):
        base = x['name'].strip()[:-5].strip()
        for j in (k + 1, k - 1):
            if 0 <= j < len(layers) and layers[j]['name'].strip() == base and layers[j]['group'] == x['group']:
                painted[layers[j]['i']] = x['i']

def fill_mask(i):
    if i in painted:
        return np.array(full(painted[i]).getchannel('A')) > 40
    if i == 1:
        return np.load(f'{FILLDIR}/fill_skin.npy')
    return np.load(f'{FILLDIR}/fill_{i:03d}.npy')

RES = 2  # images are saved at RES x the canvas units, so pieces stay sharp when the editor zooms in on them
SMALL_RES = 4  # small face pieces are zoomed in the most in the editor's tiles
SMALL = ('eyes', 'brows', 'nose', 'mouth', 'freckles', 'piercings', 'earrings', 'glasses', 'facialHair')
CUR = {'res': RES}

def save(img, name):
    """Crop to the character, scale, crop to content; returns (x, y, w, h) in app canvas pixels (the image itself is RES x)."""
    res = CUR['res']
    img = img.crop(CROP).resize((CW * res, CH * res), Image.LANCZOS)
    bb = img.getchannel('A').getbbox()
    if not bb: return None
    l, t = bb[0] // res * res, bb[1] // res * res  # snap to whole canvas units
    r, b = -(-bb[2] // res) * res, -(-bb[3] // res) * res
    img.crop((l, t, r, b)).save(f'{OUT_IMG}/{name}.png', optimize=True)
    return l // res, t // res, (r - l) // res, (b - t) // res

# Pieces split into more than one color (by layer index, seeds in PSD pixels), after the artist's review
COAT = 30  # outer3, the long coat: white shirt collar and tie, the vest in "Under the jacket", the coat's back between the legs
COAT_WHITE = [(972, 1521), (1058, 1521), (966, 1594), (1065, 1594)]  # the collar points and the shirt beside the tie
COAT_TIE = [(1015, 1546), (1015, 1652)]  # the knot and the tie: black
COAT_VEST = [(963, 1808), (1067, 1808)]
COAT_BACK = [(1015, 2112)]
BOW_DRESS = 35  # dress3: the bow takes its own color
BOW = [(951, 1786), (1079, 1786), (1015, 1791), (986, 1859), (1045, 1859)]
BOLERO = [(862, 1490), (1169, 1490), (785, 1663), (1246, 1663), (655, 1664), (1376, 1664), (709, 1802), (1322, 1802)]
BOLERO_BOTTOM = 1840  # PSD y: below this it is all skirt
# hats with a second color (Hat details): the bucket hat's band, the inside of the cat ears
HAT_DETAIL = {74: [(767, 819), (1264, 819), (1015, 844)],
              76: [(1314, 757), (717, 757), (1305, 804), (725, 804)]}
TEETH, TONGUE = (255, 255, 255), (238, 150, 160)  # an open mouth's inside (fixed, like the line art)
SHIRT, TIE = (255, 255, 255), (43, 43, 51)
PAINT = 79  # held3, brush and palette: the paint and the brush tip take the Holding color, the wood stays wood
PAINT_COLOR = [(1463, 1663), (1561, 1745), (1560, 1884), (504, 1556), (506, 1609)]
THUMB_HOLE = [(1448, 1808)]  # the palette's thumb hole: empty, the hand shows through
PAINT_WOOD = [(1527, 1777), (1435, 1780), (532, 1656), (544, 1682), (550, 1702), (619, 1893)]
WOOD = (226, 196, 152)
PALETTE_X = 1300  # the palette is the part of held3 right of this (PSD x); it sits in front of the hand
PHONE = 78  # held4: a silver rim, the screen (wallpaper) takes the Holding color, in front of the hand
PHONE_SCREEN = [(1502, 1823), (1512, 1792), (1469, 1804)]
SILVER = (200, 204, 212)

os.makedirs(OUT_IMG, exist_ok=True)
entries = []
def part(pid, slot, i, colored):
    CUR['res'] = SMALL_RES if slot in SMALL else RES
    if F.painted(i):  # the artist painted the fill into the layer: dark pixels = lines, light pixels = the area to color
        line_img, m = F.painted_parts(i)
    else:
        line_img, m = full(i), None
    line = save(line_img, f'{pid}_l')
    rec = {'id': pid, 'slot': slot, 'line': line}
    if slot == 'eyes' and m is None:
        colored = False  # eye color only where the artist painted the iris (the automatic fill would color the whole eye)
    def mask_png(mask, name):
        white = Image.new('RGBA', (W, H), (255, 255, 255, 0))
        white.putalpha(Image.fromarray((mask * 255).astype(np.uint8)))
        return save(white, name)
    def colored_png(areas, name):
        rgba = np.zeros((H, W, 4), np.uint8)
        for mask, rgb in areas:
            rgba[mask] = (*rgb, 255)
        return save(Image.fromarray(rgba, 'RGBA'), name)
    if slot == 'eyes' and m is not None:
        # the eye is white everywhere except the iris, which takes the chosen color
        rec['base'] = mask_png(F.eye_white(i) & ~m, f'{pid}_b')
    if slot == 'mouth':
        teeth, tongue = F.mouth_inside(i)
        if teeth.any():
            rec['base'] = colored_png([(teeth, TEETH), (tongue, TONGUE)], f'{pid}_b')
    if colored:
        m = fill_mask(i) if m is None else m
        if slot in ('top', 'outer', 'dress'):
            m = m & ~F.neck_region(i)  # the neck above the collar stays skin
        if i == COAT:
            tie = F.regions_at(i, COAT_TIE); white = F.regions_at(i, COAT_WHITE) & ~tie
            vest = F.regions_at(i, COAT_VEST) & ~white & ~tie
            m = (m | F.regions_at(i, COAT_BACK)) & ~white & ~tie & ~vest & ~F.neck_region(i)
            rec['base'] = colored_png([(white, SHIRT), (tie, TIE)], f'{pid}_b'); rec['inner'] = mask_png(vest, f'{pid}_i')
        elif i == PAINT:
            m = F.regions_at(i, PAINT_COLOR)
            board = F.whole_fill(i, r=10); board[:, :PALETTE_X] = False
            hole = F.regions_at(i, THUMB_HOLE, grow=1)
            rec['base'] = colored_png([((F.regions_at(i, PAINT_WOOD) | board) & ~m & ~hole, WOOD)], f'{pid}_b')
        elif i == PHONE:
            m = F.own_regions_at(i, PHONE_SCREEN[:1])
            rec['base'] = colored_png([(F.whole_fill(i, r=10) & ~m, SILVER)], f'{pid}_b')
        elif i == BOW_DRESS:
            bow = F.regions_at(i, BOW)
            m = m & ~bow
            rec['inner'] = mask_png(bow, f'{pid}_i'); rec['innerGroup'] = 'bow'
            # the little jacket over the dress (puffed sleeves and side panels) takes the Jacket color
            bolero = F.regions_at(i, BOLERO, grow=4)
            bolero = ndi.binary_closing(bolero, structure=F.disk(6)) & m
            bolero[BOLERO_BOTTOM:, :] = False
            m = m & ~bolero
            rec['second'] = mask_png(bolero, f'{pid}_s'); rec['secondGroup'] = 'outer'
        elif i in HAT_DETAIL:
            detail = ndi.binary_closing(F.regions_at(i, HAT_DETAIL[i]), structure=F.disk(8)) & m  # over the head's outline too
            m = m & ~detail
            rec['second'] = mask_png(detail, f'{pid}_s'); rec['secondGroup'] = 'hatDetail'
        elif slot == 'outer':
            # an open jacket: the shirt / vest in the middle gets its own color (Undershirt)
            m, inner = F.split_inner(i, m)
            inner &= ~F.neck_region(i)
            if inner.any():
                rec['inner'] = mask_png(inner, f'{pid}_i')
        rec['fill'] = mask_png(m, f'{pid}_f')
    entries.append(rec)

part('body', 'body', 1, True)
for slot, ids in SLOTS.items():
    for n, i in enumerate(ids, 1):
        part(f'{slot}{n}', slot, i, slot in COLOR_OF)

# Pieces made from the artist's lines by gen_new.py (newparts/), appended after hers in each slot
NEWDIR = os.environ.get('NEWPARTS', 'newparts')
if os.path.exists(f'{NEWDIR}/new.json'):
    def load_mask(p): return np.array(Image.open(p)) > 127
    def white_png(mask, name):
        white = Image.new('RGBA', (W, H), (255, 255, 255, 0))
        white.putalpha(Image.fromarray((mask * 255).astype(np.uint8)))
        return save(white, name)
    for name, slot in json.load(open(f'{NEWDIR}/new.json')):
        CUR['res'] = SMALL_RES if slot in SMALL else RES
        n = len(SLOTS[slot]) + 1
        SLOTS[slot].append(f'new:{name}')
        pid = f'{slot}{n}'
        rec = {'id': pid, 'slot': slot, 'line': save(Image.open(f'{NEWDIR}/{name}_l.png'), f'{pid}_l')}
        if os.path.exists(f'{NEWDIR}/{name}_f.png'):  # line-only pieces (a nose) have no fill
            rec['fill'] = white_png(load_mask(f'{NEWDIR}/{name}_f.png'), f'{pid}_f')
        if os.path.exists(f'{NEWDIR}/{name}_b.png'):
            rec['base'] = save(Image.open(f'{NEWDIR}/{name}_b.png'), f'{pid}_b')
        if os.path.exists(f'{NEWDIR}/{name}_i.png'):
            rec['inner'] = white_png(load_mask(f'{NEWDIR}/{name}_i.png'), f'{pid}_i')
        if os.path.exists(f'{NEWDIR}/{name}_p.png'):
            rec['second'] = white_png(load_mask(f'{NEWDIR}/{name}_p.png'), f'{pid}_s'); rec['secondGroup'] = 'pattern'
        entries.append(rec)

def box(b): return f'{{ x: {b[0]}, y: {b[1]}, w: {b[2]}, h: {b[3]} }}'
lines = ['/* Generated by design/avatar/export_assets.py from the Procreate file (Paper_doll_avatar_ver2.psd). Do not edit by hand. */',
         "import type { ImageSourcePropType } from 'react-native';", '',
         'export interface Box { x: number; y: number; w: number; h: number }',
         '/** line = the line art; fill = tinted with the slot color; base = drawn white under the fill (the whites of the eyes);',
         ' *  inner = tinted with the Under the jacket color (the shirt / vest in an open jacket) or innerGroup. base can be colored (an open mouth). */',
         'export interface Part {',
         '  id: string;', '  slot: string;', '  line: Box;', '  lineSrc: ImageSourcePropType;',
         '  fill?: Box;', '  fillSrc?: ImageSourcePropType;', '  base?: Box;', '  baseSrc?: ImageSourcePropType;',
         '  inner?: Box;', '  innerSrc?: ImageSourcePropType;', '  /** The color picker for inner when it is not Under the jacket (a bow). */', '  innerGroup?: string;',
         '  /** A second colored area with its own picker (the little jacket over the bow dress). */',
         '  second?: Box;', '  secondSrc?: ImageSourcePropType;', '  secondGroup?: string;', '}', '',
         f'/** The avatar canvas, in the same units as every Box. */',
         f'export const CANVAS = {{ w: {CW}, h: {CH} }};', '',
         'export const PARTS: Record<string, Part> = {']
for e in entries:
    s = f"  {e['id']}: {{ id: '{e['id']}', slot: '{e['slot']}', line: {box(e['line'])}, lineSrc: require('../../assets/avatar/{e['id']}_l.png')"
    if e.get('fill'):
        s += f", fill: {box(e['fill'])}, fillSrc: require('../../assets/avatar/{e['id']}_f.png')"
    if e.get('base'):
        s += f", base: {box(e['base'])}, baseSrc: require('../../assets/avatar/{e['id']}_b.png')"
    if e.get('inner'):
        s += f", inner: {box(e['inner'])}, innerSrc: require('../../assets/avatar/{e['id']}_i.png')"
    if e.get('innerGroup'):
        s += f", innerGroup: '{e['innerGroup']}'"
    if e.get('second'):
        s += f", second: {box(e['second'])}, secondSrc: require('../../assets/avatar/{e['id']}_s.png'), secondGroup: '{e['secondGroup']}'"
    lines.append(s + ' },')
lines += ['};', '']
lines.append('/** Part ids per slot, in picker order. */')
lines.append('export const SLOT_PARTS: Record<string, string[]> = {')
for slot, ids in SLOTS.items():
    lines.append(f"  {slot}: [{', '.join(repr(f'{slot}{n}') for n in range(1, len(ids) + 1))}],")
lines += ['};', '']
lines.append('/** Which color picker tints a slot (hair color is shared by hair, bangs and facial hair). */')
lines.append('export const COLOR_OF: Record<string, string> = {')
lines.append("  body: 'skin',")
for s, c in COLOR_OF.items(): lines.append(f"  {s}: '{c}',")
lines += ['};', '']
open(OUT_TS, 'w').write('\n'.join(lines).replace('"', "'"))
print(len(entries), 'parts;', 'painted fills:', painted, 'canvas', CW, CH)
