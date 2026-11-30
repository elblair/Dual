import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Award, Flame, MapPin, Trophy } from 'lucide-react-native';
import { AvatarDoll, Avatar, BackButton, Button, Card, Chip, ErrorView, Screen, SkeletonScreen, Text } from '@/components';
import { decodeLook } from '@/avatar/look';
import { useProfile } from '@/data';
import { HOBBIES } from '@/data/catalog';
import { funColor, useTheme } from '@/theme';

/**
 * Someone's profile, opened from a duel, the chat or a habit: their avatar, rank, record and interests, and how we've done
 * against each other. NOT in Figma: built from the same tokens.
 */
export default function PersonScreen() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: p, error, loading, refetch } = useProfile(id);
  if (loading) {
    return (
      <Screen gap="loose">
        <SkeletonScreen />
      </Screen>
    );
  }
  if (!p) {
    return (
      <Screen>
        <BackButton />
        <ErrorView message={error?.message ?? 'We couldn’t find that person.'} onRetry={refetch} />
      </Screen>
    );
  }
  const look = decodeLook(p.person.avatar);
  const color = funColor(t, p.person.id);
  const interests = p.interests.flatMap((hid) => HOBBIES.filter((h) => h.id === hid));
  const tiles = [
    { icon: Trophy, value: p.duelsWon, label: p.duelsWon === 1 ? 'duel won' : 'duels won' },
    { icon: Flame, value: p.daysCheckedIn, label: p.daysCheckedIn === 1 ? 'day checked in' : 'days checked in' },
    { icon: Award, value: p.trophiesEarned, label: p.trophiesEarned === 1 ? 'trophy' : 'trophies' },
  ];
  const played = p.myWins + p.theirWins + p.ties;

  return (
    <Screen scroll gap="loose">
      <BackButton />
      <View style={{ alignItems: 'center', gap: t.spacing.sm, paddingVertical: t.spacing.xl, borderRadius: t.radii.hero, backgroundColor: color.bg }}>
        {look ? <AvatarDoll look={look} width={t.sizes.avatarPreview * 0.8} /> : <Avatar name={p.person.name} tone="opponent" size="hero" />}
        <Text variant="title">{p.person.name}</Text>
        {p.person.title ? (
          <Text variant="smallStrong" style={{ color: color.accent }}>
            {p.person.title}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.spacing.sm }}>
          <Chip icon={Award} label={p.tier} />
          {p.level ? <Chip icon={Flame} label={p.level} /> : null}
          {p.city ? <Chip icon={MapPin} label={p.city} /> : null}
        </View>
      </View>

      {p.bio ? <Text variant="body">{p.bio}</Text> : null}

      <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        {tiles.map(({ icon: Icon, value, label }) => (
          <Card key={label} variant="surface" style={{ flex: 1, alignItems: 'center', gap: t.spacing.xs }}>
            <Icon size={t.sizes.icon.md} color={color.accent} strokeWidth={2} />
            <Text variant="heading">{value}</Text>
            <Text variant="micro" color="muted" align="center">
              {label}
            </Text>
          </Card>
        ))}
      </View>

      {played > 0 ? (
        <Card variant="surface" style={{ gap: t.spacing.sm }}>
          <Text variant="label">You vs {p.person.name}</Text>
          <Text variant="display" align="center">
            {p.myWins} – {p.theirWins}
          </Text>
          <Text variant="caption" color="muted" align="center">
            {played} finished {played === 1 ? 'duel' : 'duels'}
            {p.ties ? ` · ${p.ties} ${p.ties === 1 ? 'tie' : 'ties'}` : ''}
          </Text>
        </Card>
      ) : null}

      {interests.length ? (
        <View style={{ gap: t.spacing.sm }}>
          <Text variant="label">Into</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
            {interests.map((h) => (
              <Chip key={h.id} label={`${h.emoji} ${h.label}`} />
            ))}
          </View>
        </View>
      ) : null}

      {!p.person.deleted && p.person.tone !== 'you' ? (
        <Button label={`Challenge ${p.person.name}`} onPress={() => router.push({ pathname: '/hobby', params: { friendId: p.person.id, friendName: p.person.name, friendLook: p.person.avatar ?? '' } })} />
      ) : null}
    </Screen>
  );
}
