import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

/** One "dot buddy": a rounded pill with two eyes and a smile, all scaled from its width. */
function Buddy({ width, height, color }: { width: number; height: number; color: string }) {
  const t = useTheme();
  const eye = Math.max(2, Math.round(width * 0.12));
  const smile = Math.round(width * 0.34);
  const stroke = Math.max(1, Math.round(width * 0.07));
  return (
    <View style={{ width, height, borderRadius: width / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: Math.round(width * 0.2), marginTop: Math.round(height * 0.08) }}>
        <View style={{ width: eye, height: eye, borderRadius: eye / 2, backgroundColor: t.colors.white }} />
        <View style={{ width: eye, height: eye, borderRadius: eye / 2, backgroundColor: t.colors.white }} />
      </View>
      <View
        style={{
          width: smile,
          height: smile / 2,
          marginTop: Math.round(height * 0.04),
          borderBottomLeftRadius: smile,
          borderBottomRightRadius: smile,
          borderWidth: stroke,
          borderTopWidth: 0,
          borderColor: t.colors.white,
        }}
      />
    </View>
  );
}

/**
 * The Dual logo (SCRUM-31, option B "dot buddies"): the two progress dots as little characters, you (blue) and them
 * (maroon-bright), then "dual". sm = chips, lg = Hobby header and Welcome, xl = the mark alone for empty states.
 */
export function Logo({ size = 'sm', mark = false }: { size?: 'sm' | 'lg' | 'xl'; mark?: boolean }) {
  const t = useTheme();
  const l = t.sizes.logo[size];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: l.textGap }} accessibilityLabel="dual">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: l.barGap }}>
        <Buddy width={l.barWidth} height={l.barHeight} color={t.colors.blue} />
        <Buddy width={l.barWidth} height={l.barHeight} color={t.colors.maroonBright} />
      </View>
      {mark || size === 'xl' ? null : (
        <Text color="ink" style={{ fontFamily: t.fonts.bold, fontSize: l.font }}>
          dual
        </Text>
      )}
    </View>
  );
}
