import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RetroButton } from '../../components/RetroButton';
import { euro, thumbUrl } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type MatchCard = {
  direction: 'they_have' | 'you_have';
  card_id: string;
  name: string;
  number: string;
  set_name: string;
  image_url: string | null;
  price_eur: number | null;
};

function Row({ c }: { c: MatchCard }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      onPress={() => router.push({ pathname: '/card/[id]', params: { id: c.card_id } })}
    >
      <Image source={thumbUrl(c.image_url)} style={styles.thumb} contentFit="contain" />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>{c.name}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {c.set_name} · {c.number}
        </Text>
      </View>
      <Text style={styles.price}>{euro(c.price_eur)}</Text>
    </Pressable>
  );
}

export default function TradeMatch() {
  const { userId, username } = useLocalSearchParams<{ userId: string; username: string }>();
  const [cards, setCards] = useState<MatchCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase.rpc('trade_match_cards', { p_friend: userId });
    if (error) setError(error.message);
    setCards((data as MatchCard[]) ?? []);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }
  if (!cards) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  const theyHave = cards.filter((c) => c.direction === 'they_have');
  const youHave = cards.filter((c) => c.direction === 'you_have');
  const sum = (list: MatchCard[]) => list.reduce((s, c) => s + (c.price_eur ?? 0), 0);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: '' }} />
      <Text style={styles.title}>TRADE WITH @{username}</Text>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>@{username} HAS ({theyHave.length})</Text>
        <Text style={styles.sub}>Cards on your want list · {euro(sum(theyHave))}</Text>
        {theyHave.length === 0 && <Text style={styles.muted}>None of your wants yet.</Text>}
        {theyHave.map((c) => (
          <Row key={`h-${c.card_id}`} c={c} />
        ))}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>YOU HAVE ({youHave.length})</Text>
        <Text style={styles.sub}>Cards on their want list · {euro(sum(youHave))}</Text>
        {youHave.length === 0 && <Text style={styles.muted}>None of their wants yet.</Text>}
        {youHave.map((c) => (
          <Row key={`y-${c.card_id}`} c={c} />
        ))}
      </View>

      <Text style={styles.note}>Agree the trade with @{username}, then update your collections.</Text>

      <RetroButton
        label="VIEW PROFILE"
        variant="secondary"
        onPress={() => router.push({ pathname: '/user/[username]' as any, params: { username } })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 },
  errorText: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 20, textAlign: 'center' },
  container: { padding: 16, paddingBottom: 40, gap: 14 },
  title: { fontFamily: fonts.pixel, fontSize: 13, color: colors.cream, lineHeight: 20 },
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
  sub: { fontFamily: fonts.mono, fontSize: 17, color: colors.lavender },
  muted: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  note: { fontFamily: fonts.mono, fontSize: 17, color: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  thumb: { width: 36, height: 50, backgroundColor: colors.ink },
  name: { fontFamily: fonts.mono, fontSize: 21, color: colors.cream },
  meta: { fontFamily: fonts.mono, fontSize: 16, color: colors.lavender },
  price: { fontFamily: fonts.mono, fontSize: 20, color: colors.yellow },
}); 