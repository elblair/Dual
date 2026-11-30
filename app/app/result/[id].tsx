import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, RefreshCw, Trophy, Users, type LucideIcon } from 'lucide-react-native';
import { Button, Card, CoinToast, Confetti, ErrorView, LoadingView, PlayerRow, Screen, Text, TotalBar } from '@/components';
import { useData, useDuel, useMe, useShop } from '@/data';
import { amountText, easierGoalFor, formatAmount, friendName, goalText, hobbyLabel, isTogether, myDayStates, myScore, teamTotal, theirDayStates, theirScore, totalRows } from '@/lib/duel';
import { duelHref } from '@/lib/routes';
import { useOnboarding } from '@/state/onboarding';
import { useTheme } from '@/theme';

type Next = 'rematch' | 'easier' | 'new';

/** Result (Figma 217:166): shown only for a duel that has really ended. Who won, and three ways to start the next one. */
export default function ResultScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { setHobbyId, setFriend } = useOnboarding();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: duel, error: duelError, loading, refetch } = useDuel(id);
  const { data: me } = useMe();
  const { data: shop } = useShop();
  const [picked, setNext] = useState<Next>('rematch');
  const [error, setError] = useState('');

  if (loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!duel || !me) {
    return (
      <Screen>
        <ErrorView message={duelError?.message ?? 'Duel not found.'} onRetry={refetch} />
      </Screen>
    );
  }
  if (duel.status !== 'finished') return <Redirect href={duelHref(duel.id)} />;

  const a = myScore(duel);
  const b = theirScore(duel);
  const opp = friendName(duel);
  const [sa, sb] = [formatAmount(a), formatAmount(b)];

  const forfeited = duel.result?.forfeitedBy === 'me';
  // Together: nobody wins; the title says who completed the goal (the shared total, in a number duel).
  const team = duel.unit ? amountText(teamTotal(duel), duel.unit) : '';
  const done = duel.result?.completed;
  const togetherTitle =
    done === 'both'
      ? duel.unit
        ? 'You did it together!'
        : 'You both made it!'
      : done === 'me'
        ? `You made it, ${opp} didn’t`
        : done === 'them'
          ? `${opp} made it, you didn’t`
          : done === 'neither'
            ? 'Not this time'
            : `${team} together`;
  const togetherSubtitle = duel.unit
    ? `You logged ${amountText(a, duel.unit)}, ${opp} logged ${amountText(b, duel.unit)}: ${team} together${duel.target ? ` of ${amountText(duel.target, duel.unit)}` : ''}.`
    : `You checked in ${a} of ${duel.slots}, ${opp} ${b} of ${duel.slots}.`;
  const title = isTogether(duel)
    ? togetherTitle
    : forfeited
    ? `${opp} won by forfeit`
    : duel.result?.winner === 'me'
      ? `You won, ${sa} – ${sb}`
      : duel.result?.winner === 'them'
        ? `${opp} won, ${sb} – ${sa}`
        : `It’s a tie, ${sa} – ${sb}`;
  const subtitle = isTogether(duel) && !duel.result?.forfeitedBy
    ? togetherSubtitle
    : forfeited
    ? 'You waved the white flag.'
    : duel.result?.forfeitedBy === 'them'
      ? `${opp} waved the white flag.`
      : duel.unit
        ? `You logged ${amountText(a, duel.unit)}, ${opp} logged ${amountText(b, duel.unit)}.`
        : `You practiced ${a} ${a === 1 ? 'day' : 'days'}, ${opp} practiced ${b}.`;

  // coins from this duel: finishing, winning, and my bet on myself (rates from the API)
  const won = duel.result?.winner === 'me';
  const tie = duel.result?.winner === 'tie';
  const betResult = duel.myStake === 0 || tie || !duel.result?.winner ? 0 : won ? duel.myStake : -duel.myStake;
  const earned = shop ? shop.rates.finishedDuel + (won ? shop.rates.duelWon : 0) + betResult : 0;

  const allOptions: { key: Next; icon: LucideIcon; title: string; sub: string }[] = [
    { key: 'rematch', icon: RefreshCw, title: 'Rematch', sub: `Same goal: ${goalText(duel)}` },
    { key: 'easier', icon: Trophy, title: isTogether(duel) ? 'Easier goal' : 'Easier win', sub: `${easierGoalFor(duel)}, same friend` },
    { key: 'new', icon: Users, title: 'New friend', sub: 'Challenge someone else' },
  ];
  // Someone who deleted their account can't get a rematch: only "New friend" is left. "Easier win" lowers the minutes,
  // which a number duel doesn't use, so it isn't offered there.
  const options = duel.opponent?.deleted
    ? allOptions.filter((o) => o.key === 'new')
    : duel.unit
      ? allOptions.filter((o) => o.key !== 'easier')
      : allOptions;
  const next = options.some((o) => o.key === picked) ? picked : options[0].key;
  const buttonLabel = next === 'rematch' ? 'Send rematch' : next === 'easier' ? 'Send the easier dual' : 'Pick a friend';

  async function go() {
    setError('');
    try {
      if (next === 'new') {
        setHobbyId(duel!.hobbyId);
        setFriend(null);
        router.push('/friend');
        return;
      }
      await data.rematch(duel!.id, next === 'easier' ? 'easier' : 'same');
      router.replace('/today');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  }

  return (
    <Screen scroll>
      <View style={{ alignItems: 'center', gap: t.spacing.s6, paddingVertical: t.spacing.md }}>
        <Text variant="eyebrow" color="orangeDark">
          Dual over · {hobbyLabel(duel)}
        </Text>
        <Text variant="titleLg" align="center">
          {title}
        </Text>
        <Text variant="body" color="muted" align="center">
          {subtitle}
        </Text>
        {shop ? <CoinToast amount={earned} play={duel.id} /> : null}
        {duel.myStake > 0 ? (
          <Text variant="caption" color="muted" align="center">
            {tie ? `A tie: your ${duel.myStake}-coin bet comes back.` : won ? `Your bet paid off: +${duel.myStake} coins.` : `You lost your ${duel.myStake}-coin bet.`}
          </Text>
        ) : null}
      </View>

      <Card variant="surface" style={{ paddingHorizontal: t.spacing.s18, paddingVertical: t.spacing.xxl, gap: t.spacing.md }}>
        <PlayerRow name={me.name} label="You" avatarTone="you" dotsTone="you" days={myDayStates(duel)} avatarSize="xs" look={me.avatar} />
        <PlayerRow name={opp} avatarTone="opponent" dotsTone="opponent" days={theirDayStates(duel)} avatarSize="xs" look={duel.opponent?.avatar} />
        {duel.unit ? (
          <>
            {totalRows(duel).map(({ key, ...row }) => (
              <TotalBar key={key} {...row} />
            ))}
          </>
        ) : null}
      </Card>

      <Text variant="headingSm">What’s next?</Text>
      {options.map(({ key, icon: Icon, title: label, sub }) => {
        const selected = key === next;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => setNext(key)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.lg,
              paddingHorizontal: t.spacing.xxl,
              paddingVertical: t.spacing.xl,
              borderRadius: t.radii.lg,
              backgroundColor: selected ? t.colors.maroonTint : t.colors.surface,
              borderWidth: t.borders.thick,
              borderColor: selected ? t.colors.maroon : 'transparent',
            }}
          >
            <View
              style={{
                width: t.sizes.avatar.md,
                height: t.sizes.avatar.md,
                borderRadius: t.sizes.avatar.md / 2,
                backgroundColor: selected ? t.colors.maroon : t.colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon size={t.sizes.icon.back} color={selected ? t.colors.white : t.colors.ink} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text variant="bodyStrong">{label}</Text>
              <Text variant="caption" color="muted">
                {sub}
              </Text>
            </View>
            <ChevronRight size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
          </Pressable>
        );
      })}

      <View style={{ flex: 1 }} />

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      <Button label={buttonLabel} onPress={go} />
      <Confetti play={won ? duel.id : null} />
    </Screen>
  );
}
