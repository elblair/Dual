import { Pressable, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { PartyPopper } from 'lucide-react-native';
import { Avatar, BackButton, Button, Card, CategoryPicker, DurationPicker, FrequencyPicker, GoalCard, Logo, MetricInput, ModePicker, Screen, Text, VerificationPicker } from '@/components';
import { useMe } from '@/data';
import { CASUAL_PRESET, CUSTOM_HOBBY_ID, defaultGoal, minutesFromText } from '@/data/catalog';
import { numberGoal } from '@/lib/duel';
import { useChallenge } from '@/lib/useChallenge';
import { useOnboarding } from '@/state/onboarding';
import { useTheme } from '@/theme';

/**
 * Hobby (Figma 215:30). Only for signed-in people (the first screen is sign up / log in). Two ways in:
 * - from + or "+ New": step 1 of 2, the button goes on to the Friend step;
 * - with a friend already chosen (`friendId` and `friendName`, from Your crew or the friend-first picker) or an invite by text
 *   (`via=text`): step 2 of 2, shows "vs <name>", and the button sends the invite and goes straight to Sent.
 */
export default function HobbyScreen() {
  const t = useTheme();
  const router = useRouter();
  const {
    hobby, setHobbyId, customHobby, setCustomHobby,
    minutes, setMinutes, goal, setGoal,
    frequency, setFrequency, timesPerWeek, setTimesPerWeek,
    unit, setUnit, target, setTarget,
    lengthDays, setLengthDays,
    verification, setVerification,
    mode, setMode,
  } = useOnboarding();
  const { data: me, loading } = useMe();
  const { friendId, friendName, via } = useLocalSearchParams<{ friendId?: string; friendName?: string; via?: string }>();
  const { send, sending, error, waitingCode } = useChallenge();
  const chosen = friendId && friendName ? { id: friendId, name: friendName } : null;
  const direct = !!chosen || via === 'text';
  const isCustom = hobby.id === CUSTOM_HOBBY_ID;

  // Nobody gets here without an account: the first screen is sign up / log in.
  if (!me) return loading ? null : <Redirect href="/welcome" />;

  function next() {
    router.push('/friend');
  }

  const countWhat = unit?.trim() || null;
  const displayGoal = goal ?? (countWhat ? numberGoal(countWhat, target, mode) : defaultGoal(hobby.id, minutes, customHobby ?? undefined));
  // "Track a number" needs to say what is counted before the invite can go.
  const numberMissing = unit !== null && !countWhat;
  const casualOn =
    unit !== null && lengthDays === CASUAL_PRESET.lengthDays && verification === CASUAL_PRESET.verification && frequency === 'daily';
  function casual() {
    setUnit(unit ?? '');
    setTarget(null);
    setFrequency('daily');
    setTimesPerWeek(null);
    setLengthDays(CASUAL_PRESET.lengthDays);
    setVerification(CASUAL_PRESET.verification);
  }

  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {direct ? <BackButton /> : <Logo size="lg" />}
      </View>

      <Text variant="eyebrow" color="orangeDark">
        {direct ? 'STEP 2 OF 2' : 'STEP 1 OF 2'}
      </Text>
      <Text variant="title">What do you want to get better at?</Text>
      {direct ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          {chosen ? <Avatar name={chosen.name} tone="opponent" size="xs" /> : null}
          <Text variant="bodyStrong" color="muted">
            {chosen ? `vs ${chosen.name}` : 'vs a friend you’ll invite by text'}
          </Text>
        </View>
      ) : null}

      <CategoryPicker
        value={[hobby.id]}
        onChange={(ids) => setHobbyId(ids[0])}
        showCustom
        customName={customHobby ?? ''}
        onCustomName={setCustomHobby}
      />

      {/* SCRUM-16: a quick casual duel, a count over a weekend on the honor system. */}
      <Pressable accessibilityRole="button" accessibilityState={{ selected: casualOn }} onPress={casual}>
        <Card
          variant="surface"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: t.spacing.lg,
            borderWidth: t.borders.thick,
            borderColor: casualOn ? t.colors.maroon : t.colors.mutedSoft,
          }}
        >
          <PartyPopper size={t.sizes.icon.xl} color={casualOn ? t.colors.maroon : t.colors.muted} strokeWidth={2} />
          <View style={{ flex: 1, gap: t.spacing.hairline }}>
            <Text variant="bodyStrong">{casualOn ? 'Casual count is on' : 'Just for fun? Count something'}</Text>
            <Text variant="caption" color="muted">
              {casualOn
                ? 'Type what you count below. Most in the weekend wins.'
                : `Most push-ups, pages or coffees in a weekend: ${CASUAL_PRESET.lengthDays} days, honor system.`}
            </Text>
          </View>
        </Card>
      </Pressable>

      <GoalCard
        goal={displayGoal}
        custom={goal !== null}
        minutes={minutes}
        lengthDays={lengthDays}
        onMinutes={setMinutes}
        onSave={(text) => {
          // A number of minutes written in the text becomes the minutes logged per check-in.
          const m = minutesFromText(text) ?? minutes;
          setMinutes(m);
          setGoal(text === defaultGoal(hobby.id, m, customHobby ?? undefined) ? null : text);
        }}
        onReset={() => setGoal(null)}
      />

      <ModePicker value={mode} onChange={setMode} />

      <FrequencyPicker
        frequency={frequency}
        timesPerWeek={timesPerWeek}
        onChange={(f, n) => { setFrequency(f); setTimesPerWeek(n); }}
      />

      <DurationPicker value={lengthDays} onChange={setLengthDays} />

      <VerificationPicker value={verification} onChange={setVerification} />

      <MetricInput unit={unit} target={target} mode={mode} onUnit={setUnit} onTarget={setTarget} />

      <View style={{ flex: 1 }} />

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      {waitingCode ? (
        <Text variant="caption" color="muted" align="center">
          Not sent yet. Your invite code is {waitingCode}: tap Send by text to share it again.
        </Text>
      ) : null}

      {(isCustom && !customHobby?.trim()) || numberMissing ? (
        <Button label={direct ? (chosen ? `Invite ${chosen.name}` : 'Send by text') : 'Next: pick a friend'} disabled />
      ) : direct ? (
        <Button label={chosen ? `Invite ${chosen.name}` : 'Send by text'} disabled={sending} onPress={() => send(chosen)} />
      ) : (
        <Button label="Next: pick a friend" onPress={next} />
      )}
    </Screen>
  );
}
