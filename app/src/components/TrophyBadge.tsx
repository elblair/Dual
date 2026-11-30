import { View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { trophyIcon } from '@/lib/trophyIcons';
import { useTheme } from '@/theme';

interface TrophyBadgeProps {
  id: string;
  earned: boolean;
  size?: number;
}

/**
 * A trophy badge drawn in code (SCRUM-35): a maroon medal with a ring and the trophy's icon when earned, a gray one with a
 * small lock when not. NOT in Figma: built from theme colors and Lucide icons; easy to swap for drawn art later.
 */
export function TrophyBadge({ id, earned, size }: TrophyBadgeProps) {
  const t = useTheme();
  const px = size ?? t.sizes.trophyBadge;
  const Icon = trophyIcon(id);
  const lock = Math.round(px * 0.34);
  return (
    <View style={{ width: px, height: px }}>
      <View
        style={{
          width: px,
          height: px,
          borderRadius: px / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: earned ? t.colors.maroon : t.colors.surfaceStrong,
          borderWidth: t.borders.ring,
          borderColor: earned ? t.colors.maroonTint : t.colors.border,
        }}
      >
        <Icon size={Math.round(px * 0.45)} color={earned ? t.colors.white : t.colors.mutedSoft} strokeWidth={2} />
      </View>
      {!earned ? (
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: lock,
            height: lock,
            borderRadius: lock / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.colors.card,
            borderWidth: t.borders.hairline,
            borderColor: t.colors.border,
          }}
        >
          <Lock size={Math.round(lock * 0.55)} color={t.colors.muted} strokeWidth={2.4} />
        </View>
      ) : null}
    </View>
  );
}
