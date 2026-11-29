import { useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Check, Info, X } from 'lucide-react-native';
import { Avatar, BackButton, Button, Card, ErrorBanner, ErrorView, LoadingView, Screen, Text } from '@/components';
import { useData, useDuels, useMe, usePhoto, type Duel } from '@/data';
import { friendName, hobbyLabel, loggedText } from '@/lib/duel';
import { whenLabel } from '@/lib/dates';
import { photoUri } from '@/lib/photo';
import { useRefresh } from '@/lib/useRefresh';
import { useTheme } from '@/theme';

/**
 * Confirm check-ins (Figma Base Confirm 196:166): your friends' check-ins that are waiting for you, with the minutes and the
 * note they wrote, and the photo in a photo duel (accept or decline it). Dropped from the frame: "Ask about it" and the crew
 * vote (not built), and Strava auto-verified rows.
 */

/** The friend's photo for a waiting photo check-in, loaded from the API. */
function PendingPhoto({ duel }: { duel: Duel }) {
  const t = useTheme();
  const { data: photo, error, loading } = usePhoto(duel.id, duel.theirPending?.dayIndex, 'them');
  const frame = { alignSelf: 'stretch' as const, height: t.sizes.photo, borderRadius: t.radii.lg, backgroundColor: t.colors.surfaceStrong };
  if (loading) {
    return (
      <View style={[frame, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={t.colors.muted} />
      </View>
    );
  }
  if (!photo) {
    return (
      <Text variant="caption" color="maroonBright">
        {error?.message ?? 'The photo could not be loaded.'}
      </Text>
    );
  }
  return <Image source={{ uri: photoUri(photo.data, photo.contentType) }} accessibilityLabel={`${friendName(duel)}’s photo`} resizeMode="cover" style={frame} />;
}
export default function ConfirmScreen() {
  const t = useTheme();
  const data = useData();
  const { data: me, loading: meLoading, refetch: refetchMe } = useMe();
  const { data: duels, error, loading, refetch } = useDuels();
  const { refreshing, onRefresh } = useRefresh(refetchMe, refetch);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  if (meLoading || loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!me && !error) return <Redirect href="/welcome" />;
  if (!me || !duels) {
    return (
      <Screen>
        <ErrorView message={error?.message ?? 'Something went wrong.'} onRetry={onRefresh} />
      </Screen>
    );
  }

  const waiting = duels.filter((d) => d.status === 'active' && d.theirPending);

  async function answer(d: Duel, accept: boolean) {
    setBusyId(d.id);
    setActionError('');
    try {
      await (accept ? data.confirmFriend(d.id) : data.declineFriend(d.id));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen scroll gap="loose" refresh={{ refreshing, onRefresh }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
        <BackButton />
        <Text variant="headerTitle">Confirm check-ins</Text>
      </View>
      <Text variant="subtitle" color="muted">
        Friends keep each other honest. It takes two seconds.
      </Text>
      {actionError ? <ErrorBanner message={actionError} /> : null}

      {waiting.length === 0 ? (
        <Card variant="surface">
          <Text variant="small" color="muted">
            Nothing to confirm right now. When a friend checks in, it shows up here.
          </Text>
        </Card>
      ) : null}

      {waiting.map((d) => {
        const entry = d.activity.find((a) => a.who === 'them' && !a.confirmed);
        const name = friendName(d);
        return (
          <Card key={d.id} variant="surface" style={{ gap: t.spacing.xl, padding: t.spacing.xxl }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
              <Avatar name={name} tone="opponent" size="md" look={d.opponent?.avatar} />
              <View style={{ flex: 1, gap: t.spacing.hairline }}>
                <Text variant="bodyStrong">
                  {d.theirPending ? `${name} ${d.unit ? 'logged' : 'practiced'} ${loggedText(d, d.theirPending)}` : name}
                </Text>
                <Text variant="caption" color="muted">
                  {hobbyLabel(d)} · Day {Math.min((entry?.dayIndex ?? d.today) + 1, d.lengthDays)}
                  {entry ? ` · ${whenLabel(entry.createdAt)}` : ''}
                </Text>
              </View>
            </View>
            {d.theirPending?.photo ? <PendingPhoto duel={d} /> : null}
            {d.theirPending?.note ? <Text variant="small">“{d.theirPending.note}”</Text> : null}
            {d.theirPending?.photo ? (
              <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
                <Button label="Decline" variant="soft" icon={X} disabled={busyId === d.id} onPress={() => answer(d, false)} style={{ flex: 1 }} />
                <Button label="Accept" icon={Check} disabled={busyId === d.id} onPress={() => answer(d, true)} style={{ flex: 1 }} />
              </View>
            ) : (
              <Button label="Looks good" icon={Check} disabled={busyId === d.id} onPress={() => answer(d, true)} />
            )}
          </Card>
        );
      })}

      <Card variant="surface" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.lg, backgroundColor: t.colors.blueTint }}>
        <Info size={t.sizes.icon.md} color={t.colors.link} strokeWidth={2} />
        <Text variant="caption" color="link" style={{ flex: 1 }}>
          You confirm what you saw. A day counts for your friend once you confirm it, and anything still waiting is confirmed
          when the day rolls over. A declined photo doesn’t count, and your friend can send another one that day.
        </Text>
      </Card>
    </Screen>
  );
}
