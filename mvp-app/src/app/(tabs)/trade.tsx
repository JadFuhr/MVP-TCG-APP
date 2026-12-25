import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RetroButton } from '../../components/RetroButton';
import { euro, thumbUrl } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type Match = { friend_id: string; username: string; they_have: number; you_have: number };
type ListCard = {
  id: string; // trade_lists row id
  card_id: string;
  list: 'have' | 'want';
  name: string;
  number: string;
  set_name: string;
  image_url: string | null;
  price_eur: number | null;
};

function CardRow({ item, onRemove }: { item: ListCard; onRemove: () => void }) {
  return (
    <View style={styles.cardRow}>
      <Pressable
        style={styles.cardMain}
        onPress={() => router.push({ pathname: '/card/[id]', params: { id: item.card_id } })}
      >
        <Image source={thumbUrl(item.image_url)} style={styles.thumb} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <Text style={styles.cardName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {item.set_name} · {item.number} · {euro(item.price_eur)}
          </Text>
        </View>
      </Pressable>
      <Pressable onPress={onRemove} hitSlop={8} style={styles.remove} accessibilityLabel={`Remove ${item.name}`}>
        <Text style={styles.removeText}>X</Text>
      </Pressable>
    </View>
  );
}

export default function TradeTab() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [cards, setCards] = useState<ListCard[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const [m, l] = await Promise.all([
      supabase.rpc('trade_matches'),
      supabase.from('trade_lists').select('id, card_id, list').order('created_at', { ascending: false }),
    ]);
    setMatches((m.data as Match[]) ?? []);

    const rows = (l.data ?? []) as { id: string; card_id: string; list: 'have' | 'want' }[];
    const ids = Array.from(new Set(rows.map((r) => r.card_id)));
    let info = new Map<string, any>();
    if (ids.length > 0) {
      const { data } = await supabase
        .from('card_search')
        .select('id, name, number, set_name, image_url, price_eur')
        .in('id', ids);
      info = new Map((data ?? []).map((c: any) => [c.id, c]));
    }
    setCards(
      rows
        .filter((r) => info.has(r.card_id))
        .map((r) => ({ ...r, ...info.get(r.card_id), id: r.id, card_id: r.card_id }))
    );
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function remove(item: ListCard) {
    setCards((prev) => prev.filter((c) => c.id !== item.id));
    await supabase.from('trade_lists').delete().eq('id', item.id);
    load();
  }

  const wants = cards.filter((c) => c.list === 'want');
  const haves = cards.filter((c) => c.list === 'have');

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.heading}>TRADE</Text>
        <Text style={styles.hint}>Add cards from any card page with WANT IT or FOR TRADE.</Text>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>MATCHES</Text>
          {loaded && matches.length === 0 && (
            <>
              <Text style={styles.muted}>Add friends to see who has the cards you want.</Text>
              <RetroButton label="FIND FRIENDS" variant="secondary" onPress={() => router.push('/friends' as any)} />
            </>
          )}
          {matches.map((m) => {
            const any = m.they_have + m.you_have > 0;
            return (
              <Pressable
                key={m.friend_id}
                style={({ pressed }) => [styles.matchRow, pressed && { opacity: 0.7 }]}
                onPress={() =>
                  router.push({
                    pathname: '/trade/[userId]' as any,
                    params: { userId: m.friend_id, username: m.username },
                  })
                }
              >
                <Text style={styles.matchName} numberOfLines={1}>@{m.username}</Text>
                <Text style={[styles.matchCounts, any && { color: colors.mint }]}>
                  {any ? `HAS ${m.they_have} · WANTS ${m.you_have}` : 'NO MATCHES'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>MY WANT LIST ({wants.length})</Text>
          {loaded && wants.length === 0 && <Text style={styles.muted}>Nothing yet. Tap WANT IT on a card.</Text>}
          {wants.map((c) => (
            <CardRow key={c.id} item={c} onRemove={() => remove(c)} />
          ))}
        </View>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>FOR TRADE ({haves.length})</Text>
          {loaded && haves.length === 0 && <Text style={styles.muted}>Nothing yet. Tap FOR TRADE on a card.</Text>}
          {haves.map((c) => (
            <CardRow key={c.id} item={c} onRemove={() => remove(c)} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  heading: { fontFamily: fonts.pixel, fontSize: 16, color: colors.cream, marginTop: 0 },
  hint: { fontFamily: fonts.mono, fontSize: 17, color: colors.lavender },
  panel: {
    gap: 10,
    padding: 14,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
  },
  panelTitle: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText },
  muted: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  matchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
  matchName: { flex: 1, fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  matchCounts: { fontFamily: fonts.pixel, fontSize: 9, color: colors.lavender },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 36, height: 50, backgroundColor: colors.ink },
  cardName: { fontFamily: fonts.mono, fontSize: 21, color: colors.cream },
  cardMeta: { fontFamily: fonts.mono, fontSize: 16, color: colors.lavender },
  remove: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 3,
    borderColor: colors.ink,
  },
  removeText: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText },
});