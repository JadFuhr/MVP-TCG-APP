import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { euro, thumbUrl } from '../../lib/format';
import { takeSearchReset } from '../../lib/searchReset';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type Result = {
  id: string;
  name: string;
  number: string;
  image_url: string | null;
  set_name: string;
  official_count: number | null;
  price_eur: number | null;
};

// Splits "charizard 4" into a name and a card number. Also accepts "25/165".
function parseQuery(raw: string) {
  const text = raw.trim();
  const match = text.match(/(?:^|\s)#?(\d{1,3})(?:\/\d+)?$/);
  if (!match || match.index === undefined) return { name: text, number: null as string | null };
  return { name: text.slice(0, match.index).trim(), number: match[1] };
}

// Card numbers are stored as "4", "04" or "004" depending on the set
function numberVariants(n: string) {
  const bare = n.replace(/^0+/, '') || '0';
  return Array.from(new Set([bare, bare.padStart(2, '0'), bare.padStart(3, '0')]));
}

export default function SearchTab() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A search can arrive pre-filled, e.g. from an empty Pokédex pocket
  const { q } = useLocalSearchParams<{ q?: string }>();
  useEffect(() => {
    if (q) setQuery(q);
  }, [q]);

  // Coming in from the SEARCH tab button? Start fresh.
  // (Coming back from a card page leaves your search as it was.)
  useFocusEffect(
    useCallback(() => {
      if (takeSearchReset()) {
        setQuery('');
        setResults([]);
        setError(null);
      }
    }, [])
  );

  const parsed = parseQuery(query);
  const canSearch = parsed.name.length >= 2 || !!parsed.number;

  useEffect(() => {
    const { name, number } = parseQuery(query);
    if (name.length < 2 && !number) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    // Wait until typing pauses for 300ms before searching
    const timer = setTimeout(async () => {
      let request = supabase
        .from('card_search')
        .select('id, name, number, image_url, set_name, official_count, price_eur')
        .order('release_date', { ascending: false, nullsFirst: false })
        .limit(50);

      if (name) request = request.ilike('name', `%${name.replace(/[\\%_]/g, '\\$&')}%`);
      if (number) request = request.in('number', numberVariants(number));

      const { data, error } = await request;
      if (cancelled) return;
      setError(error ? error.message : null);
      setResults((data as Result[]) ?? []);
      setLoading(false);
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <Text style={styles.heading}>SEARCH</Text>

      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Name or number, e.g. charizard 4"
        placeholderTextColor={colors.lavender}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {error && <Text style={styles.error}>{error}</Text>}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.mint} style={{ marginTop: 24 }} />
          ) : (
            <Text style={styles.empty}>{canSearch ? 'NO CARDS FOUND' : 'TYPE AT LEAST 2 LETTERS'}</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push({ pathname: '/card/[id]', params: { id: item.id } })}
          >
            <Image source={thumbUrl(item.image_url)} style={styles.thumb} contentFit="contain" transition={150} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {item.set_name} · {item.number}
                {item.official_count ? `/${item.official_count}` : ''}
              </Text>
            </View>
            <Text style={styles.price}>{euro(item.price_eur)}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  heading: { fontFamily: fonts.pixel, fontSize: 16, color: colors.cream, marginTop: 16, marginBottom: 14 },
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
  empty: { fontFamily: fonts.pixel, fontSize: 10, color: colors.lavender, textAlign: 'center', marginTop: 32 },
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
  thumb: { width: 44, height: 62, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.ink },
  name: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  meta: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  price: { fontFamily: fonts.mono, fontSize: 22, color: colors.yellow },
}); 