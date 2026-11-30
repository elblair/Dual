import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { AvatarStack, Button, FadeIn, Screen, SkeletonScreen, Text } from '@/components';
import { useData, useHabits } from '@/data';
import { buzz } from '@/lib/haptics';
import { habitIcon } from '@/lib/habitIcons';
import { funColor, useTheme } from '@/theme';

const SUGGESTED = 6;

/**
 * The last step of making an account (after Interests and the avatar): a few community habits to start with, the ones that
 * fit your interests first. Joining one means there is something to do on day one, even with no friend on Dual yet.
 * NOT in Figma: built from the same tokens.
 */
export default function StartHabitsScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { data: habits, loading } = useHabits();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const suggestions = (habits ?? []).slice(0, SUGGESTED);

  function toggle(id: string) {
    buzz('tap');
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  async function done() {
    setBusy(true);
    setError('');
    try {
      for (const id of picked) await data.joinHabit(id);
      router.replace('/today');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <Screen scroll gap="loose">
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="eyebrow" color="link">
          Step 4 of 4
        </Text>
        <Text variant="title">Start with a habit</Text>
        <Text variant="subtitle" color="muted">
          Join a habit anyone can do, check in each day, and see how everyone else is doing. Pick as many as you like.
        </Text>
      </View>

      {loading ? <SkeletonScreen /> : null}
      <View style={{ gap: t.spacing.md }}>
        {suggestions.map((h, i) => {
          const Icon = habitIcon(h);
          const color = funColor(t, h.id);
          const on = picked.includes(h.id);
          return (
            <FadeIn key={h.id} index={i}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={h.title}
                onPress={() => toggle(h.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: t.spacing.lg,
                  padding: t.spacing.lg,
                  borderRadius: t.radii.lg,
                  backgroundColor: color.bg,
                  borderWidth: t.borders.thick,
                  borderColor: on ? color.accent : 'transparent',
                }}
              >
                <View style={{ width: t.sizes.iconTile, height: t.sizes.iconTile, borderRadius: t.radii.pill, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={t.sizes.icon.lg} color={color.accent} strokeWidth={2} />
                </View>
                <View style={{ flex: 1, gap: t.spacing.hairline }}>
                  <Text variant="label">{h.title}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
                    {h.faces.length ? <AvatarStack people={h.faces} total={h.members} ring={color.bg} /> : null}
                    <Text variant="caption" color="muted">
                      {h.members === 0 ? 'Be the first one in' : `${h.members} ${h.members === 1 ? 'person' : 'people'}`}
                      {h.matchesInterests ? ' · fits your interests' : ''}
                    </Text>
                  </View>
                </View>
                <View style={{ width: t.sizes.icon.xl, height: t.sizes.icon.xl, borderRadius: t.radii.pill, backgroundColor: on ? color.accent : t.colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Check size={t.sizes.icon.sm} color={t.colors.white} strokeWidth={3} /> : <Plus size={t.sizes.icon.sm} color={color.accent} strokeWidth={3} />}
                </View>
              </Pressable>
            </FadeIn>
          );
        })}
      </View>

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      <Button label={picked.length ? `Join ${picked.length} and start` : 'Done'} loading={busy} onPress={done} />
      <Pressable accessibilityRole="button" onPress={() => router.replace('/today')} style={{ alignSelf: 'center' }}>
        <Text variant="labelMedium" color="muted">
          Skip for now
        </Text>
      </Pressable>
    </Screen>
  );
}
