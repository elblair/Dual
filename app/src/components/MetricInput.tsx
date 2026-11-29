import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { TARGET_MAX, UNIT_MAX } from '@/data/catalog';
import type { DuelMode } from '@/data/types';
import { useTheme } from '@/theme';
import { Text } from './Text';

interface MetricInputProps {
  /** null = a plain check-in (yes / no). A string (even empty while typing) = track a number of this unit. */
  unit: string | null;
  /** Optional target total for the whole duel (only with a unit). */
  target: number | null;
  onUnit: (u: string | null) => void;
  onTarget: (n: number | null) => void;
  /** Together: the totals add up to one shared total (the caption says so). */
  mode?: DuelMode;
}

/** How a duel is scored (Hobby step): "Check in" (yes / no, most check-ins wins) or "Track a number" (a unit like miles and
 *  an optional target total; each check-in logs an amount and the higher total wins). */
export function MetricInput({ unit, target, onUnit, onTarget, mode = 'compete' }: MetricInputProps) {
  const t = useTheme();
  const tracking = unit !== null;
  const [rawTarget, setRawTarget] = useState(target != null ? String(target) : '');
  // Follow a target set elsewhere (switching to "Check in" clears it, a template fills it in).
  useEffect(() => {
    setRawTarget(target != null ? String(target) : '');
  }, [target]);

  function commitTarget(raw: string) {
    const n = parseInt(raw, 10);
    const result = !isNaN(n) && n > 0 ? Math.min(n, TARGET_MAX) : null;
    setRawTarget(result != null ? String(result) : '');
    onTarget(result);
  }

  function pick(number: boolean) {
    if (number) {
      onUnit(unit ?? '');
    } else {
      onUnit(null);
      onTarget(null);
    }
  }

  const field = {
    flex: 1,
    borderRadius: t.radii.md,
    borderWidth: t.borders.selected,
    borderColor: t.colors.mutedSoft,
    backgroundColor: t.colors.surface,
    paddingHorizontal: t.spacing.lg,
    paddingVertical: t.spacing.s9,
  };

  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="caption" color="muted">
        How do you score?
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        {[
          { number: false, label: 'Check in' },
          { number: true, label: 'Track a number' },
        ].map(({ number, label }) => {
          const selected = tracking === number;
          return (
            <Pressable
              key={label}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => pick(number)}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: t.spacing.md,
                borderRadius: t.radii.md,
                backgroundColor: selected ? t.colors.maroon : t.colors.surface,
                borderWidth: t.borders.thick,
                borderColor: selected ? t.colors.maroon : t.colors.mutedSoft,
              }}
            >
              <Text variant="bodyStrong" color={selected ? 'white' : 'ink'}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" color="muted">
        {mode === 'together'
          ? tracking
            ? 'Log a number each time. Both totals add up toward the target.'
            : 'Tap once when you did it. You both aim to do every check-in.'
          : tracking
            ? 'Log a number each time (it adds up). The higher total wins.'
            : 'Tap once when you did it. The most check-ins wins.'}
      </Text>
      {tracking ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
          <View style={field}>
            <TextInput
              value={unit ?? ''}
              onChangeText={(v) => onUnit(v)}
              placeholder="What? (miles)"
              placeholderTextColor={t.colors.muted}
              accessibilityLabel="What do you count"
              maxLength={UNIT_MAX}
              style={[t.text.body, { color: t.colors.ink }]}
            />
          </View>
          <View style={field}>
            <TextInput
              value={rawTarget}
              onChangeText={(v) => setRawTarget(v.replace(/[^0-9]/g, ''))}
              onBlur={() => commitTarget(rawTarget)}
              onSubmitEditing={() => commitTarget(rawTarget)}
              placeholder="Target (optional)"
              placeholderTextColor={t.colors.muted}
              accessibilityLabel="Target total for the whole duel (optional)"
              keyboardType="numeric"
              returnKeyType="done"
              maxLength={6}
              style={[t.text.body, { color: t.colors.ink }]}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
