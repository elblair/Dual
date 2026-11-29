import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** One numbered step of setting up a duel: "2 · Your goal", a line on what it decides, then its controls. */
export function SetupSection({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        <View style={{ width: t.sizes.icon.xl, height: t.sizes.icon.xl, borderRadius: t.radii.pill, backgroundColor: t.colors.maroon, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="smallStrong" color="white">
            {n}
          </Text>
        </View>
        <Text variant="headingSm">{title}</Text>
      </View>
      {hint ? (
        <Text variant="small" color="muted">
          {hint}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
