import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, ImageIcon, Send } from 'lucide-react-native';
import { BackButton, Button, Card, ErrorView, LoadingView, Screen, Text, TextField } from '@/components';
import { useData, useDuel } from '@/data';
import { amountText, friendName, goalText, hobbyLabel } from '@/lib/duel';
import { parseAmount } from '@/lib/amount';
import { pickPhoto, type PickedPhoto } from '@/lib/photo';
import { doneHref } from '@/lib/routes';
import { useTheme } from '@/theme';

/** Photo check-in (photo duels): take or pick a photo, see it, send it. The friend then accepts or declines it. */
export default function PhotoCheckInScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: duel, error: loadError, loading, refetch } = useDuel(id);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [rawAmount, setRawAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!duel) {
    return (
      <Screen>
        <ErrorView message={loadError?.message ?? 'We couldn’t find that duel.'} onRetry={refetch} />
      </Screen>
    );
  }

  async function choose(source: 'camera' | 'library') {
    setError('');
    try {
      const picked = await pickPhoto(source);
      if (picked) setPhoto(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be used. Try another one.');
    }
  }

  async function send() {
    if (!photo || !duel || (duel.unit && amount == null)) return;
    setBusy(true);
    setError('');
    try {
      await data.checkInPhoto(duel.id, photo.base64, amount ?? undefined);
      router.replace(doneHref(duel.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send it. Try again.');
      setBusy(false);
    }
  }

  const name = friendName(duel);
  // A number duel sends how much with the photo (one photo a day).
  const amount = duel.unit ? parseAmount(rawAmount) : null;
  const ready = !!photo && (!duel.unit || amount != null);

  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
        <BackButton />
        <Text variant="headerTitle">Photo check-in</Text>
      </View>
      <View style={{ gap: t.spacing.s6 }}>
        <Text variant="cardTitle">{goalText(duel)}</Text>
        <Text variant="small" color="muted">
          {`${hobbyLabel(duel)} · ${name} sees your photo and accepts or declines it.`}
        </Text>
      </View>

      {duel.declinedToday ? (
        <Card variant="surface">
          <Text variant="small" color="maroonBright">
            {`${name} declined your last photo. Take another one to check in today.`}
          </Text>
        </Card>
      ) : null}

      {photo ? (
        <Image
          source={{ uri: photo.uri }}
          accessibilityLabel="Your photo"
          resizeMode="cover"
          style={{ alignSelf: 'stretch', height: t.sizes.photo, borderRadius: t.radii.lg, backgroundColor: t.colors.surface }}
        />
      ) : (
        <Card
          variant="surface"
          style={{ alignSelf: 'stretch', height: t.sizes.photo, alignItems: 'center', justifyContent: 'center', gap: t.spacing.md }}
        >
          <Camera size={t.sizes.icon.hero} color={t.colors.muted} strokeWidth={1.5} />
          <Text variant="small" color="muted">
            No photo yet
          </Text>
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        {/* The camera on phones; on the web the browser offers its own choices. */}
        {Platform.OS !== 'web' ? (
          <Button label="Take a photo" variant="soft" icon={Camera} onPress={() => choose('camera')} style={{ flex: 1 }} />
        ) : null}
        <Button
          label={photo ? 'Choose another' : 'Choose a photo'}
          variant="soft"
          icon={ImageIcon}
          onPress={() => choose('library')}
          style={{ flex: 1 }}
        />
      </View>

      {duel.unit ? (
        <TextField
          label={`How many ${duel.unit}?`}
          value={rawAmount}
          onChangeText={(v) => setRawAmount(v.replace(/[^0-9.,]/g, ''))}
          placeholder="0"
          keyboardType="decimal-pad"
          maxLength={8}
        />
      ) : null}

      <View style={{ flex: 1 }} />

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      <Button
        label={duel.unit && amount != null ? `Send photo · ${amountText(amount, duel.unit)}` : 'Send photo'}
        variant="orange"
        icon={Send}
        loading={busy}
        disabled={!ready || busy}
        onPress={send}
      />
    </Screen>
  );
}
