import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PixelBar } from '../../components/PixelBar';
import { DEX_TOTAL } from '../../lib/dex';
import { euro } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type SetRow = {
  id: string;
  name: string;
  series: string | null;
  symbol_url: string | null;
  total_cards: number;
  owned_cards: number;
};

export default function BinderTab() {
  const [sets, setSets] = useState<SetRow[] | null>(null);
  const [value, setValue] = useState({ total: 0, cards: 0 });
  const [dexOwned, setDexOwned] = useState(0);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Reload whenever this tab comes into view, so progress and value stay current
  useFocusEffect(
    useCallback(() => {
      Promise.all([
        supabase
          .from('set_list')
          .select('id, name, series, symbol_url, total_cards')
          .order('release_date', { ascending: false, nullsFirst: false }),
        supabase.from('my_set_progress').select('set_id, owned_cards'),
        supabase.from('collection_items_valued').select('quantity, unit_price_eur'),
        supabase.from('my_dex').select('dex', { count: 'exact', head: true }),
      ])
        .then(([setRes, progRes, valueRes, dexRes]) => {
          if (setRes.error) {
            setError(setRes.error.message);
            setSets([]);
            return;
          }
          const owned = new Map<string, number>(
            (progRes.data ?? []).map((p: any) => [p.set_id, Number(p.owned_cards)])
          );
          setSets(
            (setRes.data ?? []).map((s: any) => ({
              ...s,
              total_cards: Number(s.total_cards),
              owned_cards: owned.get(s.id) ?? 0,
            }))
          );
          const items = (valueRes.data ?? []) as { quantity: number; unit_price_eur: number | null }[];
          setValue({
            total: items.reduce((sum, i) => sum + i.quantity * Number(i.unit_price_eur ?? 0), 0),
            cards: items.reduce((sum, i) => sum + i.quantity, 0),
          });
          setDexOwned(dexRes.count ?? 0);
        })
        .catch((err) => setError(String(err?.message ?? err)));
    }, [])
  );

  const sections = useMemo(() => {
    if (!sets) return [];
    const q = filter.trim().toLowerCase();
    const shown = q
      ? sets.filter((s) => s.name.toLowerCase().includes(q) || (s.series ?? '').toLowerCase().includes(q))
      : sets;
    const mine = shown.filter((s) => s.owned_cards > 0);
    const others = shown.filter((s) => s.owned_cards === 0);
    const result: { title: string; data: SetRow[] }[] = [];
    if (mine.length) result.push({ title: 'YOUR SETS', data: mine });
    if (others.length) result.push({ title: mine.length ? 'OTHER SETS' : 'ALL SETS', data: others });
    return result;
  }, [sets, filter]);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <Text style={styles.heading}>BINDERS</Text>

      <Pressable style={styles.valueStrip} onPress={() => router.push('/collection')}>
        <View style={{ flex: 1 }}>
          <Text style={styles.valueLabel}>COLLECTION</Text>
          <Text style={styles.value}>{euro(value.total)}</Text>
        </View>
        <Text style={styles.valueCards}>
          {value.cards} {value.cards === 1 ? 'CARD' : 'CARDS'} {'>'}
        </Text>
      </Pressable>

      <Pressable style={styles.dexRow} onPress={() => router.push('/pokedex')}>
        <View style={styles.dexBadge}>
          <Text style={styles.dexBadgeText}>DEX</Text>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.name}>National Pokédex</Text>
          <View style={styles.progressRow}>
            <PixelBar value={dexOwned} total={DEX_TOTAL} />
            <Text style={styles.count}>
              {dexOwned}/{DEX_TOTAL}
            </Text>
          </View>
        </View>
      </Pressable>

      <TextInput
        style={styles.input}
        value={filter}
        onChangeText={setFilter}
        placeholder="Filter sets..."
        placeholderTextColor={colors.lavender}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {error && <Text style={styles.error}>{error}</Text>}

      {!sets ? (
        <ActivityIndicator color={colors.mint} style={{ marginTop: 32 }} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 }}
          renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
          renderItem={({ item }) => (
            <Pressable
              style={styles.row}
              onPress={() => router.push({ pathname: '/binder/[setId]', params: { setId: item.id } })}
            >
              <View style={styles.symbolBox}>
                {item.symbol_url ? (
                  <Image source={item.symbol_url} style={{ width: 28, height: 28 }} contentFit="contain" />
                ) : null}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                {item.owned_cards > 0 ? (
                  <View style={styles.progressRow}>
                    <PixelBar value={item.owned_cards} total={item.total_cards} />
                    <Text style={styles.count}>
                      {item.owned_cards}/{item.total_cards}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.series} numberOfLines={1}>
                    {item.series ? `${item.series} · ` : ''}
                    {item.total_cards} cards
                  </Text>
                )}
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  heading: { fontFamily: fonts.pixel, fontSize: 16, color: colors.cream, marginTop: 16, marginBottom: 14 },
  valueStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.yellow,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  valueLabel: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText },
  value: { fontFamily: fonts.mono, fontSize: 34, color: colors.yellow },
  valueCards: { fontFamily: fonts.mono, fontSize: 20, color: colors.lavender },
  dexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.mint,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    padding: 10,
    marginBottom: 12,
  },
  dexBadge: {
    width: 40,
    height: 40,
    backgroundColor: colors.pink,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dexBadgeText: { fontFamily: fonts.pixel, fontSize: 9, color: colors.ink },
  input: {
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.border,
    color: colors.cream,
    fontFamily: fonts.mono,
    fontSize: 22,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  error: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 18, marginTop: 6 },
  sectionTitle: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText, marginTop: 18, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    padding: 10,
    marginBottom: 10,
  },
  symbolBox: {
    width: 40,
    height: 40,
    backgroundColor: colors.cream,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  series: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
});