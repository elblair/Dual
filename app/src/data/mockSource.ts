import { AMOUNT_MAX, CITY_MAX, easierMinutes } from './catalog';
import type { DataSource } from './source';
import type { CreateDuelInput, Duel, Explore, Groups, Habit, HabitDetail, Me, Message, Person, Photo, Profile, ProfileInput, Shop, Stats, UserHit } from './types';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function makeCode(taken: Set<string>): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    if (!taken.has(code)) return code;
  }
}

/**
 * EXPLICIT OPT-IN ONLY (EXPO_PUBLIC_USE_MOCK=true): a single local user held in memory, nothing saved, no other people,
 * no clock (the day never advances) and no seeded data. It exists so the screens can be exercised without a server;
 * the two-phone flow needs the real API. You may accept your own invite here so one device can reach the Accept screen.
 */
/** Check-ins in the whole duel (the dots), as the API counts them: one a day when daily, else the weekly quotas added up. */
function slotsFor(input: CreateDuelInput): number {
  const length = input.lengthDays ?? 7;
  const perWeek = input.frequency === 'weekly' ? 1 : input.frequency === 'perWeek' ? input.timesPerWeek ?? 0 : null;
  if (perWeek === null) return length;
  let total = 0;
  for (let start = 0; start < length; start += 7) total += Math.min(perWeek, length - start, 7);
  return total;
}

export function createMockSource(): DataSource {
  let me: Me | null = null;
  let duels: Duel[] = [];
  let seq = 1;
  let users = 1;
  const accounts: { id: string; name: string; email: string; password: string; verified: boolean; profile: Pick<Me, 'bio' | 'interests' | 'avatar' | 'city' | 'showOnExplore' | 'showOnHabits' | 'titleId' | 'title'> }[] = [];
  const listeners = new Set<() => void>();
  /** Photo check-ins, by `${duelId}:${day}` (only mine: the mock has no friend). */
  const photos = new Map<string, Photo>();

  const notify = () => listeners.forEach((l) => l());
  const fail = (msg: string) => Promise.reject(new Error(msg));
  const self = (): Person => ({ id: me!.id, name: me!.name, tone: 'you', deleted: false, avatar: me!.avatar, title: me!.title });

  function find(id: string): Duel {
    const d = duels.find((x) => x.id === id);
    if (!d) throw new Error('Duel not found.');
    return d;
  }

  /** Run an action on one of my duels, turning thrown errors into rejected promises. */
  function act(id: string, fn: (d: Duel) => Duel): Promise<Duel> {
    try {
      if (!me) return fail('Please sign in.');
      const d = fn(find(id));
      notify();
      return Promise.resolve(clone(d));
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function newDuel(input: CreateDuelInput): Duel {
    const friend = input.friendId ? accounts.find((a) => a.id === input.friendId) : undefined;
    return {
      id: `m${seq++}`,
      hobbyId: input.hobbyId,
      minutes: input.minutes,
      goal: input.goal ?? null,
      customHobby: input.customHobby ?? null,
      lengthDays: input.lengthDays ?? 7,
      slots: slotsFor(input),
      frequency: input.frequency ?? 'daily',
      timesPerWeek: input.timesPerWeek ?? null,
      verification: input.verification ?? 'mutual',
      verificationProposedBy: 'me',
      declinedToday: false,
      mode: input.mode ?? 'compete',
      unit: input.unit?.trim() || null,
      target: input.target ?? null,
      myTotal: input.unit?.trim() ? 0 : null,
      theirTotal: input.unit?.trim() ? 0 : null,
      status: 'pending',
      opponent: friend ? { id: friend.id, name: friend.name, tone: 'opponent', deleted: false, avatar: null, title: null } : null,
      creator: self(),
      viewerIsCreator: true,
      inviteCode: makeCode(new Set(duels.map((d) => d.inviteCode ?? ''))),
      findPartner: !friend && !!input.findPartner,
      myStake: 0, // bets need coins, and coins need the server
      theirStake: 0,
      startedAt: null,
      today: 0,
      myDays: [],
      theirDays: [],
      myRestDays: [],
      restLeft: (input.frequency ?? 'daily') === 'daily' ? 2 : 0,
      theirPending: null,
      activity: [],
      pausedUntil: null,
      result: null,
    };
  }

  /** The amount of a check-in (the API's clean_amount): required in a number duel, not allowed in a yes/no one. */
  function cleanAmount(d: Duel, amount: number | undefined): number | null {
    if (d.unit == null) {
      if (amount != null) throw new Error('This duel doesn’t track a number.');
      return null;
    }
    if (amount == null) throw new Error(`Add how many ${d.unit} to check in.`);
    const rounded = Math.round(amount * 100) / 100;
    if (!Number.isFinite(amount) || rounded <= 0 || amount > AMOUNT_MAX) throw new Error(`Pick a number between 0 and ${AMOUNT_MAX}.`);
    return rounded;
  }

  /** Log an amount on today's check-in (number duels): my total and the activity feed. */
  function logAmount(d: Duel, amount: number | null) {
    if (amount == null) return;
    d.myTotal = Math.round(((d.myTotal ?? 0) + amount) * 100) / 100;
    const today = d.activity.find((a) => a.who === 'me' && a.dayIndex === d.today);
    if (today) today.amount = Math.round(((today.amount ?? 0) + amount) * 100) / 100;
    else d.activity.unshift({ who: 'me', minutes: d.minutes, note: '', createdAt: new Date().toISOString(), confirmed: d.verification === 'honor', dayIndex: d.today, photo: d.verification === 'photo', amount });
  }

  /** The checks every check-in shares (the API's _check_in_allowed), then today is logged. */
  function addCheckIn(d: Duel): Duel {
    if (d.status !== 'active') throw new Error('This duel is not active.');
    if (d.myDays.includes(d.today)) throw new Error('You already checked in today.');
    if (d.myDays.length >= d.slots) throw new Error('You have done all your check-ins for this duel.');
    if (d.frequency !== 'daily') {
      const week = Math.floor(d.today / 7);
      const perWeek = d.frequency === 'weekly' ? 1 : d.timesPerWeek ?? 0;
      const quota = Math.min(perWeek, d.lengthDays - week * 7, 7);
      if (d.myDays.filter((day) => Math.floor(day / 7) === week).length >= quota) throw new Error('You have done all your check-ins for this week.');
    }
    d.myDays.push(d.today);
    return d;
  }

  const start = (next: Me) => {
    me = next;
    notify();
    return Promise.resolve(clone(next));
  };

  return {
    mode: 'mock',
    host: 'in-memory mock (nothing is saved)',
    ping: () => Promise.resolve(true),

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    getMe: () => Promise.resolve(me ? clone(me) : null),
    register({ name, email, password }) {
      if (accounts.some((a) => a.email === email)) return fail('That email already has an account. Try logging in.');
      const id = `u${users++}`;
      const profile = { bio: null, interests: [], avatar: null, city: null, showOnExplore: true, showOnHabits: true, titleId: null, title: null };
      accounts.push({ id, name, email, password, verified: false, profile });
      return start({ id, name, email, emailVerified: false, ...profile });
    },
    login({ email, password }) {
      const a = accounts.find((x) => x.email === email);
      if (!a) return fail('No account with that email. Try creating one.');
      if (a.password !== password) return fail('Wrong password.');
      duels = [];
      return start({ id: a.id, name: a.name, email, emailVerified: a.verified, ...a.profile });
    },
    // The mock sends no email: any 6 digits verify.
    verifyEmail(code) {
      if (!me) return fail('Please sign in.');
      if (!/^\d{6}$/.test(code.trim())) return fail('Enter the 6-digit code.');
      const a = accounts.find((x) => x.id === me!.id);
      if (a) a.verified = true;
      return start({ ...me, emailVerified: true });
    },
    resendCode: () => Promise.resolve(),
    logout() {
      me = null;
      duels = [];
      notify();
      return Promise.resolve();
    },

    updateProfile(input: ProfileInput) {
      if (!me) return fail('Please sign in.');
      const next = { ...me };
      if ('bio' in input) {
        const bio = (input.bio ?? '').trim();
        if (bio.length > 160) return fail('Keep your bio under 160 characters.');
        next.bio = bio || null;
      }
      if ('interests' in input) next.interests = [...new Set((input.interests ?? []).map((i) => i.trim().toLowerCase()))].filter(Boolean).slice(0, 12);
      if ('avatar' in input) next.avatar = input.avatar?.trim() || null;
      if ('city' in input) {
        const city = (input.city ?? '').split(/\s+/).filter(Boolean).join(' ');
        if (city.length > CITY_MAX) return fail(`Keep your city under ${CITY_MAX} characters.`);
        next.city = city || null;
      }
      // The mock has no trophy rules (they live in the API), so nothing is ever earned and no title can be worn.
      if (input.titleId) return fail('Earn that trophy first.');
      if ('titleId' in input) {
        next.titleId = null;
        next.title = null;
      }
      const account = accounts.find((a) => a.id === me!.id);
      if (input.showOnExplore !== undefined) next.showOnExplore = input.showOnExplore;
      if (input.showOnHabits !== undefined) next.showOnHabits = input.showOnHabits;
      if (account) account.profile = { bio: next.bio, interests: next.interests, avatar: next.avatar, city: next.city, showOnExplore: next.showOnExplore, showOnHabits: next.showOnHabits, titleId: next.titleId, title: next.title };
      return start(next);
    },
    // The mock has only one person, so there are no friends' duels to keep: the account and its duels just go.
    deleteAccount() {
      if (!me) return fail('Please sign in.');
      const id = me.id;
      accounts.splice(accounts.findIndex((a) => a.id === id), 1);
      me = null;
      duels = [];
      notify();
      return Promise.resolve();
    },

    searchUsers(query): Promise<UserHit[]> {
      const q = query.trim().toLowerCase();
      if (!me || q.length < 2) return Promise.resolve([]);
      const hits = accounts
        .filter((a) => a.id !== me!.id && (a.name.toLowerCase().includes(q) || a.email.startsWith(q)))
        .map((a) => ({ id: a.id, name: a.name, emailHint: `${a.email[0]}***@${a.email.split('@')[1]}`, level: null, avatar: a.profile.avatar }));
      return Promise.resolve(hits);
    },

    // One person and no one else: nobody to suggest and no one else's duals; trending counts only my own live duals.
    getExplore(): Promise<Explore> {
      const counts = new Map<string, number>();
      for (const d of duels) if (d.status === 'active' || d.status === 'paused') counts.set(d.hobbyId, (counts.get(d.hobbyId) ?? 0) + 1);
      const trending = [...counts].sort((x, y) => y[1] - x[1]).map(([hobbyId, n]) => ({ hobbyId, activeDuals: n, players: n }));
      return Promise.resolve({ people: [], trending, feed: [], openDuels: [] });
    },

    listDuels: () => Promise.resolve(me ? clone(duels) : []),
    getDuel: (id) => act(id, (d) => d),
    getDuelByCode(code) {
      const d = duels.find((x) => x.status === 'pending' && x.inviteCode === code.trim().toUpperCase());
      return d ? Promise.resolve(clone(d)) : fail('We couldn’t find that code. Check it and try again.');
    },
    createDuel(input) {
      if (!me) return fail('Please sign in.');
      const d = newDuel(input);
      duels = [d, ...duels];
      notify();
      return Promise.resolve(clone(d));
    },
    cancelInvite(id) {
      const d = duels.find((x) => x.id === id);
      if (!d) return fail('Duel not found.');
      if (d.status !== 'pending' || !d.viewerIsCreator) return fail('Only an invite that has not been accepted can be cancelled.');
      duels = duels.filter((x) => x.id !== id);
      notify();
      return Promise.resolve();
    },
    acceptDuel: (id) =>
      act(id, (d) => {
        if (d.status !== 'pending') throw new Error('This duel was already accepted.');
        d.status = 'active';
        d.startedAt = new Date().toISOString();
        d.inviteCode = null;
        return d;
      }),

    checkIn: (id, amount) =>
      act(id, (d) => {
        if (d.verification === 'photo') throw new Error('This duel uses photo check-ins: add a photo to check in.');
        const n = cleanAmount(d, amount);
        // A number duel can log again the same day: it adds to today's check-in.
        if (n == null || !d.myDays.includes(d.today)) addCheckIn(d);
        logAmount(d, n);
        return d;
      }),
    checkInPhoto: (id, image, amount) =>
      act(id, (d) => {
        if (d.verification !== 'photo') throw new Error('This duel doesn’t use photo check-ins.');
        const n = cleanAmount(d, amount);
        addCheckIn(d);
        logAmount(d, n);
        photos.set(`${d.id}:${d.today}`, { contentType: 'image/jpeg', data: image.replace(/^data:[^,]*,/, '') });
        return d;
      }),
    // The mock has no friend, so nothing ever waits for me to accept or decline.
    declineFriend: () => fail('There is no check-in waiting for you.'),
    getPhoto(id, day, who) {
      const photo = who === 'me' ? photos.get(`${id}:${day}`) : undefined;
      return photo ? Promise.resolve(clone(photo)) : fail('Photo not found.');
    },
    suggestVerification: (id, verification) =>
      act(id, (d) => {
        if (d.status !== 'pending') throw new Error('This duel was already accepted.');
        if (d.verification === verification) throw new Error('That is already the method. Accept it, or pick a different one.');
        d.verification = verification;
        return d;
      }),
    addCheckInDetails: (id) => act(id, (d) => d),
    confirmFriend: (id) => act(id, (d) => d),
    restDay: (id) =>
      act(id, (d) => {
        if (d.frequency !== 'daily') throw new Error('Rest days are only for daily duels. In this one you pick the days yourself.');
        if (d.restLeft <= 0) throw new Error('No rest days left this week.');
        if (d.myDays.includes(d.today) || d.myRestDays.includes(d.today)) throw new Error('Today is already logged.');
        d.myRestDays.push(d.today);
        d.restLeft -= 1;
        return d;
      }),
    pause: (id) =>
      act(id, (d) => {
        d.status = 'paused';
        d.pausedUntil = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
        return d;
      }),
    resume: (id) =>
      act(id, (d) => {
        d.status = 'active';
        d.pausedUntil = null;
        return d;
      }),
    forfeit: (id) =>
      act(id, (d) => {
        d.status = 'finished';
        d.today = 7;
        d.result = d.mode === 'together' ? { winner: null, forfeitedBy: 'me', completed: 'neither' } : { winner: 'them', forfeitedBy: 'me', completed: null };
        return d;
      }),
    rematch(id, kind) {
      try {
        if (!me) return fail('Please sign in.');
        const old = find(id);
        if (old.status !== 'finished') throw new Error('You can start a rematch once this duel is over.');
        const d = newDuel({
          hobbyId: old.hobbyId,
          minutes: kind === 'easier' ? easierMinutes(old.minutes) : old.minutes,
          frequency: old.frequency,
          timesPerWeek: old.timesPerWeek,
          verification: old.verification,
          mode: old.mode,
          unit: old.unit,
          target: old.target,
          friendId: old.opponent?.id ?? null,
        });
        duels = [d, ...duels];
        notify();
        return Promise.resolve(clone(d));
      } catch (e) {
        return Promise.reject(e);
      }
    },

    getStats(): Promise<Stats> {
      const mine = duels.filter((d) => d.status !== 'pending');
      return Promise.resolve({
        duelsWon: mine.filter((d) => d.result?.winner === 'me').length,
        daysCheckedIn: mine.reduce((n, d) => n + d.myDays.length, 0),
        currentStreak: 0,
        recentCheckIns: [],
        xp: 0,
        tier: 'Bronze',
        nextTier: null,
        xpToNext: null,
        progress: 0,
        restDaysPerDuel: 2,
        tiers: [],
        trophies: [],
      });
    },
    getGroups(): Promise<Groups> {
      if (!me) return Promise.resolve({ rivals: [], leaderboard: [] });
      return Promise.resolve({
        rivals: [],
        leaderboard: [{ id: me.id, name: me.name, tone: 'you', wins: duels.filter((d) => d.result?.winner === 'me').length, isYou: true, avatar: me.avatar, title: me.title }],
      });
    },
    // The mock has no shop catalog (it lives in the API), so nothing is for sale and every piece is free.
    getShop: (): Promise<Shop> =>
      Promise.resolve({ coins: 0, tier: 'Bronze', items: [], rates: { checkIn: 0, finishedDuel: 0, duelWon: 0, trophy: 0, habitCheckIn: 0, stakes: [0] } }),
    buyItem: () => fail('The shop needs the server.'),
    // Photos, chat, proposals and profiles need the other person, so the one-person mock has none of them.
    getMessages: (): Promise<Message[]> => Promise.resolve([]),
    sendMessage: () => fail('Chat needs the server.'),
    propose: () => fail('Suggestions need the server.'),
    answerProposal: () => fail('Suggestions need the server.'),
    getProfile: (): Promise<Profile> => fail('Profiles need the server.'),
    // Community habits are a catalog in the API with real members; the one-person mock has none.
    getHabits: (): Promise<Habit[]> => Promise.resolve([]),
    getHabit: (): Promise<HabitDetail> => fail('Habits need the server.'),
    joinHabit: () => fail('Habits need the server.'),
    leaveHabit: () => fail('Habits need the server.'),
    habitCheckIn: () => fail('Habits need the server.'),
  };
}
