import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Avatar, type AvatarTone } from './Avatar';
import { Text } from './Text';

interface PersonRowProps {
  name: string;
  subtitle: string;
  tone?: AvatarTone;
  /** A button at the right (e.g. Challenge). */
  action?: ReactNode;
  /** Their avatar look (the head), or the initial. */
  look?: string | null;
}

/** Avatar, name and a one-line reason, with an optional action at the right (Explore). Built from ContactRow's tokens. */
export function PersonRow({ name, subtitle, tone = 'opponent', action, look }: PersonRowProps) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg, paddingVertical: t.spacing.md }}>
      <Avatar name={name} tone={tone} size="md" look={look} />
      <View style={{ flex: 1, gap: t.spacing.hairline }}>
        <Text variant="label" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {action}
    </View>
  );
}
