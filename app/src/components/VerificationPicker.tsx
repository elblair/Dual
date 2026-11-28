import { View } from 'react-native';
import { Camera, HandHeart, Users, type LucideIcon } from 'lucide-react-native';
import { VERIFICATION_ORDER, VERIFICATIONS } from '@/data/catalog';
import type { Verification } from '@/data/types';
import { useTheme } from '@/theme';
import { OptionCard } from './OptionCard';
import { Text } from './Text';

export const VERIFICATION_ICONS: Record<Verification, LucideIcon> = { mutual: Users, photo: Camera, honor: HandHeart };

interface VerificationPickerProps {
  value: Verification;
  onChange: (next: Verification) => void;
  /** Leave one method out (when suggesting, the current one is not a suggestion). */
  exclude?: Verification;
  /** The small label above the options. */
  label?: string;
}

/** How check-ins are verified: confirm each other, a photo, or the honor system. Both players agree on it before the duel starts. */
export function VerificationPicker({ value, onChange, exclude, label = 'How do check-ins count?' }: VerificationPickerProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="caption" color="muted">
        {label}
      </Text>
      {VERIFICATION_ORDER.filter((v) => v !== exclude).map((v) => (
        <OptionCard
          key={v}
          icon={VERIFICATION_ICONS[v]}
          title={VERIFICATIONS[v].label}
          subtitle={VERIFICATIONS[v].detail}
          selected={value === v}
          onPress={() => onChange(v)}
        />
      ))}
    </View>
  );
}
