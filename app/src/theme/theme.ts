/**
 * The single source of truth for Dual's look: colors, fonts, type styles,
 * spacing, radii and sizes. Screens and components must never hardcode these.
 *
 * Two themes: light ("Base") and dark ("Midnight"). Both palettes have the same keys; ThemeProvider picks one from the
 * device setting (`useColorScheme()`) or from the person's choice on You (System / Light / Dark).
 * Midnight values are the fills used on the Figma "Style 1 · Midnight" Home frame (213:228); `maroonTint`, `blueTint`
 * and `success` are not on that frame and are derived (see docs/FEATURES.md).
 *
 * Every value is read from the Figma file (fwmURCNVOUlAAJfknpGhDS, page "Dual v2 · Improved",
 * row "Claude's Pick" + Break from the Base row). See design/spec.md.
 */

const lightColors = {
  // text
  ink: '#15151c',
  muted: '#6b6b78',
  mutedSoft: '#8a8a96',
  white: '#ffffff',
  onOrange: '#15151c', // text on orange buttons (dark in both themes)
  link: '#4a6286', // link text (lighter blue in dark)
  tabActive: '#6e1023', // selected tab
  // surfaces
  bg: '#ffffff',
  card: '#ffffff', // cards and the tab bar (raised above the page in dark)
  cardRaised: '#ffffff', // a card sitting on a `surface` background (Accept)
  surface: '#f5f4f7',
  surfaceStrong: '#eae9ee', // pills, icon circles, "See how it ends" button
  avatarStage: '#f5f4f7', // behind the avatar and its pieces in the editor (light in both themes: the art is black lines)
  avatarTile: '#f5f4f7',
  avatarTileSelected: '#f7eff1',
  border: '#e4e3e9',
  dotEmpty: '#e4e3e9',
  // brand
  maroon: '#6e1023', // primary buttons, selected states
  maroonBright: '#a8203a', // opponent avatars / dots, destructive text
  maroonTint: '#f7eff1', // selected row background
  maroonHalf: 'rgba(110,16,35,0.5)', // a category tile with some of its hobbies picked (Interests)
  // "do this now"
  orange: '#f28c38',
  orangeDark: '#c4651a', // eyebrow labels
  orangeTint: '#fdf1e7', // starter goal / recap / streak cards
  // people
  blue: '#4a6286', // "you" avatar + dots, link text, Groups hero card
  blueTint: '#edf1f7', // highlighted leaderboard row
  // status
  success: '#2e9e5b',
  successTint: '#e6f4ec',
  coin: '#a87b12', // shop coins (gold; orange stays "do this now")
  coinTint: '#fbf1d6',
  // translucent whites on maroon / slate cards
  overlayLight: 'rgba(255,255,255,0.16)', // icon tile, camera button
  scrim: 'rgba(16,10,20,0.45)', // behind a celebration card
  overlayTrack: 'rgba(255,255,255,0.2)', // progress track
  onDarkMuted: 'rgba(255,255,255,0.8)', // secondary text on maroon / slate
  onDarkSubtle: 'rgba(255,255,255,0.85)', // footnote on slate
} as const;

export type ColorName = keyof typeof lightColors;
export type Colors = Record<ColorName, string>;

const midnightColors: Colors = {
  ink: '#f2f2f5',
  muted: '#9b9ba8',
  mutedSoft: '#8a8a96',
  white: '#ffffff',
  onOrange: '#15151c',
  link: '#9db4d6',
  tabActive: '#f2f2f5',
  bg: '#0b0b10',
  card: '#17171f',
  cardRaised: '#23232e',
  surface: '#17171f',
  surfaceStrong: '#23232e',
  avatarStage: '#e9e7ef',
  avatarTile: '#e9e7ef',
  avatarTileSelected: '#f3dde3',
  border: '#2a2a35',
  dotEmpty: '#2a2a35',
  maroon: '#8e1730',
  maroonBright: '#a8203a',
  maroonTint: '#2a1219',
  maroonHalf: 'rgba(142,23,48,0.5)',
  orange: '#f28c38',
  orangeDark: '#f28c38',
  orangeTint: '#2a1e16',
  blue: '#4a6286',
  blueTint: '#1b2433',
  success: '#3dab6c',
  successTint: '#14291d',
  coin: '#e0b84a',
  coinTint: '#2e2614',
  scrim: 'rgba(0,0,0,0.6)',
  overlayLight: 'rgba(255,255,255,0.16)',
  overlayTrack: 'rgba(255,255,255,0.2)',
  onDarkMuted: 'rgba(255,255,255,0.8)',
  onDarkSubtle: 'rgba(255,255,255,0.85)',
};

const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

const fontSizes = {
  tiny: 10,
  micro: 11,
  caption: 12,
  small: 13,
  subtitle: 14,
  body: 15,
  button: 16,
  headingSm: 17,
  subheading: 18,
  heading: 20,
  headingLg: 22,
  title: 28,
  titleLg: 30,
  display: 32,
  score: 48,
} as const;

export type TextVariant =
  | 'eyebrow'
  | 'score'
  | 'display'
  | 'titleLg'
  | 'title'
  | 'headingLg'
  | 'heading'
  | 'headingSm'
  | 'headerTitle'
  | 'subheading'
  | 'cardTitle'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'labelMedium'
  | 'subtitle'
  | 'small'
  | 'smallMedium'
  | 'smallStrong'
  | 'caption'
  | 'captionStrong'
  | 'micro'
  | 'microMedium'
  | 'microStrong'
  | 'tiny'
  | 'button';

export interface TextStyleToken {
  fontFamily: string;
  fontSize: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
}

const text: Record<TextVariant, TextStyleToken> = {
  eyebrow: { fontFamily: fonts.bold, fontSize: fontSizes.micro, letterSpacing: 0.66, textTransform: 'uppercase' },
  score: { fontFamily: fonts.bold, fontSize: fontSizes.score },
  display: { fontFamily: fonts.bold, fontSize: fontSizes.display },
  titleLg: { fontFamily: fonts.bold, fontSize: fontSizes.titleLg },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.title },
  headingLg: { fontFamily: fonts.bold, fontSize: fontSizes.headingLg },
  heading: { fontFamily: fonts.bold, fontSize: fontSizes.heading },
  headingSm: { fontFamily: fonts.bold, fontSize: fontSizes.headingSm },
  headerTitle: { fontFamily: fonts.semibold, fontSize: fontSizes.headingSm },
  subheading: { fontFamily: fonts.semibold, fontSize: fontSizes.subheading },
  cardTitle: { fontFamily: fonts.bold, fontSize: fontSizes.button },
  body: { fontFamily: fonts.regular, fontSize: fontSizes.body },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: fontSizes.body },
  label: { fontFamily: fonts.semibold, fontSize: fontSizes.subtitle },
  labelMedium: { fontFamily: fonts.medium, fontSize: fontSizes.subtitle },
  subtitle: { fontFamily: fonts.regular, fontSize: fontSizes.subtitle },
  small: { fontFamily: fonts.regular, fontSize: fontSizes.small },
  smallMedium: { fontFamily: fonts.medium, fontSize: fontSizes.small },
  smallStrong: { fontFamily: fonts.semibold, fontSize: fontSizes.small },
  caption: { fontFamily: fonts.regular, fontSize: fontSizes.caption },
  captionStrong: { fontFamily: fonts.semibold, fontSize: fontSizes.caption },
  micro: { fontFamily: fonts.regular, fontSize: fontSizes.micro },
  microMedium: { fontFamily: fonts.medium, fontSize: fontSizes.micro },
  microStrong: { fontFamily: fonts.semibold, fontSize: fontSizes.micro },
  tiny: { fontFamily: fonts.regular, fontSize: fontSizes.tiny },
  button: { fontFamily: fonts.semibold, fontSize: fontSizes.button },
};

/** Raw Figma values, named by number when there is no better meaning (s6 = 6pt). */
const spacing = {
  hairline: 2,
  s3: 3,
  xs: 4,
  s6: 6,
  sm: 8,
  s9: 9,
  md: 10,
  lg: 12,
  s13: 13,
  xl: 14,
  s15: 15,
  xxl: 16,
  s18: 18,
  xxxl: 20,
  gutter: 22, // screen side padding
  section: 28,
  tabBottom: 28, // tab bar bottom padding (minimum)
  screenGap: 14, // gap between blocks (Friend, Accept, Done, Result, Save)
  screenGapLoose: 16, // gap between blocks (Hobby, Today, Duel, Groups, You)
  screenTop: 60, // minimum top padding (Figma: 60 from the screen edge, status bar included)
  screenTopExtra: 12, // added to the safe-area top inset when that is larger than screenTop
  breakTop: 56, // Break screen (Base row) top padding
  screenBottomMin: 30, // minimum bottom padding
} as const;

const radii = {
  xs: 2,
  bar: 4, // large logo bars
  sm: 12,
  md: 14,
  lg: 16,
  xl: 18,
  hero: 22, // Today hero card, Groups hero card
  score: 24, // Duel score card
  pill: 999,
} as const;

const borders = {
  hairline: 1,
  thick: 1.5, // selected cards, radio outline
  selected: 2, // "today" dot ring
  ring: 3, // avatar ring
} as const;

const sizes = {
  /** Avatar editor: full-body preview width, and an option tile. */
  avatarPreview: 200,
  avatarOption: 72,
  avatar: { xxs: 24, xs: 26, sm: 32, md: 40, header: 42, crew: 50, lg: 56, xl: 64, xxl: 72, hero: 92 },
  dot: { md: 14, lg: 18 },
  dotGap: 6,
  dotsMax: 14, // more check-ins than this (a long duel) show as a bar with a count instead of dots
  photo: 300, // check-in photo height (photo check-in, confirm)
  templateCard: 176, // challenge template card width (Hobby step, scrolls sideways)
  numberField: { days: 40, digit: 32 }, // small number inputs on the Hobby step (duel length, times a week)
  backButton: 40,
  radio: 22,
  icon: { badge: 13, xs: 14, copy: 15, sm: 16, md: 18, back: 19, lg: 20, xl: 22, plus: 26, flame: 30, hero: 52 },
  weekDay: 34, // streak card day bubble
  rankBar: 8, // XP progress bar height (radius 4)
  perkBadge: 28, // check / lock circle on the rank card
  trophyBadge: 64, // a trophy on Profile (TrophyBadge)
  trophyTile: 96, // one trophy tile in the Profile grid
  playerName: 62, // name label next to dots
  barLabel: 64, // label next to a progress bar (Groups)
  bar: 10, // progress bar height (radius 5)
  plusButton: 52,
  iconTile: 44,
  cameraButton: 54,
  successBadge: 104,
  flameTile: 64,
  strengthBar: 6, // password strength segments (Auth)
  codeBox: { width: 46, height: 56 }, // one digit of the email code (Verify)
  textArea: 96, // minimum height of a multi-line text field (Edit profile bio)
  checkBadge: 72, // "Verified" check (Verify)
  personCard: 110, // "People to motivate you" card width (Explore)
  habitCard: 150, // a community habit card in the Explore carousel
  habitTitle: 40, // two lines of a habit card's title, so the cards line up
  // The "dot buddies" mark: two rounded pills (you blue, them maroon-bright) with tiny faces. xl = empty states.
  logo: {
    sm: { barWidth: 9, barHeight: 14, barGap: 2, textGap: 4, font: 14 },
    lg: { barWidth: 14, barHeight: 22, barGap: 3, textGap: 7, font: 22 },
    xl: { barWidth: 36, barHeight: 54, barGap: 8, textGap: 0, font: 0 },
  },
} as const;

/** Animation timing (ms) and distances (pt). Not in Figma: kept short so the app never feels slow. */
const motion = {
  fast: 150,
  base: 250,
  slow: 400,
  stagger: 70, // delay between items that fade in one after another
  celebrate: 650, // how long the "Verified" check shows before moving on
  enterDistance: 12, // content slides up this far as it fades in
  shakeDistance: 8, // wrong-code shake
  popScale: 0.6, // the check badge grows from this scale
  confetti: 1800, // how long confetti falls
  toast: 1600, // how long a "+10 coins" toast stays
  pulse: 1400, // one breath of the "looking for a partner" pulse
} as const;

/**
 * Colors people can pick for their avatar (Avatar editor). They are the avatar's own colors, not UI colors, so they are the
 * same in light and dark mode. Hex without '#' so they fit the stored look ("skin=f1c8aa").
 */
const avatarColors = {
  // Lots of choice (the artist's ask), soft and pastel-leaning where it can be (her note). Skin: a full real range, light to
  // deep, plus a few fantasy pastels; hair: natural shades then dyed pastels.
  skin: [
    'ffffff', 'fff1e8', 'fde7d9', 'fbe0cc', 'f6d3bd', 'f3cbb0', 'efc4a2', 'e8b998', 'e2b08c', 'd9a882', 'd49f7c', 'cc9572', 'c48a64',
    'b98263', 'ae7757', 'a26c4e', '99664b', '8c5a40', '7a4e39', '6e4533', '5c3a2b', '4e3125', '412820', 'e8d9f2', 'd6ecdf',
    'dbe8f6',
  ],
  hair: [
    '1f1a19', '2e2523', '3a2f2c', '4a3a33', '5a4136', '6b4f3f', '7d5a44', '8e6a4f', 'a7795a', 'b98b63', 'c99e74', 'd9b38c',
    'e6c79e', 'f0dcaa', 'f6e7c1', 'f6efe2', 'e8e4e0', 'c9c6cf', 'a39fa8', '7d7a82', '9b4a3a', 'b85c46', 'cf7a5f', 'e0907a',
    'f0a990', 'f4b6c8', 'f7cddb', 'e79bb5', 'b9cdf0', '9fb7e6', 'c5b3e6', 'a995d6', 'a8d5ba', '8cc5a8', 'f3e39a',
  ],
  eyes: [
    '3b2a22', '4a3f3a', '5c4033', '7a5a45', '8b6a4e', 'a07d5e', 'b8925e', 'c9a86b', '6f8a5b', '8fbf8a', 'a9d3a0', '5f8fb8',
    '8fb3de', 'aecbea', '6b8fa8', '7fa8a8', 'b4bfc8', '9a9fa8', 'c2aee6', 'a58fd6', 'e4a5b8', 'd98c6c', 'e6c36a', '2f3b4a',
  ],
  // Clothes, hats and held things
  cloth: [
    'ffffff', 'f7f1e8', 'fbe4e4', 'f4c2cc', 'eaa6b6', 'f7d6b5', 'f4b896', 'fbecb0', 'f5dc8a', 'e8f0b8', 'cfe8c4', 'a8d5ba',
    'bfe3df', '9ccfc8', 'dcecf7', 'c3d9f2', '9fbde6', 'd7c9ef', 'b8a6e0', 'f2c9e2', 'e3b5d6', 'e3d9cf', 'c9b8a6', 'a88f7a',
    'b9b4bf', '8f7f8a', '5f5a66', '3a3540', '2b2b33', '6e1023', 'c75b5b', 'e08a5a', 'e8c35a', '7fae6a', '4f8f8a', '4a6fa5',
    '7a5fa0',
  ],
};

/**
 * Pastel tint per hobby category (SCRUM-32 "cute accents"): the little circle behind a category's icon and the hobby
 * chips. Same keys in both palettes; dark mode uses deep, muted versions.
 */
const lightCategoryTints = {
  music: '#d9cff7',
  fitness: '#bfe9d3',
  languages: '#c6def7',
  creative: '#fbe3a3',
  learning: '#dccbf3',
  wellness: '#bde6e1',
  food: '#f7cbb5',
  other: '#e2e2e9',} as const;
type CategoryTints = Record<keyof typeof lightCategoryTints, string>;
const midnightCategoryTints: CategoryTints = {
  music: '#2e2a45',
  fitness: '#1f3a2e',
  languages: '#1f3145',
  creative: '#3d3520',
  learning: '#33293f',
  wellness: '#1d3a38',
  food: '#3f2b22',
  other: '#2a2a33',
};

/** A cheerful color pair for cards (community habits, people, celebrations): a soft background and a bright accent. */
export interface FunColor {
  bg: string;
  accent: string;
}

// Light: soft but clearly colored backgrounds (a step past pastel, to sit with the maroon brand) with deep accents.
// No orange: orange means "do this now".
const lightFunColors: FunColor[] = [
  { bg: '#f8c4d1', accent: '#b02d55' },
  { bg: '#b9e8cf', accent: '#1d7a4f' },
  { bg: '#c0d8fa', accent: '#2a5ead' },
  { bg: '#d8cafa', accent: '#6240b3' },
  { bg: '#fae49a', accent: '#866700' },
  { bg: '#ade5e2', accent: '#15706c' },
  { bg: '#f7c6e3', accent: '#a33170' },
  { bg: '#d3e5b8', accent: '#46661f' },
];
// Midnight: the same hues, deep and muted, with lighter accents.
const midnightFunColors: FunColor[] = [
  { bg: '#3a2229', accent: '#f08aa3' },
  { bg: '#1d3329', accent: '#7fd6a8' },
  { bg: '#1e2b40', accent: '#8fb6f2' },
  { bg: '#2c2440', accent: '#b9a0f0' },
  { bg: '#36301a', accent: '#e6cc6a' },
  { bg: '#1b3333', accent: '#79d1cf' },
  { bg: '#3a2333', accent: '#ee8fc4' },
  { bg: '#2a3320', accent: '#a9c97c' },
];

export interface Theme {
  name: 'light' | 'dark';
  colors: Colors;
  categoryTints: CategoryTints;
  /** Card colors for habits, people and celebrations; pick by index (funColor). */
  funColors: FunColor[];
  fonts: typeof fonts;
  fontSizes: typeof fontSizes;
  text: Record<TextVariant, TextStyleToken>;
  spacing: typeof spacing;
  radii: typeof radii;
  borders: typeof borders;
  sizes: typeof sizes;
  motion: typeof motion;
  avatarColors: typeof avatarColors;
}

const shared = { fonts, fontSizes, text, spacing, radii, borders, sizes, motion, avatarColors };

export const lightTheme: Theme = {
  name: 'light',
  colors: lightColors,
  categoryTints: lightCategoryTints,
  funColors: lightFunColors,
  ...shared,
};

export const midnightTheme: Theme = {
  name: 'dark',
  colors: midnightColors,
  categoryTints: midnightCategoryTints,
  funColors: midnightFunColors,
  ...shared,
};

/** A stable fun color for a key (a habit id, a person id): the same key always gets the same color. */
export function funColor(t: Theme, key: string): FunColor {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return t.funColors[h % t.funColors.length];
}
