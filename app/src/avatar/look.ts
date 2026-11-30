import { PARTS, SLOT_PARTS } from './parts';

/** A place on the avatar that holds one part (or none, when optional). Part ids come from parts.ts. */
export type Slot =
  | 'body' | 'hair' | 'bangs' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'freckles' | 'facialHair'
  | 'top' | 'outer' | 'dress' | 'bottom' | 'shoes'
  | 'hat' | 'glasses' | 'earrings' | 'piercings' | 'scarf' | 'held';

/** A color picker. Hair color is shared by hair, bangs and facial hair. */
export type ColorGroup = 'skin' | 'hair' | 'eyes' | 'top' | 'outer' | 'inner' | 'dress' | 'bow' | 'hatDetail' | 'pattern' | 'bottom' | 'shoes' | 'hat' | 'scarf' | 'held';

export interface Look {
  parts: Partial<Record<Slot, string>>;
  /** Hex without '#'. */
  colors: Partial<Record<ColorGroup, string>>;
}

/**
 * Bottom to top (the artist's hierarchy): the body, then clothes colored over it (shoes under the pants), then the face
 * (the mouth over a beard, a mustache over the mouth: see drawOrder), then bangs over the head and hats over the bangs;
 * held things over the clothes.
 */
export const RENDER_ORDER: Slot[] = [
  'body', 'hair', 'shoes', 'bottom', 'top', 'dress', 'outer', 'scarf', 'held',
  'freckles', 'facialHair', 'mouth', 'nose', 'eyes', 'brows', 'piercings', 'earrings', 'glasses', 'bangs', 'hat',
];

/** Facial hair drawn over the mouth (mustaches); a full beard stays under it. */
const OVER_MOUTH = ['facialHair1', 'facialHair2'];

/** RENDER_ORDER for this look: a mustache moves just above the mouth. */
export function drawOrder(look: Look): Slot[] {
  const id = look.parts.facialHair;
  if (!id || !OVER_MOUTH.includes(id)) return RENDER_ORDER;
  const order: Slot[] = RENDER_ORDER.filter((s) => s !== 'facialHair');
  order.splice(order.indexOf('mouth') + 1, 0, 'facialHair');
  return order;
}

/** Tops that fit under a jacket (tight or short: tees, tanks, tube tops). A bulky top (a hoodie, a sweater, the baggy tee)
 * comes off when a jacket goes on, and the other way around. */
export const UNDER_JACKET: string[] = ['top1', 'top5', 'top6', 'top7', 'top8', 'top9', 'top11', 'top12', 'top15', 'top16'];

/** Wear `id` in `slot`: also takes off what can't be worn with it (a dress replaces a top and a bottom and the other way
 * around; a jacket and a bulky top don't go together). */
export function wear(look: Look, slot: Slot, id: string | null): Look {
  const parts = { ...look.parts };
  if (id) parts[slot] = id;
  else delete parts[slot];
  if (id && slot === 'dress') {
    delete parts.top;
    delete parts.bottom;
  }
  if (id && (slot === 'top' || slot === 'bottom')) delete parts.dress;
  if (id && slot === 'outer' && parts.top && !UNDER_JACKET.includes(parts.top)) delete parts.top;
  if (id && slot === 'top' && !UNDER_JACKET.includes(id)) delete parts.outer;
  return { ...look, parts };
}

/** Slots that always have a part (no "None" choice). */
export const REQUIRED: Slot[] = ['body', 'eyes', 'brows', 'nose', 'mouth'];

/** Editor sections, in order: which slots they hold and which color pickers they show. */
export const SECTIONS: { key: string; label: string; slots: { slot: Slot; label: string }[]; colors: { group: ColorGroup; label: string }[] }[] = [
  {
    key: 'face',
    label: 'Face',
    slots: [
      { slot: 'eyes', label: 'Eyes' },
      { slot: 'brows', label: 'Eyebrows' },
      { slot: 'nose', label: 'Nose' },
      { slot: 'mouth', label: 'Mouth' },
      { slot: 'freckles', label: 'Freckles' },
    ],
    colors: [
      { group: 'skin', label: 'Skin' },
      { group: 'eyes', label: 'Eye color' },
    ],
  },
  {
    key: 'hair',
    label: 'Hair',
    slots: [
      { slot: 'hair', label: 'Hair' },
      { slot: 'bangs', label: 'Bangs' },
      { slot: 'facialHair', label: 'Facial hair' },
    ],
    colors: [{ group: 'hair', label: 'Hair color' }],
  },
  {
    key: 'clothes',
    label: 'Clothes',
    slots: [
      { slot: 'top', label: 'Top' },
      { slot: 'outer', label: 'Jacket' },
      { slot: 'dress', label: 'Dress' },
      { slot: 'bottom', label: 'Bottom' },
      { slot: 'shoes', label: 'Shoes' },
    ],
    colors: [
      { group: 'top', label: 'Top' },
      { group: 'outer', label: 'Jacket' },
      { group: 'inner', label: 'Under the jacket' },
      { group: 'dress', label: 'Dress' },
      { group: 'bow', label: 'Bow' },
      { group: 'pattern', label: 'Pattern' },
      { group: 'bottom', label: 'Bottom' },
      { group: 'shoes', label: 'Shoes' },
    ],
  },
  {
    key: 'extras',
    label: 'Extras',
    slots: [
      { slot: 'hat', label: 'Hat' },
      { slot: 'glasses', label: 'Glasses' },
      { slot: 'earrings', label: 'Earrings' },
      { slot: 'piercings', label: 'Piercings' },
      { slot: 'scarf', label: 'Scarf' },
      { slot: 'held', label: 'Holding' },
    ],
    colors: [
      { group: 'hat', label: 'Hat' },
      { group: 'hatDetail', label: 'Hat details' },
      { group: 'scarf', label: 'Scarf' },
      { group: 'held', label: 'Holding' },
    ],
  },
];

/** Which picker tints the shirt / vest drawn inside an open jacket (Part.inner), unless the part names another (a bow). */
export const INNER_COLOR: ColorGroup = 'inner';

/** The picker for a part's inner area. */
export function innerGroupOf(innerGroup: string | undefined): ColorGroup {
  return innerGroup && innerGroup in PALETTE_OF ? (innerGroup as ColorGroup) : INNER_COLOR;
}

/** The picker for a part's second area (Part.secondGroup), or none if it names no known picker. */
export function secondGroupOf(secondGroup: string | undefined): ColorGroup | undefined {
  return secondGroup && secondGroup in PALETTE_OF ? (secondGroup as ColorGroup) : undefined;
}

/** Which picker tints a slot's fill (slots not listed are line art only). */
export const COLOR_FOR: Partial<Record<Slot, ColorGroup>> = {
  body: 'skin', hair: 'hair', bangs: 'hair', facialHair: 'hair', eyes: 'eyes',
  top: 'top', outer: 'outer', dress: 'dress', bottom: 'bottom', shoes: 'shoes', hat: 'hat', scarf: 'scarf', held: 'held',
};

/** Which palette a picker offers (theme.avatarColors). */
export const PALETTE_OF: Record<ColorGroup, 'skin' | 'hair' | 'eyes' | 'cloth'> = {
  skin: 'skin', hair: 'hair', eyes: 'eyes',
  top: 'cloth', outer: 'cloth', inner: 'cloth', dress: 'cloth', bow: 'cloth', hatDetail: 'cloth', pattern: 'cloth', bottom: 'cloth', shoes: 'cloth', hat: 'cloth', scarf: 'cloth', held: 'cloth',
};

/** Where a new avatar starts in the editor (a look, not someone's data): a plain white doll with just a face; the person
 * picks a skin tone and the rest. */
export const STARTER_LOOK: Look = {
  parts: { body: 'body', eyes: 'eyes1', brows: 'brows1', nose: 'nose1', mouth: 'mouth1' },
  colors: { skin: 'ffffff', hair: '6b4f3f', eyes: '8fb3de', top: 'f4c2cc', bottom: 'c3d9f2', shoes: 'ffffff', outer: 'c3d9f2', inner: 'fbecb0', dress: 'cfe8c4', bow: 'f2c9e2', hat: 'fbecb0', hatDetail: 'f4c2cc', pattern: 'ffffff', scarf: 'c3d9f2', held: 'e3d9cf' },
};

const HEX = /^[0-9a-f]{6}$/;

/** "hair=hair3,top=top2|skin=f1c8aa,hair=46301e". Only the colors the picked parts use, so it stays well under the API's 800 characters. */
export function encodeLook(look: Look): string {
  const parts = Object.entries(look.parts)
    .filter(([slot, id]) => slot !== 'body' && id)
    .map(([slot, id]) => `${slot}=${id}`);
  const used = new Set<string>();
  for (const [slot, id] of Object.entries(look.parts)) {
    const part = id ? PARTS[id] : undefined;
    if (!part) continue;
    const group = COLOR_FOR[slot as Slot];
    if (group) used.add(group);
    if (part.inner) used.add(innerGroupOf(part.innerGroup));
    const second = secondGroupOf(part.secondGroup);
    if (second) used.add(second);
  }
  const colors = Object.entries(look.colors)
    .filter(([group, hex]) => hex && used.has(group))
    .map(([group, hex]) => `${group}=${hex}`);
  return `${parts.join(',')}|${colors.join(',')}`;
}

/** The look stored on a profile, or null when there is none or it doesn't make sense (unknown parts are dropped). */
export function decodeLook(text: string | null | undefined): Look | null {
  if (!text || !text.includes('|')) return null;
  const [partText, colorText] = text.split('|');
  // colors a saved look leaves out (pickers its parts don't use) start from the starter colors
  const look: Look = { parts: { body: 'body' }, colors: { ...STARTER_LOOK.colors } };
  for (const pair of partText.split(',').filter(Boolean)) {
    const [slot, id] = pair.split('=');
    if (SLOT_PARTS[slot]?.includes(id) && PARTS[id]) look.parts[slot as Slot] = id;
  }
  for (const pair of colorText.split(',').filter(Boolean)) {
    const [group, hex] = pair.split('=');
    if (group in PALETTE_OF && HEX.test(hex ?? '')) look.colors[group as ColorGroup] = hex;
  }
  for (const slot of REQUIRED) if (!look.parts[slot]) look.parts[slot] = STARTER_LOOK.parts[slot];
  return look;
}

/** How likely the dice put something in an optional slot (the rest: hair always, clothes usually, extras sometimes). */
const DICE_ODDS: Partial<Record<Slot, number>> = {
  hair: 0.95, bangs: 0.6, top: 0.85, bottom: 0.9, dress: 0.2, outer: 0.3, shoes: 0.9, hat: 0.25, glasses: 0.2,
  earrings: 0.25, piercings: 0.1, freckles: 0.3, facialHair: 0.15, scarf: 0.1, held: 0.2,
};

/** A random look from the pieces someone has (closet: the ids they may wear per slot) and the color palettes. */
export function randomLook(closet: (slot: Slot) => string[], palette: (group: ColorGroup) => readonly string[]): Look {
  const pick = <T,>(xs: readonly T[]): T | undefined => xs[Math.floor(Math.random() * xs.length)];
  let look: Look = { parts: { body: 'body' }, colors: {} };
  for (const slot of RENDER_ORDER) {
    if (slot === 'body') continue;
    const ids = closet(slot);
    if (!ids.length) continue;
    const required = REQUIRED.includes(slot);
    if (!required && Math.random() > (DICE_ODDS[slot] ?? 0.3)) continue;
    look = wear(look, slot, pick(ids) ?? null);
  }
  for (const group of Object.keys(PALETTE_OF) as ColorGroup[]) {
    const hex = pick(palette(group));
    if (hex) look.colors[group] = hex;
  }
  return look;
}
