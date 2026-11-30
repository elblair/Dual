import { useEffect, useRef } from 'react';
import { Animated, type DimensionValue } from 'react-native';
import { nativeDriver, useReducedMotion } from '@/lib/motion';
import { useTheme } from '@/theme';

/** A soft placeholder block that gently fades while content loads (instead of a spinner). */
export function Skeleton({ width = '100%', height, radius }: { width?: DimensionValue; height: number; radius?: number }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: t.motion.slow * 2, useNativeDriver: nativeDriver }),
        Animated.timing(a, { toValue: 0, duration: t.motion.slow * 2, useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, reduced, t.motion.slow]);
  return (
    <Animated.View
      accessibilityLabel="Loading"
      style={{
        width,
        height,
        borderRadius: radius ?? t.radii.lg,
        backgroundColor: t.colors.surfaceStrong,
        opacity: reduced ? 1 : a.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
      }}
    />
  );
}

/** A screen's worth of placeholders: a title, a carousel row and a few cards. */
export function SkeletonScreen() {
  const t = useTheme();
  return (
    <>
      <Skeleton width="55%" height={t.sizes.icon.xl} radius={t.radii.sm} />
      <Animated.View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        <Skeleton width={t.sizes.habitCard} height={t.sizes.habitCard} />
        <Skeleton width={t.sizes.habitCard} height={t.sizes.habitCard} />
      </Animated.View>
      <Skeleton height={t.sizes.avatarOption * 1.5} />
      <Skeleton height={t.sizes.avatarOption * 1.5} />
    </>
  );
}
