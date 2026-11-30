import type { AuthInput, CreateDuelInput, Duel, Explore, Groups, Habit, HabitDetail, Me, Message, Photo, Profile, ProfileInput, ProposalChange, RegisterInput, Shop, Stats, UserHit, Verification } from './types';

/**
 * The one interface the app talks to. `apiSource` (FastAPI + Neon) is the real thing; `mockSource` is an explicit
 * opt-in (EXPO_PUBLIC_USE_MOCK=true) for a single local user. Any new field or endpoint goes into this interface,
 * the API source and the API together.
 */
export interface DataSource {
  /** 'api' talks to the FastAPI server, 'mock' is the in-memory opt-in. */
  readonly mode: 'api' | 'mock';
  /** Where the data lives, for the Live / Offline badge. */
  readonly host: string;
  /** Is the server reachable right now? Never throws. */
  ping(timeoutMs?: number): Promise<boolean>;

  /** Called after every change so screens can refetch. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;

  /** The signed-in person, or null when there is no session. */
  getMe(): Promise<Me | null>;
  /** Sign up: adds a new user (everyone has an account; there are no guests). */
  register(input: RegisterInput): Promise<Me>;
  login(input: AuthInput): Promise<Me>;
  logout(): Promise<void>;
  /** Check the 6-digit code emailed at sign-up. Resolves with me (emailVerified: true). */
  verifyEmail(code: string): Promise<Me>;
  /** Email a new code (the old one stops working). */
  resendCode(): Promise<void>;

  /** Edit profile (bio, interests, avatar, city). Resolves with the updated me. */
  updateProfile(input: ProfileInput): Promise<Me>;
  /** Delete my account and sign out. Friends keep their duels with me, shown as "Deleted user"; active duels end as my forfeit. */
  deleteAccount(): Promise<void>;

  /** Find real accounts to challenge, by name or the start of their email. */
  searchUsers(query: string): Promise<UserHit[]>;
  /** Explore: people you may know, trending hobbies and live duals of other people. */
  getExplore(): Promise<Explore>;

  /** My duels, including invites I received. An empty list when there is no session. */
  listDuels(): Promise<Duel[]>;
  getDuel(id: string): Promise<Duel>;
  /** Works before signing in, so an invited friend can see who challenged them. */
  getDuelByCode(code: string): Promise<Duel>;
  /** Start a duel. It stays pending until the other person accepts. */
  createDuel(input: CreateDuelInput): Promise<Duel>;
  /** Accept a pending duel with its current verification method (the invited friend, or the creator after a suggestion).
   *  The invited friend can match the creator's bet (`stake`); 0 calls it off for both. */
  acceptDuel(id: string, stake?: number): Promise<Duel>;
  /** Suggest a different verification method instead of accepting; the other side then accepts it or suggests another. */
  suggestVerification(id: string, verification: Verification): Promise<Duel>;
  /** Delete a pending invite I created (before anyone accepted it). */
  cancelInvite(id: string): Promise<void>;

  /** Check in. A number duel needs `amount` (logging again the same day adds to it); a yes/no duel sends none. */
  checkIn(id: string, amount?: number): Promise<Duel>;
  /** Check in with a photo (photo duels). `image` is base64 JPEG/PNG/WebP, already shrunk by the app. Number duels send
   *  the amount with it (one photo a day). */
  checkInPhoto(id: string, image: string, amount?: number): Promise<Duel>;
  /** Decline the friend's photo check-in waiting for me: it is removed and they can retake it today. */
  declineFriend(id: string): Promise<Duel>;
  /** The photo of a check-in on a day: mine or my friend's. */
  getPhoto(id: string, day: number, who: 'me' | 'them'): Promise<Photo>;
  /** Chat in a duel, and suggestions to change it. Each resolves with all the messages. */
  getMessages(id: string): Promise<Message[]>;
  sendMessage(id: string, text: string): Promise<Message[]>;
  propose(id: string, change: ProposalChange, value: number): Promise<Message[]>;
  answerProposal(id: string, messageId: string, accept: boolean): Promise<Message[]>;
  /** Someone's public profile and our head to head. */
  getProfile(userId: string): Promise<Profile>;
  /** Optional: set the minutes and a note on MY check-in for today (the one-tap check-in stays the default). */
  addCheckInDetails(id: string, input: { minutes: number; note: string }): Promise<Duel>;
  /** Confirm the friend's pending check-in ("OK" on Today). */
  confirmFriend(id: string): Promise<Duel>;
  restDay(id: string): Promise<Duel>;
  pause(id: string): Promise<Duel>;
  resume(id: string): Promise<Duel>;
  forfeit(id: string): Promise<Duel>;
  /** After a duel ends: 'same' = same goal again, 'easier' = a lighter goal. The friend gets a pending invite. */
  rematch(id: string, kind: 'same' | 'easier'): Promise<Duel>;

  /** You screen: duels won, days checked in, current streak. */
  getStats(): Promise<Stats>;
  /** Groups tab: people I have dueled and a wins leaderboard. */
  getGroups(): Promise<Groups>;

  /** The avatar shop: my coins, my rank and the pieces for sale. */
  getShop(): Promise<Shop>;
  /** Buy a piece with coins (needs its rank). Resolves with the shop after the purchase. */
  buyItem(id: string): Promise<Shop>;

  /** Community habits on Explore: mine first, then the ones that suit my interests. */
  getHabits(): Promise<Habit[]>;
  /** One habit with its full leaderboard. */
  getHabit(id: string): Promise<HabitDetail>;
  joinHabit(id: string): Promise<HabitDetail>;
  leaveHabit(id: string): Promise<HabitDetail>;
  /** Check in today (my local date). */
  habitCheckIn(id: string): Promise<HabitDetail>;
}
