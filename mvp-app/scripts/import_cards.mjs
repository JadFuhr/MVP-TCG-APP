import { createClient } from '@supabase/supabase-js';

const API = 'https://api.tcgdex.net/v2/en';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const onlySet = process.argv[2]; // optional: a single set id, e.g. sv03.5

async function getJson(path, tries = 3) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(API + path);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.json();
    } catch (err) {
      if (attempt === tries) throw new Error(`${path}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function upsert(table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function mapLimit(items, limit, fn) {
  const results = [];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

const num = (v) => (typeof v === 'number' ? v : null);

async function importSet(brief) {
  const set = await getJson(`/sets/${encodeURIComponent(brief.id)}`);
  if (!set) return 0;

  await upsert('sets', [{
    id: set.id,
    name: set.name,
    series: set.serie?.name ?? null,
    release_date: set.releaseDate ?? null,
    total_cards: set.cardCount?.total ?? null,
    official_count: set.cardCount?.official ?? null,
    logo_url: set.logo ? `${set.logo}.png` : null,
    symbol_url: set.symbol ? `${set.symbol}.png` : null,
  }], 'id');

  const cards = (await mapLimit(set.cards ?? [], 8, (c) =>
    getJson(`/cards/${encodeURIComponent(c.id)}`)
  )).filter(Boolean);

  await upsert('cards', cards.map((c) => ({
    id: c.id,
    set_id: set.id,
    number: c.localId,
    name: c.name,
    category: c.category ?? null,
    rarity: c.rarity ?? null,
    image_url: c.image ? `${c.image}/high.webp` : null,
    variants: c.variants ?? null,
    dex_numbers: Array.isArray(c.dexId) ? c.dexId : null,
    updated_at: new Date().toISOString(),
  })), 'id');

  const prices = [];
  for (const c of cards) {
    const cm = c.pricing?.cardmarket;
    if (!cm) continue;
    const updated = cm.updated ?? new Date().toISOString();
    if (num(cm.trend) !== null || num(cm.avg) !== null) {
      prices.push({ card_id: c.id, variant: 'normal', trend_eur: num(cm.trend), low_eur: num(cm.low), avg30_eur: num(cm.avg30), updated_at: updated });
    }
    if (num(cm['trend-holo']) !== null || num(cm['avg-holo']) !== null) {
      prices.push({ card_id: c.id, variant: 'holo', trend_eur: num(cm['trend-holo']), low_eur: num(cm['low-holo']), avg30_eur: num(cm['avg30-holo']), updated_at: updated });
    }
  }
  await upsert('card_prices', prices, 'card_id,variant');

  return cards.length;
}

async function main() {
  const all = await getJson('/sets');
  const sets = onlySet ? all.filter((s) => s.id === onlySet) : all;

  if (sets.length === 0) {
    console.error(`No set found with id "${onlySet}". See https://api.tcgdex.net/v2/en/sets for ids.`);
    process.exit(1);
  }

  console.log(`Importing ${sets.length} set(s)...`);
  let total = 0;

  for (const [i, s] of sets.entries()) {
    try {
      const count = await importSet(s);
      total += count;
      console.log(`[${i + 1}/${sets.length}] ${s.name}: ${count} cards`);
    } catch (err) {
      console.error(`[${i + 1}/${sets.length}] ${s.name} FAILED: ${err.message}`);
    }
  }

  console.log(`Done. ${total} cards imported.`);
}

main();