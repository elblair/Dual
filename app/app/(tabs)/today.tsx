import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { ChartColumn, Check, ChevronRight, Clock, Globe, HeartHandshake, Hourglass, Mail, Plus, UserCheck, Users, type LucideIcon } from 'lucide-react-native';
import { Avatar, AvatarStack, Button, Card, CelebrationModal, Chip, CoinToast, Confetti, ConnectionBadge, ErrorBanner, ErrorView, Logo, Pill, PlayerRow, Pulse, Screen, SkeletonScreen, StreakCard, Text, TodoRow } from '@/components';
import { useData, useDuels, useGroups, useHabits, useMe, useShop, useStats, type Duel, type Habit } from '@/data';
import { VERIFICATIONS } from '@/data/catalog';
import { habitIcon } from '@/lib/habitIcons';
import { useCelebrations } from '@/lib/useCelebrations';
import { buzz } from '@/lib/haptics';
import { hobbyIcons } from '@/lib/hobbyIcons';
import { canLogMore, checkedInToday, daysLeftLabel, friendName, goalText, hobbyLabel, isNumberDuel, isTogether, loggedText, myDayStates, needsCheckIn, pendingInviteLabel, resultLabel, scoreColor, scoreText, theirDayStates, verificationChip, withText } from '@/lib/duel';
import { todayLabel } from '@/lib/dates';
import { recapNumbers, signed, thisWeek } from '@/lib/week';
import { duelHref, logHref, photoHref, resultHref, sentHref } from '@/lib/routes';
import { useRefresh } from '@/lib/useRefresh';
import { funColor, useTheme } from '@/theme';

/** Today (Figma 215:185): what to do today, pending invites, and this week's progress. Everything comes from the API. */
export default function TodayScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { data: me, error: meError, loading: meLoading, refetch: refetchMe } = useMe();
  const { data: duels, error: duelsError, loading: duelsLoading, refetch: refetchDuels } = useDuels();
  // Stats and crew only add cards: if they fail to load, Today still works without them.
  const { data: stats, refetch: refetchStats } = useStats();
  const { data: groups, refetch: refetchGroups } = useGroups();
  const { data: habits, refetch: refetchHabits } = useHabits();
  const { data: shop, refetch: refetchShop } = useShop();
  const { refreshing, onRefresh } = useRefresh(refetchMe, refetchDuels, refetchStats, refetchGroups, refetchHabits, refetchShop);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [crossed, setCrossed] = useState<string[]>([]);
  const [reward, setReward] = useState<{ key: string; coins: number } | null>(null);
  const celebrations = useCelebrations(stats ?? null, shop ?? null, duels ?? null);

  if (meLoading || duelsLoading) {
    return (
      <Screen tabBar gap="loose">
        <ConnectionBadge />
        <SkeletonScreen />
      </Screen>
    );
  }
  if (!me && !meError) return <Redirect href="/welcome" />; // signed out
  if (!me || !duels) {
    return (
      <Screen tabBar>
        <ConnectionBadge />
        <ErrorView message={(meError ?? duelsError)?.message ?? 'Something went wrong.'} onRetry={onRefresh} />
      </Screen>
    );
  }
  const loadError = duelsError ?? meError;

  const invites = duels.filter((d) => d.status === 'pending' && !d.viewerIsCreator);
  const sent = duels.filter((d) => d.status === 'pending' && d.viewerIsCreator);
  const live = duels.filter((d) => d.status === 'active' || d.status === 'paused');
  const finished = duels.filter((d) => d.status === 'finished');
  const toCheckIn = live.filter(needsCheckIn);
  const hasHistory = duels.some((d) => d.status !== 'pending');
  const streak = stats?.currentStreak ?? 0;
  const streakSubtitle =
    toCheckIn.length > 0
      ? streak > 0
        ? 'Check in today to keep it going'
        : 'Check in today to start one'
      : live.length > 0
        ? 'You’re all checked in for today'
        : 'Start or accept a duel to keep it going';
  const crew = (groups?.rivals ?? []).filter((r) => !r.person.deleted); // a deleted account can't be challenged
  const recap = recapNumbers(stats?.recentCheckIns ?? []);

  /** Run a button action and show its error (for example "Can’t reach the server") instead of swallowing it. */
  async function run(fn: () => Promise<unknown>) {
    setActionError('');
    try {
      await fn();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  }

  // To do: cross it off right here (with a pop, coins and confetti). A photo duel opens the photo screen, a number duel asks how much.
  const doDuel = (d: Duel) => {
    if (d.verification === 'photo') {
      router.push(photoHref(d.id));
      return;
    }
    if (isNumberDuel(d)) {
      router.push(logHref(d.id));
      return;
    }
    run(async () => {
      setBusyId(d.id);
      try {
        await data.checkIn(d.id);
        celebrate(d.id, shop?.rates.checkIn ?? 0);
      } finally {
        setBusyId(null);
      }
    });
  };
  const doHabit = (h: Habit) =>
    run(async () => {
      setBusyId(h.id);
      try {
        await data.habitCheckIn(h.id);
        celebrate(h.id, shop?.rates.habitCheckIn ?? 0);
      } finally {
        setBusyId(null);
      }
    });
  const doConfirm = (d: Duel) =>
    d.theirPending?.photo
      ? router.push('/confirm')
      : run(async () => {
          setBusyId(`c${d.id}`);
          try {
            await data.confirmFriend(d.id);
            celebrate(`c${d.id}`, 0);
          } finally {
            setBusyId(null);
          }
        });
  function celebrate(key: string, coins: number) {
    buzz('success');
    setCrossed((c) => [...c, key]);
    setReward({ key: `${key}:${Date.now()}`, coins });
  }

  const dualCard = (d: Duel) => (
    <Card key={d.id} variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.md }}>
      <Pressable accessibilityRole="button" onPress={() => router.push(duelHref(d.id))} style={{ gap: t.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="cardTitle">{hobbyLabel(d)}</Text>
          {d.status === 'paused' ? (
            <Text variant="smallStrong" color="muted">
              Paused
            </Text>
          ) : (
            <Text variant="cardTitle" color={scoreColor(d)}>
              {scoreText(d)}
            </Text>
          )}
        </View>
        <PlayerRow name={me.name} label="You" avatarTone="you" dotsTone="you" days={myDayStates(d)} look={me.avatar} />
        <PlayerRow name={friendName(d)} avatarTone="opponent" dotsTone="opponent" days={theirDayStates(d)} look={d.opponent?.avatar} />
        {d.status === 'active' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
            {isTogether(d) ? <Chip icon={HeartHandshake} label="Together" /> : null}
            <Chip icon={Users} label={verificationChip(d)} />
            <Chip icon={Clock} label={daysLeftLabel(d)} />
          </View>
        ) : null}
      </Pressable>
      {/* A number duel adds up during the day: log more after today's check-in (outside the card's own button). */}
      {canLogMore(d) && d.unit ? (
        <Button label={`Log more ${d.unit}`} variant="soft" icon={Plus} onPress={() => router.push(logHref(d.id))} />
      ) : null}
    </Card>
  );

  // a pending invite I sent: a breathing radar while it waits (for a friend, or for anyone on Explore)
  const sentCard = (d: Duel) => {
    const color = funColor(t, d.id);
    return (
      <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push(sentHref(d.id))}>
        <Card variant="outline" style={{ padding: t.spacing.xl, gap: t.spacing.md, backgroundColor: color.bg, borderColor: 'transparent' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
            <Pulse size={t.sizes.avatar.lg} color={color.accent}>
              {d.opponent ? (
                <Avatar name={d.opponent.name} tone="opponent" size="md" look={d.opponent.avatar} />
              ) : (
                <Avatar name={d.findPartner ? 'Looking for a partner' : 'Waiting for a friend'} icon={d.findPartner ? Globe : Hourglass} tone="neutral" size="md" />
              )}
            </Pulse>
            <View style={{ flex: 1, gap: t.spacing.hairline }}>
              <Text variant="eyebrow" style={{ color: color.accent }}>
                {d.findPartner ? 'LOOKING FOR A PARTNER' : 'WAITING'}
              </Text>
              <Text variant="cardTitle">{goalText(d)}</Text>
              <Text variant="caption" color="muted">
                {d.opponent && d.verificationProposedBy === 'them'
                  ? `${d.opponent.name} suggests ${VERIFICATIONS[d.verification].label}. Tap to answer.`
                  : d.opponent
                  ? `Waiting for ${d.opponent.name} to accept.`
                  : d.findPartner
                    ? 'Posted on Explore. The first person to accept is your opponent.'
                    : `${pendingInviteLabel(d)}. Tap to see it again.`}
              </Text>
            </View>
          </View>
          {d.findPartner ? (
            <Pill label="Cancel" tone="soft" onPress={() => run(() => data.cancelInvite(d.id))} style={{ alignSelf: 'flex-start' }} />
          ) : null}
        </Card>
      </Pressable>
    );
  };

  // a community habit I joined, as a card in a carousel (like Explore)
  const habitCard = (h: Habit) => {
    const Icon = habitIcon(h);
    const color = funColor(t, h.id);
    return (
      <Pressable
        key={h.id}
        accessibilityRole="button"
        accessibilityLabel={h.title}
        onPress={() => router.push(`/habit/${h.id}`)}
        style={{ width: t.sizes.habitCard, gap: t.spacing.sm, padding: t.spacing.lg, borderRadius: t.radii.lg, backgroundColor: color.bg }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ width: t.sizes.iconTile, height: t.sizes.iconTile, borderRadius: t.radii.pill, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={t.sizes.icon.lg} color={color.accent} strokeWidth={2} />
          </View>
          {h.checkedInToday ? <Check size={t.sizes.icon.lg} color={t.colors.success} strokeWidth={2.4} /> : null}
        </View>
        <Text variant="label" numberOfLines={2} style={{ minHeight: t.sizes.habitTitle }}>
          {h.title}
        </Text>
        <AvatarStack people={h.faces} total={h.members} ring={color.bg} />
        <Text variant="caption" color="muted">
          {h.myStreak} in a row
        </Text>
      </Pressable>
    );
  };
  const myHabits = (habits ?? []).filter((h) => h.joined);

  // To do rows: invites to answer, partners to confirm, duels and habits to check in on. Ones done today stay, crossed off.
  type Row = { key: string; busyKey: string; title: string; subtitle?: string; icon: LucideIcon; accent: string; done: boolean; onDo?: () => void; onOpen?: () => void };
  const todoRows: Row[] = [
    ...invites.map((d): Row => ({
      key: `i${d.id}`, busyKey: `i${d.id}`, title: d.verificationProposedBy === 'me' ? `Waiting on ${d.creator.name}` : `Answer ${d.creator.name}’s invite`,
      subtitle: d.verificationProposedBy === 'me' ? `You suggested ${VERIFICATIONS[d.verification].label}` : `${goalText(d)} · ${d.lengthDays} days · ${VERIFICATIONS[d.verification].label}`, icon: Mail,
      accent: funColor(t, d.id).accent, done: false,
      onDo: () => (d.inviteCode ? router.push({ pathname: '/accept', params: { code: d.inviteCode } }) : run(() => data.acceptDuel(d.id))),
      onOpen: () => (d.inviteCode ? router.push({ pathname: '/accept', params: { code: d.inviteCode } }) : undefined),
    })),
    ...live.filter((d) => d.status === 'active' && (d.theirPending || crossed.includes(`c${d.id}`))).map((d): Row => ({
      key: `c${d.id}`, busyKey: `c${d.id}`, title: `Confirm ${friendName(d)}’s check-in`, subtitle: d.theirPending ? `${loggedText(d, d.theirPending)}${d.theirPending.photo ? ' · with a photo' : ''}` : 'Confirmed',
      icon: UserCheck, accent: funColor(t, d.id).accent, done: !d.theirPending, onDo: () => doConfirm(d), onOpen: () => router.push(duelHref(d.id)),
    })),
    ...live.filter((d) => needsCheckIn(d) || checkedInToday(d)).map((d): Row => ({
      key: `d${d.id}`, busyKey: d.id, title: goalText(d), subtitle: d.declinedToday ? `${friendName(d)} declined your photo. Take another one.` : `${isTogether(d) ? 'with' : 'vs'} ${friendName(d)}${d.verification === 'photo' ? ' · photo proof' : ''}`,
      icon: hobbyIcons[d.hobbyId] ?? hobbyIcons['custom'], accent: funColor(t, d.id).accent, done: checkedInToday(d), onDo: () => doDuel(d), onOpen: () => router.push(duelHref(d.id)),
    })),
    ...myHabits.map((h): Row => ({
      key: `h${h.id}`, busyKey: h.id, title: h.title, subtitle: `Habit · ${h.myStreak} in a row`, icon: habitIcon(h), accent: funColor(t, h.id).accent,
      done: h.checkedInToday, onDo: () => doHabit(h), onOpen: () => router.push(`/habit/${h.id}`),
    })),
  ].sort((a, b) => Number(a.done) - Number(b.done));
  const todoLeft = todoRows.filter((r) => !r.done).length;

  const finishedCard = (d: Duel) => (
    <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push(resultHref(d.id))}>
      <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="cardTitle">{hobbyLabel(d)} · finished</Text>
          <Text variant="cardTitle" color={scoreColor(d)}>
            {scoreText(d)}
          </Text>
        </View>
        <Text variant="caption" color="muted">
          {withText(d)} · {resultLabel(d) || 'see the result'}
        </Text>
      </Card>
    </Pressable>
  );

  return (
    <Screen scroll tabBar gap="loose" refresh={{ refreshing, onRefresh }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ gap: t.spacing.hairline }}>
          <Text variant="eyebrow" color="muted">
            {todayLabel()}
          </Text>
          <Text variant="display">Today</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="You" onPress={() => router.navigate('/you')}>
          <Avatar name={me.name} tone="you" size="header" look={me.avatar} />
        </Pressable>
      </View>

      <ConnectionBadge />
      {loadError ? <ErrorBanner message={`${loadError.message} Pull down to try again.`} /> : null}
      {actionError ? <ErrorBanner message={actionError} /> : null}

      <Text variant="bodyStrong" color="muted">
        Hey, {me.name} · {todoLeft === 0 ? 'nothing left to do right now' : `${todoLeft} ${todoLeft === 1 ? 'thing' : 'things'} to do`}
      </Text>

      {hasHistory ? (
        <StreakCard
          title={streak > 0 ? `${streak}-day streak` : 'No streak yet'}
          subtitle={streakSubtitle}
          week={thisWeek(stats?.recentCheckIns ?? [])}
        />
      ) : null}

      {duels.length === 0 ? (
        <Card variant="surface" style={{ gap: t.spacing.xl }}>
          <Logo size="xl" mark />
          <Text variant="headingSm">No duels yet</Text>
          <Text variant="small" color="muted">
            Pick a hobby, challenge a friend, and check in once a day. Whoever shows up more wins.
          </Text>
          <Button label="Start a duel" onPress={() => router.push('/hobby')} />
        </Card>
      ) : null}

      {/* To do: everything to tap today in one list, crossed off as you go */}
      {todoRows.length > 0 ? (
        <Card variant="surface" style={{ gap: 0, paddingVertical: t.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="headingSm">To do</Text>
            <Text variant="captionStrong" color="muted">
              {todoRows.filter((r) => r.done).length} of {todoRows.length} done
            </Text>
          </View>
          {reward ? <CoinToast amount={reward.coins} play={reward.key} /> : null}
          {todoRows.map((r) => (
            <TodoRow key={r.key} title={r.title} subtitle={r.subtitle} icon={r.icon} accent={r.accent} done={r.done} busy={busyId === r.busyKey} onDo={r.onDo} onOpen={r.onOpen} />
          ))}
        </Card>
      ) : null}

      <Pressable accessibilityRole="link" onPress={() => router.push('/code')} hitSlop={8} style={{ alignSelf: 'flex-end' }}>
        <Text variant="labelMedium" color="link">
          Enter an invite code
        </Text>
      </Pressable>

      {myHabits.length > 0 ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="headingSm">Your habits</Text>
            <Pressable accessibilityRole="link" onPress={() => router.navigate('/explore')} hitSlop={8}>
              <Text variant="labelMedium" color="link">
                Find more
              </Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: t.spacing.md, paddingRight: t.spacing.lg }}>
            {myHabits.map(habitCard)}
          </ScrollView>
        </>
      ) : null}

      {live.length + sent.length + finished.length > 0 ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="headingSm">Your duals</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push('/hobby')} hitSlop={8}>
              <Text variant="labelMedium" color="link">
                + New
              </Text>
            </Pressable>
          </View>
          {live.map(dualCard)}
          {sent.map(sentCard)}
          {finished.map(finishedCard)}
        </>
      ) : null}

      {crew.length > 0 ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="headingSm">Your crew</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/friend', params: { first: '1' } })} hitSlop={8}>
              <Text variant="labelMedium" color="link">
                Invite
              </Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xl }}>
            {crew.map((r) => (
              <Pressable
                key={r.person.id}
                accessibilityRole="button"
                accessibilityLabel={`Challenge ${r.person.name}`}
                onPress={() => router.push({ pathname: '/hobby', params: { friendId: r.person.id, friendName: r.person.name } })}
                style={{ alignItems: 'center', gap: t.spacing.s6 }}
              >
                <Avatar name={r.person.name} tone="opponent" size="crew" look={r.person.avatar} />
                <Text variant="caption" color="muted" numberOfLines={1}>
                  {r.person.name}
                </Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel="Invite someone" onPress={() => router.push({ pathname: '/friend', params: { first: '1' } })} style={{ alignItems: 'center', gap: t.spacing.s6 }}>
              <View
                style={{
                  width: t.sizes.avatar.crew,
                  height: t.sizes.avatar.crew,
                  borderRadius: t.sizes.avatar.crew / 2,
                  borderWidth: t.borders.thick,
                  borderColor: t.colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={t.sizes.icon.xl} color={t.colors.muted} strokeWidth={2} />
              </View>
              <Text variant="caption" color="muted">
                Invite
              </Text>
            </Pressable>
          </View>
        </>
      ) : null}

      {hasHistory && stats ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/recap')}>
          <Card variant="surface" style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg, borderRadius: t.radii.lg }}>
            <ChartColumn size={t.sizes.icon.xl} color={t.colors.ink} strokeWidth={2} />
            <View style={{ flex: 1, gap: t.spacing.hairline }}>
              <Text variant="label">Weekly recap</Text>
              <Text variant="caption" color="muted">
                {recap.thisWeek} {recap.thisWeek === 1 ? 'day' : 'days'} practiced · {signed(recap.thisWeek - recap.lastWeek)} vs last week
              </Text>
            </View>
            <ChevronRight size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
          </Card>
        </Pressable>
      ) : null}
      <Confetti play={reward?.key ?? null} />
      <CelebrationModal celebration={celebrations.current} onClose={celebrations.dismiss} />
    </Screen>
  );
}
