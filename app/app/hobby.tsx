import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, BackButton, BetPicker, Button, CategoryPicker, DurationPicker, FrequencyPicker, GoalCard, Logo, MetricInput, ModePicker, Screen, SetupSection, TemplatePicker, Text, VerificationPicker } from '@/components';
import { useMe, useShop } from '@/data';
import { CUSTOM_HOBBY_ID, DEFAULT_HOBBY_ID, defaultGoal, MINUTE_OPTIONS, minutesFromText, type ChallengeTemplate } from '@/data/catalog';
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
    lengthDays, setLengthDays, stake, setStake,
    verification, setVerification,
    mode, setMode,
  } = useOnboarding();
  const { data: shop } = useShop();
  const { data: me, loading } = useMe();
  const { friendId, friendName, friendLook, via } = useLocalSearchParams<{ friendId?: string; friendName?: string; friendLook?: string; via?: string }>();
  const { send, sending, error, waitingCode } = useChallenge();
  const chosen = friendId && friendName ? { id: friendId, name: friendName } : null;
  const partner = via === 'partner';
  const direct = !!chosen || via === 'text' || partner;
  const isCustom = hobby.id === CUSTOM_HOBBY_ID;
  // The template the settings came from (SCRUM-46); null = from scratch. Every field stays editable either way.
  const [templateId, setTemplateId] = useState<string | null>(null);

  // Nobody gets here without an account: the first screen is sign up / log in.
  if (!me) return loading ? null : <Redirect href="/welcome" />;

  function next() {
    router.push('/friend');
  }

  const countWhat = unit?.trim() || null;
  const displayGoal = goal ?? (countWhat ? numberGoal(countWhat, target, mode) : defaultGoal(hobby.id, minutes, customHobby ?? undefined, frequency, timesPerWeek));
  // "Track a number" needs to say what is counted before the invite can go.
  const numberMissing = unit !== null && !countWhat;

  /** Fill in every setting from a template (the hobby first: picking a hobby clears a written goal). */
  function applyTemplate(tpl: ChallengeTemplate) {
    setHobbyId(tpl.hobbyId);
    setGoal(tpl.goal);
    setMinutes(tpl.minutes);
    setFrequency(tpl.frequency);
    setTimesPerWeek(tpl.timesPerWeek);
    setLengthDays(tpl.lengthDays);
    setMode(tpl.mode);
    setVerification(tpl.verification);
    setUnit(tpl.unit);
    setTarget(tpl.target);
    setTemplateId(tpl.id);
  }

  /** Back to the defaults (the friend already picked stays). */
  function fromScratch() {
    setHobbyId(DEFAULT_HOBBY_ID);
    setGoal(null);
    setMinutes(MINUTE_OPTIONS[2]);
    setFrequency('daily');
    setTimesPerWeek(null);
    setLengthDays(7);
    setMode('compete');
    setVerification('mutual');
    setUnit(null);
    setTarget(null);
    setTemplateId(null);
  }

  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} />
        {direct ? null : <Logo size="lg" />}
      </View>

      <Text variant="eyebrow" color="orangeDark">
        {direct ? 'STEP 2 OF 2' : 'STEP 1 OF 2'}
      </Text>
      <Text variant="title">Set up your duel</Text>
      {direct ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          {chosen ? <Avatar name={chosen.name} tone="opponent" size="xs" look={friendLook ?? null} /> : null}
          <Text variant="bodyStrong" color="muted">
            {chosen ? `vs ${chosen.name}` : partner ? 'vs anyone on Dual who accepts it on Explore' : 'vs a friend you’ll invite by text'}
          </Text>
        </View>
      ) : null}

      <TemplatePicker value={templateId} onPick={applyTemplate} onScratch={fromScratch} />

      <SetupSection n={1} title="Pick a hobby" hint="Anything you want to show up for. Can’t find it? Make your own.">
        <CategoryPicker
          value={[hobby.id]}
          onChange={(ids) => setHobbyId(ids[0])}
          showCustom
          customName={customHobby ?? ''}
          onCustomName={setCustomHobby}
        />
      </SetupSection>

      <SetupSection n={2} title="Compete or together" hint="Race each other for the win, or team up on the same goal.">
        <ModePicker value={mode} onChange={setMode} />
      </SetupSection>

      <SetupSection n={3} title="Your goal" hint="What counts as a check-in. Add a number to track if you like.">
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
            setGoal(text === defaultGoal(hobby.id, m, customHobby ?? undefined, frequency, timesPerWeek) ? null : text);
          }}
          onReset={() => setGoal(null)}
        />
        <MetricInput unit={unit} target={target} mode={mode} onUnit={setUnit} onTarget={setTarget} />
      </SetupSection>

      <SetupSection n={4} title="How often, how long" hint={mode === 'together' ? 'You both aim to finish every check-in.' : 'Whoever checks in more over the duel wins.'}>
        <FrequencyPicker
          frequency={frequency}
          timesPerWeek={timesPerWeek}
          onChange={(f, n) => { setFrequency(f); setTimesPerWeek(n); }}
        />
        <DurationPicker value={lengthDays} onChange={setLengthDays} />
      </SetupSection>

      <SetupSection n={5} title="How you’ll keep each other honest" hint="Both of you play by the same rule.">
        <VerificationPicker value={verification} onChange={setVerification} label="Your partner sees it before they accept, and can suggest another." />
      </SetupSection>

      {mode === 'compete' && shop && shop.rates.stakes.length > 1 ? (
        <SetupSection n={6} title="Bet on yourself (optional)" hint="Your partner has to match your bet when they accept, or the bet is off for both of you.">
          <BetPicker value={stake} onChange={setStake} coins={shop.coins} amounts={shop.rates.stakes} />
        </SetupSection>
      ) : null}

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
        <Button label={direct ? (chosen ? `Invite ${chosen.name}` : partner ? 'Post it on Explore' : 'Send by text') : 'Next: pick a friend'} disabled />
      ) : direct ? (
        <Button
          label={chosen ? `Invite ${chosen.name}` : partner ? 'Post it on Explore' : 'Send by text'}
          disabled={sending}
          onPress={() => send(chosen, { findPartner: partner })}
        />
      ) : (
        <Button label="Next: pick a friend" onPress={next} />
      )}
    </Screen>
  );
}
