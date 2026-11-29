"""Export the avatar parts for the app: per part a line PNG and (if it takes a color) a fill-mask PNG, cropped and scaled,
plus app/src/avatar/parts.ts (positions, slots, requires). Fill layers named '<layer> fill' in the PSD win over auto fills."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import fills2 as F
LAY = F.d; FILLDIR = F.FILLDIR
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

def save(img, name):
    """Crop to the character, scale, crop to content; returns (x, y, w, h) in app canvas pixels."""
    img = img.crop(CROP).resize((CW, CH), Image.LANCZOS)
    bb = img.getchannel('A').getbbox()
    if not bb: return None
    img.crop(bb).save(f'{OUT_IMG}/{name}.png', optimize=True)
    return bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]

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

