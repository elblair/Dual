import { Pressable, View } from 'react-native';
import { HeartHandshake, Swords } from 'lucide-react-native';
import { MODES } from '@/data/catalog';
import type { DuelMode } from '@/data/types';
import { useTheme } from '@/theme';
import { Text } from './Text';

interface ModePickerProps {
  value: DuelMode;
  onChange: (mode: DuelMode) => void;
}

const ORDER: { mode: DuelMode; icon: typeof Swords }[] = [
  { mode: 'compete', icon: Swords },
  { mode: 'together', icon: HeartHandshake },
];

/** Compete or Together on the Hobby step (SCRUM-42), with one line on what the choice means. */
export function ModePicker({ value, onChange }: ModePickerProps) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="caption" color="muted">
        Compete or do it together?
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        {ORDER.map(({ mode, icon: Icon }) => {
          const selected = value === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(mode)}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: t.spacing.sm,
                paddingVertical: t.spacing.md,
                borderRadius: t.radii.md,
                backgroundColor: selected ? t.colors.maroon : t.colors.surface,
                borderWidth: t.borders.thick,
                borderColor: selected ? t.colors.maroon : t.colors.mutedSoft,
              }}
            >
              <Icon size={t.sizes.icon.sm} color={selected ? t.colors.white : t.colors.ink} strokeWidth={2} />
              <Text variant="bodyStrong" color={selected ? 'white' : 'ink'}>
                {MODES[mode].label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" color="muted">
        {MODES[value].detail}
      </Text>
    </View>
  );
}
