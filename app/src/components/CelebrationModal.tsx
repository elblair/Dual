import { Modal, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Award, Handshake, Sparkles } from 'lucide-react-native';
import type { Celebration } from '@/lib/useCelebrations';
import { trophyIcon } from '@/lib/trophyIcons';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { CoinToast } from './CoinToast';
import { Confetti } from './Confetti';
import { STARTER_LOOK } from '@/avatar/look';
import { PartThumb, thumbColors } from './PartThumb';
import { Text } from './Text';

/** A big, happy card over the screen: a new rank, a new trophy, a partner who accepted. Confetti included. */
export function CelebrationModal({ celebration, onClose }: { celebration: Celebration | null; onClose: () => void }) {
  const t = useTheme();
  const router = useRouter();
  if (!celebration) return null;

  let icon = Sparkles;
  let eyebrow = '';
  let title = '';
  let body = '';
  let action: { label: string; go: () => void } | null = null;
  if (celebration.kind === 'rank') {
    icon = Award;
    eyebrow = 'RANK UP';
    title = `You reached ${celebration.tier}!`;
    body = celebration.unlocked.length ? `${celebration.unlocked.length} new pieces just unlocked in the shop.` : 'Keep showing up for the next rank.';
    if (celebration.unlocked.length) action = { label: 'Open the shop', go: () => router.push('/shop') };
  } else if (celebration.kind === 'trophy') {
    icon = trophyIcon(celebration.trophy.id);
    eyebrow = 'TROPHY EARNED';
    title = celebration.trophy.name;
    body = `${celebration.trophy.how}. You can wear “${celebration.trophy.title}” as your title on Profile.`;
  } else {
    icon = Handshake;
    eyebrow = 'IT’S ON';
    title = `${celebration.duel.opponent?.name ?? 'Someone'} accepted your dual!`;
    body = 'Your duel has started. Check in today to take the lead.';
    action = { label: 'See the duel', go: () => router.push(`/duel/${celebration.duel.id}`) };
  }
  const Icon = icon;
  const color = t.funColors[(eyebrow.length + title.length) % t.funColors.length];

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: t.colors.scrim, justifyContent: 'center', padding: t.spacing.gutter }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: t.colors.bg, borderRadius: t.radii.hero, padding: t.spacing.xxl, gap: t.spacing.lg, alignItems: 'center' }}>
          <View style={{ width: t.sizes.successBadge, height: t.sizes.successBadge, borderRadius: t.sizes.successBadge / 2, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={t.sizes.icon.hero} color={color.accent} strokeWidth={1.6} />
          </View>
          <Text variant="eyebrow" style={{ color: color.accent }}>
            {eyebrow}
          </Text>
          <Text variant="title" align="center">
            {title}
          </Text>
          <Text variant="body" color="muted" align="center">
            {body}
          </Text>
          {celebration.kind === 'trophy' ? <CoinToast amount={celebration.coins} play={celebration.trophy.id} /> : null}
          {celebration.kind === 'rank' && celebration.unlocked.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.spacing.sm }}>
              {celebration.unlocked.slice(0, 6).map((item) => (
                <View key={item.id} style={{ width: t.sizes.iconTile + t.spacing.lg, height: t.sizes.iconTile + t.spacing.lg, borderRadius: t.radii.md, backgroundColor: t.colors.avatarTile, alignItems: 'center', justifyContent: 'center' }}>
                  <PartThumb id={item.id} {...thumbColors(STARTER_LOOK, item.id)} size={t.sizes.iconTile} />
                </View>
              ))}
            </View>
          ) : null}
          {action ? (
            <Button
              label={action.label}
              onPress={() => {
                onClose();
                action!.go();
              }}
              style={{ alignSelf: 'stretch' }}
            />
          ) : null}
          <Button label={action ? 'Later' : 'Yay!'} variant={action ? 'soft' : 'primary'} onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </Pressable>
        <Confetti play={eyebrow + title} />
      </Pressable>
    </Modal>
  );
}
