# Avatar art pipeline

The avatar is a paper doll drawn by Ari in Procreate (`Paper_doll_avatar_ver2.psd`, 2048 x 2732, kept outside git because it is
~50 MB; ask Ari for it). Groups: Body, Hair Base, Clothing And Accessories, Mouths, Noses, Eyes, Eyebrows, Bangs. All
pieces are black line art; color comes from a **fill mask** per piece that the app tints.

```
python3 psdparse.py Paper_doll_avatar_ver2.psd layers        # every layer as a cropped PNG + layers/info.json
LAYERS=layers FILLDIR=fills python3 run_all.py               # automatic fill masks (fills2.py): fills/fill_NNN.npy
LAYERS=layers FILLDIR=fills python3 export_assets.py ../../app/assets/avatar ../../app/src/avatar/parts.ts
```
(run from a work folder that holds the scripts; needs Pillow, numpy and scipy).

- Hair uses the silhouette closed off by the hair lines and the body outline, minus the skin. Bangs and clothes use the
  regions whose border is mostly the piece's own lines, never the face.
- **Painted pieces win:** when the artist paints the fill into the piece's own layer (light pixels inside the lines, as in
  ver2 for the pieces the automatic fill got wrong, and the irises), the light pixels become the fill and the dark ones the
  lines. A separate layer named `<layer name> fill` next to a piece also works. Eyes only take a color where the iris is
  painted.
- **Hierarchy (artist's rule):** clothes are colored above the body and hair/bangs above the head, so no body line shows
  through; the automatic fills are closed over the body lines they cover, and the neck above a collar stays skin
  (`neck_region`, applied to every top, jacket and dress). Shoes go under the pants; the mouth goes over a full beard and
  under a mustache (`drawOrder` in `look.ts`). Draw order is `RENDER_ORDER` in `look.ts`.
- **Fixes after the artist's review** are listed by layer index at the top of `run_all.py` (long and short hair filled up to
  the outer line, braids only inside each braid, the basketball as one whole circle, the beard's mouth opening left skin,
  the headscarf kept off the face and cheeks) and `export_assets.py` (the long coat: white collar and tie, the vest in
  "Under the jacket", the coat's back between the legs; the bow dress: the bow in its own "Bow" color; held things in front
  of the hand, with fixed parts baked into `base`: the palette's wood with an empty thumb hole (the paint and brush tip take "Holding"), the phone's
  silver rim (the screen takes "Holding")). The headband is filled up to the forehead. A `second` area has its own picker
  (`secondGroup`): the bow dress's little jacket takes "Jacket", the bucket hat's band and the inside of the cat ears take
  "Hat details".
- **New pieces from the artist's lines** (`gen_new.py` + `gen_outfits.py`, approved by Ari): cropped tops and pants (her
  hem stroke moved up), patterns clipped inside a piece's fill (stripes, dots, stars, hearts, gingham; the `second` area
  in the "Pattern" color, gingham crossings darkened in the line art), the goatee on its own, the long coat's vest and tie
  as a jacket piece, a gingham flannel. They are written to `newparts/` and appended after her pieces in each slot:
  ```
  LAYERS=layers FILLDIR=fills python3 gen_new.py      # before export_assets.py
  ```
- **Colored bases:** `base` images keep their own colors (eye whites, a mouth's teeth and tongue, the coat's white collar
  and black tie, wood, silver); `fill` and `inner` are white masks the app tints.
- **Open mouths** get a colored `base`: white teeth (the top area inside the lips) and a pink tongue (the rest).
- **Eyes** are white with only the iris in the chosen color (`base` = the whites). **Open jackets** (`INNER_LAYERS` in
  `fills2.py`) split off the shirt / vest drawn inside as `inner`, colored with "Under the jacket".
- Avatar colors: lots of choice, soft and pastel-leaning where it can be (artist's notes): `avatarColors` in `theme.ts`.
- Which layer goes in which slot, and which slots take a color, is the `SLOTS` / `COLOR_OF` table in `export_assets.py`.
  Part ids (`hair3`, `top2`, ...) are stored in people's saved looks: append new layers to the end of a slot's list, never
  reorder or remove one.
- The app side: `app/src/avatar/parts.ts` (generated), `look.ts` (slots, order, encoding), `components/AvatarDoll.tsx`,
  the editor `app/avatar.tsx`. Avatar colors are `avatarColors` in `theme.ts`.
