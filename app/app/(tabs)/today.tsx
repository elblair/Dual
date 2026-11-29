import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Camera, ChartColumn, Check, ChevronRight, Clock, HeartHandshake, Plus, Users } from 'lucide-react-native';
import { Avatar, Button, Card, Chip, ConnectionBadge, ErrorBanner, ErrorView, LoadingView, Logo, Pill, PlayerRow, Screen, StreakCard, Text } from '@/components';
import { useData, useDuels, useGroups, useMe, useStats, type Duel } from '@/data';
import { hobbyIcons } from '@/lib/hobbyIcons';
import { canLogMore, daysLeftLabel, isTogether, resultLabel, withText, friendName, goalText, hobbyLabel, isNumberDuel, loggedText, myDayStates, needsCheckIn, pendingInviteLabel, scoreColor, scoreText, theirDayStates, verificationChip } from '@/lib/duel';
import { todayLabel } from '@/lib/dates';
import { recapNumbers, signed, thisWeek } from '@/lib/week';
import { doneHref, duelHref, logHref, photoHref, resultHref, sentHref } from '@/lib/routes';
import { VERIFICATIONS } from '@/data/catalog';
import { useRefresh } from '@/lib/useRefresh';
import { useTheme } from '@/theme';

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
  const { refreshing, onRefresh } = useRefresh(refetchMe, refetchDuels, refetchStats, refetchGroups);
  const [actionError, setActionError] = useState('');

  if (meLoading || duelsLoading) {
    return (
      <Screen tabBar>
        <ConnectionBadge />
        <LoadingView />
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
  const toConfirm = live.filter((d) => d.status === 'active' && d.theirPending);
  const todo = invites.length + toCheckIn.length + toConfirm.length;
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

  const checkIn = (d: Duel) => {
    // A photo duel needs a photo: the photo screen takes it and checks in.
    if (d.verification === 'photo') {
      router.push(photoHref(d.id));
      return;
    }
    // A number duel asks how much first.
    if (isNumberDuel(d)) {
      router.push(logHref(d.id));
      return;
    }
    run(async () => {
      await data.checkIn(d.id);
      router.push(doneHref(d.id));
    });
  };

  // Tap the card to see the invite and suggest a different check-in method; the pill accepts it as it is.
  const inviteCard = (d: Duel) => (
    <Card key={d.id} variant="surface" style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="See this invite"
        disabled={!d.inviteCode}
        onPress={() => d.inviteCode && router.push({ pathname: '/accept', params: { code: d.inviteCode } })}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}
      >
        <Avatar name={d.creator.name} tone="opponent" size="md" look={d.creator.avatar} />
        <View style={{ flex: 1, gap: t.spacing.hairline }}>
          <Text variant="bodyStrong">{d.creator.name} invited you</Text>
          <Text variant="caption" color="muted">
            {hobbyLabel(d)} · {goalText(d)} · {d.lengthDays} days · {VERIFICATIONS[d.verification].label}
          </Text>
        </View>
      </Pressable>
      {d.verificationProposedBy === 'me' ? (
        <Text variant="smallStrong" color="muted">
          Waiting
        </Text>
      ) : (
        <Pill label="Accept" tone="maroon" onPress={() => run(() => data.acceptDuel(d.id))} />
      )}
    </Card>
  );

  const heroCard = (d: Duel) => {
    const Icon = hobbyIcons[d.hobbyId] ?? hobbyIcons['custom'];
    const friendDone = d.theirDays.includes(d.today) || !!d.theirPending;
    return (
      <Card key={d.id} variant="maroon" style={{ borderRadius: t.radii.hero, padding: t.spacing.s18, gap: t.spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
          <View
            style={{
              width: t.sizes.iconTile,
              height: t.sizes.iconTile,
              borderRadius: t.radii.md,
              backgroundColor: t.colors.overlayLight,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size={t.sizes.icon.xl} color={t.colors.white} strokeWidth={2} />
          </View>
          <View style={{ flex: 1, gap: t.spacing.hairline }}>
            <Text variant="headingSm" color="white">
              {goalText(d)}
            </Text>
            <Text variant="small" color="onDarkMuted">
              {withText(d)} · {friendDone ? 'done today' : 'not yet today'}
            </Text>
            {d.declinedToday ? (
              <Text variant="small" color="onDarkMuted">
                {`${friendName(d)} declined your photo. Take another one.`}
              </Text>
            ) : null}
          </View>
        </View>
        <Button
          label={d.verification === 'photo' ? 'Add a photo' : d.unit ? `Log ${d.unit}` : 'I did it'}
          variant="orange"
          icon={d.verification === 'photo' ? Camera : d.unit ? Plus : Check}
          onPress={() => checkIn(d)}
        />
      </Card>
    );
  };

  const confirmCard = (d: Duel) => (
    <Card key={d.id} variant="surface" style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="See this check-in"
        onPress={() => router.push('/confirm')}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}
      >
        <Avatar name={friendName(d)} tone="opponent" size="md" look={d.opponent?.avatar} />
        <View style={{ flex: 1, gap: t.spacing.hairline }}>
          <Text variant="bodyStrong">
            {d.theirPending?.photo
              ? `${friendName(d)} sent a photo`
              : d.theirPending
              ? `Confirm ${friendName(d)}’s ${loggedText(d, d.theirPending)}`
              : ''}
          </Text>
          {d.theirPending?.note ? (
            <Text variant="caption" color="muted">
              “{d.theirPending.note}”
            </Text>
          ) : null}
        </View>
      </Pressable>
      {/* A photo is looked at first (Confirm screen); a plain check-in is confirmed right here. */}
      {d.theirPending?.photo ? (
        <Pill label="See photo" tone="maroon" onPress={() => router.push('/confirm')} />
      ) : (
        <Pill label="OK" tone="maroon" onPress={() => run(() => data.confirmFriend(d.id))} />
      )}
    </Card>
  );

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

  const sentCard = (d: Duel) => (
    <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push(sentHref(d.id))}>
    <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="cardTitle">{hobbyLabel(d)}</Text>
        <Text variant="smallStrong" color="muted">
          Invited
        </Text>
      </View>
      <Text variant="caption" color="muted">
        {d.opponent && d.verificationProposedBy === 'them'
          ? `${d.opponent.name} suggests ${VERIFICATIONS[d.verification].label}. Tap to answer.`
          : d.opponent
          ? `Waiting for ${d.opponent.name} to accept.`
          : `${pendingInviteLabel(d)}. They enter it with “Enter an invite code”. Tap to see it again.`}
      </Text>
    </Card>
    </Pressable>
  );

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
        Hey, {me.name} · {todo === 0 ? 'nothing to do right now' : `${todo} ${todo === 1 ? 'thing' : 'things'} to do`}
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

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="bodyStrong" color="muted">
          {invites.length > 0 ? 'Pending invites' : ''}
        </Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/code')} hitSlop={8}>
          <Text variant="labelMedium" color="link">
            Enter an invite code
          </Text>
        </Pressable>
      </View>
      {invites.map(inviteCard)}

      {toCheckIn.map(heroCard)}
      {toConfirm.map(confirmCard)}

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
    </Screen>
  );
}
