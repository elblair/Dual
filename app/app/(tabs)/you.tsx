import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Pencil, Settings, Shirt, ShoppingBag } from 'lucide-react-native';
import { Avatar, AvatarDoll, Button, Card, Chip, ErrorBanner, ErrorView, HeaderButton, LoadingView, Pill, RankCard, Screen, Text, TrophyBadge } from '@/components';
import { useData, useDuels, useMe, useShop, useStats, type Trophy } from '@/data';
import { HOBBIES } from '@/data/catalog';
import { hobbyLabel } from '@/lib/duel';
import { useRefresh } from '@/lib/useRefresh';
import { funColor, useTheme } from '@/theme';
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
  const data = useData();
  const [savingTitle, setSavingTitle] = useState(false);
  const [openTrophy, setOpenTrophy] = useState<Trophy | null>(null);
  const { data: shop } = useShop();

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
  async function wearTitle(id: string | null) {
    setSavingTitle(true);
    try {
      await data.updateProfile({ titleId: id });
    } catch {
      // nothing to do: the title just stays as it was
    } finally {
      setSavingTitle(false);
    }
  }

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
          <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
            <Pill label="Edit avatar" icon={Shirt} onPress={() => router.push('/avatar')} />
            <Pill label="Shop" icon={ShoppingBag} onPress={() => router.push('/shop')} />
          </View>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xl }}>
        {look ? null : <Avatar name={me.name} tone="brand" size="xl" ring="orange" />}
        <View style={{ flex: 1, gap: t.spacing.hairline }}>
          <Text variant="heading">{me.name}</Text>
          {me.title ? (
            <Text variant="smallStrong" color="link">
              {me.title}
            </Text>
          ) : null}
          {me.city ? (
            <Text variant="small" color="muted">
              {me.city}
            </Text>
          ) : null}
          <Text variant="small" color="muted">
            {hobbies.length ? hobbies.join(' · ') : 'No duels yet'}
          </Text>
        </View>
      </View>
      {/* Its own line, so it doesn't squeeze the name and hobbies into a narrow column. */}
      {look ? null : (
        <Pill label="Make your avatar" icon={Shirt} tone="maroon" onPress={() => router.push('/avatar')} style={{ alignSelf: 'flex-start' }} />
      )}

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

      {stats.trophies.length > 0 ? (
        <View style={{ gap: t.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text variant="label">Trophies</Text>
            <Text variant="caption" color="muted">
              {`${stats.trophies.filter((x) => x.earned).length} of ${stats.trophies.length} · tap one for details`}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
            {stats.trophies.map((x) => {
              const wearing = me.titleId === x.id;
              return (
                <Pressable
                  key={x.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${x.name}. ${x.earned ? (wearing ? 'Wearing as your title' : 'Earned') : `${x.how}, ${x.progress} of ${x.goal}`}`}
                  onPress={() => setOpenTrophy(x)}
                  style={{
                    width: t.sizes.trophyTile,
                    alignItems: 'center',
                    gap: t.spacing.xs,
                    paddingVertical: t.spacing.md,
                    borderRadius: t.radii.md,
                    backgroundColor: wearing ? t.colors.maroonTint : 'transparent',
                  }}
                >
                  <TrophyBadge id={x.id} earned={x.earned} />
                  <Text variant="captionStrong" align="center" color={x.earned ? 'ink' : 'muted'} numberOfLines={2}>
                    {x.name}
                  </Text>
                  <Text variant="micro" align="center" color="muted" numberOfLines={2}>
                    {x.earned ? (wearing ? 'Your title' : x.title) : x.goal > 1 ? `${x.progress} / ${x.goal}` : x.how}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <TrophySheet
        trophy={openTrophy}
        wearing={!!openTrophy && me.titleId === openTrophy.id}
        coins={shop?.rates.trophy ?? null}
        busy={savingTitle}
        onWear={(id) => wearTitle(id).then(() => setOpenTrophy(null))}
        onClose={() => setOpenTrophy(null)}
      />
    </Screen>
  );
}

/** A trophy up close: what it is, how to earn it, how far along you are, and (once earned) wearing it as your title. */
function TrophySheet({ trophy, wearing, coins, busy, onWear, onClose }: { trophy: Trophy | null; wearing: boolean; coins: number | null; busy: boolean; onWear: (id: string | null) => void; onClose: () => void }) {
  const t = useTheme();
  if (!trophy) return null;
  const color = funColor(t, trophy.id);
  const progress = Math.min(1, trophy.progress / Math.max(1, trophy.goal));
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: t.colors.scrim, justifyContent: 'center', padding: t.spacing.gutter }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: t.colors.bg, borderRadius: t.radii.hero, padding: t.spacing.xxl, gap: t.spacing.lg, alignItems: 'center' }}>
          <View style={{ padding: t.spacing.lg, borderRadius: t.radii.pill, backgroundColor: color.bg }}>
            <TrophyBadge id={trophy.id} earned={trophy.earned} size={t.sizes.successBadge} />
          </View>
          <Text variant="eyebrow" style={{ color: color.accent }}>
            {trophy.earned ? 'EARNED' : 'LOCKED'}
          </Text>
          <Text variant="title" align="center">
            {trophy.name}
          </Text>
          <Text variant="body" color="muted" align="center">
            {trophy.how}.
          </Text>
          <View style={{ alignSelf: 'stretch', gap: t.spacing.xs }}>
            <View style={{ height: t.sizes.strengthBar * 2, borderRadius: t.radii.pill, backgroundColor: t.colors.dotEmpty, overflow: 'hidden' }}>
              <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: color.accent }} />
            </View>
            <Text variant="caption" color="muted" align="center">
              {trophy.earned ? 'Done!' : `${trophy.progress} of ${trophy.goal}`}
              {coins ? ` · worth ${coins} coins` : ''}
            </Text>
          </View>
          <Text variant="small" color="muted" align="center">
            Title: “{trophy.title}”
          </Text>
          {trophy.earned ? (
            <Button label={wearing ? 'Take off my title' : 'Wear as my title'} loading={busy} onPress={() => onWear(wearing ? null : trophy.id)} style={{ alignSelf: 'stretch' }} />
          ) : null}
          <Button label="Close" variant="soft" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
