import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Button, CategoryPicker, FadeIn, Screen, Text } from '@/components';
import { useData, useMe } from '@/data';
import { INTERESTS_MAX } from '@/data/catalog';
import { useOnboarding } from '@/state/onboarding';
import { useTheme } from '@/theme';

/**
 * Your interests (Figma "Interests" 29:87), right after Verify: pick hobbies so Explore can suggest people and duals.
 * Skippable; changed later in Edit profile. Uses the same category picker as Edit profile (the catalog has more hobbies
 * than Figma's nine tiles). Not built from Figma: "Not sure? Suggest one for me" (nothing real to base it on yet).
 */
export default function InterestsScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { data: me, loading } = useMe();
  const { pendingCode, setPendingCode } = useOnboarding();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!loading && !me) return <Redirect href="/welcome" />;

  function next() {
    if (pendingCode) {
      setPendingCode(null);
      router.replace({ pathname: '/accept', params: { code: pendingCode } });
    } else {
      // then the avatar, the last step of making an account (Skip goes on to Today)
      router.replace({ pathname: '/avatar', params: { setup: '1' } });
    }
  }

  async function finish() {
    setBusy(true);
    setError('');
    try {
      await data.updateProfile({ interests: picked });
      next();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="headerTitle">Your interests</Text>
        <Pressable accessibilityRole="link" onPress={next} hitSlop={t.spacing.md}>
          <Text variant="labelMedium" color="link">
            Skip for now
          </Text>
        </Pressable>
      </View>

      <FadeIn style={{ gap: t.spacing.sm }}>
        <Text variant="eyebrow" color="link">
          Step 2 of 2
        </Text>
        <Text variant="title">What gets you moving?</Text>
        <Text variant="body" color="muted">
          Pick a few so we can suggest people and duals that fit.
        </Text>
      </FadeIn>

      <FadeIn index={1}>
        <CategoryPicker multiple value={picked} onChange={(next) => setPicked(next.slice(0, INTERESTS_MAX))} />
      </FadeIn>

      <View style={{ flex: 1 }} />

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      <Text variant="small" color="muted" align="center">
        {picked.length === 0 ? 'Nothing picked yet' : `${picked.length} selected`}
      </Text>
      <Button label="Finish setup" disabled={picked.length === 0} loading={busy} onPress={finish} />
    </Screen>
  );
}
