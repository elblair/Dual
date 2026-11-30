import json, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
import fills2 as F
# Pieces the general rules get wrong (by layer index in layers/info.json; names repeat across groups), fixed after the
# artist's review
HULL_HAIR = {8: 25, 5: 10}        # long straight hair (hair6), short hair (hair3): fill up to the outer line (gap size)
STRAND_HAIR = (17,)               # braids (hair15): only inside each braid
WHOLE = (77,)                     # the basketball (held2): one whole circle in front of the hand
HOLE_SEEDS = {68: [(1015, 1340)]}  # the full beard's mouth opening: skin, the mouth is drawn in it
FACE_FREE = (64,)                 # the headscarf (hat7): never on the face or the cheeks
BAND = (69,)                      # the headband (hat4): the whole band up to the head, never on the head

def work(i):
    g = F.by[i]['group'].strip(); name = i
    if name in HULL_HAIR:
        m = F.hair_hull(i, r=HULL_HAIR[name])
    elif name in STRAND_HAIR:
        m = F.strand_fill(i)
    elif name in FACE_FREE:
        m = F.whole_fill(i, r=8) & ~F.opening(i) & ~F.jaw_lines(i)
    elif name in BAND:
        m = F.whole_fill(i, r=8) & ~F.opening(i)
    elif name in WHOLE:
        m = F.whole_fill(i, r=40)
    elif g == 'Hair Base':
        m, r = F.hair_fill(i); m = m | F.ratio_fill(i)
    elif g == 'Clothing And Accessories':
        neckwear = F.by[i]['name'] in ('Layer 105', 'Layer 106')  # the scarf and the hood cover the neck
        m = F.ratio_fill(i) | F.silhouette_fill(i, keep_neck=neckwear)
    else:
        m = F.ratio_fill(i)
    if name not in STRAND_HAIR + WHOLE + tuple(HULL_HAIR) + FACE_FREE + BAND:
        m = F.ndi.binary_closing(m, structure=F.disk(9))
    if name in HOLE_SEEDS:
        m &= ~F.regions_at(i, HOLE_SEEDS[name])
    np.save(f'{F.FILLDIR}/fill_{i:03d}.npy', m); return i, int(m.sum())
if __name__ == '__main__':
    only = [int(a) for a in sys.argv[1:]]
    ids = [x['i'] for x in F.info['layers'] if x['kind']=='layer' and x.get('file') and x['group'].strip() in ('Hair Base','Clothing And Accessories','Bangs','Eyes') and not F.painted(x['i'])]
    if only: ids = [i for i in ids if i in only]
    with ProcessPoolExecutor(4) as ex:
        for i, n in ex.map(work, ids): print(i, n, flush=True)
