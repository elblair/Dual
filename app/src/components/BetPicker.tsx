import { View } from 'react-native';
import { Coins } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { Pill } from './Pill';
import { Text } from './Text';

/** "Bet on yourself" with coins only, never money (amounts: the API's progression.STAKES): win and get as many coins again, lose and lose them, tie and keep them. */
export function BetPicker({ value, onChange, coins, amounts }: { value: number; onChange: (stake: number) => void; coins: number | null; amounts: number[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
        <Coins size={t.sizes.icon.sm} color={t.colors.coin} strokeWidth={2.2} />
        <Text variant="label">Bet on yourself</Text>
        {coins !== null ? (
          <Text variant="caption" color="muted">
            · you have {coins}
          </Text>
        ) : null}
      </View>
      <Text variant="caption" color="muted">
        Win and get as many coins again. Lose and they’re gone. A tie gives them back.
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        {amounts.map((amount) => {
          const affordable = amount === 0 || (coins ?? 0) >= amount;
          return (
            <Pill
              key={amount}
              label={amount === 0 ? 'No bet' : `${amount}`}
              icon={amount === 0 ? undefined : Coins}
              tone={value === amount ? 'maroon' : 'soft'}
              onPress={affordable ? () => onChange(amount) : undefined}
              style={{ flex: 1, opacity: affordable ? 1 : 0.4 }}
            />
          );
        })}
      </View>
    </View>
  );
}
