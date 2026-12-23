export const SEALED_TYPES = [
  { key: 'booster_box', label: 'Booster box' },
  { key: 'etb', label: 'Elite Trainer Box' },
  { key: 'booster_bundle', label: 'Booster bundle' },
  { key: 'tin', label: 'Tin' },
  { key: 'collection_box', label: 'Collection box' },
  { key: 'booster_pack', label: 'Booster pack' },
  { key: 'other', label: 'Other' },
] as const;

export type SealedType = (typeof SEALED_TYPES)[number]['key'];

export const sealedTypeLabel = (key: string) => SEALED_TYPES.find((t) => t.key === key)?.label ?? key;

// Turns what someone typed into a price: "12,50", "€12.50" and "12.5" all become 12.5.
// Empty means "not set" (null). Anything that isn't a valid price returns NaN.
export function parseEuro(text: string): number | null {
  const cleaned = text.replace(/[€\s]/g, '').replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}