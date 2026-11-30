import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Calendar, Check, Clock, Coins, Flame, HeartHandshake, Hourglass, MessageCircle, Pause, Trophy, Users } from 'lucide-react-native';
import { Avatar, BackButton, Button, Card, CancelInvite, Dots, ErrorBanner, ErrorView, LoadingView, Screen, Text, TotalBar } from '@/components';
import { MODES } from '@/data/catalog';
import { useData, useDuel, useMe } from '@/data';
import { shortDate, whenLabel } from '@/lib/dates';
import { resultHref } from '@/lib/routes';
import { hobbyIcons } from '@/lib/hobbyIcons';
import { friendName, goalText, hobbyLabel, howCheckInsWork, lastDayName, leadLabel, loggedText, countsSlots, myDayStates, pendingInviteLabel, scoreText, scoringText, theirDayStates, totalRows, weekdayLetters } from '@/lib/duel';
import { useRefresh } from '@/lib/useRefresh';
import { useTheme } from '@/theme';

/** Duel (Figma 217:79): the score, the 7 dots each, the rules, and the way out (break / forfeit). All from the duel's data. */
export default function DuelScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: duel, error: duelError, loading: duelLoading, refetch: refetchDuel } = useDuel(id);
  const { data: me, refetch: refetchMe } = useMe();
  const { refreshing, onRefresh } = useRefresh(refetchDuel, refetchMe);

  if (duelLoading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!duel || !me) {
    return (
      <Screen>
        <ErrorView message={duelError?.message ?? 'Duel not found.'} onRetry={onRefresh} />
      </Screen>
    );
  }

  const HobbyIcon = hobbyIcons[duel.hobbyId] ?? hobbyIcons['custom'];
  const dayNumber = Math.min(duel.today + 1, duel.lengthDays);
  const openBreak = (pick: 'rest' | 'pause' | 'forfeit') => router.push({ pathname: '/break/[id]', params: { id: duel.id, pick } });
  const letters = weekdayLetters(duel.startedAt, duel.lengthDays);

  const info: { icon: typeof Users; label: string; value: string }[] = [
    { icon: HobbyIcon, label: 'Goal', value: `${goalText(duel)} · ends ${lastDayName(duel.startedAt, duel.lengthDays)}` },
    {
      icon: Users,
      label: 'How check-ins work',
      value: howCheckInsWork(duel),
    },
  ];
  const scoring = scoringText(duel);
  if (scoring) {
    info.splice(1, 0, {
      icon: duel.mode === 'together' ? HeartHandshake : Trophy,
      label: MODES[duel.mode].label,
      value: duel.unit ? `${scoring}. Log as often as you like: it adds up.` : `${scoring}. ${MODES[duel.mode].detail}`,
    });
  }

  return (
    <Screen scroll gap="loose" refresh={{ refreshing, onRefresh }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <BackButton />
        <Text variant="headerTitle">{hobbyLabel(duel)}</Text>
        {duel.opponent && duel.status !== 'pending' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Chat with ${friendName(duel)}`} onPress={() => router.push(`/chat/${duel.id}`)} style={{ width: t.sizes.backButton, height: t.sizes.backButton, borderRadius: t.radii.pill, backgroundColor: t.colors.surfaceStrong, alignItems: 'center', justifyContent: 'center' }}>
            <MessageCircle size={t.sizes.icon.md} color={t.colors.ink} strokeWidth={2} />
          </Pressable>
        ) : (
          <View style={{ width: t.sizes.backButton }} />
        )}
      </View>

      {duelError ? <ErrorBanner message={`${duelError.message} Pull down to try again.`} /> : null}

      <Card
        variant="surface"
        style={{
          borderRadius: t.radii.score,
          paddingHorizontal: t.spacing.xxxl,
          paddingVertical: t.spacing.gutter,
          alignItems: 'center',
          gap: t.spacing.xxl,
        }}
      >
        <Text variant="eyebrow" color="muted">
          {duel.status === 'finished' ? 'Finished' : duel.status === 'pending' ? pendingInviteLabel(duel) : `Day ${dayNumber} of ${duel.lengthDays}`} · {duel.mode === 'together' ? 'Together' : 'Friendly'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.gutter }}>
          <View style={{ alignItems: 'center', gap: t.spacing.s6 }}>
            <Avatar name={me.name} tone="you" size="lg" ring="orange" look={me.avatar} />
            <Text variant="smallStrong">You</Text>
          </View>
          {/* Totals can be long ("120.5 – 98"): a smaller size so the score stays on one line between the avatars. */}
          <Text variant={scoreText(duel).length > 5 ? 'display' : 'score'} numberOfLines={1} style={{ flexShrink: 1 }}>
            {scoreText(duel)}
          </Text>
          <View style={{ alignItems: 'center', gap: t.spacing.s6 }}>
            {duel.opponent ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${friendName(duel)}’s profile`} onPress={() => router.push(`/person/${duel.opponent!.id}`)}>
                <Avatar name={friendName(duel)} tone="opponent" size="lg" look={duel.opponent?.avatar} />
              </Pressable>
            ) : (
              <Avatar name="Your friend has not joined yet" icon={Hourglass} tone="neutral" size="lg" />
            )}
            <Text variant="smallStrong">{duel.opponent ? friendName(duel) : 'Not joined yet'}</Text>
          </View>
        </View>
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: t.spacing.sm }}>
          <Dots days={myDayStates(duel)} tone="you" size="lg" />
          <Dots days={theirDayStates(duel)} tone="opponent" size="lg" />
          {/* Weekday letters line up under one row of daily dots, so only for a duel of a week or less. */}
          {countsSlots(duel) || duel.lengthDays > 7 ? null : (
            <View style={{ flexDirection: 'row', gap: t.sizes.dotGap }}>
              {letters.map((letter, i) => (
                <View key={i} style={{ width: t.sizes.dot.lg, alignItems: 'center' }}>
                  <Text variant="tiny" color="muted">
                    {letter}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
        {duel.unit && duel.status !== 'pending' ? (
          <View style={{ alignSelf: 'stretch', gap: t.spacing.md }}>
            {totalRows(duel).map(({ key, ...row }) => (
              <TotalBar key={key} {...row} />
            ))}
          </View>
        ) : null}
        {duel.status !== 'pending' ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.s6,
              paddingHorizontal: t.spacing.lg,
              paddingVertical: t.spacing.s6,
              borderRadius: t.radii.pill,
              backgroundColor: t.colors.orangeTint,
            }}
          >
            <Flame size={t.sizes.icon.xs} color={t.colors.orangeDark} strokeWidth={2} />
            <Text variant="captionStrong" color="orangeDark">
              {leadLabel(duel)}
            </Text>
          </View>
        ) : null}
        {duel.myStake > 0 || duel.theirStake > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.s6, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.s6, borderRadius: t.radii.pill, backgroundColor: t.colors.coinTint }}>
            <Coins size={t.sizes.icon.xs} color={t.colors.coin} strokeWidth={2.2} />
            <Text variant="captionStrong" style={{ color: t.colors.coin }}>
              {[duel.myStake > 0 ? `You bet ${duel.myStake}` : null, duel.theirStake > 0 ? `${friendName(duel)} bet ${duel.theirStake}` : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        ) : null}
      </Card>

      <Card variant="outline" style={{ padding: 0, overflow: 'hidden' }}>
        {info.map(({ icon: Icon, label, value }) => (
          <View
            key={label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.lg,
              paddingHorizontal: t.spacing.xxl,
              paddingVertical: t.spacing.s13,
            }}
          >
            <Icon size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
            <View style={{ flex: 1, gap: 1 }}>
              <Text variant="caption" color="muted">
                {label}
              </Text>
              <Text variant="labelMedium">{value}</Text>
            </View>
          </View>
        ))}
      </Card>

      {duel.status === 'pending' && duel.viewerIsCreator ? (
        <CancelInvite
          onCancel={async () => {
            await data.cancelInvite(duel.id);
            router.replace('/today');
          }}
        />
      ) : null}

      {duel.activity.length > 0 ? (
        <>
          <Text variant="headingSm">Recent check-ins</Text>
          <View style={{ gap: t.spacing.xl }}>
            {duel.activity.map((a) => {
              const mine = a.who === 'me';
              const name = mine ? 'You' : friendName(duel);
              const status = a.confirmed
                ? mine
                  ? `${friendName(duel)} confirmed`
                  : 'you confirmed'
                : mine
                  ? `waiting for ${friendName(duel)} to confirm`
                  : 'waiting for you to confirm';
              return (
                <View key={`${a.who}-${a.dayIndex}`} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
                  <Avatar name={mine ? me.name : friendName(duel)} tone={mine ? 'you' : 'opponent'} size="md" look={mine ? me.avatar : duel.opponent?.avatar} />
                  <View style={{ flex: 1, gap: t.spacing.hairline }}>
                    <Text variant="bodyStrong">
                      {name} · {loggedText(duel, a)}
                    </Text>
                    <Text variant="caption" color="muted">
                      {whenLabel(a.createdAt)} · {status}
                    </Text>
                    {a.note ? (
                      <Text variant="caption" color="muted">
                        “{a.note}”
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={{
                      width: t.sizes.perkBadge,
                      height: t.sizes.perkBadge,
                      borderRadius: t.sizes.perkBadge / 2,
                      backgroundColor: a.confirmed ? t.colors.success : t.colors.surfaceStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    accessibilityLabel={a.confirmed ? 'Confirmed' : 'Waiting for confirmation'}
                  >
                    {a.confirmed ? (
                      <Check size={t.sizes.icon.xs} color={t.colors.white} strokeWidth={3} />
                    ) : (
                      <Clock size={t.sizes.icon.xs} color={t.colors.muted} strokeWidth={2} />
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {duel.status === 'paused' ? (
        <Card variant="orangeTint" style={{ gap: t.spacing.lg }}>
          <Text variant="label">Paused{duel.pausedUntil ? ` until ${shortDate(duel.pausedUntil)}` : ''}</Text>
          <Text variant="small" color="muted">
            The dual is frozen for both of you. Nothing is lost.
          </Text>
          <Button label="Resume dual" variant="orange" onPress={() => data.resume(duel.id)} />
        </Card>
      ) : duel.status === 'active' ? (
        <>
          <Text variant="label" color="muted">
            Need a break?
          </Text>
          <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
            {[
              { key: 'rest' as const, icon: Calendar, label: `Rest day · ${duel.restLeft} left` },
              { key: 'pause' as const, icon: Pause, label: 'Pause 1 week' },
            ]
              .filter((o) => o.key !== 'rest' || !countsSlots(duel)) // days off are part of the plan in these duels
              .map(({ key, icon: Icon, label }) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                onPress={() => openBreak(key)}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: t.spacing.sm,
                  paddingHorizontal: t.spacing.md,
                  paddingVertical: t.spacing.lg,
                  borderRadius: t.radii.md,
                  backgroundColor: t.colors.surface,
                }}
              >
                <Icon size={t.sizes.icon.sm} color={t.colors.ink} strokeWidth={2} />
                <Text variant="smallMedium">{label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" onPress={() => openBreak('forfeit')} style={{ alignSelf: 'flex-start' }}>
            <Text variant="smallMedium" color="maroonBright">
              Forfeit
            </Text>
          </Pressable>
        </>
      ) : null}

      <View style={{ flex: 1 }} />

      {/* The result exists only once the duel has really ended. */}
      {duel.opponent && (duel.status === 'active' || duel.status === 'paused') ? (
        <Button label={`Chat with ${friendName(duel)} · suggest a change`} variant="soft" icon={MessageCircle} onPress={() => router.push(`/chat/${duel.id}`)} />
      ) : null}
      {duel.status === 'finished' ? <Button label="See the result" variant="soft" onPress={() => router.push(resultHref(duel.id))} /> : null}
    </Screen>
  );
}
