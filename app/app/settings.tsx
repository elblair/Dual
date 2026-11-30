import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { BackButton, Button, Card, ErrorView, LoadingView, Pill, Screen, Text } from '@/components';
import { useData, useMe } from '@/data';
import { useAppearance, useTheme, type Appearance } from '@/theme';

const APPEARANCE_LABELS: Record<Appearance, string> = { system: 'Automatic', light: 'Light', dark: 'Dark' };

/** Settings: how the app looks and the account (log out, delete account). Opened from the gear on the Profile (You tab), which keeps the person stuff. */
export default function SettingsScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { data: me, error, loading, refetch } = useMe();
  const { appearance, setAppearance } = useAppearance();
  // Delete account is two steps: the link opens a confirm card, and only its button deletes.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await data.deleteAccount();
      router.replace('/welcome');
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Could not delete your account. Try again.');
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!me && !error) return <Redirect href="/welcome" />; // signed out
  if (!me) {
    return (
      <Screen>
        <ErrorView message={error?.message ?? 'Something went wrong.'} onRetry={refetch} />
      </Screen>
    );
  }

  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <BackButton />
      </View>
      <Text variant="title">Settings</Text>

      <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.lg }}>
        <Text variant="label">Appearance</Text>
        <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
          {(Object.keys(APPEARANCE_LABELS) as Appearance[]).map((a) => (
            <Pill key={a} label={APPEARANCE_LABELS[a]} tone={appearance === a ? 'maroon' : 'soft'} onPress={() => setAppearance(a)} style={{ flex: 1 }} />
          ))}
        </View>
      </Card>

      <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.lg }}>
        <Text variant="label">Show me on Explore</Text>
        <Text variant="caption" color="muted">
          Other people can see you in their suggestions, and your live duals show in “Duals happening now”. Search by name always works.
        </Text>
        <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
          {([true, false] as const).map((on) => (
            <Pill
              key={String(on)}
              label={on ? 'On' : 'Off'}
              tone={me.showOnExplore === on ? 'maroon' : 'soft'}
              onPress={() => {
                if (me.showOnExplore !== on) data.updateProfile({ showOnExplore: on }).catch(() => {});
              }}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      </Card>

      <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.lg }}>
        <Text variant="label">Show me on habit leaderboards</Text>
        <Text variant="caption" color="muted">
          Other people in a habit see your streak and days this week. Off: you still count as a member, but only you see your row.
        </Text>
        <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
          {([true, false] as const).map((on) => (
            <Pill
              key={String(on)}
              label={on ? 'On' : 'Off'}
              tone={me.showOnHabits === on ? 'maroon' : 'soft'}
              onPress={() => {
                if (me.showOnHabits !== on) data.updateProfile({ showOnHabits: on }).catch(() => {});
              }}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      </Card>

      <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.lg }}>
        <Text variant="label">Signed in</Text>
        <Text variant="caption" color="muted">
          {me.email ?? me.name}
        </Text>
        <Button
          label="Log out"
          variant="outline"
          onPress={async () => {
            await data.logout();
            router.replace('/welcome');
          }}
        />
      </Card>

      {confirmingDelete ? (
        <Card variant="outline" style={{ padding: t.spacing.xxl, gap: t.spacing.lg }}>
          <Text variant="label">Delete your account?</Text>
          <Text variant="small" color="muted">
            Your profile, email and password are removed and you are logged out. Duels you are in now end, and your friends win them. Friends
            keep the duels you had together, where you show as “Deleted user”. This can’t be undone.
          </Text>
          {deleteError ? (
            <Text variant="caption" color="maroonBright">
              {deleteError}
            </Text>
          ) : null}
          <Button label="Delete my account" loading={deleting} disabled={deleting} onPress={deleteAccount} />
          <Button label="Keep my account" variant="soft" disabled={deleting} onPress={() => setConfirmingDelete(false)} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(true)} hitSlop={8} style={{ alignSelf: 'center' }}>
          <Text variant="labelMedium" color="maroonBright">
            Delete account
          </Text>
        </Pressable>
      )}
    </Screen>
  );
}
