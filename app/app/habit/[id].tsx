import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Crown, Flame, Users } from 'lucide-react-native';
import { Avatar, AvatarStack, BackButton, Button, Card, CoinToast, ErrorView, Screen, SkeletonScreen, Text } from '@/components';
import { useData, useHabit, useShop, type HabitDetail, type HabitRow } from '@/data';
import { habitIcon } from '@/lib/habitIcons';
import { buzz } from '@/lib/haptics';
import { useRefresh } from '@/lib/useRefresh';
import { funColor, useTheme } from '@/theme';

const WEEK = 7;

function HabitView({ habit, refresh }: { habit: HabitDetail; refresh: { refreshing: boolean; onRefresh: () => void } }) {
  const t = useTheme();
  const data = useData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkedIn, setCheckedIn] = useState<string | null>(null);
  const router = useRouter();
  const { data: shop } = useShop();
  const color = funColor(t, habit.id);
  const Icon = habitIcon(habit);
  const podium = habit.leaderboard.slice(0, 3);
  const rest = habit.leaderboard.slice(3);

  async function run(action: () => Promise<unknown>, success = false) {
    setBusy(true);
    setError('');
    try {
      await action();
      if (success) buzz('success');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll gap="loose" refresh={refresh}>
      <BackButton />

      {/* a colorful header: the habit's icon, name and some of the people in it */}
      <View style={{ backgroundColor: color.bg, borderRadius: t.radii.hero, padding: t.spacing.xxl, gap: t.spacing.md, alignItems: 'center' }}>
        <View style={{ width: t.sizes.successBadge, height: t.sizes.successBadge, borderRadius: t.sizes.successBadge / 2, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={t.sizes.icon.hero} color={color.accent} strokeWidth={1.6} />
        </View>
        <Text variant="eyebrow" style={{ color: color.accent }}>
          HABIT ANYONE CAN JOIN
        </Text>
        <Text variant="title" align="center">
          {habit.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          {habit.faces.length ? <AvatarStack people={habit.faces} total={habit.members} ring={color.bg} /> : <Users size={t.sizes.icon.sm} color={t.colors.muted} strokeWidth={2} />}
          <Text variant="small" color="muted">
            {habit.members === 0 ? 'Nobody yet. Be the first!' : `${habit.members} ${habit.members === 1 ? 'person' : 'people'} in it`}
          </Text>
        </View>
      </View>

      {habit.joined ? (
        <Card variant="surface" style={{ gap: t.spacing.md, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
            <Flame size={t.sizes.icon.lg} color={t.colors.maroonBright} strokeWidth={2} />
            <Text variant="heading">
              {habit.myStreak} day{habit.myStreak === 1 ? '' : 's'} in a row
            </Text>
          </View>
          {habit.checkedInToday ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
              <Check size={t.sizes.icon.md} color={t.colors.success} strokeWidth={2.4} />
              <Text variant="bodyStrong" color="success">
                Done for today
              </Text>
            </View>
          ) : (
            <Button
              label="Check in for today"
              variant="orange"
              loading={busy}
              onPress={() =>
                run(async () => {
                  await data.habitCheckIn(habit.id);
                  setCheckedIn(String(Date.now()));
                }, true)
              }
              style={{ alignSelf: 'stretch' }}
            />
          )}
        </Card>
      ) : (
        <Button label="Join this habit" loading={busy} onPress={() => run(() => data.joinHabit(habit.id), true)} />
      )}
      {shop ? <CoinToast amount={shop.rates.habitCheckIn} play={checkedIn} /> : null}
      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}

      <View style={{ gap: t.spacing.md }}>
        <Text variant="headingSm">Leaderboard</Text>
        <Text variant="small" color="muted">
          Everyone in this habit, by days done in the last week.
        </Text>
        {podium.length ? <Podium rows={podium} /> : null}
        {habit.leaderboard.length === 0 ? (
          <Text variant="small" color="muted">
            No one yet. Join and you’re first.
          </Text>
        ) : (
          rest.map((row, n) => ({ row, i: n + 3 })).map(({ row, i }) => (
            <Pressable
              key={row.person.id}
              accessibilityRole="button"
              onPress={() => (row.isYou ? router.navigate('/you') : router.push(`/person/${row.person.id}`))}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.spacing.md,
                padding: t.spacing.md,
                borderRadius: t.radii.md,
                backgroundColor: row.isYou ? t.colors.blueTint : 'transparent',
              }}
            >
              <Text variant="smallStrong" color="muted" style={{ width: t.sizes.icon.xl }}>
                {i + 1}
              </Text>
              <Avatar name={row.person.name} tone={row.isYou ? 'you' : 'opponent'} size="sm" look={row.person.avatar} />
              <View style={{ flex: 1, gap: t.spacing.hairline }}>
                <Text variant="label" numberOfLines={1}>
                  {row.isYou ? 'You' : row.person.name}
                </Text>
                <Text variant="caption" color="muted">
                  {row.streak} in a row · {row.total} in all{row.checkedInToday ? ' · done today' : ''}
                </Text>
                <View style={{ height: t.sizes.strengthBar, borderRadius: t.radii.pill, backgroundColor: t.colors.dotEmpty, overflow: 'hidden' }}>
                  <View style={{ width: `${(row.week / WEEK) * 100}%`, height: '100%', backgroundColor: row.isYou ? t.colors.blue : t.colors.maroonBright }} />
                </View>
              </View>
              <Text variant="smallStrong">
                {row.week}/{WEEK}
              </Text>
            </Pressable>
          ))
        )}
      </View>

      {habit.joined ? (
        <Pressable accessibilityRole="button" onPress={() => run(() => data.leaveHabit(habit.id))} style={{ alignSelf: 'center' }}>
          <Text variant="labelMedium" color="maroonBright">
            Leave this habit
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

/** The top three of a habit: avatars on steps, the first one tallest with a crown. */
function Podium({ rows }: { rows: HabitRow[] }) {
  const t = useTheme();
  // second, first, third, so first stands in the middle
  const order = [rows[1], rows[0], rows[2]].map((row, slot) => ({ row, place: [2, 1, 3][slot] })).filter((x) => x.row);
  const step = (place: number) => (place === 1 ? t.sizes.avatarOption : place === 2 ? t.sizes.avatarOption * 0.7 : t.sizes.avatarOption * 0.5);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: t.spacing.md }}>
      {order.map(({ row, place }) => {
        const c = funColor(t, row.person.id);
        return (
          <View key={row.person.id} style={{ flex: 1, alignItems: 'center', gap: t.spacing.xs }}>
            {place === 1 ? <Crown size={t.sizes.icon.lg} color={t.colors.coin} strokeWidth={2} /> : null}
            <Avatar name={row.person.name} tone={row.isYou ? 'you' : 'opponent'} size={place === 1 ? 'xl' : 'lg'} look={row.person.avatar} />
            <Text variant="label" numberOfLines={1}>
              {row.isYou ? 'You' : row.person.name}
            </Text>
            <Text variant="caption" color="muted">
              {row.week}/{WEEK} this week
            </Text>
            <View style={{ alignSelf: 'stretch', height: step(place), borderTopLeftRadius: t.radii.md, borderTopRightRadius: t.radii.md, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="heading" style={{ color: c.accent }}>
                {place}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * A community habit (not in Figma; built from the same tokens): join, check in once a day on your own calendar day, and a
 * leaderboard of everyone in it from real check-ins. The habit list is a fixed catalog (api/app/habits.py).
 */
export default function HabitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: habit, error, loading, refetch } = useHabit(id);
  const { refreshing, onRefresh } = useRefresh(refetch);
  if (loading) {
    return (
      <Screen gap="loose">
        <SkeletonScreen />
      </Screen>
    );
  }
  if (!habit) {
    return (
      <Screen>
        <ErrorView message={error?.message ?? 'We couldn’t find that habit.'} onRetry={onRefresh} />
      </Screen>
    );
  }
  return <HabitView habit={habit} refresh={{ refreshing, onRefresh }} />;
}
