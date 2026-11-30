import { View } from 'react-native';
import type { Person } from '@/data';
import { useTheme } from '@/theme';
import { Avatar } from './Avatar';
import { Text } from './Text';

/** Overlapping faces of a few people (a habit's members), plus "+N" for the rest. */
export function AvatarStack({ people, total, ring }: { people: Person[]; total?: number; ring?: string }) {
  const t = useTheme();
  const size = t.sizes.avatar.xs;
  const extra = (total ?? people.length) - people.length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {people.map((p, i) => (
        <View
          key={p.id}
          style={{ marginLeft: i === 0 ? 0 : -size / 3, borderRadius: size, borderWidth: t.borders.thick, borderColor: ring ?? t.colors.bg }}
        >
          <Avatar name={p.name} tone={i % 2 === 0 ? 'you' : 'opponent'} size="xs" look={p.avatar} />
        </View>
      ))}
      {extra > 0 ? (
        <Text variant="microStrong" color="muted" style={{ marginLeft: t.spacing.xs }}>
          +{extra}
        </Text>
      ) : null}
    </View>
  );
}
