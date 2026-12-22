import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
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
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { GridSizePicker } from '../components/GridSizePicker';
import { PixelBar } from '../components/PixelBar';
import { gridLayout, GridSize, useGridSize } from '../lib/binderPrefs';
import { DEX_TOTAL, dexLabel, REGIONS, regionFor } from '../lib/dex';
import { thumbUrl } from '../lib/format';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

type Pocket = { dex: number; name: string; cardId: string | null; image: string | null };

// Supabase returns at most 1,000 rows per request, and there are 1,025 species,
// so fetch in pages of 1,000 until everything has arrived.
async function fetchAll<T>(view: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(view)
      .select(columns)
      .order('dex')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

export default function Pokedex() {
  const { width } = useWindowDimensions();
  const [gridSize, setGridSize] = useGridSize();
  const layout = gridLayout(gridSize);
  const perPage = layout.perPage;

  const [pockets, setPockets] = useState<Pocket[] | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const slide = useRef(new Animated.Value(0)).current;
  const turning = useRef(false);

  // Reload when coming back, e.g. after filing a new Pokémon
  useFocusEffect(
    useCallback(() => {
      Promise.all([
        fetchAll<{ dex: number; name: string }>('dex_species', 'dex, name'),
        fetchAll<{ dex: number; card_id: string; image_url: string | null }>('my_dex', 'dex, card_id, image_url'),
      ])
        .then(([species, mine]) => {
          const names = new Map(species.map((s) => [s.dex, s.name]));
          const owned = new Map(mine.map((m) => [m.dex, m]));
          setPockets(
            Array.from({ length: DEX_TOTAL }, (_, i) => {
              const dex = i + 1;
              const o = owned.get(dex);
              return {
                dex,
                name: names.get(dex) ?? '???',
                cardId: o?.card_id ?? null,
                image: o?.image_url ?? null,
              };
            })
          );
        })
        .catch((err) => setError(String(err?.message ?? err)));
    }, [])
  );

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!pockets) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  const pageCount = Math.ceil(DEX_TOTAL / perPage);
  const current = Math.min(page, pageCount - 1);
  const pagePockets = pockets.slice(current * perPage, current * perPage + perPage);
  const fillers = perPage - pagePockets.length;

  const ownedTotal = pockets.filter((p) => p.cardId).length;

  // Show the region you tapped while it's on this page; otherwise the page's first Pokémon decides
  const firstDex = pagePockets[0]?.dex ?? 1;
  const lastDex = pagePockets[pagePockets.length - 1]?.dex ?? firstDex;
  const pickedRegion = REGIONS.find((r) => r.name === picked);
  const region =
    pickedRegion && pickedRegion.start <= lastDex && pickedRegion.end >= firstDex
      ? pickedRegion
      : regionFor(firstDex);

  const regionOwned = pockets.filter((p) => p.cardId && p.dex >= region.start && p.dex <= region.end).length;
  const regionSize = region.end - region.start + 1;

  function jumpTo(r: (typeof REGIONS)[number]) {
    setPicked(r.name);
    setPage(Math.floor((r.start - 1) / perPage));
  }

  // Change page size, staying near the same Pokémon
  function changeGridSize(n: GridSize) {
    const firstIndex = current * perPage;
    setGridSize(n);
    setPage(Math.floor(firstIndex / (n * n)));
  }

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

  // Swipe left or right on the binder to turn pages
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-20, 20]) // only starts after 20px sideways
    .failOffsetY([-15, 15]) // gives up if you're scrolling up or down
    .onEnd((e) => {
      if (e.translationX < -50 || e.velocityX < -500) turn(1);
      else if (e.translationX > 50 || e.velocityX > 500) turn(-1);
    });

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <View style={styles.progressRow}>
        <PixelBar value={ownedTotal} total={DEX_TOTAL} />
        <Text style={styles.count}>
          {ownedTotal}/{DEX_TOTAL}
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.regions}>
        {REGIONS.map((r) => (
          <Pressable
            key={r.name}
            onPress={() => jumpTo(r)}
            style={[styles.regionChip, r.name === region.name && styles.regionActive]}
          >
            <Text style={[styles.regionText, r.name === region.name && styles.regionTextActive]}>{r.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.regionProgress}>
        {region.name} {regionOwned}/{regionSize}
      </Text>

      <GridSizePicker value={gridSize} onChange={changeGridSize} />

      <GestureDetector gesture={swipe}>
        <View style={styles.binder}>
          <Animated.View style={[styles.grid, { rowGap: layout.rowGap, transform: [{ translateX: slide }] }]}>
            {pagePockets.map((p) => (
              <Pressable
                key={p.dex}
                style={[
                  styles.slot,
                  { width: layout.slotWidth },
                  (p.dex < region.start || p.dex > region.end) && styles.outside,
                ]}
                onPress={() =>
                  p.cardId
                    ? router.push({ pathname: '/card/[id]', params: { id: p.cardId } })
                    : router.navigate({ pathname: '/search', params: { q: p.name } })
                }
              >
                {p.cardId ? (
                  <View style={[styles.owned, { borderWidth: layout.border }]}>
                    <Image source={thumbUrl(p.image)} style={{ flex: 1 }} contentFit="cover" />
                    {layout.showTags && <Text style={styles.tag}>{dexLabel(p.dex)}</Text>}
                  </View>
                ) : (
                  <View style={styles.empty}>
                    <Text style={[styles.emptyNumber, { fontSize: layout.numberSize }]} numberOfLines={1}>
                      {layout.showTags ? dexLabel(p.dex) : p.dex}
                    </Text>
                    {layout.showTags && (
                      <Text style={styles.emptyName} numberOfLines={2}>
                        {p.name}
                      </Text>
                    )}
                  </View>
                )}
              </Pressable>
            ))}
            {Array.from({ length: fillers }, (_, i) => (
              <View key={`filler-${i}`} style={[styles.slot, { width: layout.slotWidth }]} />
            ))}
          </Animated.View>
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
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { fontFamily: fonts.mono, fontSize: 22, color: colors.lavender },
  regions: { gap: 6 },
  regionChip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  regionActive: { backgroundColor: colors.pink, borderColor: colors.cream },
  regionText: { fontFamily: fonts.mono, fontSize: 20, color: colors.cream },
  regionTextActive: { color: colors.ink },
  regionProgress: { fontFamily: fonts.pixel, fontSize: 10, color: colors.yellow },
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
  outside: { opacity: 0.3 },
  owned: { flex: 1, borderColor: colors.ink, backgroundColor: colors.cream },
  tag: {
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
    paddingHorizontal: 2,
  },
  emptyNumber: { fontFamily: fonts.mono, color: colors.mint },
  emptyName: { fontFamily: fonts.mono, fontSize: 14, color: colors.lavender, textAlign: 'center' },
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