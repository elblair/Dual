import re, sys
from PIL import Image, ImageDraw
import os; D = os.environ.get('OUTD', 'out2')
ts = open(f'{D}/parts.ts').read()
P = {}
SIZE = {}
for line in ts.splitlines():
    m = re.match(r"\s+(\w+): \{ id: '\w+', slot: '(\w+)'", line)
    if not m: continue
    rec = {'slot': m.group(2)}
    for key in ('line', 'fill', 'base', 'inner', 'second'):
        mm = re.search(key + r": \{ x: (\d+), y: (\d+), w: (\d+), h: (\d+) \}", line)
        if mm:
            rec[key] = (int(mm.group(1)), int(mm.group(2)))
            SIZE[(m.group(1), key)] = (int(mm.group(3)), int(mm.group(4)))
    g = re.search(r"innerGroup: '(\w+)'", line)
    if g: rec['innerGroup'] = g.group(1)
    g2 = re.search(r"secondGroup: '(\w+)'", line)
    if g2: rec['secondGroup'] = g2.group(1)
    P[m.group(1)] = rec
ORDER = ['body','hair','shoes','bottom','top','dress','outer','scarf','held','freckles','facialHair','mouth','nose','eyes','brows','piercings','earrings','glasses','bangs','hat']
OVER_MOUTH = ('facialHair1', 'facialHair2')
CF = {'body':'skin','hair':'hair','bangs':'hair','facialHair':'hair','eyes':'eyes','top':'top','outer':'outer','dress':'dress','bottom':'bottom','shoes':'shoes','hat':'hat','scarf':'scarf','held':'held'}
SUFFIX = {'l': 'line', 'f': 'fill', 'b': 'base', 'i': 'inner', 's': 'second'}
def load(path):
    im = Image.open(path).convert('RGBA')
    name = os.path.basename(path)[:-4]
    pid, suf = name.rsplit('_', 1)
    w, h = SIZE.get((pid, SUFFIX[suf]), (im.width, im.height))
    return im.resize((w, h), Image.LANCZOS)
RES = int(os.environ.get('RES', '1'))
def tint(path, hexs):
    im = load(path); col = Image.new('RGBA', im.size, '#'+hexs); col.putalpha(im.getchannel('A')); return col
def doll(parts, COL):
    c = Image.new('RGBA', (492, 621), (255,255,255,255))
    order = list(ORDER)
    if parts.get('facialHair') in OVER_MOUTH:
        order.remove('facialHair'); order.insert(order.index('mouth') + 1, 'facialHair')
    for slot in order:
        pid = parts.get(slot)
        if not pid: continue
        r = P[pid]; g = CF.get(slot)
        if 'base' in r: c.alpha_composite(load(f'{D}/img/{pid}_b.png'), r['base'])
        if 'fill' in r and g in COL: c.alpha_composite(tint(f'{D}/img/{pid}_f.png', COL[g]), r['fill'])
        if 'inner' in r: c.alpha_composite(tint(f'{D}/img/{pid}_i.png', COL[r.get('innerGroup', 'inner')]), r['inner'])
        if 'second' in r: c.alpha_composite(tint(f'{D}/img/{pid}_s.png', COL[r['secondGroup']]), r['second'])
        c.alpha_composite(load(f'{D}/img/{pid}_l.png'), r['line'])
    return c
if __name__ == '__main__':
    COL = {'skin':'f6d3bd','hair':'6b4f3f','eyes':'8fb3de','top':'f4c2cc','outer':'c3d9f2','dress':'d7c9ef','bottom':'bfe3df','shoes':'fbecb0','hat':'cfe8c4','scarf':'c3d9f2','held':'eaa6b6','inner':'fbecb0','bow':'f2c9e2','hatDetail':'f4c2cc','pattern':'ffffff'}
    base = {'body':'body','eyes':'eyes1','brows':'brows1','nose':'nose1','mouth':'mouth1'}
    cells = []
    for pid, r in P.items():
        slot = r['slot']
        if pid == 'body' or slot in ('brows','nose','mouth'): continue
        parts = dict(base); parts[slot] = pid
        if slot == 'bangs': parts['hair'] = 'hair1'
        if slot in ('bottom', 'top'): parts['shoes'] = 'shoes4'
        im = doll(parts, COL).crop((40, 0, 452, 621)).resize((206, 310))
        ImageDraw.Draw(im).text((4,4), pid, fill=(200,0,0,255)); cells.append(im)
    cols = 14; rows = (len(cells)+cols-1)//cols
    sheet = Image.new('RGB', (206*cols, 310*rows), 'white')
    for k,c in enumerate(cells): sheet.paste(c.convert('RGB'), ((k%cols)*206, (k//cols)*310))
    sheet.save(sys.argv[2]); print(sheet.size)
