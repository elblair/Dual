import { Image, View } from 'react-native';
import { CANVAS, PARTS, type Box } from '@/avatar/parts';
import { COLOR_FOR, drawOrder, innerGroupOf, secondGroupOf, type Look } from '@/avatar/look';

/** The head, in canvas units: what a round avatar shows. */
export const HEAD_BOX: Box = { x: 96, y: 36, w: 300, h: 300 };

interface AvatarDollProps {
  look: Look;
  /** Width on screen. The height follows the shape of what is shown. */
  width: number;
  /** 'full' = the whole body (Profile, editor); 'head' = the head only (round avatars). */
  crop?: 'full' | 'head';
}

/**
 * The paper-doll avatar: every picked part drawn in order. Per part: the whites (eyes), the fill tinted with its color,
 * the inside of an open jacket (or a bow) and a second area (a hat band, a little jacket) tinted with their own colors, then the line art on top. The whites can be colored
 * (an open mouth's teeth and tongue).
 * Art comes from the Procreate file (design/avatar/), positions from parts.ts.
 */
export function AvatarDoll({ look, width, crop = 'full' }: AvatarDollProps) {
  const view = crop === 'head' ? HEAD_BOX : { x: 0, y: 0, w: CANVAS.w, h: CANVAS.h };
  const k = width / view.w;
  const place = (b: Box) => ({ position: 'absolute' as const, left: (b.x - view.x) * k, top: (b.y - view.y) * k, width: b.w * k, height: b.h * k });
  return (
    <View style={{ width, height: view.h * k, overflow: 'hidden' }} pointerEvents="none">
      {drawOrder(look).map((slot) => {
        const id = look.parts[slot];
        const part = id ? PARTS[id] : undefined;
        if (!part) return null;
        const group = COLOR_FOR[slot];
        const color = group ? look.colors[group] : undefined;
        const inner = look.colors[innerGroupOf(part.innerGroup)];
        const secondGroup = secondGroupOf(part.secondGroup);
        const second = secondGroup ? look.colors[secondGroup] : undefined;
        return (
          <View key={slot} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
            {part.base && part.baseSrc ? <Image source={part.baseSrc} resizeMode="stretch" style={place(part.base)} /> : null}
            {part.fill && part.fillSrc && color ? (
              <Image source={part.fillSrc} resizeMode="stretch" style={[place(part.fill), { tintColor: `#${color}` }]} />
            ) : null}
            {part.inner && part.innerSrc && inner ? (
              <Image source={part.innerSrc} resizeMode="stretch" style={[place(part.inner), { tintColor: `#${inner}` }]} />
            ) : null}
            {part.second && part.secondSrc && second ? (
              <Image source={part.secondSrc} resizeMode="stretch" style={[place(part.second), { tintColor: `#${second}` }]} />
            ) : null}
            <Image source={part.lineSrc} resizeMode="stretch" style={place(part.line)} />
          </View>
        );
      })}
    </View>
  );
}
