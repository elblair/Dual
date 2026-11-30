"""Fill masks, v2: hair uses the silhouette (everything the hair lines + body outline close off, minus the skin), with
growing gap-closing until it stops leaking; bangs and clothes use the 'border is mostly my lines' rule, never the face."""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import os
d = os.environ.get('LAYERS', 'layers'); FILLDIR = os.environ.get('FILLDIR', '.'); info = json.load(open(f'{d}/info.json')); W, H = info['size']
by = {x['i']: x for x in info['layers']}
def alpha(i):
    x = by[i]; a = np.zeros((H, W), bool)
    im = np.array(Image.open(f"{d}/{x['file']}").getchannel('A')) > 60
    l, t, r, b = x['box']; a[t:b, l:r] = im; return a
body = alpha(1)

def painted(i):
    """True when the artist painted the fill into the layer itself (lots of light, opaque pixels)."""
    x = by[i]; im = np.array(Image.open(f"{d}/{x['file']}"))
    a = im[..., 3] > 200; lum = im[..., :3].mean(axis=2)
    return a.sum() > 0 and (a & (lum > 200)).sum() / a.sum() > 0.15 and (a & (lum > 200)).sum() > 500
FACE_SEEDS = [(1016, 1120), (1016, 1300)]  # between the eyes, chin (x, y)
NECK_SEED = (1015, 1470)  # the neck between chin and shoulders: skin, never clothes (except scarves and hoods)
disk = lambda r: (lambda y, x: x * x + y * y <= r * r)(*np.ogrid[-r:r + 1, -r:r + 1])

def holes(lines, r):
    closed = ndi.binary_closing(lines, structure=disk(r)) if r else lines
    closed = ndi.binary_dilation(closed, iterations=2)
    return ndi.binary_fill_holes(closed) & ~closed, closed

skin_inside, _ = holes(body, 0)
skin = ndi.binary_dilation(skin_inside, iterations=2)
np.save(f'{FILLDIR}/fill_skin.npy', ndi.binary_dilation(skin_inside, iterations=3))

def hair_fill(i):
    part = alpha(i)
    best = None
    for r in (4, 10, 18, 28):
        inside, closed = holes(part | body, r)
        area = (inside & ~skin).sum()
        best = (r, inside & ~skin)
        if area > 0.15 * part.sum() * 10 / max(1, r):  # got something substantial
            pass
        # stop once the silhouette is reasonably large compared to the line extent box
        l, t, rr, b = by[i]['box']
        if area > 0.25 * (rr - l) * (b - t):
            break
    m = best[1]
    m = ndi.binary_opening(m, structure=disk(3))
    return ndi.binary_dilation(m, iterations=3), best[0]

def ratio_fill(i, threshold=0.5, gap=3):
    part = alpha(i)
    closed = ndi.binary_dilation(part | body, iterations=gap)
    lab, n = ndi.label(~closed)
    outside = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    face = {lab[y, x] for x, y in FACE_SEEDS}
    partd = ndi.binary_dilation(part, iterations=5); bodyd = ndi.binary_dilation(body, iterations=5)
    objs = ndi.find_objects(lab)
    mask = np.zeros((H, W), bool)
    for k in range(1, n + 1):
        if k in outside or k in face or objs[k - 1] is None: continue
        sl = objs[k - 1]
        sl = tuple(slice(max(0, s.start - 8), s.stop + 8) for s in sl)
        reg = lab[sl] == k
        if reg.sum() < 300: continue
        ring = ndi.binary_dilation(reg, iterations=6) & ~reg
        on_part = (ring & partd[sl]).sum(); on_body = (ring & bodyd[sl] & ~partd[sl]).sum()
        if on_part / max(1, on_part + on_body) >= threshold:
            mask[sl] |= reg
    # close the thin gaps where a body line runs under the piece, so the body never shows through it
    mask = ndi.binary_closing(mask, structure=disk(9))
    return ndi.binary_dilation(mask, iterations=3)

if __name__ == '__main__':
    for i in [int(a) for a in sys.argv[1:]]:
        g = by[i]['group'].strip()
        if g == 'Hair Base':
            m, r = hair_fill(i); print(i, g, 'r', r, int(m.sum()))
        else:
            m = ratio_fill(i); print(i, g, int(m.sum()))
        np.save(f'{FILLDIR}/fill_{i:03d}.npy', m)


def painted_parts(i):
    """For a layer with the fill painted in: (line RGBA on the full canvas, fill mask) - dark pixels are the line art,
    light ones the area to color."""
    x = by[i]; im = np.array(Image.open(f"{d}/{x['file']}")).astype(np.float32)
    l, t, r, b = x['box']
    a = im[..., 3] / 255; lum = im[..., :3].mean(axis=2)
    dark = np.clip((190 - lum) / 120, 0, 1)
    line = np.zeros((H, W, 4), np.uint8)
    line[t:b, l:r, :3] = np.clip(im[..., :3] * (lum[..., None] < 190), 0, 255).astype(np.uint8)
    line[t:b, l:r, 3] = (a * dark * 255).astype(np.uint8)
    fill = np.zeros((H, W), bool)
    fill[t:b, l:r] = (a > 0.5) & (lum > 110)
    fill = ndi.binary_closing(fill, structure=disk(4))
    fill = ndi.binary_dilation(fill, iterations=3)
    return Image.fromarray(line, 'RGBA'), fill


def silhouette_fill(i, r=6, keep_neck=False):
    """Everything inside the piece's own outline (its lines alone, small gaps closed), minus the face; catches the strips
    between a sleeve and the arm that the border rule leaves out."""
    part = alpha(i)
    closed = ndi.binary_closing(part, structure=disk(r))
    inside = ndi.binary_fill_holes(closed)
    face = np.zeros((H, W), bool)
    lab, n = ndi.label(~ndi.binary_dilation(body, iterations=3))
    for x, y in FACE_SEEDS:
        if lab[y, x]:
            face |= lab == lab[y, x]
    if not keep_neck:
        # the neck region as the piece + body lines cut it
        lab2, _ = ndi.label(~ndi.binary_dilation(part | body, iterations=3))
        x, y = NECK_SEED
        if lab2[y, x]:
            face |= ndi.binary_dilation(lab2 == lab2[y, x], iterations=4)
    return inside & ~face


def eye_white(i):
    """The whole eye shape (inside its outline), drawn white under the painted iris."""
    part = alpha(i)
    inside = ndi.binary_fill_holes(ndi.binary_closing(part, structure=disk(4)))
    return ndi.binary_dilation(inside & ~part, iterations=2)


INNER_BAND = 75  # px either side of the body's centre line: what an open jacket shows in the middle


# Open jackets drawn with a shirt / vest inside (by PSD layer name). Any other jacket's middle is skin, so it is dropped.
INNER_LAYERS = ('Layer 67', 'Layer 72')


def split_inner(i, mask):
    """For open jackets: the regions of the fill in the middle (shirt, vest, tie) as their own mask, the rest the jacket."""
    part = alpha(i)
    lab, n = ndi.label(mask & ~ndi.binary_dilation(part, iterations=2))
    inner = np.zeros_like(mask)
    for k, sl in enumerate(ndi.find_objects(lab), 1):
        if sl is None: continue
        reg = lab[sl] == k
        cy, cx = ndi.center_of_mass(reg)
        cx += sl[1].start
        if abs(cx - 1015) < INNER_BAND:
            inner[sl] |= reg
    inner = ndi.binary_dilation(inner, iterations=3) & mask
    if by[i]['name'] not in INNER_LAYERS:
        return mask & ~inner, np.zeros_like(mask)
    return mask & ~inner, inner


def regions_at(i, seeds, grow=3):
    """The areas closed off by the piece's lines (and the body's) that contain these points, grown under the lines."""
    lab, _ = ndi.label(~ndi.binary_dilation(alpha(i) | body, iterations=2))
    m = np.zeros((H, W), bool)
    for x, y in seeds:
        if lab[y, x]:
            m |= lab == lab[y, x]
    return ndi.binary_dilation(m, iterations=grow)


def neck_region(i):
    """The neck above a piece's collar (closed off by the collar and the neck lines): skin, never clothes. Empty when the
    piece leaves the neck open all the way (a halter, a strapless top), so nothing big is ever cut."""
    lab, _ = ndi.label(~ndi.binary_dilation(alpha(i) | body, iterations=3))
    x, y = NECK_SEED
    if not lab[y, x] or (lab == lab[y, x]).sum() > 30000:
        return np.zeros((H, W), bool)
    return ndi.binary_dilation(lab == lab[y, x], iterations=5)


def face_region():
    """The whole face inside the head outline, cheek swirls included: a hat never colors any of it."""
    lab, _ = ndi.label(~ndi.binary_dilation(body, iterations=3))
    face = np.zeros((H, W), bool)
    for x, y in FACE_SEEDS:
        if lab[y, x]:
            face |= lab == lab[y, x]
    return ndi.binary_dilation(ndi.binary_fill_holes(ndi.binary_dilation(face, iterations=5)), iterations=1)


def whole_fill(i, r=14):
    """Everything inside the piece's outline, ignoring the lines that cross it (a ball over a hand)."""
    return ndi.binary_dilation(ndi.binary_fill_holes(ndi.binary_closing(alpha(i), structure=disk(r))), iterations=1)


def mouth_inside(i):
    """An open mouth's inside: (teeth, tongue). The top area is the teeth, the rest the tongue; empty for closed mouths."""
    part = alpha(i)
    inside = ndi.binary_fill_holes(ndi.binary_closing(part, structure=disk(2))) & ~part
    lab, n = ndi.label(inside)
    regs = [(ndi.center_of_mass(lab == k)[0], k) for k in range(1, n + 1) if (lab == k).sum() > 40]
    teeth = np.zeros((H, W), bool); tongue = np.zeros((H, W), bool)
    for rank, (_, k) in enumerate(sorted(regs)):
        (teeth if rank == 0 else tongue)[...] |= lab == k
    return ndi.binary_dilation(teeth, iterations=2), ndi.binary_dilation(tongue, iterations=2) & ~teeth


def hair_hull(i, r=25, pad=80):
    """Long hair: everything the hair's outer line closes off against the body (the strip around the head, the hair beside
    the shoulders, the strand ends joined), minus the body itself, which is drawn over it."""
    l, t, rr, b = by[i]['box']
    l, t = max(0, l - pad), max(0, t - pad); rr, b = min(W, rr + pad), min(H, b + pad)
    solid = ndi.binary_fill_holes(body)[t:b, l:rr]
    part = alpha(i)[t:b, l:rr]
    hull = ndi.binary_fill_holes(ndi.binary_closing(part | solid, structure=disk(r)))
    m = np.zeros((H, W), bool)
    m[t:b, l:rr] = hull & ~ndi.binary_erosion(solid, iterations=3)
    return m


def strand_fill(i, r=4):
    """Braids and thin strands: only the inside of each strand's own lines."""
    part = alpha(i)
    return ndi.binary_dilation(ndi.binary_fill_holes(ndi.binary_closing(part, structure=disk(r))) & ~part, iterations=2)


def opening(i):
    """The face inside a hood's or headscarf's own opening line (cheek swirls included): skin, never the scarf."""
    lab, _ = ndi.label(~ndi.binary_dilation(alpha(i) | body, iterations=2))
    m = np.zeros((H, W), bool)
    for x, y in FACE_SEEDS:
        if lab[y, x]:
            m |= lab == lab[y, x]
    return ndi.binary_dilation(ndi.binary_fill_holes(ndi.binary_dilation(m, iterations=4)), iterations=1)


def without_body(m, grow=4):
    """A held thing behind the hand: the hand (and its outline) stays on top."""
    return m & ~ndi.binary_dilation(ndi.binary_fill_holes(body), iterations=grow)


def jaw_lines(i):
    """The head's own lines that close off a hood's face opening (the jaw and chin): kept visible over the scarf."""
    return body & ndi.binary_dilation(opening(i), iterations=4)


def own_regions_at(i, seeds, grow=3):
    """Like regions_at, but closed off by the piece's own lines only (a phone screen over the hand)."""
    lab, _ = ndi.label(~ndi.binary_dilation(alpha(i), iterations=2))
    m = np.zeros((H, W), bool)
    for x, y in seeds:
        if lab[y, x]:
            m |= lab == lab[y, x]
    return ndi.binary_dilation(m, iterations=grow)
