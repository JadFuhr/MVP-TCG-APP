import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RetroButton } from '../../components/RetroButton';
import { checkForNewBadges } from '../../lib/badges';
import { startFileQueue } from '../../lib/fileQueue';
import { euro, thumbUrl } from '../../lib/format';
import { takeSearchReset } from '../../lib/searchReset';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type Result = {
  id: string;
  name: string;
  number: string;
  image_url: string | null;
  set_id: string;
  set_name: string;
  official_count: number | null;
  price_eur: number | null;
  variants: Record<string, boolean> | null;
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

// Quick adds use the card's first variant, Near Mint, one copy
function defaultVariant(v: Record<string, boolean> | null) {
  return Object.entries(v ?? {}).find(([, has]) => has)?.[0] ?? 'normal';
}

type RowProps = {
  item: Result;
  ownedQty: number;
  picking: boolean;
  picked: boolean;
  onOpen: (item: Result) => void;
  onPick: (item: Result) => void;
  onLongPress: (item: Result) => void;
  onAdd: (item: Result) => void;
  onDelete: (item: Result) => void;
};

function ResultRow({ item, ownedQty, picking, picked, onOpen, onPick, onLongPress, onAdd, onDelete }: RowProps) {
  const swipeRef = useRef<any>(null);

  // Revealed by swiping right
  const renderAdd = () => (
    <Pressable
      style={[styles.action, styles.actionAdd]}
      accessibilityLabel={`Add ${item.name}`}
      onPress={() => {
        swipeRef.current?.close();
        onAdd(item);
      }}
    >
      <Text style={styles.actionText}>+ ADD</Text>
    </Pressable>
  );

  // Revealed by swiping left (only when you own it)
  const renderDelete = () => (
    <Pressable
      style={[styles.action, styles.actionDelete]}
      accessibilityLabel={`Remove a copy of ${item.name}`}
      onPress={() => {
        swipeRef.current?.close();
        onDelete(item);
      }}
    >
      <Text style={styles.actionText}>DELETE</Text>
    </Pressable>
  );

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      enabled={!picking}
      friction={2}
      leftThreshold={40}
      rightThreshold={40}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={renderAdd}
      renderRightActions={ownedQty > 0 ? renderDelete : undefined}
      containerStyle={styles.swipeContainer}
    >
      <Pressable
        style={[styles.row, picked && styles.rowPicked]}
        onPress={() => (picking ? onPick(item) : onOpen(item))}
        onLongPress={() => onLongPress(item)}
        delayLongPress={300}
      >
        {picking && (
          <View style={[styles.check, picked && styles.checkOn]}>
            {picked && <Text style={styles.checkMark}>X</Text>}
          </View>
        )}
        <Image source={thumbUrl(item.image_url)} style={styles.thumb} contentFit="contain" transition={150} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {item.set_name} · {item.number}
            {item.official_count ? `/${item.official_count}` : ''}
          </Text>
          {ownedQty > 0 && <Text style={styles.owned}>OWNED ×{ownedQty}</Text>}
        </View>
        <Text style={styles.price}>{euro(item.price_eur)}</Text>
      </Pressable>
    </ReanimatedSwipeable>
  );
}

export default function SearchTab() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [owned, setOwned] = useState<Record<string, number>>({}); // card id -> copies you own
  const [picked, setPicked] = useState<Record<string, Result>>({}); // kept across searches
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState<string | null>(null);

  const resultsRef = useRef<Result[]>([]);
  resultsRef.current = results;

  const pickedList = Object.values(picked);
  const picking = pickedList.length > 0;

  // A search can arrive pre-filled, e.g. from an empty Pokédex pocket
  const { q } = useLocalSearchParams<{ q?: string }>();
  useEffect(() => {
    if (q) setQuery(q);
  }, [q]);

  const loadOwned = useCallback(async (ids: string[]) => {
    if (ids.length === 0) {
      setOwned({});
      return;
    }
    const { data } = await supabase.from('collection_items').select('card_id, quantity').in('card_id', ids);
    const counts: Record<string, number> = {};
    for (const row of (data ?? []) as { card_id: string; quantity: number }[]) {
      counts[row.card_id] = (counts[row.card_id] ?? 0) + row.quantity;
    }
    setOwned(counts);
  }, []);

  // Coming in from the SEARCH tab button? Start fresh.
  // Coming back from a card page or binder? Keep the search, refresh what you own.
  useFocusEffect(
    useCallback(() => {
      if (takeSearchReset()) {
        setQuery('');
        setResults([]);
        setError(null);
        setPicked({});
      } else {
        loadOwned(resultsRef.current.map((r) => r.id));
      }
    }, [loadOwned])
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
        .select('id, name, number, image_url, set_id, set_name, official_count, price_eur, variants')
        .order('release_date', { ascending: false, nullsFirst: false })
        .limit(50);

      if (name) request = request.ilike('name', `%${name.replace(/[\\%_]/g, '\\$&')}%`);
      if (number) request = request.in('number', numberVariants(number));

      const { data, error } = await request;
      if (cancelled) return;
      setError(error ? error.message : null);
      const rows = (data as Result[]) ?? [];
      setResults(rows);
      setLoading(false);
      loadOwned(rows.map((r) => r.id));
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, loadOwned]);

  function showPop(text: string) {
    setPop(text);
    setTimeout(() => setPop(null), 1200);
  }

  // ---- Swipe actions ----
  async function addOne(item: Result) {
    const { error } = await supabase.rpc('add_to_collection', {
      p_card_id: item.id,
      p_variant: defaultVariant(item.variants),
      p_condition: 'NM',
      p_quantity: 1,
    });
    if (error) {
      Alert.alert("Couldn't add card", error.message);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setOwned((prev) => ({ ...prev, [item.id]: (prev[item.id] ?? 0) + 1 }));
    showPop('+1 CARD!');
    setTimeout(() => checkForNewBadges(), 1300);
  }

  function deleteOne(item: Result) {
    const have = owned[item.id] ?? 0;
    Alert.alert('Remove one copy?', `${item.name} · you own ${have}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          // Takes the copy you added most recently
          const { data } = await supabase
            .from('collection_items')
            .select('id, quantity')
            .eq('card_id', item.id)
            .order('added_at', { ascending: false })
            .limit(1);
          const entry = (data as { id: string; quantity: number }[] | null)?.[0];
          if (!entry) return;
          const { error } =
            entry.quantity > 1
              ? await supabase.from('collection_items').update({ quantity: entry.quantity - 1 }).eq('id', entry.id)
              : await supabase.from('collection_items').delete().eq('id', entry.id);
          if (error) {
            Alert.alert("Couldn't remove card", error.message);
            return;
          }
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setOwned((prev) => ({ ...prev, [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1) }));
        },
      },
    ]);
  }

  // ---- Picking several cards ----
  function togglePick(item: Result) {
    Haptics.selectionAsync();
    setPicked((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });
  }

  function startPick(item: Result) {
    if (picking) {
      togglePick(item);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPicked({ [item.id]: item });
  }

  // Add every picked card straight in
  async function fileAll() {
    if (busy || !picking) return;
    setBusy(true);
    const items = pickedList;
    const outcomes = await Promise.all(
      items.map((i) =>
        supabase.rpc('add_to_collection', {
          p_card_id: i.id,
          p_variant: defaultVariant(i.variants),
          p_condition: 'NM',
          p_quantity: 1,
        })
      )
    );
    setBusy(false);

    const added = items.filter((_, n) => !outcomes[n].error);
    const failed = items.length - added.length;

    setOwned((prev) => {
      const next = { ...prev };
      for (const i of added) next[i.id] = (next[i.id] ?? 0) + 1;
      return next;
    });
    // Keep any that failed picked, so you can try again
    setPicked(Object.fromEntries(items.filter((_, n) => outcomes[n].error).map((i) => [i.id, i])));

    if (added.length > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showPop(`+${added.length} CARD${added.length > 1 ? 'S' : ''}!`);
      setTimeout(() => checkForNewBadges(), 1300);
    }
    if (failed > 0) Alert.alert('Some cards were not added', `${failed} card(s) failed. They're still picked, so try again.`);
  }

  // File the picked cards yourself, binder by binder
  function fileInBinders() {
    if (busy || !picking) return;
    const groups: { setId: string; cards: { cardId: string; variant: string; condition: string; qty: number }[] }[] = [];
    for (const item of pickedList) {
      let group = groups.find((g) => g.setId === item.set_id);
      if (!group) {
        group = { setId: item.set_id, cards: [] };
        groups.push(group);
      }
      group.cards.push({ cardId: item.id, variant: defaultVariant(item.variants), condition: 'NM', qty: 1 });
    }
    const first = startFileQueue(groups);
    if (!first) return;
    setPicked({});
    router.push({ pathname: '/binder/[setId]', params: { setId: first, queue: '1' } });
  }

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
      {results.length > 0 && !picking && (
        <Text style={styles.hint}>Swipe right to add · left to remove · hold to pick several</Text>
      )}
      {picking && <Text style={styles.hint}>Tap cards to pick them. You can search again and keep picking.</Text>}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        extraData={{ owned, picked }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.mint} style={{ marginTop: 24 }} />
          ) : (
            <Text style={styles.empty}>{canSearch ? 'NO CARDS FOUND' : 'TYPE AT LEAST 2 LETTERS'}</Text>
          )
        }
        renderItem={({ item }) => (
          <ResultRow
            item={item}
            ownedQty={owned[item.id] ?? 0}
            picking={picking}
            picked={!!picked[item.id]}
            onOpen={(i) => router.push({ pathname: '/card/[id]', params: { id: i.id } })}
            onPick={togglePick}
            onLongPress={startPick}
            onAdd={addOne}
            onDelete={deleteOne}
          />
        )}
      />

      {picking && (
        <View style={styles.pickBar}>
          <View style={styles.pickTop}>
            <Text style={styles.pickCount}>{pickedList.length} PICKED</Text>
            <Pressable onPress={() => setPicked({})} hitSlop={8} disabled={busy}>
              <Text style={styles.pickClear}>CLEAR</Text>
            </Pressable>
          </View>
          <View style={styles.pickButtons}>
            <View style={{ flex: 1 }}>
              <RetroButton label={busy ? 'FILING...' : 'FILE ALL'} onPress={fileAll} disabled={busy} />
            </View>
            <View style={{ flex: 1 }}>
              <RetroButton label="IN BINDERS" variant="secondary" onPress={fileInBinders} disabled={busy} />
            </View>
          </View>
        </View>
      )}

      {pop && (
        <Animated.View entering={ZoomIn.springify()} exiting={FadeOut} pointerEvents="none" style={styles.popOverlay}>
          <Text style={styles.popText}>{pop}</Text>
        </Animated.View>
      )}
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
  hint: { fontFamily: fonts.mono, fontSize: 16, color: colors.lavender, marginTop: 6 },
  empty: { fontFamily: fonts.pixel, fontSize: 10, color: colors.lavender, textAlign: 'center', marginTop: 32 },
  swipeContainer: { marginBottom: 10 },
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
  },
  rowPicked: { borderColor: colors.mint, backgroundColor: '#2F4A4A' },
  check: {
    width: 26,
    height: 26,
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.mint, borderColor: colors.cream },
  checkMark: { fontFamily: fonts.pixel, fontSize: 10, color: colors.ink },
  thumb: { width: 44, height: 62, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.ink },
  name: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  meta: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  owned: { fontFamily: fonts.mono, fontSize: 16, color: colors.mint },
  price: { fontFamily: fonts.mono, fontSize: 22, color: colors.yellow },
  action: {
    width: 100,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.ink,
  },
  actionAdd: { backgroundColor: colors.mint },
  actionDelete: { backgroundColor: colors.pink },
  actionText: { fontFamily: fonts.pixel, fontSize: 10, color: colors.ink },
  pickBar: {
    gap: 10,
    backgroundColor: colors.ink,
    borderTopWidth: 3,
    borderColor: colors.yellow,
    marginHorizontal: -16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  pickTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickButtons: { flexDirection: 'row', gap: 10 },
  pickCount: { fontFamily: fonts.pixel, fontSize: 12, color: colors.yellow },
  pickClear: { fontFamily: fonts.mono, fontSize: 19, color: colors.mint },
  popOverlay: {
    position: 'absolute',
    top: '38%',
    alignSelf: 'center',
    backgroundColor: colors.ink,
    borderWidth: 4,
    borderColor: colors.mint,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  popText: { fontFamily: fonts.pixel, fontSize: 18, color: colors.mint },
});