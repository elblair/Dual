import { useEffect, useRef } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { Check, type LucideIcon } from 'lucide-react-native';
import { nativeDriver, useReducedMotion } from '@/lib/motion';
import { useTheme } from '@/theme';
import { Text } from './Text';

interface TodoRowProps {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  /** The row's color (a fun color accent). */
  accent: string;
  done: boolean;
  /** Tap the circle: do it (check in, confirm, ...). */
  onDo?: () => void;
  /** Tap the row: open what it's about. */
  onOpen?: () => void;
  busy?: boolean;
}

/** One line of Home's To do: a circle you tap to cross it off (it pops and fills), the thing, and what it's about. */
export function TodoRow({ title, subtitle, icon: Icon, accent, done, onDo, onOpen, busy }: TodoRowProps) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const pop = useRef(new Animated.Value(done ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      pop.setValue(done ? 1 : 0);
      return;
    }
    Animated.spring(pop, { toValue: done ? 1 : 0, friction: 4, useNativeDriver: nativeDriver }).start();
  }, [done, pop, reduced]);
  const size = t.sizes.icon.xl + t.spacing.sm;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onOpen}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: t.spacing.md, opacity: done ? 0.6 : 1 }}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, busy }}
        accessibilityLabel={done ? `${title}: done` : `Do it: ${title}`}
        disabled={done || busy || !onDo}
        onPress={onDo}
        hitSlop={8}
        style={{ width: size, height: size, borderRadius: size / 2, borderWidth: t.borders.thick, borderColor: done ? t.colors.success : accent, alignItems: 'center', justifyContent: 'center' }}
      >
        <Animated.View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: t.colors.success,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pop,
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [t.motion.popScale, 1] }) }],
          }}
        >
          <Check size={t.sizes.icon.md} color={t.colors.white} strokeWidth={3} />
        </Animated.View>
      </Pressable>
      <View style={{ width: t.sizes.icon.xl, alignItems: 'center' }}>
        <Icon size={t.sizes.icon.md} color={accent} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, gap: t.spacing.hairline }}>
        <Text variant="label" numberOfLines={1} style={{ textDecorationLine: done ? 'line-through' : 'none' }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
