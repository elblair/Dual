import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Globe, Hourglass, Share2 } from 'lucide-react-native';
import { Avatar, Button, CancelInvite, Card, ErrorView, LoadingView, Pill, Pulse, Screen, Text, VerificationAnswer } from '@/components';
import { useData, useDuel, useMe } from '@/data';
import { DUEL_DAYS, MODES, VERIFICATIONS } from '@/data/catalog';
import { goalText, hobbyLabel, pendingInviteLabel, scoringText } from '@/lib/duel';
import { duelHref } from '@/lib/routes';
import { useTheme } from '@/theme';

/**
 * Sent (Figma Base Sent 197:239): shown right after you challenge someone. Everything comes from the duel you just made.
 * Dropped from the Figma frame: Vibe and Stake (not in the app), and "24 hours to accept" / "we'll text a link" (there is
 * no expiry and no link: a named friend sees it under Pending invites, anyone else enters the code). A friend who has not
 * joined yet is shown as a neutral hourglass avatar with "Invite sent · code ...", never as a made-up name or "?".
 */
export default function SentScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: duel, error, loading, refetch } = useDuel(id);
  const { data: me } = useMe();
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!duel || !me) {
    return (
      <Screen>
        <ErrorView message={error?.message ?? 'We couldn’t find that duel.'} onRetry={refetch} />
      </Screen>
    );
  }

  const friend = duel.opponent;
  const rows: [string, string][] = [
    ['Hobby', hobbyLabel(duel)],
    ['Goal', goalText(duel)],
    ['Length', `${duel.lengthDays || DUEL_DAYS} days`],
    ['Check-ins', VERIFICATIONS[duel.verification].label],
  ];
  // The mode, so the friend knows what they agree to (Compete has a winner, Together doesn't).
  const scoring = scoringText(duel);
  rows.splice(2, 0, ['Mode', scoring ? `${MODES[duel.mode].label} · ${scoring}` : `${MODES[duel.mode].label} · ${MODES[duel.mode].detail}`]);

  async function copyCode() {
    if (!duel?.inviteCode) return;
    try {
      await Clipboard.setStringAsync(duel.inviteCode);
      setCopied(true);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <Screen scroll contentStyle={{ alignItems: 'center' }}>
      <View style={{ flex: 1 }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xl }}>
        <Avatar name={me.name} tone="you" size="xxl" look={me.avatar} />
        <Text variant="subheading" color="orange" style={{ fontFamily: t.fonts.bold }}>
          {duel.mode === 'together' ? '&' : 'VS'}
        </Text>
        {friend ? (
          <Avatar name={friend.name} tone="opponent" size="xxl" look={friend.avatar} />
        ) : (
          <Pulse size={t.sizes.avatar.xxl}>
            <Avatar name={duel.findPartner ? 'Nobody has accepted yet' : 'Your friend has not joined yet'} icon={duel.findPartner ? Globe : Hourglass} tone="neutral" size="xxl" />
          </Pulse>
        )}
      </View>
      {!friend ? (
        <Text variant="bodyStrong" color="muted">
          {pendingInviteLabel(duel)}
        </Text>
      ) : null}

      <Text variant="eyebrow" color="orangeDark">
        {duel.findPartner ? 'POSTED ON EXPLORE' : 'CHALLENGE SENT'}
      </Text>
      <Text variant="title" align="center">
        {duel.findPartner ? 'Now we find you a partner' : 'Your dual is on its way'}
      </Text>
      <Text variant="subtitle" color="muted" align="center">
        {friend
          ? `${friend.name} will see your invite under Pending invites on Today and can accept it there.`
          : duel.findPartner
            ? 'Your dual is under “Looking for a partner” on Explore. The first person to accept it is your opponent, and it starts right away. You can still share the code with a friend.'
            : 'Send your friend the code below. They enter it with “Enter an invite code” on Today.'}
      </Text>

      {!friend && duel.inviteCode ? (
        <Card variant="orangeTint" style={{ alignSelf: 'stretch', alignItems: 'center', gap: t.spacing.md }}>
          <Text variant="caption" color="orangeDark">
            Invite code
          </Text>
          <Text variant="display" style={{ letterSpacing: 6 }}>
            {duel.inviteCode}
          </Text>
          <Pill label={copied ? 'Copied' : 'Copy code'} onPress={copyCode} />
        </Card>
      ) : null}

      <Card variant="surface" style={{ alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md, padding: t.spacing.lg }}>
        {rows.map(([label, value]) => (
          <Card key={label} variant="white" style={{ flexBasis: '47%', flexGrow: 1, gap: t.spacing.hairline, paddingVertical: t.spacing.lg }}>
            <Text variant="caption" color="muted">
              {label}
            </Text>
            <Text variant="bodyStrong">{value}</Text>
          </Card>
        ))}
      </Card>

      {/* The friend suggested a different check-in method: accept it (the duel starts) or suggest another. */}
      {duel.status === 'pending' && friend && duel.verificationProposedBy === 'them' ? (
        <Card variant="orangeTint" style={{ alignSelf: 'stretch', gap: t.spacing.md }}>
          <Text variant="bodyStrong">{`${friend.name} suggests ${VERIFICATIONS[duel.verification].label}`}</Text>
          <Text variant="small" color="muted">
            {VERIFICATIONS[duel.verification].detail}
          </Text>
          <VerificationAnswer duel={duel} otherName={friend.name} onAccepted={() => router.replace(duelHref(duel.id))} />
        </Card>
      ) : null}

      <View style={{ flex: 1 }} />

      <Button label="Back home" onPress={() => router.replace('/today')} />
      <Button label="Invite someone else" variant="soft" icon={Share2} onPress={() => router.replace('/hobby')} />
      {duel.status === 'pending' && duel.viewerIsCreator ? (
        <CancelInvite
          onCancel={async () => {
            await data.cancelInvite(duel.id);
            router.replace('/today');
          }}
        />
      ) : null}
    </Screen>
  );
}
