import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { GridSizePicker } from '../components/GridSizePicker';
import { PixelBar } from '../components/PixelBar';
import { gridLayout, GridSize, useGridSize } from '../lib/binderPrefs';
import { thumbUrl } from '../lib/format';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

type CardRow = { id: string; number: string; image_url: string | null; variants: Record<string, boolean> | null };
type Slot = { key: string; cardId: string; number: string; image: string | null; variant: string | null; owned: boolean };

const SHORT: Record<string, string> = {
  normal: 'NORMAL',
  reverse: 'REVERSE',
  holo: 'HOLO',
  firstEdition: '1ST ED',
  wPromo: 'PROMO',
};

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

// A friend's binder: look only, no filing
export default function ViewBinder() {
  const { userId, setId, username } = useLocalSearchParams<{ userId: string; setId: string; username: string }>();
  const [gridSize, setGridSize] = useGridSize();
  const layout = gridLayout(gridSize);
  const perPage = layout.perPage;

  const [setName, setSetName] = useState('');
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [owned, setOwned] = useState({ cards: new Set<string>(), variants: new Set<string>() });
  const [mode, setMode] = useState<'standard' | 'master'>('standard');
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !setId) return;
    Promise.all([
      supabase.from('sets').select('name').eq('id', setId).single(),
      supabase.from('cards').select('id, number, image_url, variants').eq('set_id', setId),
      supabase.rpc('get_user_binder', { p_user: userId, p_set: setId }),
    ]).then(([setRes, cardRes, ownRes]) => {
      if (cardRes.error || ownRes.error) {
        setError((cardRes.error ?? ownRes.error)!.message);
        return;
      }
      setSetName(setRes.data?.name ?? '');
      setCards(((cardRes.data ?? []) as CardRow[]).sort((a, b) => compareNumbers(a.number, b.number)));
      const rows = (ownRes.data ?? []) as { card_id: string; variant: string }[];
      setOwned({
        cards: new Set(rows.map((r) => r.card_id)),
        variants: new Set(rows.map((r) => `${r.card_id}:${r.variant}`)),
      });
    });
  }, [userId, setId]);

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
  const pageCount = Math.max(1, Math.ceil(slots.length / perPage));
  const current = Math.min(page, pageCount - 1);
  const pageSlots = slots.slice(current * perPage, current * perPage + perPage);
  const fillers = perPage - pageSlots.length;

  function changeGridSize(n: GridSize) {
    const firstIndex = current * perPage;
    setGridSize(n);
    setPage(Math.floor(firstIndex / (n * n)));
  }

  function turn(dir: 1 | -1) {
    setPage((p) => Math.max(0, Math.min(pageCount - 1, Math.min(p, pageCount - 1) + dir)));
  }

  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      if (e.translationX < -50 || e.velocityX < -500) turn(1);
      else if (e.translationX > 50 || e.velocityX > 500) turn(-1);
    });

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

      <Text style={styles.owner}>@{username}'S BINDER</Text>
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

      <GridSizePicker value={gridSize} onChange={changeGridSize} />

      <GestureDetector gesture={swipe}>
        <View style={styles.binder}>
          <View style={[styles.grid, { rowGap: layout.rowGap }]}>
            {pageSlots.map((s) => (
              <Pressable
                key={s.key}
                style={[styles.slot, { width: layout.slotWidth }]}
                onPress={() => router.push({ pathname: '/card/[id]', params: { id: s.cardId } })}
              >
                {s.owned ? (
                  <View style={[styles.owned, { borderWidth: layout.border }]}>
                    <Image source={thumbUrl(s.image)} style={{ flex: 1 }} contentFit="cover" />
                    {s.variant && layout.showTags && (
                      <Text style={styles.variantTag}>{SHORT[s.variant] ?? s.variant}</Text>
                    )}
                  </View>
                ) : (
                  <View style={styles.empty}>
                    <Text style={[styles.emptyNumber, { fontSize: layout.numberSize }]} numberOfLines={1}>
                      {s.number}
                    </Text>
                  </View>
                )}
              </Pressable>
            ))}
            {Array.from({ length: fillers }, (_, i) => (
              <View key={`filler-${i}`} style={[styles.slot, { width: layout.slotWidth }]} />
            ))}
          </View>
        </View>
      </GestureDetector>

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
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  owner: { fontFamily: fonts.pixel, fontSize: 10, color: colors.mint },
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  slot: { aspectRatio: 0.716 },
  owned: { flex: 1, borderColor: colors.ink, backgroundColor: colors.cream },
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
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyNumber: { fontFamily: fonts.mono, color: colors.border },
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