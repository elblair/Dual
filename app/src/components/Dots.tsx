import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** done = filled, today = orange ring (not yet checked in), empty = not done, rest = rest day (hollow, muted). */
export type DayState = 'done' | 'today' | 'empty' | 'rest';

interface DotsProps {
  /** One entry per check-in slot: one per day in a daily duel, fewer when the duel is weekly or N times a week. More than
   *  `sizes.dotsMax` show as a bar with a count. */
  days: DayState[];
  /** you = blue, opponent = maroon (the one way to show who's winning). */
  tone: 'you' | 'opponent';
  size?: 'md' | 'lg';
}

export function Dots({ days, tone, size = 'md' }: DotsProps) {
  const t = useTheme();
  const px = t.sizes.dot[size];
  const fill = tone === 'you' ? t.colors.blue : t.colors.maroonBright;
  const done = days.filter((d) => d === 'done').length;
  const label = `${done} of ${days.length} done`;

  // A long duel (a month, a year) has too many check-ins for a row of dots: a bar with the count instead.
  if (days.length > t.sizes.dotsMax) {
    return (
      <View style={{ flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }} accessibilityLabel={label}>
        <View style={{ flex: 1, height: px, borderRadius: px / 2, backgroundColor: t.colors.dotEmpty, overflow: 'hidden' }}>
          <View style={{ width: `${(done / days.length) * 100}%`, height: '100%', backgroundColor: fill }} />
        </View>
        <Text variant="caption" color="muted">{`${done}/${days.length}`}</Text>
      </View>
    );
  }

  return (
    // At most a week of dots per row: a 14-day duel shows as two rows of 7.
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, gap: t.sizes.dotGap, maxWidth: 7 * px + 6 * t.sizes.dotGap }}
      accessibilityLabel={label}
    >
      {days.map((state, i) => (
        <View
          key={i}
          style={{
            width: px,
            height: px,
            borderRadius: px / 2,
            backgroundColor: state === 'done' ? fill : state === 'empty' ? t.colors.dotEmpty : 'transparent',
            borderWidth: state === 'today' || state === 'rest' ? t.borders.selected : 0,
            borderColor: state === 'today' ? t.colors.orange : state === 'rest' ? t.colors.mutedSoft : undefined,
          }}
        />
      ))}
    </View>
  );
}

/** The dots for a weekly or "N times a week" duel: one per slot, filled in order as check-ins are made (the days do not matter).
 *  The orange ring is on the next slot while today still needs a check-in. */
export function buildSlots(done: number, slots: number, needsToday: boolean): DayState[] {
  return Array.from({ length: slots }, (_, i) => (i < done ? 'done' : i === done && needsToday ? 'today' : 'empty'));
}

/** Build dot states from a list of checked-in day indexes and the current day index. */
export function buildDays(doneDays: number[], todayIndex?: number, restDays: number[] = [], length = 7): DayState[] {
  return Array.from({ length }, (_, i) =>
    doneDays.includes(i) ? 'done' : restDays.includes(i) ? 'rest' : i === todayIndex ? 'today' : 'empty',
  );
}
