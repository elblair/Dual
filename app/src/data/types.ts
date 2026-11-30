/** Shared response shapes. The FastAPI schemas (api/app/schemas.py) mirror these. */

export interface Me {
  id: string;
  name: string;
  email?: string;
  /** False until the person types the 6-digit code we emailed at sign-up (the app shows the Verify screen). */
  emailVerified: boolean;
  /** Profile (Edit profile). A new account has none of these. */
  bio: string | null;
  /** Hobby ids from the catalog (`hobbyById`). */
  interests: string[];
  /** My avatar look from the Avatar editor (src/avatar/look.ts), or null for the initial. */
  avatar: string | null;
  /** Free text, optional ("Boulder, CO"). */
  city: string | null;
  /** Settings > "Show me on Explore": suggested to others, and my live duals appear in the Explore feed. On by default. */
  showOnExplore: boolean;
  /** Settings > "Show me on habit leaderboards". On by default. */
  showOnHabits: boolean;
  /** The trophy I wear as my title (its id) and the title text shown under my name; null = none. */
  titleId: string | null;
  title: string | null;
}

/** Edit profile: only the fields you send change; null (or an empty text) clears one. */
export interface ProfileInput {
  bio?: string | null;
  interests?: string[];
  avatar?: string | null;
  city?: string | null;
  showOnExplore?: boolean;
  showOnHabits?: boolean;
  /** Wear an earned trophy as my title, or null for none. */
  titleId?: string | null;
}

export interface Person {
  id: string;
  name: string;
  /** Avatar color: 'you' is blue, everyone else maroon. */
  tone: 'you' | 'opponent' | 'neutral';
  /** True when this person deleted their account: the API sends the name "Deleted user" and they can't be challenged again. */
  deleted: boolean;
  /** Their avatar look (see src/avatar/look.ts), or null for the initial. */
  avatar: string | null;
  /** The title they wear (from a trophy), or null. */
  title: string | null;
}

export type DuelStatus = 'pending' | 'active' | 'paused' | 'finished';

/** How often a check-in is due: every day, once a week, or `timesPerWeek` times a week. */
export type Frequency = 'daily' | 'weekly' | 'perWeek';
/** How check-ins are verified (both players agree on it): the friend confirms, a photo, or the honor system. */
export type Verification = 'mutual' | 'photo' | 'honor';
/** Compete has a winner; together is shared progress with no winner. */
export type DuelMode = 'compete' | 'together';

/** A friend's check-in that is waiting for "you confirm each other". Counts only once confirmed. */
export interface PendingCheckin {
  minutes: number;
  note: string;
  /** Number duels: the amount waiting to be confirmed (that day's total so far). Null in a yes/no duel. */
  amount: number | null;
  dayIndex: number;
  /** A photo check-in: look at it with `usePhoto(duelId, dayIndex, 'them')`, then accept (confirm) or decline it. */
  photo: boolean;
}

/** A chat message in a duel. kind "proposal" suggests a change the other player accepts or declines. */
export interface Message {
  id: string;
  mine: boolean;
  name: string;
  text: string;
  kind: 'text' | 'proposal';
  change: 'pause' | 'minutes' | 'length' | null;
  value: number | null;
  status: 'open' | 'accepted' | 'declined' | null;
  /** When (ISO). */
  at: string;
}

export type ProposalChange = 'pause' | 'minutes' | 'length';

/** Someone's public profile, with our head to head. */
export interface Profile {
  person: Person;
  bio: string | null;
  city: string | null;
  interests: string[];
  tier: string;
  duelsWon: number;
  daysCheckedIn: number;
  trophiesEarned: number;
  myWins: number;
  theirWins: number;
  ties: number;
  level: string | null;
}

/** A check-in photo, as base64 (show it with a `data:` URI, see `photoUri`). */
export interface Photo {
  contentType: string;
  data: string;
}

export interface DuelResult {
  /** Null in a Together duel (nobody wins). */
  winner: 'me' | 'them' | 'tie' | null;
  forfeitedBy: 'me' | 'them' | null;
  /** Together duels: who completed the goal (every check-in done, or the shared total reached the target). Null in a
   *  Compete duel and in a Together number duel without a target. */
  completed: 'both' | 'me' | 'them' | 'neither' | null;
}

export interface Duel {
  id: string;
  hobbyId: string;
  minutes: number;
  /** The goal in the players' own words, or null when the suggestion (hobby + minutes) applies. Use `goalText(duel)`. */
  goal: string | null;
  /** The user-typed hobby name when hobbyId is 'custom'. Null for catalog hobbies. */
  customHobby: string | null;
  lengthDays: number;
  /** How many check-ins each player can make: one per day (7) when daily, 1 when weekly, N for "N times a week". These are the dots. */
  slots: number;
  /** Duel settings the creator chose. Duels made before these existed are daily, mutual, compete, with no number. */
  frequency: Frequency;
  /** Only when frequency is 'perWeek'. */
  timesPerWeek: number | null;
  verification: Verification;
  /** While pending: who proposed the current method. 'them' = I can accept it or suggest another; 'me' = waiting for them. */
  verificationProposedBy: 'me' | 'them';
  /** My photo check-in for today was declined by my friend (I can retake it). */
  declinedToday: boolean;
  mode: DuelMode;
  /** What is counted ("miles") and an optional target total for the whole duel. unit null = a plain yes/no check-in. */
  unit: string | null;
  target: number | null;
  /** Number duels: my total (all I logged) and my friend's (confirmed only, like theirDays). Null in a yes/no duel.
   *  The higher total wins. */
  myTotal: number | null;
  theirTotal: number | null;
  status: DuelStatus;
  /** The other player from my point of view (for an invite I received: whoever sent it). Null for an open invite nobody accepted. */
  opponent: Person | null;
  /** Who started the duel. */
  creator: Person;
  /** True when I started it; false for an invite I received or looked up by code. */
  viewerIsCreator: boolean;
  /** The code a friend enters to accept. Only while the duel is pending. */
  inviteCode: string | null;
  /** Posted on Explore for anyone to accept ("Search for a partner"). */
  findPartner: boolean;
  /** Coins each side bet on themselves (0 = no bet). Win: as many more; lose: lost; tie: kept. */
  myStake: number;
  theirStake: number;
  /** When the duel started (ISO). Null while pending. */
  startedAt: string | null;
  /** Index of the current day, 0 to 6. 7 once the duel is finished. */
  today: number;
  /** Check-in day indexes. My own count at once; theirDays only the ones I confirmed. Score = how many. */
  myDays: number[];
  theirDays: number[];
  myRestDays: number[];
  restLeft: number;
  theirPending: PendingCheckin | null;
  /** Latest check-ins of both players, newest first ("Recent check-ins"). */
  activity: Activity[];
  pausedUntil: string | null;
  result: DuelResult | null;
}

export interface Activity {
  who: 'me' | 'them';
  minutes: number;
  note: string;
  /** ISO time of the check-in. */
  createdAt: string;
  confirmed: boolean;
  dayIndex: number;
  /** The check-in came with a photo. */
  photo: boolean;
  /** Number duels: how much was logged that day. */
  amount: number | null;
}

export interface CreateDuelInput {
  hobbyId: string;
  minutes: number;
  /** The goal in your own words (trimmed, up to 60 characters). Omit for the suggestion. */
  goal?: string | null;
  /** Custom hobby name when hobbyId is 'custom'. */
  customHobby?: string | null;
  /** Duel settings. All optional: omitted means daily, mutual, compete, no number (how duels worked before). */
  frequency?: Frequency;
  timesPerWeek?: number | null;
  verification?: Verification;
  mode?: DuelMode;
  unit?: string | null;
  target?: number | null;
  /** A person found with search. Omit for an open invite that a friend accepts with the code. */
  friendId?: string | null;
  /** How many days the duel runs (3, 7, 14, or 30). Defaults to 7. */
  lengthDays?: number;
  /** "Search for a partner": post it on Explore for anyone to accept (no friendId). */
  findPartner?: boolean;
  /** Coins I bet on myself (one of BET_AMOUNTS; compete duels only). */
  stake?: number;
}

export interface AuthInput {
  email: string;
  password: string;
}

export interface RegisterInput extends AuthInput {
  name: string;
}

/** A person found by the friend search. The email is masked ("m***@example.com"). */
export interface UserHit {
  id: string;
  name: string;
  emailHint: string;
  level: string | null;
  avatar: string | null;
}

/** Explore: someone you may know. Why they are suggested comes from real data (shared interests, people dualed in common, a new account). */
export interface ExplorePerson {
  id: string;
  name: string;
  avatar: string | null;
  emailHint: string;
  /** Interests we share (catalog ids, in my order). */
  sharedInterests: string[];
  /** How many people we have both dualed with, and the first one's name. */
  mutualCount: number;
  mutualName: string | null;
  /** Joined recently with nothing in common yet. */
  isNew: boolean;
}

/** Explore: a hobby with duals going on right now, across everyone. */
export interface TrendingHobby {
  hobbyId: string;
  activeDuals: number;
  players: number;
}

/** A duel someone posted with "Search for a partner": anyone can accept it from Explore. */
export interface OpenDuel {
  id: string;
  hobbyId: string;
  customHobby: string | null;
  minutes: number;
  goal: string | null;
  lengthDays: number;
  frequency: Frequency;
  timesPerWeek: number | null;
  mode: DuelMode;
  unit: string | null;
  target: number | null;
  creator: Person;
  /** When it was posted (ISO). */
  postedAt: string;
  /** Opens it on the Accept screen (its rules and bet). */
  inviteCode: string;
  verification: Verification;
  /** Coins the poster bet on themselves (match it to accept the bet). */
  stake: number;
}

/** Explore feed: a live dual between two other people who both show on Explore. */
export interface FeedDuel {
  id: string;
  hobbyId: string;
  /** The name of a custom hobby (hobbyId "custom"), else null. */
  customHobby: string | null;
  minutes: number;
  goal: string | null;
  mode: DuelMode;
  /** How often (for the suggested goal when nobody wrote one). */
  frequency: Frequency;
  timesPerWeek: number | null;
  /** Check-ins each player can make (the dots). */
  slots: number;
  /** 1-based day of the duel, and its length. */
  day: number;
  lengthDays: number;
  /** Creator first. `done` = confirmed check-ins so far. */
  players: { id: string; name: string; avatar: string | null; done: number }[];
}

export interface Explore {
  people: ExplorePerson[];
  trending: TrendingHobby[];
  feed: FeedDuel[];
  /** Duels looking for a partner (not mine), newest first. */
  openDuels: OpenDuel[];
}

/** A community habit on Explore ("Read 20 pages a day"): a fixed list anyone can join (rules: api/app/habits.py). */
export interface Habit {
  id: string;
  title: string;
  /** Catalog hobby ids it suits. */
  hobbyIds: string[];
  /** How many people are in it. */
  members: number;
  joined: boolean;
  checkedInToday: boolean;
  myStreak: number;
  /** It suits one of my interests. */
  matchesInterests: boolean;
  /** A few of the people in it, for the faces on its card. */
  faces: Person[];
}

export interface HabitRow {
  person: Person;
  /** Days in a row up to today. */
  streak: number;
  /** Days done in the last 7 days. */
  week: number;
  total: number;
  checkedInToday: boolean;
  isYou: boolean;
}

/** A habit with everyone in it, best week first. */
export interface HabitDetail extends Habit {
  leaderboard: HabitRow[];
}

/** One avatar piece for sale (rules: api/app/progression.py SHOP). Pieces not listed are free. */
export interface ShopItem {
  /** An avatar piece id (src/avatar/parts.ts). */
  id: string;
  price: number;
  /** The rank that unlocks buying it. */
  tier: string;
  owned: boolean;
  /** My rank is high enough to buy it. */
  unlocked: boolean;
}

/** The avatar shop: coins earned from real activity minus what I spent, my rank, and what is for sale. */
export interface Shop {
  coins: number;
  tier: string;
  items: ShopItem[];
  /** How coins are earned, for the "+10 coins" moments (rules: api/app/progression.py). */
  rates: CoinRates;
}

export interface CoinRates {
  checkIn: number;
  finishedDuel: number;
  duelWon: number;
  trophy: number;
  habitCheckIn: number;
  /** The amounts you can bet on yourself. */
  stakes: number[];
}

/** You screen, all computed from the database. */
export interface Stats {
  duelsWon: number;
  daysCheckedIn: number;
  currentStreak: number;
  /** My own check-in times (ISO) from the last 14 days, for this week's streak bubbles. */
  recentCheckIns: string[];
  /** Progression, computed by the API from check-ins and duels (rules: api/app/progression.py). */
  xp: number;
  tier: string;
  nextTier: string | null;
  xpToNext: number | null;
  /** 0 to 1 towards the next tier (1 at the top). */
  progress: number;
  restDaysPerDuel: number;
  tiers: Tier[];
  /** Every trophy, earned or not, with my progress (rules: api/app/progression.py TROPHIES). */
  trophies: Trophy[];
}

export interface Trophy {
  id: string;
  name: string;
  /** What someone wearing it shows under their name. */
  title: string;
  /** How to earn it ("Win 3 duels in a row"). */
  how: string;
  goal: number;
  progress: number;
  earned: boolean;
}

export interface Tier {
  name: string;
  minXp: number;
  /** What reaching the tier unlocks (null for the first tier). */
  perk: string | null;
  reached: boolean;
}

/** Head-to-head record with someone I have dueled. */
export interface Rival {
  person: Person;
  duels: number;
  wins: number;
  losses: number;
  ties: number;
  active: number;
  finished: number;
  /** Friendship level from finished duels together (null until you have finished one). */
  level: string | null;
  nextLevel: string | null;
  duelsToNextLevel: number | null;
}

export interface LeaderRow {
  id: string;
  name: string;
  tone: Person['tone'];
  wins: number;
  isYou: boolean;
  avatar: string | null;
  title: string | null;
}

/** Groups tab: people I have dueled and a wins leaderboard among us. */
export interface Groups {
  rivals: Rival[];
  leaderboard: LeaderRow[];
}
