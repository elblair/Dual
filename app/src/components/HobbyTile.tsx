import { Pressable, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

interface HobbyTileProps {
  label: string;
  icon: LucideIcon;
  /** e.g. '-45deg' to straighten an icon that is drawn diagonally. */
  iconRotation?: string;
  selected: boolean;
  /** Some of this category's hobbies are picked (Interests): half-strength maroon when it is not the open one. */
  picked?: boolean;
  onPress: () => void;
  /** Pastel circle behind the icon (theme.categoryTints) when not selected. */
  tint?: string;
}

/** Hobby picker tile: icon over label. Selected = maroon fill, white content; picked = some of its hobbies chosen. */
export function HobbyTile({ label, icon: Icon, iconRotation, selected, picked = false, onPress, tint }: HobbyTileProps) {
  const t = useTheme();
  const filled = selected || picked;
  const fg = filled ? t.colors.white : t.colors.ink;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: t.spacing.sm,
        paddingHorizontal: t.spacing.s6,
        paddingVertical: t.spacing.xl,
        borderRadius: t.radii.lg,
        backgroundColor: selected ? t.colors.maroon : picked ? t.colors.maroonHalf : t.colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: t.sizes.iconTile,
          height: t.sizes.iconTile,
          borderRadius: t.radii.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: filled ? t.colors.overlayLight : (tint ?? 'transparent'),
        }}
      >
        <View style={iconRotation ? { transform: [{ rotate: iconRotation }] } : undefined}>
          <Icon size={t.sizes.icon.xl} color={fg} strokeWidth={2} />
        </View>
      </View>
      <Text variant="smallStrong" color={filled ? 'white' : 'ink'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
