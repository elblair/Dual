import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ban, Check, ChevronDown, ChevronUp, Coins, Scissors, Shirt, ShoppingBag, Shuffle, Smile, Sparkles, type LucideIcon } from 'lucide-react-native';
import { AvatarDoll, BackButton, Button, Card, ErrorView, LoadingView, PartThumb, Pill, Screen, Text, thumbColors } from '@/components';
import { COLOR_FOR, decodeLook, encodeLook, innerGroupOf, PALETTE_OF, secondGroupOf, REQUIRED, SECTIONS, STARTER_LOOK, randomLook, wear, type ColorGroup, type Look, type Slot } from '@/avatar/look';
import { PARTS, SLOT_PARTS } from '@/avatar/parts';
import { buzz } from '@/lib/haptics';
import { useData, useMe, useShop, type Me, type Shop } from '@/data';
import { useTheme } from '@/theme';

/** An icon per editor section. */
const SECTION_ICONS: Record<string, LucideIcon> = { face: Smile, hair: Scissors, clothes: Shirt, extras: Sparkles };

/** A color picker that stays folded to one row (its name and current color) until tapped, like a dropdown. */
function ColorDropdown({ label, value, palette, open, onToggle, onPick }: { label: string; value?: string; palette: readonly string[]; open: boolean; onToggle: () => void; onPick: (hex: string) => void }) {
  const t = useTheme();
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={{ borderRadius: t.radii.md, backgroundColor: t.colors.surface, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label} color`}
        onPress={onToggle}
        style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.md }}
      >
        <View style={{ width: t.sizes.icon.xl, height: t.sizes.icon.xl, borderRadius: t.radii.pill, backgroundColor: value ? `#${value}` : t.colors.surfaceStrong, borderWidth: t.borders.hairline, borderColor: t.colors.border }} />
        <Text variant="label" style={{ flex: 1 }}>
          {label}
        </Text>
        <Chevron size={t.sizes.icon.md} color={t.colors.muted} strokeWidth={2} />
      </Pressable>
      {open ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm, paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.lg }}>
          {palette.map((hex) => {
            const selected = value === hex;
            return (
              <Pressable
                key={hex}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${label} color ${hex}`}
                onPress={() => onPick(hex)}
                style={{
                  width: t.sizes.iconTile,
                  height: t.sizes.iconTile,
                  borderRadius: t.radii.pill,
                  backgroundColor: `#${hex}`,
                  borderWidth: selected ? t.borders.ring : t.borders.hairline,
                  borderColor: selected ? t.colors.maroon : t.colors.border,
                }}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** One chip per thing to change: skin, then every slot, grouped by section (Face, Hair, Clothes, Extras). */
type Category = { key: string; label: string; slot?: Slot };
const SKIN: Category = { key: 'skin', label: 'Skin' };
const GROUP_LABEL = Object.fromEntries(SECTIONS.flatMap((s) => s.colors.map((c) => [c.group, c.label]))) as Record<ColorGroup, string>;

/** The color pickers a category needs right now: the slot's own color plus any extra area the picked piece has. */
function colorsFor(category: Category, look: Look): ColorGroup[] {
  if (!category.slot) return ['skin'];
  const groups: ColorGroup[] = [];
  const own = COLOR_FOR[category.slot];
  if (own) groups.push(own);
  const id = look.parts[category.slot];
  const part = id ? PARTS[id] : undefined;
  if (part?.inner) groups.push(innerGroupOf(part.innerGroup));
  const second = secondGroupOf(part?.secondGroup);
  if (second) groups.push(second);
  return [...new Set(groups)];
}

function AvatarEditor({ me, shop, setup }: { me: Me; shop: Shop; setup: boolean }) {
  const t = useTheme();
  const router = useRouter();
  const data = useData();
  const [look, setLook] = useState<Look>(() => decodeLook(me.avatar) ?? STARTER_LOOK);
  const [section, setSection] = useState(SECTIONS[0].key);
  const current = SECTIONS.find((s) => s.key === section) ?? SECTIONS[0];
  const categories: Category[] = [...(current.key === 'face' ? [SKIN] : []), ...current.slots.map(({ slot, label }) => ({ key: slot, label, slot }))];
  const [categoryKey, setCategoryKey] = useState<string>(SKIN.key);
  const category = categories.find((c) => c.key === categoryKey) ?? categories[0];
  const [openColor, setOpenColor] = useState<ColorGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState('');
  const tile = t.sizes.avatarOption;

  function chooseSection(key: string) {
    buzz('tap');
    setSection(key);
    const next = SECTIONS.find((s) => s.key === key) ?? SECTIONS[0];
    setCategoryKey(key === 'face' ? SKIN.key : next.slots[0].slot);
    setOpenColor(null);
  }

  function chooseCategory(key: string) {
    buzz('tap');
    setCategoryKey(key);
    setOpenColor(null);
  }

  function pick(slot: Slot, id: string | null) {
    buzz('tap');
    setLook((l) => wear(l, slot, id));
  }

  function paint(group: ColorGroup, hex: string) {
    buzz('tap');
    setLook((l) => ({ ...l, colors: { ...l.colors, [group]: hex } }));
  }

  function leave() {
    // making an account: the avatar is followed by picking a habit to start with
    if (setup) router.replace('/start-habits');
    else router.back();
  }

  async function save(value: string | null) {
    setSaving(true);
    setError('');
    try {
      await data.updateProfile({ avatar: value });
      buzz('success');
      setSaved(true);
      setTimeout(leave, t.motion.celebrate); // a moment of "Saved!" first
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
      setSaving(false);
    }
  }

  const optionStyle = (selected: boolean) => ({
    width: tile,
    height: tile,
    borderRadius: t.radii.md,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: selected ? t.colors.avatarTileSelected : t.colors.avatarTile,
    borderWidth: t.borders.thick,
    borderColor: selected ? t.colors.maroon : 'transparent',
  });

  const slot = category.slot;
  const changed = encodeLook(look) !== encodeLook(decodeLook(me.avatar) ?? STARTER_LOOK);

  function back() {
    if (changed && !saved) setConfirmLeave(true);
    else leave();
  }

  function roll() {
    buzz('tap');
    setLook(randomLook((s) => closetOf(s), (g) => t.avatarColors[PALETTE_OF[g]]));
  }

  // the closet: free pieces, pieces I bought, and whatever I am wearing; the rest is in the Shop
  const forSale = new Set(shop.items.map((i) => i.id));
  const owned = new Set(shop.items.filter((i) => i.owned).map((i) => i.id));
  const closetOf = (s: Slot) => SLOT_PARTS[s].filter((id) => !forSale.has(id) || owned.has(id));
  const closet = slot ? SLOT_PARTS[slot].filter((id) => !forSale.has(id) || owned.has(id) || look.parts[slot] === id) : [];
  const moreInShop = slot ? SLOT_PARTS[slot].some((id) => forSale.has(id) && !owned.has(id)) : false;

  return (
    <Screen scroll gap="loose">
      {setup ? (
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="eyebrow" color="link">
            Step 3 of 4
          </Text>
          <Text variant="title">Make your avatar</Text>
          <Text variant="subtitle" color="muted">
            Pick a look to start. More outfits and extras come as you play.
          </Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
          <BackButton onPress={back} />
          <Text variant="headerTitle" style={{ flex: 1 }}>
            Your avatar
          </Text>
          <Pill label={`${shop.coins}`} icon={Coins} onPress={() => router.push('/shop')} />
        </View>
      )}

      {confirmLeave ? (
        <Card variant="surface" style={{ gap: t.spacing.md }}>
          <Text variant="label">Leave without saving?</Text>
          <Text variant="caption" color="muted">
            Your changes to your avatar will be lost.
          </Text>
          <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
            <Pill label="Keep editing" tone="maroon" onPress={() => setConfirmLeave(false)} style={{ flex: 1 }} />
            <Pill label="Leave" onPress={leave} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : null}

      {/* the stage: the avatar on a soft colored card, with the dice in the corner */}
      <View style={{ alignItems: 'center', paddingVertical: t.spacing.xl, borderRadius: t.radii.hero, backgroundColor: t.funColors[3].bg }}>
        <View style={{ padding: t.spacing.md, borderRadius: t.radii.hero, backgroundColor: t.colors.avatarStage }}>
          <AvatarDoll look={look} width={t.sizes.avatarPreview} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Surprise me: a random look"
          onPress={roll}
          style={{ position: 'absolute', top: t.spacing.md, right: t.spacing.md, width: t.sizes.iconTile, height: t.sizes.iconTile, borderRadius: t.radii.pill, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center' }}
        >
          <Shuffle size={t.sizes.icon.lg} color={t.funColors[3].accent} strokeWidth={2.2} />
        </Pressable>
        {saved ? (
          <View style={{ position: 'absolute', bottom: t.spacing.md, flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.xs, borderRadius: t.radii.pill, backgroundColor: t.colors.success }}>
            <Check size={t.sizes.icon.sm} color={t.colors.white} strokeWidth={3} />
            <Text variant="smallStrong" color="white">
              Saved!
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        {SECTIONS.map((s) => {
          const Icon = SECTION_ICONS[s.key] ?? Sparkles;
          return <Pill key={s.key} label={s.label} icon={Icon} tone={s.key === section ? 'maroon' : 'soft'} onPress={() => chooseSection(s.key)} style={{ flex: 1, paddingHorizontal: t.spacing.sm }} />;
        })}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: t.spacing.sm, alignItems: 'center' }}>
        {categories.map((c) => {
          const selected = c.key === category.key;
          return (
            <Pressable
              key={c.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => chooseCategory(c.key)}
              style={{
                alignSelf: 'center',
                paddingHorizontal: t.spacing.lg,
                paddingVertical: t.spacing.sm,
                borderRadius: t.radii.pill,
                backgroundColor: selected ? t.colors.maroonTint : 'transparent',
                borderWidth: t.borders.hairline,
                borderColor: selected ? t.colors.maroon : t.colors.border,
              }}
            >
              <Text variant="smallStrong" color={selected ? 'maroon' : 'muted'}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {colorsFor(category, look).map((group) => (
        <ColorDropdown
          key={group}
          label={GROUP_LABEL[group]}
          value={look.colors[group]}
          palette={t.avatarColors[PALETTE_OF[group]]}
          open={openColor === group}
          onToggle={() => setOpenColor((g) => (g === group ? null : group))}
          onPick={(hex) => paint(group, hex)}
        />
      ))}

      {slot ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {!REQUIRED.includes(slot) ? (
            <Pressable accessibilityRole="radio" accessibilityState={{ selected: !look.parts[slot] }} accessibilityLabel={`No ${category.label.toLowerCase()}`} onPress={() => pick(slot, null)} style={optionStyle(!look.parts[slot])}>
              <Ban size={t.sizes.icon.lg} color={t.colors.mutedSoft} strokeWidth={2} />
            </Pressable>
          ) : null}
          {closet.map((id, n) => {
            const selected = look.parts[slot] === id;
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${category.label} ${n + 1}`} onPress={() => pick(slot, id)} style={optionStyle(selected)}>
                <PartThumb id={id} {...thumbColors(look, id)} size={tile - t.spacing.lg} />
              </Pressable>
            );
          })}
          {moreInShop ? (
            <Pressable accessibilityRole="link" accessibilityLabel="More in the Shop" onPress={() => router.push('/shop')} style={[optionStyle(false), { gap: t.spacing.xs }]}>
              <ShoppingBag size={t.sizes.icon.lg} color={t.colors.maroon} strokeWidth={2} />
              <Text variant="microStrong" color="maroon">
                Shop
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {error ? (
        <Text variant="caption" color="maroonBright" align="center">
          {error}
        </Text>
      ) : null}
      <Button label={setup ? 'Done' : 'Save avatar'} loading={saving} onPress={() => save(encodeLook(look))} />
      {setup ? (
        <Pressable accessibilityRole="button" onPress={leave} style={{ alignSelf: 'center' }}>
          <Text variant="labelMedium" color="muted">
            Skip for now
          </Text>
        </Pressable>
      ) : me.avatar ? (
        <Pressable accessibilityRole="button" onPress={() => save(null)} style={{ alignSelf: 'center' }}>
          <Text variant="labelMedium" color="maroonBright">
            Use my initial instead
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

/**
 * Avatar editor (SCRUM-20, SCRUM-33): a paper-doll avatar from Ari's Procreate art. Like Finch's closet: the avatar on
 * top, a section (Face, Hair, Clothes, Extras), one category at a time (Skin, Eyes, Top, Hat, ...), its color pickers
 * folded into dropdowns, then its pieces. Saved on the profile (Me.avatar) and shown everywhere as the head, and the full
 * body on Profile. Also the last step of making an account (?setup=1). NOT in Figma: built from the same tokens.
 */
export default function AvatarScreen() {
  const { data: me, error: meError, loading: meLoading, refetch: refetchMe } = useMe();
  const { data: shop, error: shopError, loading: shopLoading, refetch: refetchShop } = useShop();
  const loading = meLoading || shopLoading;
  const error = meError ?? shopError;
  const refetch = () => {
    refetchMe();
    refetchShop();
  };
  // ?setup=1: the last step of making an account (after Verify), with Skip; otherwise the editor from Profile
  const { setup } = useLocalSearchParams<{ setup?: string }>();
  if (loading) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!me && !meError) return <Redirect href="/welcome" />;
  if (!me || !shop) {
    return (
      <Screen>
        <ErrorView message={error?.message ?? 'Something went wrong.'} onRetry={refetch} />
      </Screen>
    );
  }
  return <AvatarEditor me={me} shop={shop} setup={setup === '1'} />;
}
