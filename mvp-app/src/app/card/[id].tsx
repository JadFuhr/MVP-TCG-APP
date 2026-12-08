import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CONDITIONS, euro, variantLabel } from '../../lib/format';
import { supabase } from '../../lib/supabase';

type Card = {
  id: string;
  name: string;
  number: string;
  rarity: string | null;
  image_url: string | null;
  variants: Record<string, boolean> | null;
  set_name: string;
  official_count: number | null;
};

type Price = {
  variant: string;
  trend_eur: number | null;
  low_eur: number | null;
  avg30_eur: number | null;
  updated_at: string | null;
};

type Owned = { id: string; variant: string; condition: string; quantity: number };

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function CardDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [card, setCard] = useState<Card | null>(null);
  const [prices, setPrices] = useState<Price[]>([]);
  const [owned, setOwned] = useState<Owned[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [variant, setVariant] = useState('normal');
  const [condition, setCondition] = useState<string>('NM');
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const loadOwned = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from('collection_items')
      .select('id, variant, condition, quantity')
      .eq('card_id', id)
      .order('added_at');
    setOwned((data as Owned[]) ?? []);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase
        .from('card_search')
        .select('id, name, number, rarity, image_url, variants, set_name, official_count')
        .eq('id', id)
        .single(),
      supabase
        .from('card_prices')
        .select('variant, trend_eur, low_eur, avg30_eur, updated_at')
        .eq('card_id', id)
        .order('variant', { ascending: false }),
    ]).then(([cardRes, priceRes]) => {
      if (cardRes.error) {
        setError(cardRes.error.message);
        return;
      }
      const c = cardRes.data as Card;
      setCard(c);
      setPrices((priceRes.data as Price[]) ?? []);
      const first = Object.entries(c.variants ?? {}).find(([, has]) => has)?.[0];
      setVariant(first ?? 'normal');
    });
    loadOwned();
  }, [id, loadOwned]);

  async function add() {
    if (!card) return;
    setAdding(true);
    setNote(null);
    const { error } = await supabase.rpc('add_to_collection', {
      p_card_id: card.id,
      p_variant: variant,
      p_condition: condition,
      p_quantity: qty,
    });
    setAdding(false);
    if (error) {
      setNote(error.message);
      return;
    }
    setNote(`Added ${qty} to your collection`);
    setQty(1);
    loadOwned();
  }

  async function removeOne(entry: Owned) {
    if (entry.quantity > 1) {
      await supabase.from('collection_items').update({ quantity: entry.quantity - 1 }).eq('id', entry.id);
    } else {
      await supabase.from('collection_items').delete().eq('id', entry.id);
    }
    loadOwned();
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text>{error}</Text>
      </View>
    );
  }

  if (!card) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  const variantKeys = Object.entries(card.variants ?? {})
    .filter(([, has]) => has)
    .map(([key]) => key);
  const choices = variantKeys.length > 0 ? variantKeys : ['normal'];
  const updated = prices.find((p) => p.updated_at)?.updated_at;
  const ownedTotal = owned.reduce((sum, o) => sum + o.quantity, 0);

  return (
    <ScrollView style={{ backgroundColor: '#fff' }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: card.name }} />

      <Image source={card.image_url} style={styles.image} contentFit="contain" transition={200} />

      <Text style={styles.name}>{card.name}</Text>
      <Text style={styles.meta}>
        {card.set_name} · {card.number}
        {card.official_count ? `/${card.official_count}` : ''}
        {card.rarity ? ` · ${card.rarity}` : ''}
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Cardmarket prices</Text>
        {prices.length === 0 ? (
          <Text style={styles.meta}>No price data yet</Text>
        ) : (
          prices.map((p) => (
            <View key={p.variant} style={styles.row}>
              <Text style={styles.rowLabel}>{p.variant === 'holo' ? 'Reverse Holo' : 'Market price'}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.priceMain}>{euro(p.trend_eur)}</Text>
                <Text style={styles.small}>
                  Low {euro(p.low_eur)} · 30-day {euro(p.avg30_eur)}
                </Text>
              </View>
            </View>
          ))
        )}
        {updated && <Text style={styles.small}>Updated {new Date(updated).toLocaleDateString('en-IE')}</Text>}
      </View>

      {owned.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>In your collection ({ownedTotal})</Text>
          {owned.map((o) => (
            <View key={o.id} style={styles.row}>
              <Text style={styles.rowLabel}>
                {o.quantity} × {variantLabel(o.variant)} · {o.condition}
              </Text>
              <Pressable onPress={() => removeOne(o)} style={styles.smallButton} accessibilityLabel="Remove one">
                <Text style={styles.smallButtonText}>−</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Add to collection</Text>

        <Text style={styles.label}>Variant</Text>
        <View style={styles.chips}>
          {choices.map((v) => (
            <Chip key={v} label={variantLabel(v)} active={variant === v} onPress={() => setVariant(v)} />
          ))}
        </View>

        <Text style={styles.label}>Condition</Text>
        <View style={styles.chips}>
          {CONDITIONS.map((c) => (
            <Chip key={c} label={c} active={condition === c} onPress={() => setCondition(c)} />
          ))}
        </View>

        <Text style={styles.label}>Quantity</Text>
        <View style={styles.stepper}>
          <Pressable style={styles.smallButton} onPress={() => setQty(Math.max(1, qty - 1))} accessibilityLabel="Fewer">
            <Text style={styles.smallButtonText}>−</Text>
          </Pressable>
          <Text style={styles.qty}>{qty}</Text>
          <Pressable style={styles.smallButton} onPress={() => setQty(qty + 1)} accessibilityLabel="More">
            <Text style={styles.smallButtonText}>+</Text>
          </Pressable>
        </View>

        <Pressable style={styles.button} onPress={add} disabled={adding}>
          {adding ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Add to collection</Text>}
        </Pressable>
        {note && <Text style={styles.note}>{note}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  container: { padding: 20, gap: 8, paddingBottom: 40 },
  image: { width: '100%', aspectRatio: 0.716, marginBottom: 12 },
  name: { fontSize: 24, fontWeight: '700' },
  meta: { fontSize: 14, color: '#555' },
  section: { marginTop: 16, gap: 10, padding: 16, borderRadius: 12, backgroundColor: '#f6f6f6' },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { fontSize: 15 },
  priceMain: { fontSize: 18, fontWeight: '700' },
  small: { fontSize: 12, color: '#777' },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#ccc', backgroundColor: '#fff' },
  chipActive: { backgroundColor: '#222', borderColor: '#222' },
  chipText: { fontSize: 14, color: '#222' },
  chipTextActive: { color: '#fff' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  qty: { fontSize: 18, fontWeight: '700', minWidth: 24, textAlign: 'center' },
  smallButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#ccc', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  smallButtonText: { fontSize: 20, fontWeight: '600' },
  button: { marginTop: 8, backgroundColor: '#222', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  note: { fontSize: 14, color: '#2e7d32' },
});