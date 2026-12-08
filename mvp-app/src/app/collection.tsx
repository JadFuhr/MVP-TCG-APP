import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { euro, thumbUrl, variantLabel } from '../lib/format';
import { supabase } from '../lib/supabase';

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
        <ActivityIndicator />
      </View>
    );
  }

  const totalValue = items.reduce((sum, i) => sum + i.quantity * Number(i.unit_price_eur ?? 0), 0);
  const totalCards = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <FlatList
      style={{ backgroundColor: '#fff' }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      data={items}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>Collection value</Text>
          <Text style={styles.summaryValue}>{euro(totalValue)}</Text>
          <Text style={styles.summaryMeta}>
            {totalCards} {totalCards === 1 ? 'card' : 'cards'}
          </Text>
          {error && <Text style={{ color: '#b3261e' }}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        <View style={{ alignItems: 'center', gap: 12, marginTop: 24 }}>
          <Text style={{ color: '#666' }}>No cards yet.</Text>
          <Pressable style={styles.button} onPress={() => router.push('/search')}>
            <Text style={styles.buttonText}>Search for cards</Text>
          </Pressable>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.row}
          onPress={() => router.push({ pathname: '/card/[id]', params: { id: item.card_id } })}
        >
          <Image source={thumbUrl(item.image_url)} style={styles.thumb} contentFit="contain" />
          <View style={{ flex: 1, gap: 2 }}>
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  summary: { padding: 20, borderRadius: 16, backgroundColor: '#f6f6f6', marginBottom: 12, gap: 4 },
  summaryLabel: { fontSize: 13, color: '#666' },
  summaryValue: { fontSize: 32, fontWeight: '700' },
  summaryMeta: { fontSize: 14, color: '#666' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#eee' },
  thumb: { width: 44, height: 62, borderRadius: 4, backgroundColor: '#f2f2f2' },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13, color: '#666' },
  price: { fontSize: 15, fontWeight: '600' },
  button: { backgroundColor: '#222', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 20 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});