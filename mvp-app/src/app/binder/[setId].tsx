import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { PixelBar } from '../../components/PixelBar';
import { thumbUrl } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type CardRow = {
  id: string;
  name: string;
  number: string;
  image_url: string | null;
  variants: Record<string, boolean> | null;
};

type Slot = {
  key: string;
  cardId: string;
  number: string;
  image: string | null;
  variant: string | null;
  owned: boolean;
};

const PER_PAGE = 9;

const SHORT: Record<string, string> = {
  normal: 'NORMAL',
  reverse: 'REVERSE',
  holo: 'HOLO',
  firstEdition: '1ST ED',
  wPromo: 'PROMO',
};

// Sorts card numbers properly: 1, 2, 10, 198, then prefixed ones like TG01
function compareNumbers(a: string, b: string) {
  const pa = a.match(/^(\D*)(\d*)(.*)$/)!;
  const pb = b.match(/^(\D*)(\d*)(.*)$/)!;
  if (pa[1] !== pb[1]) {
    if (pa[1] === '') return -1;
    if (pb[1] === '') return 1;
    return pa[1].localeCompare(pb[1]);
  }
  const na = parseInt(pa[2] || '0', 10);
  const nb = parseInt(pb[2] || '0', 10);
  if (na !== nb) return na - nb;
  return pa[3].localeCompare(pb[3]);
}

export default function BinderPage() {
  const params = useLocalSearchParams<{ setId: string }>();
  const setId = params.setId;
  console.log('Binder screen rendered. Params:', JSON.stringify(params));

  const { width } = useWindowDimensions();

  const [setName, setSetName] = useState('');
  const [series, setSeries] = useState('');
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [owned, setOwned] = useState({ cards: new Set<string>(), variants: new Set<string>() });
  const [mode, setMode] = useState<'standard' | 'master'>('standard');
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const slide = useRef(new Animated.Value(0)).current;
  const turning = useRef(false);
  const firstFocus = useRef(true);

  const load = useCallback(() => {
    console.log('Binder loading setId:', setId);

    if (!setId) {
      setError('No set id was passed to this screen.');
      return;
    }

    Promise.all([
      supabase.from('sets').select('name, series').eq('id', setId).single(),
      supabase.from('cards').select('id, name, number, image_url, variants').eq('set_id', setId),
      supabase
        .from('collection_items')
        .select('card_id, variant, cards!inner(set_id)')
        .eq('cards.set_id', setId),
    ])
      .then(([setRes, cardRes, ownRes]) => {
        console.log('Binder results:', {
          set: setRes.error?.message ?? setRes.data?.name,
          cards: cardRes.error?.message ?? cardRes.data?.length,
          owned: ownRes.error?.message ?? ownRes.data?.length,
        });

        if (cardRes.error) {
          setError(cardRes.error.message);
          setCards([]);
          return;
        }
        setSetName(setRes.data?.name ?? '');
        setSeries(setRes.data?.series ?? '');
        setCards(((cardRes.data ?? []) as CardRow[]).sort((a, b) => compareNumbers(a.number, b.number)));
        const rows = (ownRes.data ?? []) as unknown as { card_id: string; variant: string }[];
        setOwned({
          cards: new Set(rows.map((r) => r.card_id)),
          variants: new Set(rows.map((r) => `${r.card_id}:${r.variant}`)),
        });
      })
      .catch((err) => {
        console.log('Binder failed to load:', err);
        setError(String(err?.message ?? err));
      });
  }, [setId]);

  // First load, when the screen opens
  useEffect(() => {
    load();
  }, [load]);

  // Refresh when coming back to this screen (e.g. after adding a card)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      load();
    }, [load])
  );

  // Standard: one pocket per card. Master: one pocket per card variant.
  const slots = useMemo<Slot[]>(() => {
    if (!cards) return [];
    if (mode === 'standard') {
      return cards.map((c) => ({
        key: c.id,
        cardId: c.id,
        number: c.number,
        image: c.image_url,
        variant: null,
        owned: owned.cards.has(c.id),
      }));
    }
    return cards.flatMap((c) => {
      const vs = Object.entries(c.variants ?? {})
        .filter(([, has]) => has)
        .map(([key]) => key);
      return (vs.length ? vs : ['normal']).map((v) => ({
        key: `${c.id}:${v}`,
        cardId: c.id,
        number: c.number,
        image: c.image_url,
        variant: v,
        owned: owned.variants.has(`${c.id}:${v}`),
      }));
    });
  }, [cards, owned, mode]);

  const ownedCount = slots.filter((s) => s.owned).length;
  const pageCount = Math.max(1, Math.ceil(slots.length / PER_PAGE));
  const current = Math.min(page, pageCount - 1);
  const pageSlots = slots.slice(current * PER_PAGE, current * PER_PAGE + PER_PAGE);
  const fillers = PER_PAGE - pageSlots.length;

  // Slide the page out, swap it, slide the new one in
  function turn(dir: 1 | -1) {
    const next = current + dir;
    if (turning.current || next < 0 || next >= pageCount) return;
    turning.current = true;
    Animated.timing(slide, {
      toValue: -dir * width,
      duration: 140,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      slide.setValue(dir * width);
      setPage(next);
      Animated.timing(slide, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        turning.current = false;
      });
    });
  }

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

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: '' }} />

      {series ? <Text style={styles.series}>{series.toUpperCase()}</Text> : null}
      <Text style={styles.title}>{setName}</Text>

      <View style={styles.progressRow}>
        <PixelBar value={ownedCount} total={slots.length} />
        <Text style={styles.count}>
          {ownedCount}/{slots.length}
        </Text>
      </View>

      <View style={styles.modes}>
        {(['standard', 'master'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              setPage(0);
            }}
            style={[styles.modeButton, mode === m && styles.modeActive]}
          >
            <Text style={[styles.modeText, mode === m && styles.modeTextActive]}>
              {m === 'standard' ? 'STANDARD' : 'MASTER'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.binder}>
        <Animated.View style={[styles.grid, { transform: [{ translateX: slide }] }]}>
          {pageSlots.map((s) => (
            <Pressable
              key={s.key}
              style={styles.slot}
              onPress={() => router.push({ pathname: '/card/[id]', params: { id: s.cardId } })}
            >
              {s.owned ? (
                <View style={styles.owned}>
                  <Image source={thumbUrl(s.image)} style={styles.cardImage} contentFit="cover" />
                  {s.variant && <Text style={styles.variantTag}>{SHORT[s.variant] ?? s.variant}</Text>}
                </View>
              ) : (
                <View style={styles.empty}>
                  <Text style={styles.emptyNumber}>{s.number}</Text>
                  {s.variant && <Text style={styles.emptyVariant}>{SHORT[s.variant] ?? s.variant}</Text>}
                </View>
              )}
            </Pressable>
          ))}
          {Array.from({ length: fillers }, (_, i) => (
            <View key={`filler-${i}`} style={styles.slot} />
          ))}
        </Animated.View>
      </View>

      <View style={styles.nav}>
        <Pressable
          onPress={() => turn(-1)}
          style={[styles.navButton, current === 0 && styles.navDisabled]}
          accessibilityLabel="Previous page"
        >
          <Text style={styles.navText}>{'<'}</Text>
        </Pressable>
        <Text style={styles.pageText}>
          PAGE {current + 1}/{pageCount}
        </Text>
        <Pressable
          onPress={() => turn(1)}
          style={[styles.navButton, current === pageCount - 1 && styles.navDisabled]}
          accessibilityLabel="Next page"
        >
          <Text style={styles.navText}>{'>'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 },
  errorText: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 20, textAlign: 'center' },
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  series: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText },
  title: { fontFamily: fonts.mono, fontSize: 36, color: colors.cream, lineHeight: 38 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { fontFamily: fonts.mono, fontSize: 22, color: colors.lavender },
  modes: { flexDirection: 'row', gap: 8 },
  modeButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  modeActive: { backgroundColor: colors.pink, borderColor: colors.cream },
  modeText: { fontFamily: fonts.mono, fontSize: 22, color: colors.cream },
  modeTextActive: { color: colors.ink },
  binder: {
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    padding: 10,
    overflow: 'hidden',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  slot: { width: '31.5%', aspectRatio: 0.716 },
  owned: { flex: 1, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.cream },
  cardImage: { flex: 1 },
  variantTag: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.ink,
    color: colors.yellow,
    fontFamily: fonts.mono,
    fontSize: 14,
    textAlign: 'center',
  },
  empty: {
    flex: 1,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 1,
    borderColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  emptyNumber: { fontFamily: fonts.mono, fontSize: 22, color: colors.mint },
  emptyVariant: { fontFamily: fonts.mono, fontSize: 13, color: colors.lavender },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: {
    width: 56,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pink,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
  },
  navDisabled: { opacity: 0.4 },
  navText: { fontFamily: fonts.pixel, fontSize: 16, color: colors.ink },
  pageText: { fontFamily: fonts.pixel, fontSize: 11, color: colors.cream },
});