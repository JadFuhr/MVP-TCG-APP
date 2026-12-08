import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';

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

export default function Search() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Name or number, e.g. charizard 4"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="search"
      />
      {error && <Text style={styles.error}>{error}</Text>}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: 24 }} />
          ) : (
            <Text style={styles.empty}>{canSearch ? 'No cards found' : 'Type at least 2 letters'}</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push({ pathname: '/card/[id]', params: { id: item.id } })}
          >
            <Image
              source={item.image_url ? item.image_url.replace('/high.webp', '/low.webp') : null}
              style={styles.thumb}
              contentFit="contain"
              transition={150}
            />
            <View style={styles.info}>
              <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {item.set_name} · {item.number}
                {item.official_count ? `/${item.official_count}` : ''}
              </Text>
            </View>
            <Text style={styles.price}>
              {item.price_eur != null ? `€${Number(item.price_eur).toFixed(2)}` : '—'}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 8,
  },
  error: { color: '#b3261e', marginBottom: 8 },
  empty: { textAlign: 'center', color: '#666', marginTop: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  thumb: { width: 44, height: 62, borderRadius: 4, backgroundColor: '#f2f2f2' },
  info: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13, color: '#666' },
  price: { fontSize: 15, fontWeight: '600' },
});