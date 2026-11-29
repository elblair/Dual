import { Pressable, View } from 'react-native';
import { House, Plus, Search, User, Users, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { Text } from './Text';

export type TabKey = 'today' | 'groups' | 'explore' | 'you';

interface TabBarProps {
  active: TabKey;
  onSelect: (tab: TabKey) => void;
  /** The center "+" starts a new duel. */
  onPlus: () => void;
}

const tabs: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: 'today', label: 'Home', icon: House },
  { key: 'groups', label: 'Groups', icon: Users },
  { key: 'explore', label: 'Explore', icon: Search },
  { key: 'you', label: 'Profile', icon: User },
];

/** Home · Groups · + · Explore · Profile: two tabs on each side, so the + (new dual) sits in the middle. */
export function TabBar({ active, onSelect, onPlus }: TabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();

  const renderTab = ({ key, label, icon: Icon }: (typeof tabs)[number]) => {
    const selected = key === active;
    const color = selected ? t.colors.tabActive : t.colors.muted;
    return (
      <Pressable
        key={key}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        onPress={() => onSelect(key)}
        style={{ flex: 1, alignItems: 'center', gap: t.spacing.xs }}
      >
        <Icon size={t.sizes.icon.xl} color={color} strokeWidth={2} />
        <Text variant={selected ? 'microStrong' : 'microMedium'} style={{ color }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  const plus = (
    <View key="plus" style={{ flex: 1, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New duel"
        onPress={onPlus}
        style={({ pressed }) => ({
          width: t.sizes.plusButton,
          height: t.sizes.plusButton,
          borderRadius: t.sizes.plusButton / 2,
          backgroundColor: t.colors.orange,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Plus size={t.sizes.icon.plus} color={t.colors.white} strokeWidth={2.4} />
      </Pressable>
    </View>
  );

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: t.colors.card,
        borderTopWidth: t.borders.hairline,
        borderTopColor: t.colors.border,
        paddingTop: t.spacing.md,
        paddingBottom: Math.max(insets.bottom, t.spacing.tabBottom),
      }}
    >
      {renderTab(tabs[0])}
      {renderTab(tabs[1])}
      {plus}
      {renderTab(tabs[2])}
      {renderTab(tabs[3])}
    </View>
  );
}
