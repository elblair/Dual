import { useEffect, useMemo, useRef } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';
import { nativeDriver, useReducedMotion } from '@/lib/motion';
import { useTheme } from '@/theme';

const PIECES = 36;

/** Confetti falling over the whole screen, once each time `play` changes to a new truthy value (a win, a trophy, a buy). */
export function Confetti({ play }: { play: unknown }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const fall = useRef(new Animated.Value(0)).current;
  const { width, height } = Dimensions.get('window');
  const colors = [...t.funColors.map((c) => c.accent), t.colors.maroonBright, t.colors.blue];
  // positions are random per burst but fixed while it falls
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        x: Math.random() * width,
        drift: (Math.random() - 0.5) * width * 0.3,
        delay: Math.random() * 0.25,
        spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
        color: colors[i % colors.length],
        wide: Math.random() > 0.5,
      })),
    // a new burst each time play changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [play, width],
  );

  useEffect(() => {
    if (!play || reduced) return;
    fall.setValue(0);
    const anim = Animated.timing(fall, { toValue: 1, duration: t.motion.confetti, easing: Easing.in(Easing.quad), useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [play, reduced, fall, t.motion.confetti]);

  if (!play || reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const progress = fall.interpolate({ inputRange: [0, p.delay, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' });
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: p.x,
              top: -t.spacing.xl,
              width: p.wide ? t.spacing.md : t.spacing.sm,
              height: p.wide ? t.spacing.sm : t.spacing.md,
              borderRadius: t.radii.xs,
              backgroundColor: p.color,
              opacity: progress.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
              transform: [
                { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height + t.spacing.xl] }) },
                { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
                { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
