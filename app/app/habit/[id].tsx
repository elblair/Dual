import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Check, Flame, Users } from 'lucide-react-native';
import { Avatar, BackButton, Button, Card, ErrorView, LoadingView, Screen, Text } from '@/components';
import { useData, useHabit, type HabitDetail } from '@/data';
import { buzz } from '@/lib/haptics';
import { useRefresh } from '@/lib/useRefresh';
import { useTheme } from '@/theme';

const WEEK = 7;

function HabitView({ habit, refresh }: { habit: HabitDetail; refresh: { refreshing: boolean; onRefresh: () => void } }) {
  const t = useTheme();
  const data = useData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
        <BackButton />
        <Text variant="eyebrow" color="muted">
          HABIT ANYONE CAN JOIN
        </Text>
      </View>

      <View style={{ gap: t.spacing.sm }}>
        <Text variant="title">{habit.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
          <Users size={t.sizes.icon.sm} color={t.colors.muted} strokeWidth={2} />
          <Text variant="small" color="muted">
            {habit.members === 0 ? 'Nobody has joined yet. Be the first.' : `${habit.members} ${habit.members === 1 ? 'person is' : 'people are'} in this habit`}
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
            <Button label="Check in for today" variant="orange" loading={busy} onPress={() => run(() => data.habitCheckIn(habit.id), true)} style={{ alignSelf: 'stretch' }} />
          )}
        </Card>
      ) : (
        <Button label="Join this habit" loading={busy} onPress={() => run(() => data.joinHabit(habit.id), true)} />
      )}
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
        {habit.leaderboard.length === 0 ? (
          <Text variant="small" color="muted">
            No one yet.
          </Text>
        ) : (
          habit.leaderboard.map((row, i) => (
            <View
              key={row.person.id}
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
            </View>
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
      <Screen>
        <LoadingView />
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
