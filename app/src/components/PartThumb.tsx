import { Image, View } from 'react-native';
import { COLOR_FOR, innerGroupOf, secondGroupOf, type Look } from '@/avatar/look';
import { PARTS, type Box } from '@/avatar/parts';

/** The colors one piece shows in a look: its slot's color, its inner area's and its second area's. */
export function thumbColors(look: Look, id: string): { color?: string; inner?: string; second?: string } {
  const part = PARTS[id];
  if (!part) return {};
  const group = COLOR_FOR[part.slot as keyof typeof COLOR_FOR];
  const second = secondGroupOf(part.secondGroup);
  return {
    color: group ? look.colors[group] : undefined,
    inner: look.colors[innerGroupOf(part.innerGroup)],
    second: second ? look.colors[second] : undefined,
  };
}

/** One part on its own, scaled to fit a square tile, tinted like it would be on the avatar. */
export function PartThumb({ id, color, inner, second, size }: { id: string; color?: string; inner?: string; second?: string; size: number }) {
  const part = PARTS[id];
  const boxes = [part.line, ...(part.fill ? [part.fill] : []), ...(part.base ? [part.base] : []), ...(part.inner ? [part.inner] : []), ...(part.second ? [part.second] : [])];
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x0;
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - y0;
  const k = size / Math.max(w, h);
  const ox = (size - w * k) / 2;
  const oy = (size - h * k) / 2;
  const place = (b: Box) => ({ position: 'absolute' as const, left: ox + (b.x - x0) * k, top: oy + (b.y - y0) * k, width: b.w * k, height: b.h * k });
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {part.base && part.baseSrc ? <Image source={part.baseSrc} resizeMode="stretch" style={place(part.base)} /> : null}
      {part.fill && part.fillSrc && color ? <Image source={part.fillSrc} resizeMode="stretch" style={[place(part.fill), { tintColor: `#${color}` }]} /> : null}
      {part.inner && part.innerSrc && inner ? <Image source={part.innerSrc} resizeMode="stretch" style={[place(part.inner), { tintColor: `#${inner}` }]} /> : null}
      {part.second && part.secondSrc && second ? <Image source={part.secondSrc} resizeMode="stretch" style={[place(part.second), { tintColor: `#${second}` }]} /> : null}
      <Image source={part.lineSrc} resizeMode="stretch" style={place(part.line)} />
    </View>
  );
}

