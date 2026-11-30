import { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, ChevronRight, Flame, Search, Sparkles, Ticket, Users, X } from 'lucide-react-native';
import { Avatar, AvatarStack, buildSlots, Card, Dots, ErrorBanner, ErrorView, FadeIn, PersonRow, Pill, Screen, SkeletonScreen, Text } from '@/components';
import { useData, useDuels, useExplore, useHabits, useMe, type Duel, type ExplorePerson, type FeedDuel, type OpenDuel, type UserHit } from '@/data';
import { defaultGoal, easierMinutes, hobbyById, MINUTE_OPTIONS, searchCatalog } from '@/data/catalog';
import { habitIcon } from '@/lib/habitIcons';
import { hobbyIconRotation, hobbyIcons } from '@/lib/hobbyIcons';
import { useRefresh } from '@/lib/useRefresh';
import { useOnboarding } from '@/state/onboarding';
import { funColor, useTheme } from '@/theme';

const SEARCH_MIN = 2;
const SEARCH_DELAY_MS = 300;
const IDEAS_MAX = 3;
/** "Recommended for you" starts small: the shortest daily goal the app offers. */
const STARTER_MINUTES = MINUTE_OPTIONS[0];

interface Idea {
  key: string;
  label: string;
  hobbyId: string;
  minutes: number;
}

/** Why someone is suggested, in words, from real data only. */
function reason(p: ExplorePerson): string {
  const parts: string[] = [];
  if (p.mutualName) parts.push(p.mutualCount > 1 ? `Dualed with ${p.mutualName} and ${p.mutualCount - 1} more` : `Dualed with ${p.mutualName}`);
  if (p.sharedInterests.length) parts.push(`Into ${p.sharedInterests.map((h) => hobbyById(h).label.toLowerCase()).join(' & ')}`);
  if (!parts.length && p.isNew) parts.push('New on Dual');
  return parts.join(' · ');
}

/**
 * Small dual ideas from my own data: an "easy comeback" (half the minutes) after a dual I didn't win, then each of my
 * hobbies that has no dual going, at the starter goal.
 */
function ideasFor(hobbies: string[], duels: Duel[]): Idea[] {
  const ideas: Idea[] = [];
  // Compete only: a Together duel has no winner, so "not mine" would wrongly count every Together duel as lost.
  const lost = duels.find((d) => d.status === 'finished' && d.mode === 'compete' && d.hobbyId !== 'custom' && d.result && d.result.winner !== 'me');
  if (lost) {
    const m = easierMinutes(lost.minutes);
    ideas.push({ key: `comeback-${lost.id}`, label: `Easy comeback: ${hobbyById(lost.hobbyId).action.toLowerCase()} ${m} min`, hobbyId: lost.hobbyId, minutes: m });
  }
  const busy = new Set(duels.filter((d) => d.status !== 'finished').map((d) => d.hobbyId));
  for (const id of hobbies) {
    if (busy.has(id) || ideas.some((i) => i.hobbyId === id)) continue;
    ideas.push({ key: id, label: `${hobbyById(id).action} ${STARTER_MINUTES} min a day`, hobbyId: id, minutes: STARTER_MINUTES });
  }
  return ideas.slice(0, IDEAS_MAX);
}

/**
 * Explore (Figma "Explore" 32:2), on real data: search people and hobbies, trending duals (hobbies with the most duals
 * going now), duals happening now (other people's live duals, if both show on Explore), ideas from my interests and past
 * duals, people who share my interests or are new ("Find a partner"), friends of friends ("People to motivate you"), and
 * invite-code entry. Not built from Figma: category chips, starter challenges, group rivalries, Follow (no such features).
 */
export default function ExploreScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { setHobbyId, setMinutes } = useOnboarding();
  const { data: me } = useMe();
  const { data: duels } = useDuels();
  const { data: explore, error, loading, refetch } = useExplore();
  const { data: habits } = useHabits();

  // the Accept screen shows its rules (proof, length) and any bet to match
  function acceptOpen(d: OpenDuel) {
    router.push({ pathname: '/accept', params: { code: d.inviteCode } });
  }
  const { refreshing, onRefresh } = useRefresh(refetch);

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<UserHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [focused, setFocused] = useState(false);
  const q = query.trim();

  useEffect(() => {
    if (q.length < SEARCH_MIN) {
      setHits([]);
      setSearchError('');
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        setHits(await data.searchUsers(q));
        setSearchError('');
      } catch (e) {
        setSearchError(e instanceof Error ? e.message : 'Search failed. Try again.');
      } finally {
        setSearching(false);
      }
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [q, data]);

  function challenge(person: { id: string; name: string }, hobbyId?: string) {
    if (hobbyId) setHobbyId(hobbyId);
    router.push({ pathname: '/hobby', params: { friendId: person.id, friendName: person.name } });
  }

  function startHobby(hobbyId: string, minutes?: number) {
    setHobbyId(hobbyId);
    if (minutes) setMinutes(minutes);
    router.push('/hobby');
  }

  if (loading) {
    return (
      <Screen tabBar gap="loose">
        <SkeletonScreen />
      </Screen>
    );
  }
  if (!explore) {
    return (
      <Screen tabBar>
        <ErrorView message={error?.message ?? 'Something went wrong.'} onRetry={onRefresh} />
      </Screen>
    );
  }

  const myHobbies = me?.interests ?? [];
  const ideas = ideasFor(myHobbies, duels ?? []);
  const motivators = explore.people.filter((p) => p.mutualCount > 0);
  const partners = explore.people.filter((p) => p.mutualCount === 0);
  const hobbyHits = q.length >= SEARCH_MIN ? searchCatalog(q).flatMap((r) => r.hobbies) : [];

  const sectionTitle = (title: string) => <Text variant="headingSm">{title}</Text>;

  const hobbyIcon = (hobbyId: string, highlighted: boolean) => {
    const Icon = hobbyIcons[hobbyId];
    return (
      <View
        style={{
          width: t.sizes.iconTile,
          height: t.sizes.iconTile,
          borderRadius: t.radii.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: highlighted ? t.colors.maroon : t.colors.blue,
        }}
      >
        {Icon ? (
          <View style={hobbyIconRotation[hobbyId] ? { transform: [{ rotate: hobbyIconRotation[hobbyId] }] } : undefined}>
            <Icon size={t.sizes.icon.lg} color={t.colors.white} strokeWidth={2} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Screen scroll tabBar gap="loose" refresh={{ refreshing, onRefresh }}>
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="display">Explore</Text>
        <Text variant="body" color="muted">
          Find your next reason to show up.
        </Text>
      </View>
      {error ? <ErrorBanner message={`${error.message} Pull down to try again.`} /> : null}

      {/* Search */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.spacing.md,
          paddingHorizontal: t.spacing.xxl,
          borderRadius: t.radii.md,
          backgroundColor: t.colors.surface,
          borderWidth: t.borders.hairline,
          borderColor: focused ? t.colors.maroon : t.colors.border,
        }}
      >
        <Search size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search people or hobbies"
          placeholderTextColor={t.colors.mutedSoft}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search people or hobbies"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[t.text.body, { flex: 1, color: t.colors.ink, paddingVertical: t.spacing.lg }]}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={t.spacing.md} onPress={() => setQuery('')}>
            <X size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>

      {q.length >= SEARCH_MIN ? (
        <View style={{ gap: t.spacing.lg }}>
          {hobbyHits.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
              {hobbyHits.map((h) => (
                <Pill key={h.id} label={`Start a ${h.label.toLowerCase()} dual`} tone="soft" onPress={() => startHobby(h.id)} />
              ))}
            </View>
          ) : null}
          {searchError ? (
            <Text variant="small" color="maroonBright">
              {searchError}
            </Text>
          ) : hits.length === 0 ? (
            <Text variant="small" color="muted">
              {searching ? 'Searching…' : `No one called “${q}” yet. Invite them with a code from the + button.`}
            </Text>
          ) : (
            <View>
              {hits.map((h) => (
                <PersonRow
                  key={h.id}
                  name={h.name}
                  look={h.avatar}
                  subtitle={h.level ? `${h.level} · ${h.emailHint}` : h.emailHint}
                  action={<Pill label="Dual" tone="maroon" onPress={() => challenge(h)} />}
                />
              ))}
            </View>
          )}
        </View>
      ) : (
        <>
          {/* Community habits: a fixed list anyone can join, each with a leaderboard of everyone in it */}
          {habits && habits.length ? (
            <FadeIn style={{ gap: t.spacing.lg }}>
              <View style={{ gap: t.spacing.xs }}>
                {sectionTitle('Habits anyone can join')}
                <Text variant="small" color="muted">
                  Join any time, check in each day, and see how everyone in it is doing.
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: t.spacing.md, paddingRight: t.spacing.lg }}>
                {habits.map((h) => {
                  const Icon = habitIcon(h);
                  return (
                    <Pressable
                      key={h.id}
                      accessibilityRole="button"
                      accessibilityLabel={h.title}
                      onPress={() => router.push(`/habit/${h.id}`)}
                      style={({ pressed }) => ({
                        width: t.sizes.habitCard,
                        gap: t.spacing.sm,
                        padding: t.spacing.lg,
                        borderRadius: t.radii.lg,
                        backgroundColor: funColor(t, h.id).bg,
                        borderWidth: t.borders.thick,
                        borderColor: h.joined ? funColor(t, h.id).accent : 'transparent',
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View
                          style={{
                            width: t.sizes.iconTile,
                            height: t.sizes.iconTile,
                            borderRadius: t.radii.pill,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: t.colors.bg,
                          }}
                        >
                          <Icon size={t.sizes.icon.lg} color={funColor(t, h.id).accent} strokeWidth={2} />
                        </View>
                        {h.joined ? (
                          h.checkedInToday ? (
                            <Check size={t.sizes.icon.lg} color={t.colors.success} strokeWidth={2.4} />
                          ) : (
                            <Flame size={t.sizes.icon.lg} color={t.colors.orange} strokeWidth={2} />
                          )
                        ) : null}
                      </View>
                      <Text variant="label" numberOfLines={2} style={{ minHeight: t.sizes.habitTitle }}>
                        {h.title}
                      </Text>
                      {h.faces.length ? <AvatarStack people={h.faces} total={h.members} ring={funColor(t, h.id).bg} /> : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
                        <Users size={t.sizes.icon.xs} color={t.colors.muted} strokeWidth={2} />
                        <Text variant="caption" color="muted" numberOfLines={1}>
                          {h.joined
                            ? `${h.myStreak} in a row`
                            : h.members === 0
                              ? 'Be the first'
                              : `${h.members} ${h.members === 1 ? 'person' : 'people'}`}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </FadeIn>
          ) : null}

          {/* Duals people posted with "Search for a partner": anyone can accept */}
          {explore.openDuels.length ? (
            <FadeIn style={{ gap: t.spacing.lg }}>
              <View style={{ gap: t.spacing.xs }}>
                {sectionTitle('Looking for a partner')}
                <Text variant="small" color="muted">
                  Accept one and the dual starts right away.
                </Text>
              </View>
              {explore.openDuels.map((d) => (
                <Card key={d.id} variant="surface" style={{ gap: t.spacing.md, padding: t.spacing.lg, backgroundColor: funColor(t, d.id).bg }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
                    <Avatar name={d.creator.name} tone="opponent" size="sm" look={d.creator.avatar} />
                    <View style={{ flex: 1, gap: t.spacing.hairline }}>
                      <Text variant="label" numberOfLines={1}>
                        {d.creator.name}
                      </Text>
                      {d.creator.title ? (
                        <Text variant="caption" color="muted">
                          {d.creator.title}
                        </Text>
                      ) : null}
                    </View>
                    {d.hobbyId !== 'custom' ? hobbyIcon(d.hobbyId, false) : null}
                  </View>
                  <View style={{ gap: t.spacing.hairline }}>
                    <Text variant="bodyStrong">{d.goal ?? defaultGoal(d.hobbyId, d.minutes, d.customHobby ?? undefined, d.frequency, d.timesPerWeek)}</Text>
                    <Text variant="caption" color="muted">
                      {d.lengthDays} days · {d.mode === 'together' ? 'together' : 'head to head'}
                      {d.frequency === 'weekly' ? ' · once a week' : d.frequency === 'perWeek' ? ` · ${d.timesPerWeek} times a week` : ' · every day'}
                      {d.verification === 'photo' ? ' · photo proof' : d.verification === 'honor' ? ' · honor system' : ''}
                      {d.stake ? ` · bet ${d.stake} coins` : ''}
                    </Text>
                  </View>
                  <Pill label="See it and accept" tone="maroon" onPress={() => acceptOpen(d)} style={{ alignSelf: 'flex-start' }} />
                </Card>
              ))}
            </FadeIn>
          ) : null}

          {/* Trending duals */}
          <FadeIn style={{ gap: t.spacing.lg }}>
            {sectionTitle('Trending duals')}
            {explore.trending.length ? (
              explore.trending.map((h, i) => {
                const hobby = hobbyById(h.hobbyId);
                return (
                  <Card key={h.hobbyId} variant="surface" style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg, padding: t.spacing.lg }}>
                    {hobbyIcon(h.hobbyId, i === 0)}
                    <View style={{ flex: 1, gap: t.spacing.hairline }}>
                      <Text variant="label">{hobby.label}</Text>
                      <Text variant="caption" color="muted">
                        {h.players} {h.players === 1 ? 'person' : 'people'} · {h.activeDuals} {h.activeDuals === 1 ? 'dual' : 'duals'} going
                      </Text>
                      {i === 0 ? (
                        <Text variant="captionStrong" color="orangeDark">
                          Most popular right now
                        </Text>
                      ) : null}
                    </View>
                    <Pill label="Start" tone="maroon" onPress={() => startHobby(h.hobbyId)} />
                  </Card>
                );
              })
            ) : (
              <Card variant="surface">
                <Text variant="small" color="muted">
                  No duals going right now. Start one with the + button and it’ll show up here.
                </Text>
              </Card>
            )}
          </FadeIn>

          {/* Duals happening now */}
          {explore.feed.length ? (
            <FadeIn index={1} style={{ gap: t.spacing.lg }}>
              {sectionTitle('Duals happening now')}
              {explore.feed.map((d) => (
                <FeedCard key={d.id} duel={d} onStart={() => startHobby(d.hobbyId, d.minutes)} />
              ))}
            </FadeIn>
          ) : null}

          {/* Recommended for you */}
          <FadeIn index={1} style={{ gap: t.spacing.lg }}>
            {sectionTitle('Recommended for you')}
            {ideas.length ? (
              <View style={{ alignItems: 'flex-start', gap: t.spacing.sm }}>
                {ideas.map((idea) => (
                  <Pill key={idea.key} label={idea.label} icon={Sparkles} tone="soft" onPress={() => startHobby(idea.hobbyId, idea.minutes)} />
                ))}
              </View>
            ) : (
              <Card variant="surface" style={{ gap: t.spacing.sm }}>
                <Text variant="small" color="muted">
                  {myHobbies.length
                    ? 'You’ve got a dual going for each of your hobbies. Nice.'
                    : 'Pick your interests and we’ll suggest small duals to start with.'}
                </Text>
                {!myHobbies.length ? (
                  <Pressable accessibilityRole="link" onPress={() => router.push('/edit-profile')}>
                    <Text variant="smallStrong" color="link">
                      Pick interests
                    </Text>
                  </Pressable>
                ) : null}
              </Card>
            )}
          </FadeIn>

          {/* Find a partner */}
          <FadeIn index={2} style={{ gap: t.spacing.lg }}>
            {sectionTitle('Find a partner')}
            {partners.length ? (
              partners.map((p) => (
                <Card key={p.id} variant="surface" style={{ paddingVertical: t.spacing.xs }}>
                  <PersonRow name={p.name} look={p.avatar} subtitle={reason(p)} tone="you" action={<Pill label="Dual" tone="maroon" onPress={() => challenge(p, p.sharedInterests[0])} />} />
                </Card>
              ))
            ) : (
              <Card variant="surface">
                <Text variant="small" color="muted">
                  {myHobbies.length
                    ? 'No one shares your interests yet. Search for a friend above, or invite one with a code.'
                    : 'Pick your interests to find people who are into the same things.'}
                </Text>
              </Card>
            )}
          </FadeIn>

          {/* People to motivate you (friends of friends) */}
          {motivators.length ? (
            <FadeIn index={3} style={{ gap: t.spacing.lg }}>
              {sectionTitle('People to motivate you')}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.md }}>
                {motivators.map((p) => (
                  <Card key={p.id} variant="surface" style={{ width: t.sizes.personCard, alignItems: 'center', gap: t.spacing.sm, padding: t.spacing.lg, backgroundColor: funColor(t, p.id).bg }}>
                    <Avatar name={p.name} tone="opponent" size="lg" look={p.avatar} />
                    <Text variant="label" numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text variant="micro" color="muted" align="center" numberOfLines={2}>
                      {p.mutualCount === 1 ? `Dualed with ${p.mutualName}` : `${p.mutualCount} friends in common`}
                    </Text>
                    <Pill label="Dual" tone="soft" onPress={() => challenge(p, p.sharedInterests[0])} />
                  </Card>
                ))}
              </ScrollView>
            </FadeIn>
          ) : null}

          {/* Invite code */}
          <FadeIn index={4}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/code')}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.spacing.lg,
                padding: t.spacing.lg,
                borderRadius: t.radii.lg,
                borderWidth: t.borders.hairline,
                borderColor: t.colors.border,
                backgroundColor: t.colors.card,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View
                style={{
                  width: t.sizes.iconTile,
                  height: t.sizes.iconTile,
                  borderRadius: t.radii.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: t.colors.maroonTint,
                }}
              >
                <Ticket size={t.sizes.icon.lg} color={t.colors.maroon} strokeWidth={2} />
              </View>
              <View style={{ flex: 1, gap: t.spacing.hairline }}>
                <Text variant="label">Got an invite code?</Text>
                <Text variant="caption" color="muted">
                  Type it in to join a friend’s dual.
                </Text>
              </View>
              <ChevronRight size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
            </Pressable>
          </FadeIn>
        </>
      )}
    </Screen>
  );
}

/** One live dual between two other people: who, what, which day, and both players' dots. */
function FeedCard({ duel, onStart }: { duel: FeedDuel; onStart: () => void }) {
  const t = useTheme();
  const [a, b] = duel.players;
  const hobby = hobbyById(duel.hobbyId);
  return (
    <Card variant="surface" style={{ gap: t.spacing.md, padding: t.spacing.lg, backgroundColor: funColor(t, duel.id).bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        <View style={{ flex: 1, gap: t.spacing.hairline }}>
          <Text variant="label" numberOfLines={1}>
            {duel.mode === 'together' ? `${a.name} & ${b.name}` : `${a.name} vs ${b.name}`}
          </Text>
          <Text variant="caption" color="muted" numberOfLines={1}>
            {`${hobby.emoji} ${duel.goal ?? (duel.customHobby ? `${duel.customHobby} ${duel.minutes} min` : defaultGoal(duel.hobbyId, duel.minutes, undefined, duel.frequency, duel.timesPerWeek))} · Day ${duel.day} of ${duel.lengthDays}`}
          </Text>
        </View>
        <Pill label="Try it" tone="soft" onPress={onStart} />
      </View>
      {[a, b].map((p, i) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <Avatar name={p.name} tone={i === 0 ? 'you' : 'opponent'} size="xs" look={p.avatar} />
          <Text variant="caption" color="muted" numberOfLines={1} style={{ width: t.sizes.personCard / 2 }}>
            {p.name}
          </Text>
          <Dots days={buildSlots(p.done, duel.slots, false)} tone={i === 0 ? 'you' : 'opponent'} />
        </View>
      ))}
    </Card>
  );
}
