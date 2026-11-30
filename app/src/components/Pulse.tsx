import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, View } from 'react-native';
import { nativeDriver, useReducedMotion } from '@/lib/motion';
import { useTheme } from '@/theme';

/** Rings that breathe out from its child, like a radar: "waiting for someone" (a pending invite, looking for a partner). */
export function Pulse({ children, size, color }: { children: ReactNode; size: number; color?: string }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: t.motion.pulse, useNativeDriver: nativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [a, reduced, t.motion.pulse]);
  const ring = (offset: number) => {
    const v = Animated.modulo(Animated.add(a, offset), 1);
    return (
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: t.borders.thick,
          borderColor: color ?? t.colors.maroonBright,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }],
        }}
      />
    );
  };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {reduced ? null : (
        <>
          {ring(0)}
          {ring(0.5)}
        </>
      )}
      {children}
    </View>
  );
}
