import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Minus, Plus } from 'lucide-react-native';
import { BackButton, Button, Card, ErrorView, LoadingView, Screen, Text, TotalBar } from '@/components';
import { useData, useDuel } from '@/data';
import { AMOUNT_MAX } from '@/data/catalog';
import { amountText, checkedInToday, formatAmount, friendName, goalText, hobbyLabel, myScore, totalProgress, totalText } from '@/lib/duel';
import { parseAmount } from '@/lib/amount';
import { doneHref } from '@/lib/routes';
import { useTheme } from '@/theme';

/**
 * Log a number (number duels without photos): how many miles, pages, drinks... Logging again the same day adds to it.
 * Photo number duels enter the amount on the photo screen instead.
 */
export default function LogScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: duel, error: loadError, loading, refetch } = useDuel(id);
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!duel || !duel.unit) {
    return (
      <Screen>
        <ErrorView message={loadError?.message ?? 'We couldn’t find that duel.'} onRetry={refetch} />
      </Screen>
    );
  }

  const unit = duel.unit;
  const amount = parseAmount(raw);
  const more = checkedInToday(duel);
  const today = duel.activity.find((a) => a.who === 'me' && a.dayIndex === duel.today)?.amount ?? null;
  const step = (delta: number) => setRaw(formatAmount(Math.min(AMOUNT_MAX, Math.max(0, Math.round(((amount ?? 0) + delta) * 100) / 100))).replace(/,/g, ''));

  async function save() {
    if (amount == null || !duel) return;
    setBusy(true);
    setError('');
    try {
      await data.checkIn(duel.id, amount);
      router.replace(doneHref(duel.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not log it. Try again.');
      setBusy(false);
    }
  }

  const stepStyle = {
    width: t.sizes.iconTile,
    height: t.sizes.iconTile,
    borderRadius: t.sizes.iconTile / 2,
    backgroundColor: t.colors.surfaceStrong,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
        <BackButton />
        <Text variant="headerTitle">{more ? `Log more ${unit}` : `Log ${unit}`}</Text>
      </View>
      <View style={{ gap: t.spacing.s6 }}>
        <Text variant="cardTitle">{goalText(duel)}</Text>
        <Text variant="small" color="muted">
          {`${hobbyLabel(duel)} · vs ${friendName(duel)}${today != null ? ` · ${amountText(today, unit)} today so far` : ''}`}
        </Text>
      </View>

      <Card variant="surface" style={{ alignItems: 'center', gap: t.spacing.lg, paddingVertical: t.spacing.xxl }}>
        <Text variant="smallStrong" color="muted">
          {`How many ${unit}?`}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xl }}>
          <Pressable accessibilityRole="button" accessibilityLabel="One less" onPress={() => step(-1)} style={stepStyle}>
            <Minus size={t.sizes.icon.md} color={t.colors.ink} strokeWidth={2.4} />
          </Pressable>
          <TextInput
            value={raw}
            onChangeText={(v) => setRaw(v.replace(/[^0-9.,]/g, ''))}
            placeholder="0"
            placeholderTextColor={t.colors.muted}
            keyboardType="decimal-pad"
            maxLength={8}
            accessibilityLabel={`How many ${unit}`}
            style={[t.text.display, { color: t.colors.ink, textAlign: 'center', width: t.sizes.numberField.days * 3 }]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="One more" onPress={() => step(1)} style={stepStyle}>
            <Plus size={t.sizes.icon.md} color={t.colors.ink} strokeWidth={2.4} />
          </Pressable>
        </View>
        <Text variant="caption" color="muted">
          {unit}
        </Text>
      </Card>

      <Card variant="outline" style={{ gap: t.spacing.lg }}>
        <TotalBar label="You" tone="you" value={totalText(duel, myScore(duel))} progress={totalProgress(duel, myScore(duel))} />
        <Text variant="caption" color="muted">
          {duel.verification === 'honor'
            ? 'Honor system: it counts as soon as you log it.'
            : `${friendName(duel)} confirms it${more ? ' again with the new total' : ''}. Log as often as you like: it adds up.`}
        </Text>
      </Card>

      <View style={{ flex: 1 }} />

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      <Button
        label={amount != null ? `Add ${amountText(amount, unit)}` : `Add ${unit}`}
        variant="orange"
        icon={Plus}
        loading={busy}
        disabled={amount == null || busy}
        onPress={save}
      />
    </Screen>
  );
}
