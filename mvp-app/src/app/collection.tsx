import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { RetroButton } from '../components/RetroButton';
import { euro, thumbUrl, variantLabel } from '../lib/format';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

type Item = {
  id: string;
  card_id: string;
  variant: string;
  condition: string;
  quantity: number;
  name: string;
  number: string;
  image_url: string | null;
  set_name: string;
  official_count: number | null;
  unit_price_eur: number | null;
};

export default function Collection() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reload every time this screen comes into view, e.g. after adding a card
  useFocusEffect(
    useCallback(() => {
      supabase
        .from('collection_items_valued')
        .select('id, card_id, variant, condition, quantity, name, number, image_url, set_name, official_count, unit_price_eur')
        .order('added_at', { ascending: false })
        .then(({ data, error }) => {
          setError(error ? error.message : null);
          setItems((data as Item[]) ?? []);
        });
    }, [])
  );

  if (items === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  const totalValue = items.reduce((sum, i) => sum + i.quantity * Number(i.unit_price_eur ?? 0), 0);
  const totalCards = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      data={items}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>TOTAL VALUE</Text>
          <Text style={styles.summaryValue}>{euro(totalValue)}</Text>
          <Text style={styles.summaryMeta}>
            {totalCards} {totalCards === 1 ? 'card' : 'cards'}
          </Text>
          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        <View style={{ gap: 16, marginTop: 8 }}>
          <Text style={styles.empty}>NO CARDS YET</Text>
          <RetroButton label="SEARCH FOR CARDS" onPress={() => router.navigate('/search')} />
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.row}
          onPress={() => router.push({ pathname: '/card/[id]', params: { id: item.card_id } })}
        >
          <Image source={thumbUrl(item.image_url)} style={styles.thumb} contentFit="contain" />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.meta} numberOfLines={1}>
              {item.set_name} · {item.number}
              {item.official_count ? `/${item.official_count}` : ''}
            </Text>
            <Text style={styles.meta}>
              {item.quantity} × {variantLabel(item.variant)} · {item.condition}
            </Text>
          </View>
          <Text style={styles.price}>
            {item.unit_price_eur != null ? euro(item.quantity * Number(item.unit_price_eur)) : '—'}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  summary: {
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.yellow,
    padding: 16,
    marginBottom: 14,
    gap: 2,
  },
  summaryLabel: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText },
  summaryValue: { fontFamily: fonts.mono, fontSize: 44, color: colors.yellow, lineHeight: 46 },
  summaryMeta: { fontFamily: fonts.mono, fontSize: 20, color: colors.lavender },
  error: { fontFamily: fonts.mono, fontSize: 18, color: colors.pinkText },
  empty: { fontFamily: fonts.pixel, fontSize: 11, color: colors.lavender, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    padding: 8,
    marginBottom: 10,
  },
  thumb: { width: 44, height: 62, backgroundColor: colors.ink },
  name: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  meta: { fontFamily: fonts.mono, fontSize: 17, color: colors.lavender },
  price: { fontFamily: fonts.mono, fontSize: 22, color: colors.yellow },
});