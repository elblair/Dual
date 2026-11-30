import { useEffect } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, BackButton, Card, ErrorView, LoadingView, Screen, Text, VerificationAnswer } from '@/components';
import { useDuelByCode, useMe, useShop } from '@/data';
import { MODES, VERIFICATIONS } from '@/data/catalog';
import { goalText, hobbyLabel, scoringText } from '@/lib/duel';
import { useOnboarding } from '@/state/onboarding';
import { useTheme } from '@/theme';

/**
 * Accept (Figma 215:152), shown in-app to the invited friend after entering a code. Everything on it comes from the duel
 * (challenger, hobby, goal, length). The browser chrome from the Figma frame is dropped, and so is its "Stake" row.
 */
export default function AcceptScreen() {
  const t = useTheme();
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { data: duel, error: duelError, loading: duelLoading, refetch } = useDuelByCode(code);
  const { data: me, loading: meLoading } = useMe();
  const { pendingCode, setPendingCode } = useOnboarding();
  const { data: shop } = useShop();

  // Signed out: sign up or log in first. The code is kept and Accept comes back to it afterwards.
  const signedOut = !meLoading && !me && !!code;
  useEffect(() => {
    if (signedOut && pendingCode !== code) setPendingCode(code ?? null);
  }, [signedOut, pendingCode, code, setPendingCode]);
  if (signedOut) return <Redirect href="/welcome" />;

  if (duelLoading || meLoading) {
    return (
      <Screen background="surface">
        <LoadingView />
      </Screen>
    );
  }
  if (!duel) {
    return (
      <Screen background="surface">
        <ErrorView message={duelError?.message ?? 'We couldn’t find that invite.'} onRetry={refetch} />
      </Screen>
    );
  }

  const challenger = duel.creator;
  const ownInvite = !!me && duel.viewerIsCreator;
  const rows: [string, string][] = [
    ['Hobby', hobbyLabel(duel)],
    ['Goal', goalText(duel)],
    ['Length', `${duel.lengthDays} days, starts when you accept`],
    ['Check-ins', VERIFICATIONS[duel.verification].label],
    ...(duel.theirStake > 0 && duel.mode === 'compete' ? ([['Bet', `${duel.theirStake} coins each, if you match it`]] as [string, string][]) : []),
  ];
  // The mode, so the friend knows what they agree to (Compete has a winner, Together doesn't).
  const scoring = scoringText(duel);
  rows.splice(2, 0, ['Mode', scoring ? `${MODES[duel.mode].label} · ${scoring}` : `${MODES[duel.mode].label} · ${MODES[duel.mode].detail}`]);

  return (
    <Screen scroll background="surface" contentStyle={{ alignItems: 'center' }}>
      <View style={{ alignSelf: 'flex-start' }}>
        <BackButton tone="strong" />
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xl }}>
        <Avatar name={challenger.name} tone="you" size="xxl" ring="white" look={challenger.avatar} />
        <Text variant="subheading" color="orange" style={{ fontFamily: t.fonts.bold }}>
          {duel.mode === 'together' ? '&' : 'VS'}
        </Text>
        <Avatar name={me?.name ?? '?'} tone="opponent" size="xxl" ring="white" look={me?.avatar} />
      </View>

      <Text variant="title" align="center">
        {duel.mode === 'together' ? `${challenger.name} invited you to do it together` : `${challenger.name} challenged you`}
      </Text>

      <Card variant="white" style={{ alignSelf: 'stretch', paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' }}>
        {rows.map(([label, value]) => (
          <View
            key={label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: t.spacing.lg,
              paddingHorizontal: t.spacing.xxl,
              paddingVertical: t.spacing.s13,
            }}
          >
            <Text variant="small" color="muted">
              {label}
            </Text>
            <Text variant="smallStrong" align="right" style={{ flexShrink: 1 }}>
              {value}
            </Text>
          </View>
        ))}
      </Card>


      <View style={{ flex: 1 }} />

      {ownInvite ? (
        <Text variant="caption" color="maroonBright" align="center">
          This is your own invite. Send the code to a friend so they can accept it.
        </Text>
      ) : null}
      {/* Accept the check-in method (and match a bet), or suggest another (it goes back to the challenger). */}
      <Text variant="small" color="muted" align="center">
        {VERIFICATIONS[duel.verification].detail}
      </Text>
      <VerificationAnswer duel={duel} otherName={challenger.name} disabled={ownInvite} coins={shop?.coins} onAccepted={() => router.replace('/today')} />
    </Screen>
  );
}
