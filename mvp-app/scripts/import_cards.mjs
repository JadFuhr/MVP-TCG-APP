import { createClient } from '@supabase/supabase-js';

const API = 'https://api.tcgdex.net/v2/en';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const onlySet = process.argv[2]; // optional: a single set id, e.g. sv03.5

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Fetch JSON from TCGdex. Retries busy-server errors (429, 5xx) and network
// errors with growing waits: 2s, 4s, 8s, 16s. Returns null for 404.
async function getJson(path, tries = 5) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    let res;
    try {
      res = await fetch(API + path);
    } catch (err) {
      if (attempt === tries) throw new Error(`${path}: ${err.message}`);
      await sleep(2000 * 2 ** (attempt - 1));
      continue;
    }

    if (res.ok) return await res.json();
    if (res.status === 404) return null;

    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === tries) {
      throw new Error(`${path}: ${res.status} ${res.statusText}`);
    }

    const retryAfter = Number(res.headers.get('retry-after'));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** (attempt - 1));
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

// A real price is a number above 0. TCGdex uses 0 to mean "no price".
const num = (v) => (typeof v === 'number' && v > 0 ? v : null);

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

  const cards = (await mapLimit(set.cards ?? [], 4, (c) =>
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

// Import a list of sets one by one. Returns the sets that failed.
async function runPass(sets, label) {
  const failed = [];
  let total = 0;

  for (const [i, s] of sets.entries()) {
    try {
      const count = await importSet(s);
      total += count;
      console.log(`${label} [${i + 1}/${sets.length}] ${s.name}: ${count} cards`);
    } catch (err) {
      failed.push(s);
      console.error(`${label} [${i + 1}/${sets.length}] ${s.name} FAILED: ${err.message}`);
    }
    await sleep(250); // small pause between sets to go easy on TCGdex
  }

  return { failed, total };
}

async function main() {
  const all = await getJson('/sets');
  const sets = onlySet ? all.filter((s) => s.id === onlySet) : all;

  if (sets.length === 0) {
    console.error(`No set found with id "${onlySet}". See ${API}/sets for ids.`);
    process.exit(1);
  }

  console.log(`Importing ${sets.length} set(s)...`);
  const first = await runPass(sets, 'Pass 1');
  let failed = first.failed;
  let total = first.total;

  if (failed.length > 0) {
    console.log(`\n${failed.length} set(s) failed. Waiting 60 seconds, then retrying them...\n`);
    await sleep(60000);
    const second = await runPass(failed, 'Retry');
    failed = second.failed;
    total += second.total;
  }

  console.log(`\nDone. ${total} cards imported.`);

  // TCGdex often lacks National Dex numbers for new sets, so fill them from card names
  const { data: filled, error: dexError } = await supabase.rpc('fill_missing_dex');
  if (dexError) console.error(`Dex backfill failed: ${dexError.message}`);
  else console.log(`Filled missing National Dex numbers on ${filled} cards.`);

  // Save today's prices for owned cards, building up price history
  const { data: saved, error: snapError } = await supabase.rpc('snapshot_prices');
  if (snapError) console.error(`Price snapshot failed: ${snapError.message}`);
  else console.log(`Saved today's price for ${saved} card variants.`);

  if (failed.length > 0) {
    console.error(`Still failed: ${failed.map((s) => s.name).join(', ')}`);
    process.exitCode = 1; // marks the GitHub run red so you get an email
  }
}

main();