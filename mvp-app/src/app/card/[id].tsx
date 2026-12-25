import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RetroButton } from '../../components/RetroButton';
import { CONDITIONS, euro, variantLabel } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type Card = {
  id: string;
  name: string;
  number: string;
  rarity: string | null;
  image_url: string | null;
  variants: Record<string, boolean> | null;
  set_id: string;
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

function SquareButton({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.square, pressed && styles.squarePressed]}
    >
      <Text style={styles.squareText}>{label}</Text>
    </Pressable>
  );
}

export default function CardDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [card, setCard] = useState<Card | null>(null);
  const [prices, setPrices] = useState<Price[]>([]);
  const [owned, setOwned] = useState<Owned[]>([]);
  const [lists, setLists] = useState({ want: false, have: false });
  const [error, setError] = useState<string | null>(null);

  const [variant, setVariant] = useState('normal');
  const [condition, setCondition] = useState<string>('NM');
  const [qty, setQty] = useState(1);

  const loadOwned = useCallback(async () => {
    if (!id) return;
    const [own, trade] = await Promise.all([
      supabase.from('collection_items').select('id, variant, condition, quantity').eq('card_id', id).order('added_at'),
      supabase.from('trade_lists').select('list').eq('card_id', id),
    ]);
    setOwned((own.data as Owned[]) ?? []);
    const l = ((trade.data ?? []) as { list: string }[]).map((r) => r.list);
    setLists({ want: l.includes('want'), have: l.includes('have') });
  }, [id]);

  // Card and prices load once
  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase
        .from('card_search')
        .select('id, name, number, rarity, image_url, variants, set_id, set_name, official_count')
        .eq('id', id)
        .single(),
      supabase
        .from('card_prices')
        .select('variant, trend_eur, low_eur, avg30_eur, updated_at')
        .eq('card_id', id)
        .order('variant', { ascending: false }),
    ])
      .then(([cardRes, priceRes]) => {
        if (cardRes.error) {
          setError(cardRes.error.message);
          return;
        }
        const c = cardRes.data as Card;
        setCard(c);
        setPrices((priceRes.data as Price[]) ?? []);
        const first = Object.entries(c.variants ?? {}).find(([, has]) => has)?.[0];
        setVariant(first ?? 'normal');
      })
      .catch((err) => setError(String(err?.message ?? err)));
  }, [id]);

  // What you own reloads every time you return here (e.g. after filing in the binder)
  useFocusEffect(
    useCallback(() => {
      loadOwned();
    }, [loadOwned])
  );

  // Open the binder in filing mode: the card waits in the tray to be dragged into its pocket
  function add() {
    if (!card) return;
    router.push({
      pathname: '/binder/[setId]',
      params: { setId: card.set_id, file: card.id, variant, condition, qty: String(qty) },
    });
    setQty(1);
  }

  async function removeOne(entry: Owned) {
    if (entry.quantity > 1) {
      await supabase.from('collection_items').update({ quantity: entry.quantity - 1 }).eq('id', entry.id);
    } else {
      await supabase.from('collection_items').delete().eq('id', entry.id);
    }
    loadOwned();
  }

  // Put the card on (or take it off) your want list or for-trade list
  async function toggleList(list: 'want' | 'have') {
    if (!id) return;
    const on = lists[list];
    setLists((prev) => ({ ...prev, [list]: !on }));
    const { error } = on
      ? await supabase.from('trade_lists').delete().eq('card_id', id).eq('list', list)
      : await supabase.from('trade_lists').insert({ card_id: id, list });
    if (error) setLists((prev) => ({ ...prev, [list]: on })); // undo if it failed
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!card) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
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
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: '' }} />

      <View style={styles.imageFrame}>
        <Image source={card.image_url} style={styles.image} contentFit="contain" transition={200} />
      </View>

      <Text style={styles.name}>{card.name}</Text>
      <Text style={styles.meta}>
        {card.set_name} · {card.number}
        {card.official_count ? `/${card.official_count}` : ''}
      </Text>
      {card.rarity && <Text style={styles.rarity}>{card.rarity.toUpperCase()}</Text>}

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>CARDMARKET</Text>
        {prices.length === 0 ? (
          <Text style={styles.meta}>No price data yet</Text>
        ) : (
          prices.map((p) => (
            <View key={p.variant} style={styles.row}>
              <Text style={styles.rowLabel}>{p.variant === 'holo' ? 'Reverse holo' : 'Market price'}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.priceMain}>{euro(p.trend_eur)}</Text>
                <Text style={styles.small}>
                  Low {euro(p.low_eur)} · 30d {euro(p.avg30_eur)}
                </Text>
              </View>
            </View>
          ))
        )}
        {updated && <Text style={styles.small}>Updated {new Date(updated).toLocaleDateString('en-IE')}</Text>}
      </View>

      {owned.length > 0 && (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>IN YOUR BINDER ({ownedTotal})</Text>
          {owned.map((o) => (
            <View key={o.id} style={styles.row}>
              <Text style={styles.rowLabel}>
                {o.quantity} × {variantLabel(o.variant)} · {o.condition}
              </Text>
              <SquareButton label="-" onPress={() => removeOne(o)} a11y="Remove one" />
            </View>
          ))}
        </View>
      )}

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>ADD TO COLLECTION</Text>

        <Text style={styles.label}>VARIANT</Text>
        <View style={styles.chips}>
          {choices.map((v) => (
            <Chip key={v} label={variantLabel(v)} active={variant === v} onPress={() => setVariant(v)} />
          ))}
        </View>

        <Text style={styles.label}>CONDITION</Text>
        <View style={styles.chips}>
          {CONDITIONS.map((c) => (
            <Chip key={c} label={c} active={condition === c} onPress={() => setCondition(c)} />
          ))}
        </View>

        <Text style={styles.label}>QUANTITY</Text>
        <View style={styles.stepper}>
          <SquareButton label="-" onPress={() => setQty(Math.max(1, qty - 1))} a11y="Fewer" />
          <Text style={styles.qty}>{qty}</Text>
          <SquareButton label="+" onPress={() => setQty(qty + 1)} a11y="More" />
        </View>

        <View style={{ marginTop: 6 }}>
          <RetroButton label="ADD TO COLLECTION" onPress={add} />
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>TRADE</Text>
        <View style={styles.chips}>
          <Chip label={lists.want ? 'ON WANT LIST' : 'WANT IT'} active={lists.want} onPress={() => toggleList('want')} />
          <Chip label={lists.have ? 'OFFERED FOR TRADE' : 'FOR TRADE'} active={lists.have} onPress={() => toggleList('have')} />
        </View>
        <Text style={styles.small}>Friends see these on their TRADE tab.</Text>
      </View>

      <View style={{ marginTop: 12 }}>
        <RetroButton
          label="WORTH GRADING?"
          variant="secondary"
          onPress={() => router.push({ pathname: '/grading', params: { cardId: card.id } })}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 },
  errorText: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 20, textAlign: 'center' },
  container: { padding: 16, paddingBottom: 40, gap: 8 },
  imageFrame: {
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    padding: 8,
    marginBottom: 8,
  },
  image: { width: '100%', aspectRatio: 0.716 },
  name: { fontFamily: fonts.mono, fontSize: 38, color: colors.cream, lineHeight: 40 },
  meta: { fontFamily: fonts.mono, fontSize: 20, color: colors.lavender },
  rarity: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText, marginTop: 2 },
  panel: {
    marginTop: 12,
    gap: 10,
    padding: 14,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
  },
  panelTitle: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { fontFamily: fonts.mono, fontSize: 22, color: colors.cream },
  priceMain: { fontFamily: fonts.mono, fontSize: 30, color: colors.yellow },
  small: { fontFamily: fonts.mono, fontSize: 16, color: colors.lavender },
  label: { fontFamily: fonts.pixel, fontSize: 9, color: colors.lavender, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: colors.bg,
    borderWidth: 3,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.mint, borderColor: colors.cream },
  chipText: { fontFamily: fonts.mono, fontSize: 20, color: colors.cream },
  chipTextActive: { color: colors.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  qty: { fontFamily: fonts.mono, fontSize: 32, color: colors.cream, minWidth: 28, textAlign: 'center' },
  square: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
  },
  squarePressed: {
    borderRightWidth: 3,
    borderBottomWidth: 3,
    transform: [{ translateX: 2 }, { translateY: 2 }],
  },
  squareText: { fontFamily: fonts.pixel, fontSize: 14, color: colors.cream },
});