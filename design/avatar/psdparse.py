"""Minimal PSD layer reader (8-bit RGB): writes each layer as a cropped RGBA PNG plus info.json with group paths."""
import json, struct, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
f = open(src, 'rb')
def u8(): return struct.unpack('>B', f.read(1))[0]
def u16(): return struct.unpack('>H', f.read(2))[0]
def i16(): return struct.unpack('>h', f.read(2))[0]
def u32(): return struct.unpack('>I', f.read(4))[0]
def i32(): return struct.unpack('>i', f.read(4))[0]

assert f.read(4) == b'8BPS'
ver = u16(); f.read(6); nch = u16(); H = u32(); W = u32(); depth = u16(); mode = u16()
assert ver == 1 and depth == 8, (ver, depth)
f.seek(u32(), 1)  # color mode data
f.seek(u32(), 1)  # image resources
lm_len = u32(); lm_start = f.tell()
li_len = u32()
count = abs(i16())
layers = []
for _ in range(count):
    top, left, bottom, right = i32(), i32(), i32(), i32()
    chans = [(i16(), u32()) for _ in range(u16())]
    assert f.read(4) == b'8BIM'
    blend = f.read(4).decode('latin1'); opacity = u8(); clip = u8(); flags = u8(); f.read(1)
    extra = u32(); end = f.tell() + extra
    f.seek(u32(), 1)  # mask
    f.seek(u32(), 1)  # blending ranges
    n = u8(); name = f.read(n).decode('latin1', 'replace'); f.seek((4 - (n + 1) % 4) % 4, 1)
    divider = None
    while f.tell() < end:
        sig = f.read(4); key = f.read(4).decode('latin1'); ln = u32(); data = f.read(ln)
        if ln % 2: pass
        if key == 'luni':
            k = struct.unpack('>I', data[:4])[0]; name = data[4:4 + 2 * k].decode('utf-16-be')
        elif key in ('lsct', 'lsdk'):
            divider = struct.unpack('>I', data[:4])[0]
    f.seek(end)
    layers.append(dict(name=name, box=(left, top, right, bottom), chans=chans, blend=blend, opacity=opacity,
                       clip=clip, hidden=bool(flags & 2), divider=divider))
# channel image data
for L in layers:
    l, t, r, b = L['box']; w, h = r - l, b - t
    planes = {}
    for cid, ln in L['chans']:
        start = f.tell(); comp = u16()
        cw, ch = (w, h)
        if cid == -2:  # user mask: own size, skip
            f.seek(start + ln); continue
        if w > 0 and h > 0:
            if comp == 0:
                raw = f.read(cw * ch)
                planes[cid] = Image.frombytes('L', (cw, ch), raw)
            elif comp == 1:
                f.seek(2 * ch, 1)
                data = f.read(ln - 2 - 2 * ch)
                planes[cid] = Image.frombytes('L', (cw, ch), data, 'packbits', 'L')
            else:
                raise SystemExit(f'compression {comp} not supported')
        f.seek(start + ln)
    L['planes'] = planes

# group paths: PSD lists bottom-to-top; a divider 3 opens (from the bottom) a group end marker, 1/2 is the group header.
path, info = [], []
for idx, L in enumerate(layers):
    d = L['divider']
    if d == 3:
        path.append('?'); continue
    if d in (1, 2):
        if path: path.pop()
        info.append(dict(i=idx, name=L['name'], kind='group', group='/'.join(path), hidden=L['hidden']))
        # fix the '?' placeholders of members later
        for x in info:
            if x.get('pending') == len(path) + 1:
                x['group'] = '/'.join(path + [L['name']]) ; x.pop('pending')
        continue
    p = L['planes']
    l, t, r, b = L['box']
    rec = dict(i=idx, name=L['name'], kind='layer', box=L['box'], blend=L['blend'], opacity=L['opacity'], clip=L['clip'], hidden=L['hidden'])
    if '?' in path:
        rec['pending'] = len(path)
    rec['group'] = '/'.join(x for x in path if x != '?')
    if r > l and b > t and all(c in p for c in (0, 1, 2)):
        a = p.get(-1, Image.new('L', (r - l, b - t), 255))
        img = Image.merge('RGBA', (p[0], p[1], p[2], a))
        bb = a.getbbox()
        if bb:
            img = img.crop(bb)
            rec['box'] = (l + bb[0], t + bb[1], l + bb[2], t + bb[3])
            img.save(f'{out}/{idx:03d}.png')
            rec['file'] = f'{idx:03d}.png'
    info.append(rec)
json.dump(dict(size=(W, H), layers=info), open(f'{out}/info.json', 'w'), indent=1)
for x in info:
    print(x['i'], x['kind'], repr(x['name']), x.get('group'), x.get('box'), 'hidden' if x['hidden'] else '', x.get('blend'), x.get('opacity'), 'clip' if x.get('clip') else '')
