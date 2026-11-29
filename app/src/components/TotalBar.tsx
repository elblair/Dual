import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

interface TotalBarProps {
  /** "You" or the friend's name. */
  label: string;
  /** "64 / 100 miles" or "12 drinks" (built from data by the screen). */
  value: string;
  /** How full the bar is, 0 to 1: the total against the target, or against the higher total when there is none. */
  progress: number;
  tone: 'you' | 'opponent';
}

/** One player's total in a number duel: name, a bar, and the total (you = blue, friend = maroon, like the dots). */
export function TotalBar({ label, value, progress, tone }: TotalBarProps) {
  const t = useTheme();
  const fill = tone === 'you' ? t.colors.blue : t.colors.maroonBright;
  const share = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ gap: t.spacing.s6 }} accessibilityLabel={`${label}: ${value}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.spacing.md }}>
        <Text variant="smallMedium" numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
        <Text variant="smallStrong">{value}</Text>
      </View>
      <View style={{ height: t.sizes.bar, borderRadius: t.sizes.bar / 2, backgroundColor: t.colors.dotEmpty, overflow: 'hidden' }}>
        <View style={{ width: `${share * 100}%`, height: '100%', backgroundColor: fill }} />
      </View>
    </View>
  );
}
