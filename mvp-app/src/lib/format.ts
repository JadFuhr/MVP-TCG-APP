export const VARIANT_LABELS: Record<string, string> = {
  normal: 'Normal',
  reverse: 'Reverse holo',
  holo: 'Holo',
  firstEdition: '1st Edition',
  wPromo: 'W Promo',
};

export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'] as const;

export const variantLabel = (key: string) => VARIANT_LABELS[key] ?? key;

export const euro = (v: number | null | undefined) =>
  v == null ? '—' : `€${Number(v).toFixed(2)}`;

export const thumbUrl = (url: string | null) =>
  url ? url.replace('/high.webp', '/low.webp') : null;