import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { RetroButton } from '../../components/RetroButton';
import { euro } from '../../lib/format';
import { sealedTypeLabel } from '../../lib/sealed';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type Item = {
  id: string;
  name: string;
  product_type: string;
  quantity: number;
  purchase_price_eur: number | null;
  current_value_eur: number | null;
};

// "+€12.50 (+8%)" or "-€3.00 (-4%)"
function formatChange(change: number, paid: number) {
  const sign = change >= 0 ? '+' : '-';
  const pct = paid > 0 ? ` (${sign}${Math.abs(Math.round((change / paid) * 100))}%)` : '';
  return `${sign}${euro(Math.abs(change))}${pct}`;
}

export default function SealedList() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reload whenever this screen comes into view, e.g. after adding or editing
  useFocusEffect(
    useCallback(() => {
      supabase
        .from('sealed_items')
        .select('id, name, product_type, quantity, purchase_price_eur, current_value_eur')
        .order('created_at', { ascending: false })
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

  // Totals. Profit/loss only counts items that have both a paid price and a current value.
  let paid = 0;
  let value = 0;
  let comparedPaid = 0;
  let comparedValue = 0;
  for (const i of items) {
    const p = i.purchase_price_eur != null ? Number(i.purchase_price_eur) * i.quantity : null;
    const v = i.current_value_eur != null ? Number(i.current_value_eur) * i.quantity : null;
    if (p != null) paid += p;
    if (v != null) value += v;
    if (p != null && v != null) {
      comparedPaid += p;
      comparedValue += v;
    }
  }
  const change = comparedValue - comparedPaid;
  const hasComparison = comparedPaid > 0 || comparedValue > 0;
  const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      data={items}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 14 }}>
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>YOUR STASH</Text>
            <Text style={styles.summaryValue}>{euro(value)}</Text>
            <Text style={styles.summaryMeta}>
              {totalUnits} {totalUnits === 1 ? 'item' : 'items'} · paid {euro(paid)}
            </Text>
            {hasComparison ? (
              <Text style={[styles.change, { color: change >= 0 ? colors.mint : colors.pinkText }]}>
                {formatChange(change, comparedPaid)}
              </Text>
            ) : (
              <Text style={styles.summaryMeta}>Add what you paid and what it's worth to see profit or loss.</Text>
            )}
            {error && <Text style={styles.error}>{error}</Text>}
          </View>
          <RetroButton label="+ ADD SEALED PRODUCT" onPress={() => router.push('/sealed/edit')} />
        </View>
      }
      ListEmptyComponent={<Text style={styles.empty}>NOTHING SEALED YET</Text>}
      renderItem={({ item }) => {
        const p = item.purchase_price_eur != null ? Number(item.purchase_price_eur) * item.quantity : null;
        const v = item.current_value_eur != null ? Number(item.current_value_eur) * item.quantity : null;
        const rowChange = p != null && v != null ? v - p : null;
        return (
          <Pressable
            style={styles.row}
            onPress={() => router.push({ pathname: '/sealed/edit', params: { id: item.id } })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.meta}>
                {item.quantity} × {sealedTypeLabel(item.product_type)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text style={styles.value}>{v != null ? euro(v) : '—'}</Text>
              {rowChange != null && (
                <Text style={[styles.rowChange, { color: rowChange >= 0 ? colors.mint : colors.pinkText }]}>
                  {formatChange(rowChange, p ?? 0)}
                </Text>
              )}
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  summary: { backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.yellow, padding: 16, gap: 2 },
  summaryLabel: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText },
  summaryValue: { fontFamily: fonts.mono, fontSize: 44, color: colors.yellow, lineHeight: 46 },
  summaryMeta: { fontFamily: fonts.mono, fontSize: 19, color: colors.lavender },
  change: { fontFamily: fonts.mono, fontSize: 24 },
  error: { fontFamily: fonts.mono, fontSize: 18, color: colors.pinkText },
  empty: { fontFamily: fonts.pixel, fontSize: 11, color: colors.lavender, textAlign: 'center', marginTop: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    padding: 12,
    marginBottom: 10,
  },
  name: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  meta: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  value: { fontFamily: fonts.mono, fontSize: 22, color: colors.yellow },
  rowChange: { fontFamily: fonts.mono, fontSize: 17 },
});