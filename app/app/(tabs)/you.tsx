import { View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Pencil, Settings, Shirt } from 'lucide-react-native';
import { Avatar, AvatarDoll, Card, Chip, ErrorBanner, ErrorView, HeaderButton, LoadingView, Pill, RankCard, Screen, Text } from '@/components';
import { useDuels, useMe, useStats } from '@/data';
import { HOBBIES } from '@/data/catalog';
import { hobbyLabel } from '@/lib/duel';
import { useRefresh } from '@/lib/useRefresh';
import { useTheme } from '@/theme';
import { decodeLook } from '@/avatar/look';

/**
 * You (Figma 217:314) is the Profile: who you are (name, bio, interests) and your numbers (duels won, days checked in, streak,
 * rank), all from the database. Edit profile and the Settings gear (appearance, log out) are at the top.
 */
export default function YouScreen() {
  const t = useTheme();
  const router = useRouter();
  const { data: me, error: meError, loading: meLoading, refetch: refetchMe } = useMe();
  const { data: duels, error: duelsError, loading: duelsLoading, refetch: refetchDuels } = useDuels();
  const { data: stats, error: statsError, loading: statsLoading, refetch: refetchStats } = useStats();
  const { refreshing, onRefresh } = useRefresh(refetchMe, refetchDuels, refetchStats);

  if (meLoading || duelsLoading || statsLoading) {
    return (
      <Screen tabBar>
        <LoadingView />
      </Screen>
    );
  }
  if (!me && !meError) return <Redirect href="/welcome" />; // signed out
  if (!me || !duels || !stats) {
    return (
      <Screen tabBar>
        <ErrorView message={(meError ?? duelsError ?? statsError)?.message ?? 'Something went wrong.'} onRetry={onRefresh} />
      </Screen>
    );
  }
  const loadError = duelsError ?? statsError ?? meError;

  const hobbies = [...new Set(duels.filter((d) => d.status !== 'pending').map((d) => hobbyLabel(d)))];
  // Interests are hobby ids from the catalog; one the catalog does not know is skipped rather than shown as another hobby.
  const interests = me.interests.flatMap((id) => HOBBIES.filter((h) => h.id === id));
  const look = decodeLook(me.avatar);
  const tiles = [
    { value: stats.duelsWon, label: stats.duelsWon === 1 ? 'duel won' : 'duels won' },
    { value: stats.daysCheckedIn, label: stats.daysCheckedIn === 1 ? 'day checked in' : 'days checked in' },
    { value: stats.currentStreak, label: 'day streak' },
  ];

  return (
    <Screen scroll tabBar gap="loose" refresh={{ refreshing, onRefresh }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="display">Profile</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <Pill label="Edit profile" icon={Pencil} onPress={() => router.push('/edit-profile')} />
          <HeaderButton icon={Settings} label="Settings" onPress={() => router.push('/settings')} />
        </View>
      </View>
      {loadError ? <ErrorBanner message={`${loadError.message} Pull down to try again.`} /> : null}

      {look ? (
        <Card variant="surface" style={{ alignItems: 'center', gap: t.spacing.md, paddingVertical: t.spacing.xl }}>
          <AvatarDoll look={look} width={t.sizes.avatarPreview} />
          <Pill label="Edit avatar" icon={Shirt} onPress={() => router.push('/avatar')} />
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xl }}>
        {look ? null : <Avatar name={me.name} tone="brand" size="xl" ring="orange" />}
        <View style={{ flex: 1, gap: t.spacing.hairline }}>
          <Text variant="heading">{me.name}</Text>
          {me.city ? (
            <Text variant="small" color="muted">
              {me.city}
            </Text>
          ) : null}
          <Text variant="small" color="muted">
            {hobbies.length ? hobbies.join(' · ') : 'No duels yet'}
          </Text>
        </View>
        {look ? null : <Pill label="Make your avatar" icon={Shirt} tone="maroon" onPress={() => router.push('/avatar')} />}
      </View>

      {me.bio ? <Text variant="body">{me.bio}</Text> : null}
      {interests.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {interests.map((h) => (
            <Chip key={h.id} label={`${h.emoji} ${h.label}`} />
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        {tiles.map((s) => (
          <Card
            key={s.label}
            variant="surface"
            style={{
              flex: 1,
              alignItems: 'center',
              gap: t.spacing.hairline,
              borderRadius: t.radii.md,
              paddingHorizontal: t.spacing.sm,
              paddingVertical: t.spacing.xl,
            }}
          >
            <Text variant="headingLg">{s.value}</Text>
            <Text variant="micro" color="muted" align="center">
              {s.label}
            </Text>
          </Card>
        ))}
      </View>

      {stats.tiers.length > 0 ? <RankCard stats={stats} /> : null}
    </Screen>
  );
}
