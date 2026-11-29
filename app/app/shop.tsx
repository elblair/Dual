import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Check, Coins, Lock, ShoppingCart } from 'lucide-react-native';
import { AvatarDoll, BackButton, Button, Card, Confetti, ErrorView, PartThumb, Pill, Screen, SkeletonScreen, Text, thumbColors } from '@/components';
import { decodeLook, encodeLook, SECTIONS, STARTER_LOOK, wear, type Look, type Slot } from '@/avatar/look';
import { PARTS } from '@/avatar/parts';
import { buzz } from '@/lib/haptics';
import { storage } from '@/lib/storage';
import { useData, useMe, useShop, type Me, type Shop, type ShopItem } from '@/data';
import { useTheme } from '@/theme';

/** Shop sections, in the editor's order: every clothes and extras slot that has something for sale. */
const SEEN_SHOP = 'dual.seen.shop';

const SHOP_SLOTS = SECTIONS.filter((s) => s.key === 'clothes' || s.key === 'extras').flatMap((s) => s.slots);

function ShopTile({ item, look, selected, isNew, onPress }: { item: ShopItem; look: Look; selected: boolean; isNew: boolean; onPress: () => void }) {
  const t = useTheme();
  const tile = t.sizes.avatarOption;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${item.id}, ${item.owned ? 'owned' : item.unlocked ? `${item.price} coins` : `unlocks at ${item.tier}`}`}
      onPress={onPress}
      style={{ width: tile, alignItems: 'center', gap: t.spacing.xs }}
    >
      <View
        style={{
          width: tile,
          height: tile,
          borderRadius: t.radii.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? t.colors.avatarTileSelected : t.colors.avatarTile,
          borderWidth: t.borders.thick,
          borderColor: selected ? t.colors.maroon : 'transparent',
          opacity: item.unlocked || item.owned ? 1 : 0.5,
        }}
      >
        <PartThumb id={item.id} {...thumbColors(look, item.id)} size={tile - t.spacing.lg} />
        {isNew ? (
          <View style={{ position: 'absolute', top: -t.spacing.xs, right: -t.spacing.xs, paddingHorizontal: t.spacing.s6, paddingVertical: t.spacing.hairline, borderRadius: t.radii.pill, backgroundColor: t.colors.maroonBright }}>
            <Text variant="microStrong" color="white">
              New
            </Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.hairline }}>
        {item.owned ? (
          <Check size={t.sizes.icon.xs} color={t.colors.success} strokeWidth={2.4} />
        ) : item.unlocked ? (
          <Coins size={t.sizes.icon.xs} color={t.colors.coin} strokeWidth={2} />
        ) : (
          <Lock size={t.sizes.icon.xs} color={t.colors.mutedSoft} strokeWidth={2} />
        )}
        <Text variant="microStrong" color={item.owned ? 'success' : item.unlocked ? 'ink' : 'mutedSoft'}>
          {item.owned ? 'Owned' : item.unlocked ? `${item.price}` : item.tier}
        </Text>
      </View>
    </Pressable>
  );
}

function ShopView({ me, shop }: { me: Me; shop: Shop }) {
  const t = useTheme();
  const data = useData();
  const myLook = decodeLook(me.avatar) ?? STARTER_LOOK;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [bought, setBought] = useState<string | null>(null);
  // "New": pieces unlocked since the last visit (remembered on the phone; the first visit only remembers)
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    const unlocked = shop.items.filter((i) => i.unlocked).map((i) => i.id);
    storage.get(SEEN_SHOP).then((seen) => {
      if (seen !== null) {
        const before = new Set(JSON.parse(seen) as string[]);
        setFresh(new Set(unlocked.filter((id) => !before.has(id))));
      }
      storage.set(SEEN_SHOP, JSON.stringify(unlocked));
    });
    // only when the set of unlocked pieces changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop.tier]);
  const picked = shop.items.find((i) => i.id === pickedId) ?? null;
  const pickedSlot = picked ? (PARTS[picked.id]?.slot as Slot | undefined) : undefined;
  // try it on: my avatar wearing the picked piece
  // select several: the cart (unlocked pieces I don't own yet), all tried on together
  const [selecting, setSelecting] = useState(false);
  const [cart, setCart] = useState<string[]>([]);
  const cartItems = shop.items.filter((i) => cart.includes(i.id));
  const cartTotal = cartItems.reduce((sum, i) => sum + i.price, 0);
  const wearAll = (look: Look, ids: string[]) => ids.reduce((l, id) => (PARTS[id] ? wear(l, PARTS[id].slot as Slot, id) : l), look);
  const preview = selecting ? wearAll(myLook, cart) : picked && pickedSlot ? wear(myLook, pickedSlot, picked.id) : myLook;
  const wearing = picked && pickedSlot ? myLook.parts[pickedSlot] === picked.id : false;

  function pick(id: string) {
    buzz('tap');
    setMessage('');
    if (selecting) {
      const item = shop.items.find((i) => i.id === id);
      if (!item || item.owned || !item.unlocked) return;
      setCart((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
      return;
    }
    setPickedId((p) => (p === id ? null : id));
  }

  async function buyCart() {
    setBusy(true);
    setMessage('');
    try {
      for (const item of cartItems) await data.buyItem(item.id);
      buzz('success');
      setBought(`cart:${Date.now()}`);
      setCart([]);
      setSelecting(false);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not buy everything. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function buy(item: ShopItem) {
    setBusy(true);
    setMessage('');
    try {
      await data.buyItem(item.id);
      buzz('success');
      setBought(`${item.id}:${Date.now()}`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not buy that. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function wearIt() {
    if (!picked || !pickedSlot) return;
    setBusy(true);
    setMessage('');
    try {
      await data.updateProfile({ avatar: encodeLook(wear(myLook, pickedSlot, picked.id)) });
      buzz('success');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const short = picked ? picked.price - shop.coins : 0;
  return (
    <Screen scroll gap="loose">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
        <BackButton />
        <Text variant="headerTitle" style={{ flex: 1 }}>
          Shop
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radii.pill, backgroundColor: t.colors.coinTint }}>
          <Coins size={t.sizes.icon.sm} color={t.colors.coin} strokeWidth={2} />
          <Text variant="smallStrong">{shop.coins}</Text>
        </View>
      </View>

      <Text variant="small" color="muted">
        Earn coins by checking in, finishing duels and earning trophies. New pieces unlock as you rank up: you're {shop.tier}.
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <Pill label="One at a time" tone={selecting ? 'soft' : 'maroon'} onPress={() => { setSelecting(false); setCart([]); }} style={{ flex: 1 }} />
        <Pill label="Select several" icon={ShoppingCart} tone={selecting ? 'maroon' : 'soft'} onPress={() => { setSelecting(true); setPickedId(null); }} style={{ flex: 1 }} />
      </View>

      <View style={{ alignItems: 'center', paddingVertical: t.spacing.lg, borderRadius: t.radii.lg, backgroundColor: t.colors.avatarStage }}>
        <AvatarDoll look={preview} width={t.sizes.avatarPreview} />
      </View>

      {selecting ? (
        <Card variant="surface" style={{ gap: t.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
            <ShoppingCart size={t.sizes.icon.lg} color={t.colors.ink} strokeWidth={2} />
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {cart.length === 0 ? 'Tap pieces to add them' : `${cart.length} in your cart`}
            </Text>
            <Coins size={t.sizes.icon.sm} color={t.colors.coin} strokeWidth={2} />
            <Text variant="bodyStrong">{cartTotal}</Text>
          </View>
          {cart.length ? (
            cartTotal > shop.coins ? (
              <Text variant="small" color="muted" align="center">
                You need {cartTotal - shop.coins} more coins for all of these.
              </Text>
            ) : (
              <Button label={`Buy all for ${cartTotal} coins`} loading={busy} onPress={buyCart} />
            )
          ) : null}
          {message ? (
            <Text variant="caption" color="maroonBright" align="center">
              {message}
            </Text>
          ) : null}
        </Card>
      ) : picked ? (
        <Card variant="surface" style={{ gap: t.spacing.md }}>
          {picked.owned ? (
            wearing ? (
              <Text variant="bodyStrong" align="center">
                You're wearing this.
              </Text>
            ) : (
              <Button label="Wear it" loading={busy} onPress={wearIt} />
            )
          ) : !picked.unlocked ? (
            <Text variant="bodyStrong" align="center">
              Reach {picked.tier} to unlock this.
            </Text>
          ) : short > 0 ? (
            <Text variant="bodyStrong" align="center">
              {picked.price} coins: you need {short} more.
            </Text>
          ) : (
            <Button label={`Buy for ${picked.price} coins`} loading={busy} onPress={() => buy(picked)} />
          )}
          {message ? (
            <Text variant="caption" color="maroonBright" align="center">
              {message}
            </Text>
          ) : null}
        </Card>
      ) : (
        <Text variant="small" color="muted" align="center">
          Tap a piece to try it on.
        </Text>
      )}

      {SHOP_SLOTS.map(({ slot, label }) => {
        const items = shop.items.filter((i) => PARTS[i.id]?.slot === slot);
        if (!items.length) return null;
        return (
          <View key={slot} style={{ gap: t.spacing.sm }}>
            <Text variant="label">{label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
              {items.map((item) => (
                <ShopTile key={item.id} item={item} look={myLook} selected={selecting ? cart.includes(item.id) : item.id === pickedId} isNew={fresh.has(item.id) && !item.owned} onPress={() => pick(item.id)} />
              ))}
            </View>
          </View>
        );
      })}
      <Confetti play={bought} />
    </Screen>
  );
}

/**
 * The avatar shop (not in Figma; built from the same tokens). Coins come from real activity and every price and rank is in
 * api/app/progression.py (SHOP). Pieces not in the shop are free for everyone: skin, hair, the face, glasses, the
 * headscarf and the starter clothes. Try a piece on, buy it, wear it.
 */
export default function ShopScreen() {
  const router = useRouter();
  const { data: me, error: meError, loading: meLoading } = useMe();
  const { data: shop, error, loading, refetch } = useShop();
  if (meLoading || loading) {
    return (
      <Screen gap="loose">
        <SkeletonScreen />
      </Screen>
    );
  }
  if (!me && !meError) return <Redirect href="/welcome" />;
  if (!me || !shop) {
    return (
      <Screen>
        <ErrorView message={(meError ?? error)?.message ?? 'Something went wrong.'} onRetry={refetch} />
        <Button label="Back" variant="soft" onPress={() => router.back()} />
      </Screen>
    );
  }
  return <ShopView me={me} shop={shop} />;
}
