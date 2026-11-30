import { useState } from 'react';
import { View } from 'react-native';
import { VERIFICATION_ORDER, VERIFICATIONS } from '@/data/catalog';
import { useData, type Duel, type Verification } from '@/data';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';
import { VerificationPicker } from './VerificationPicker';

interface VerificationAnswerProps {
  duel: Duel;
  /** The person who proposed the current method (shown in the waiting text). */
  otherName: string;
  /** After accepting (the duel has started). */
  onAccepted: () => void;
  /** Disable the buttons (for example on your own open invite). */
  disabled?: boolean;
  /** My coins, so a bet I can't afford can't be matched. */
  coins?: number;
}

/**
 * Answer the verification method on a pending duel: accept it (the duel starts) or suggest another one, which goes back to
 * the other side. Shows a waiting line instead when the last suggestion was mine. Used on Accept (the invited friend) and
 * Sent (the creator, after the friend suggested something else). A bet on the invite is matched by the friend accepting
 * it ("Accept and match"), or called off for both ("Accept without the bet"); a suggestion calls it off too.
 */
export function VerificationAnswer({ duel, otherName, onAccepted, disabled, coins }: VerificationAnswerProps) {
  const t = useTheme();
  const data = useData();
  const [suggesting, setSuggesting] = useState(false);
  const [choice, setChoice] = useState<Verification>(VERIFICATION_ORDER.find((v) => v !== duel.verification) ?? 'mutual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = VERIFICATIONS[duel.verification].label;
  // The creator's bet, for the invited friend to match (compete duels only; the creator answering a suggestion has none to match)
  const bet = !duel.viewerIsCreator && duel.mode === 'compete' ? duel.theirStake : 0;

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    setError('');
    try {
      await fn();
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (duel.verificationProposedBy === 'me') {
    return (
      <Text variant="small" color="muted" align="center">
        {`You suggested ${current}. Waiting for ${otherName} to accept it or suggest another.`}
      </Text>
    );
  }

  return (
    <View style={{ alignSelf: 'stretch', gap: t.spacing.md }}>
      {suggesting ? (
        <VerificationPicker value={choice} onChange={setChoice} exclude={duel.verification} label={`Instead of ${current}, suggest:`} />
      ) : null}
      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      {suggesting ? (
        <>
          <Button
            label={`Suggest ${VERIFICATIONS[choice].label}`}
            loading={busy}
            disabled={busy || disabled}
            onPress={() => run(() => data.suggestVerification(duel.id, choice), () => setSuggesting(false))}
          />
          <Button label="Back" variant="soft" disabled={busy} onPress={() => setSuggesting(false)} />
        </>
      ) : bet > 0 ? (
        <>
          <Text variant="caption" color="muted" align="center">
            {`${otherName} bet ${bet} coins on themselves. Match it and the winner gets the other’s ${bet}.${coins != null ? ` You have ${coins}.` : ''}`}
          </Text>
          <Button
            label={`Accept and match ${bet} coins`}
            loading={busy}
            disabled={busy || disabled || (coins != null && coins < bet)}
            onPress={() => run(() => data.acceptDuel(duel.id, bet), onAccepted)}
          />
          <Button label="Accept without the bet" variant="soft" disabled={busy || disabled} onPress={() => run(() => data.acceptDuel(duel.id, 0), onAccepted)} />
          <Button label="Suggest a different way" variant="soft" disabled={busy || disabled} onPress={() => setSuggesting(true)} />
        </>
      ) : (
        <>
          {!duel.viewerIsCreator || duel.myStake === 0 ? null : (
            <Text variant="caption" color="muted" align="center">
              {`${otherName} didn’t match your ${duel.myStake}-coin bet, so it’s off if you accept.`}
            </Text>
          )}
          <Button label="Accept" loading={busy} disabled={busy || disabled} onPress={() => run(() => data.acceptDuel(duel.id), onAccepted)} />
          <Button label="Suggest a different way" variant="soft" disabled={busy || disabled} onPress={() => setSuggesting(true)} />
        </>
      )}
    </View>
  );
}
