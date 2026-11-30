import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { Coins } from 'lucide-react-native';
import { nativeDriver, useReducedMotion } from '@/lib/motion';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** "+10 coins" that pops up, floats a little and fades, each time `play` changes to a new truthy value. */
export function CoinToast({ amount, label = 'coins', play }: { amount: number; label?: string; play: unknown }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!play) return;
    p.setValue(0);
    const anim = Animated.sequence([
      Animated.spring(p, { toValue: 1, useNativeDriver: nativeDriver }),
      Animated.delay(t.motion.toast),
      Animated.timing(p, { toValue: 2, duration: t.motion.base, useNativeDriver: nativeDriver }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [play, p, t.motion.toast, t.motion.base]);

  if (!play || amount === 0) return null;
  const sign = amount > 0 ? '+' : '−';
  return (
    <View pointerEvents="none" style={{ alignItems: 'center' }}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.spacing.xs,
          paddingHorizontal: t.spacing.lg,
          paddingVertical: t.spacing.sm,
          borderRadius: t.radii.pill,
          backgroundColor: t.colors.coinTint,
          opacity: p.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: reduced
            ? []
            : [
                { scale: p.interpolate({ inputRange: [0, 1, 2], outputRange: [t.motion.popScale, 1, 1] }) },
                { translateY: p.interpolate({ inputRange: [0, 1, 2], outputRange: [t.motion.enterDistance, 0, -t.motion.enterDistance] }) },
              ],
        }}
      >
        <Coins size={t.sizes.icon.md} color={t.colors.coin} strokeWidth={2.2} />
        <Text variant="bodyStrong" style={{ color: t.colors.coin }}>
          {sign}
          {Math.abs(amount)} {label}
        </Text>
      </Animated.View>
    </View>
  );
}
