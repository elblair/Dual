import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Clock, Pause, Send } from 'lucide-react-native';
import { Avatar, BackButton, ErrorBanner, LoadingView, Pill, Screen, Text } from '@/components';
import { useData, useDuel, useMessages, type Message, type ProposalChange } from '@/data';
import { friendName } from '@/lib/duel';
import { buzz } from '@/lib/haptics';
import { funColor, useTheme } from '@/theme';

/** Duel lengths and daily minutes you can suggest (the same choices as when setting up a duel). */
const LENGTHS = [3, 7, 14, 30];
const MINUTES = [10, 15, 20, 30, 45, 60];

/**
 * Chat between the two players of a duel, and suggestions to change it ("pause for now", "make it 20 min", "make it 14
 * days") that the other one accepts or declines right in the chat. NOT in Figma: built from the same tokens.
 */
export default function ChatScreen() {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: duel } = useDuel(id);
  const { data: messages, loading, refetch } = useMessages(id);
  const [text, setText] = useState('');
  const [suggesting, setSuggesting] = useState<ProposalChange | null>(null);
  const [error, setError] = useState('');

  async function run(fn: () => Promise<unknown>) {
    setError('');
    try {
      await fn();
      refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  }

  const send = () => {
    const body = text.trim();
    if (!body || !id) return;
    setText('');
    buzz('tap');
    run(() => data.sendMessage(id, body));
  };
  const propose = (change: ProposalChange, value = 0) => {
    if (!id) return;
    setSuggesting(null);
    run(() => data.propose(id, change, value));
  };

  const them = duel ? friendName(duel) : '';
  const mine = funColor(t, 'me');
  const theirs = funColor(t, duel?.opponent?.id ?? 'them');

  const bubble = (m: Message) => {
    if (m.kind === 'proposal') {
      const answered = m.status !== 'open';
      return (
        <View key={m.id} style={{ alignSelf: 'stretch', padding: t.spacing.lg, borderRadius: t.radii.lg, backgroundColor: t.colors.surface, borderWidth: t.borders.thick, borderColor: m.status === 'accepted' ? t.colors.success : t.colors.border, gap: t.spacing.sm }}>
          <Text variant="eyebrow" color="muted">
            {m.mine ? 'YOU SUGGESTED' : `${m.name.toUpperCase()} SUGGESTED`}
          </Text>
          <Text variant="bodyStrong">{m.text}</Text>
          {answered ? (
            <Text variant="captionStrong" color={m.status === 'accepted' ? 'success' : 'muted'}>
              {m.status === 'accepted' ? 'Accepted: the duel changed' : 'Declined'}
            </Text>
          ) : m.mine ? (
            <Text variant="caption" color="muted">
              Waiting for {them} to answer
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
              <Pill label="Accept" tone="maroon" onPress={() => run(() => data.answerProposal(id!, m.id, true))} style={{ flex: 1 }} />
              <Pill label="Decline" onPress={() => run(() => data.answerProposal(id!, m.id, false))} style={{ flex: 1 }} />
            </View>
          )}
        </View>
      );
    }
    const c = m.mine ? mine : theirs;
    return (
      <View key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '80%', paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.md, borderRadius: t.radii.lg, backgroundColor: c.bg }}>
        <Text variant="body">{m.text}</Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.colors.bg }}>
      <Screen scroll>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
          <BackButton />
          {duel?.opponent ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${them}’s profile`} onPress={() => router.push(`/person/${duel.opponent!.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, flex: 1 }}>
              <Avatar name={them} tone="opponent" size="md" look={duel.opponent.avatar} />
              <Text variant="headerTitle" numberOfLines={1}>
                {them}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {error ? <ErrorBanner message={error} /> : null}
        {loading && !messages ? <LoadingView /> : null}
        {messages && messages.length === 0 ? (
          <Text variant="small" color="muted" align="center">
            Say hi, cheer {them} on, or suggest a change to the duel below.
          </Text>
        ) : null}
        {(messages ?? []).map(bubble)}
      </Screen>

      {/* suggest a change, then the message box */}
      <View style={{ paddingHorizontal: t.spacing.gutter, paddingTop: t.spacing.sm, paddingBottom: t.spacing.xl, gap: t.spacing.sm, borderTopWidth: t.borders.hairline, borderTopColor: t.colors.border, backgroundColor: t.colors.bg }}>
        {suggesting === 'minutes' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
            {MINUTES.map((m) => (
              <Pill key={m} label={`${m} min`} onPress={() => propose('minutes', m)} />
            ))}
          </View>
        ) : suggesting === 'length' ? (
          <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
            {LENGTHS.filter((n) => !duel || (n > duel.today && n !== duel.lengthDays)).map((n) => (
              <Pill key={n} label={`${n} days`} onPress={() => propose('length', n)} style={{ flex: 1 }} />
            ))}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
            <Pill label="Pause" icon={Pause} onPress={() => propose('pause')} style={{ flex: 1, paddingHorizontal: t.spacing.sm }} />
            {/* a number duel tracks miles or pages, not minutes */}
            {duel?.unit ? null : (
              <Pill label="Minutes" icon={Clock} onPress={() => setSuggesting('minutes')} style={{ flex: 1, paddingHorizontal: t.spacing.sm }} />
            )}
            <Pill label="Length" icon={CalendarDays} onPress={() => setSuggesting('length')} style={{ flex: 1, paddingHorizontal: t.spacing.sm }} />
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            placeholder={`Message ${them}`}
            placeholderTextColor={t.colors.mutedSoft}
            maxLength={500}
            returnKeyType="send"
            style={{ flex: 1, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.md, borderRadius: t.radii.pill, backgroundColor: t.colors.surface, color: t.colors.ink, fontFamily: t.fonts.regular, fontSize: t.fontSizes.body }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={send} style={{ width: t.sizes.iconTile, height: t.sizes.iconTile, borderRadius: t.radii.pill, backgroundColor: t.colors.maroon, alignItems: 'center', justifyContent: 'center' }}>
            <Send size={t.sizes.icon.md} color={t.colors.white} strokeWidth={2} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
