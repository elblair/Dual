import { useEffect, useState } from 'react';
import type { Duel, Shop, ShopItem, Stats, Trophy } from '@/data';
import { storage } from './storage';

const SEEN_TIER = 'dual.seen.tier';
const SEEN_TROPHIES = 'dual.seen.trophies';
const SEEN_WAITING = 'dual.seen.waiting';

export type Celebration =
  | { kind: 'rank'; tier: string; unlocked: ShopItem[] }
  | { kind: 'trophy'; trophy: Trophy; coins: number }
  | { kind: 'accepted'; duel: Duel };

/**
 * Moments worth a celebration since the last time this phone looked: a new rank (and what it unlocked in the shop), a new
 * trophy, a partner accepting my invite. All from real data; what was already shown is remembered on the phone. The very
 * first look only remembers (nothing old pops up on a new phone).
 */
export function useCelebrations(stats: Stats | null, shop: Shop | null, duels: Duel[] | null) {
  const [queue, setQueue] = useState<Celebration[]>([]);

  useEffect(() => {
    if (!stats || !shop || !duels) return;
    let cancelled = false;
    (async () => {
      const found: Celebration[] = [];
      const tiers = stats.tiers.map((x) => x.name);
      const seenTier = await storage.get(SEEN_TIER);
      if (seenTier && tiers.indexOf(stats.tier) > tiers.indexOf(seenTier)) {
        found.push({ kind: 'rank', tier: stats.tier, unlocked: shop.items.filter((i) => i.tier === stats.tier && !i.owned) });
      }
      await storage.set(SEEN_TIER, stats.tier);

      const earned = stats.trophies.filter((x) => x.earned).map((x) => x.id);
      const seenTrophies = await storage.get(SEEN_TROPHIES);
      if (seenTrophies !== null) {
        const before = new Set(JSON.parse(seenTrophies) as string[]);
        for (const trophy of stats.trophies) if (trophy.earned && !before.has(trophy.id)) found.push({ kind: 'trophy', trophy, coins: shop.rates.trophy });
      }
      await storage.set(SEEN_TROPHIES, JSON.stringify(earned));

      // my invites that were waiting last time and have been accepted since
      const waiting = duels.filter((d) => d.status === 'pending' && d.viewerIsCreator).map((d) => d.id);
      const seenWaiting = await storage.get(SEEN_WAITING);
      if (seenWaiting !== null) {
        const before = new Set(JSON.parse(seenWaiting) as string[]);
        for (const d of duels) if (before.has(d.id) && d.status === 'active' && d.opponent) found.push({ kind: 'accepted', duel: d });
      }
      await storage.set(SEEN_WAITING, JSON.stringify(waiting));

      if (!cancelled && found.length) setQueue((q) => [...q, ...found]);
    })();
    return () => {
      cancelled = true;
    };
  }, [stats, shop, duels]);

  return { current: queue[0] ?? null, dismiss: () => setQueue((q) => q.slice(1)) };
}
