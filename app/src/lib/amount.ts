import { AMOUNT_MAX } from '@/data/catalog';

/** The amount typed into a number field ("3.5", "3,5"), or null when it isn't a number between 0 and AMOUNT_MAX (2 decimals). */
export function parseAmount(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!/^\d*\.?\d*$/.test(text) || text === '' || text === '.') return null;
  const n = Math.round(Number(text) * 100) / 100;
  return Number.isFinite(n) && n > 0 && n <= AMOUNT_MAX ? n : null;
}
