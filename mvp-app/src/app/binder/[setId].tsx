import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated as RNAnimated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  BounceIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GridSizePicker } from '../../components/GridSizePicker';
import { PixelBar } from '../../components/PixelBar';
import { RetroButton } from '../../components/RetroButton';
import { checkForNewBadges } from '../../lib/badges';
import { gridLayout, GridSize, useGridSize } from '../../lib/binderPrefs';
import { finishQueuedSet, nextQueuedSetId, peekQueuedSet } from '../../lib/fileQueue';
import { thumbUrl, variantLabel } from '../../lib/format';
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

// A card waiting in the tray to be filed
type Filing = { cardId: string; variant: string; condition: string; qty: number };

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
  const params = useLocalSearchParams<{
    setId: string;
    file?: string;
    variant?: string;
    condition?: string;
    qty?: string;
    queue?: string;
  }>();
  const setId = params.setId;
  const fromQueue = !!params.queue;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [gridSize, setGridSize] = useGridSize();
  const layout = gridLayout(gridSize);
  const perPage = layout.perPage;

  const [setName, setSetName] = useState('');
  const [series, setSeries] = useState('');
  const [cards, setCards] = useState<CardRow[] | null>(null);
  const [owned, setOwned] = useState({ cards: new Set<string>(), variants: new Set<string>() });
  const [mode, setMode] = useState<'standard' | 'master'>('standard');
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Filing mode: one card from a card page, or several queued from search
  const [queue] = useState<Filing[]>(() => {
    if (params.queue && params.setId) return peekQueuedSet(params.setId);
    if (params.file) {
      return [
        {
          cardId: params.file,
          variant: params.variant ?? 'normal',
          condition: params.condition ?? 'NM',
          qty: Math.max(1, Number(params.qty) || 1),
        },
      ];
    }
    return [];
  });
  const [index, setIndex] = useState(0);
  const filingMode = queue.length > 0;
  const allDone = filingMode && index >= queue.length;
  const filing: Filing | null = queue[index] ?? null;
  const totalQty = queue.reduce((sum, f) => sum + f.qty, 0);
  const remainingAfter = Math.max(0, queue.length - index - 1);
  const nextSet = fromQueue && setId ? nextQueuedSetId(setId) : null;

  const [justFiled, setJustFiled] = useState<string | null>(null);
  const [showPop, setShowPop] = useState(false);
  const [popText, setPopText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [trayError, setTrayError] = useState<string | null>(null);
  const [tick, setTick] = useState(false);

  const slide = useRef(new RNAnimated.Value(0)).current;
  const turning = useRef(false);
  const firstFocus = useRef(true);
  const jumped = useRef(false);
  const targetRef = useRef<any>(null);
  const cardRef = useRef<any>(null);
  const cardOrigin = useRef({ x: 0, y: 0, w: 0, h: 0 });

  // Position of the card being dragged
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const scale = useSharedValue(1);
  const tilt = useSharedValue(0);
  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { scale: scale.value },
      { rotate: `${tilt.value}deg` },
    ],
  }));

  const load = useCallback(() => {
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
        setError(String(err?.message ?? err));
      });
  }, [setId]);

  // First load, when the screen opens
  useEffect(() => {
    load();
  }, [load]);

  // Refresh when coming back to this screen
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

  const targetKey = filing ? (mode === 'standard' ? filing.cardId : `${filing.cardId}:${filing.variant}`) : null;
  const pendingCard = filing && cards ? cards.find((c) => c.id === filing.cardId) ?? null : null;
  const firstCardName = queue[0] && cards ? cards.find((c) => c.id === queue[0].cardId)?.name ?? 'Card' : 'Card';

  // Jump straight to the page with the current card's pocket
  useEffect(() => {
    if (!filing || jumped.current || !cards) return;
    const i = slots.findIndex((s) => s.key === targetKey);
    if (i >= 0) {
      setPage(Math.floor(i / perPage));
      jumped.current = true;
    }
  }, [filing, cards, slots, targetKey, perPage, index]);

  // Retro blink for NEW PULL! and the target pocket
  useEffect(() => {
    if (!filing || allDone) return;
    const timer = setInterval(() => setTick((t) => !t), 300);
    return () => clearInterval(timer);
  }, [filing, allDone]);

  const ownedCount = slots.filter((s) => s.owned).length;
  const pageCount = Math.max(1, Math.ceil(slots.length / perPage));
  const current = Math.min(page, pageCount - 1);
  const pageSlots = slots.slice(current * perPage, current * perPage + perPage);
  const fillers = perPage - pageSlots.length;

  // Change page size, staying near the same cards
  function changeGridSize(n: GridSize) {
    const firstIndex = current * perPage;
    setGridSize(n);
    setPage(Math.floor(firstIndex / (n * n)));
    jumped.current = false; // in filing mode, re-find the pocket
  }

  // Slide the page out, swap it, slide the new one in
  function turn(dir: 1 | -1) {
    const next = current + dir;
    if (turning.current || dragging || next < 0 || next >= pageCount) return;
    turning.current = true;
    RNAnimated.timing(slide, {
      toValue: -dir * width,
      duration: 140,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      slide.setValue(dir * width);
      setPage(next);
      RNAnimated.timing(slide, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        turning.current = false;
      });
    });
  }

  function springBack() {
    tx.value = withSpring(0);
    ty.value = withSpring(0);
    scale.value = withSpring(1);
    tilt.value = withSpring(0);
  }

  function celebrate(text: string) {
    setPopText(text);
    setShowPop(true);
    setTimeout(() => setShowPop(false), 1200);
  }

  function markOwned(f: Filing) {
    setOwned((prev) => ({
      cards: new Set(prev.cards).add(f.cardId),
      variants: new Set(prev.variants).add(`${f.cardId}:${f.variant}`),
    }));
  }

  // Save the current card, celebrate, then move on to the next one
  async function fileCard() {
    const f = filing;
    const key = targetKey;
    if (!f || saving) return;
    setSaving(true);
    setTrayError(null);
    const { error } = await supabase.rpc('add_to_collection', {
      p_card_id: f.cardId,
      p_variant: f.variant,
      p_condition: f.condition,
      p_quantity: f.qty,
    });
    setSaving(false);

    if (error) {
      setTrayError(error.message);
      springBack();
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    markOwned(f);
    setJustFiled(key);
    celebrate(`+${f.qty} CARD${f.qty > 1 ? 'S' : ''}!`);

    // Reset the tray card for the next one
    tx.value = 0;
    ty.value = 0;
    scale.value = 1;
    tilt.value = 0;

    const last = queue.indexOf(f) + 1 >= queue.length;
    jumped.current = false;
    setIndex((i) => i + 1);
    if (last) setTimeout(() => checkForNewBadges(), 1300);
  }

  // FILE ALL HERE: the rest of this set's cards, no dragging
  async function fileRest() {
    if (saving || allDone) return;
    setSaving(true);
    setTrayError(null);
    let n = index;
    let addedQty = 0;
    for (const f of queue.slice(index)) {
      const { error } = await supabase.rpc('add_to_collection', {
        p_card_id: f.cardId,
        p_variant: f.variant,
        p_condition: f.condition,
        p_quantity: f.qty,
      });
      if (error) {
        setTrayError(error.message);
        break;
      }
      markOwned(f);
      addedQty += f.qty;
      n++;
    }
    setSaving(false);
    jumped.current = false;
    setIndex(n);
    if (addedQty > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      celebrate(`+${addedQty} CARD${addedQty > 1 ? 'S' : ''}!`);
    }
    if (n >= queue.length) setTimeout(() => checkForNewBadges(), 1300);
  }

  function goNextSet() {
    if (!setId || !nextSet) return;
    finishQueuedSet(setId);
    router.replace({ pathname: '/binder/[setId]', params: { setId: nextSet, queue: '1' } });
  }

  function done() {
    if (fromQueue && setId) finishQueuedSet(setId);
    router.back();
  }

  // Was the card dropped on its pocket? If so, fly it in and save.
  function handleDrop(absX: number, absY: number) {
    const target = targetRef.current;
    if (!target) {
      springBack();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }
    target.measureInWindow((x: number, y: number, w: number, h: number) => {
      const pad = 16; // a little forgiveness around the pocket
      const hit = absX >= x - pad && absX <= x + w + pad && absY >= y - pad && absY <= y + h + pad;
      if (!hit) {
        springBack();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return;
      }
      const o = cardOrigin.current;
      tx.value = withTiming(x + w / 2 - (o.x + o.w / 2), { duration: 180 });
      ty.value = withTiming(y + h / 2 - (o.y + o.h / 2), { duration: 180 });
      scale.value = withTiming(o.w ? w / o.w : 1, { duration: 180 });
      tilt.value = withTiming(0, { duration: 180 });
      setTimeout(fileCard, 190);
    });
  }

  // FILE IT FOR ME: same fly-in, no dragging needed
  function autoFile() {
    if (!targetRef.current || !cardRef.current) {
      fileCard();
      return;
    }
    cardRef.current.measureInWindow((cx: number, cy: number, cw: number, ch: number) => {
      cardOrigin.current = { x: cx, y: cy, w: cw, h: ch };
      targetRef.current?.measureInWindow((x: number, y: number, w: number, h: number) =>
        handleDrop(x + w / 2, y + h / 2)
      );
    });
  }

  // Dragging the new card from the tray
  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(!!filing && !allDone && !saving)
    .onBegin(() => {
      cardRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
        cardOrigin.current = { x, y, w, h };
      });
      scale.value = withTiming(1.15, { duration: 100 });
      tilt.value = withTiming(-6, { duration: 100 });
      setDragging(true);
      Haptics.selectionAsync();
    })
    .onUpdate((e) => {
      tx.value = e.translationX;
      ty.value = e.translationY;
    })
    .onEnd((e) => {
      handleDrop(e.absoluteX, e.absoluteY);
    })
    .onFinalize((_e, success) => {
      setDragging(false);
      if (!success) springBack();
    });

  // Swipe left or right on the binder to turn pages
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .enabled(!dragging)
    .activeOffsetX([-20, 20]) // only starts after 20px sideways
    .failOffsetY([-15, 15]) // gives up if you're scrolling up or down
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
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: '' }} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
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
                jumped.current = false; // re-find the pocket in the new mode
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
            <RNAnimated.View
              style={[styles.grid, { rowGap: layout.rowGap, transform: [{ translateX: slide }] }]}
            >
              {pageSlots.map((s) => {
                const isTarget = !allDone && s.key === targetKey;
                return (
                  <Pressable
                    key={s.key}
                    ref={isTarget ? targetRef : undefined}
                    collapsable={false}
                    style={[styles.slot, { width: layout.slotWidth }]}
                    onPress={() => router.push({ pathname: '/card/[id]', params: { id: s.cardId } })}
                  >
                    {s.owned ? (
                      <Animated.View
                        entering={s.key === justFiled ? BounceIn.duration(450) : undefined}
                        style={[
                          styles.owned,
                          { borderWidth: layout.border },
                          isTarget && styles.ownedTarget,
                          isTarget && dragging && tick && styles.targetGlow,
                        ]}
                      >
                        <Image source={thumbUrl(s.image)} style={styles.cardImage} contentFit="cover" />
                        {s.variant && layout.showTags && (
                          <Text style={styles.variantTag}>{SHORT[s.variant] ?? s.variant}</Text>
                        )}
                      </Animated.View>
                    ) : (
                      <View
                        style={[
                          styles.empty,
                          isTarget && styles.emptyTarget,
                          isTarget && dragging && tick && styles.targetGlow,
                        ]}
                      >
                        <Text style={[styles.emptyNumber, { fontSize: layout.numberSize }]} numberOfLines={1}>
                          {s.number}
                        </Text>
                        {s.variant && layout.showTags && (
                          <Text style={styles.emptyVariant}>{SHORT[s.variant] ?? s.variant}</Text>
                        )}
                      </View>
                    )}
                  </Pressable>
                );
              })}
              {Array.from({ length: fillers }, (_, i) => (
                <View key={`filler-${i}`} style={[styles.slot, { width: layout.slotWidth }]} />
              ))}
            </RNAnimated.View>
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

      {filingMode && (
        <View style={[styles.tray, { paddingBottom: insets.bottom + 14 }]}>
          {!allDone && filing ? (
            <>
              <GestureDetector gesture={pan}>
                <Animated.View ref={cardRef} collapsable={false} style={[styles.trayCard, cardStyle]}>
                  <Image source={thumbUrl(pendingCard?.image_url ?? null)} style={{ flex: 1 }} contentFit="cover" />
                </Animated.View>
              </GestureDetector>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.trayTitle, { opacity: tick ? 1 : 0.35 }]}>
                  {queue.length > 1 ? `CARD ${index + 1} OF ${queue.length}` : 'NEW PULL!'}
                </Text>
                <Text style={styles.trayName} numberOfLines={1}>
                  {pendingCard?.name ?? ''}
                  {filing.qty > 1 ? ` ×${filing.qty}` : ''}
                </Text>
                <Text style={styles.trayHint} numberOfLines={2}>
                  {trayError ??
                    `${variantLabel(filing.variant)} · ${filing.condition} · drag to pocket ${pendingCard?.number ?? ''}`}
                </Text>
                <View style={styles.trayLinks}>
                  <Pressable onPress={autoFile} disabled={saving} hitSlop={8}>
                    <Text style={styles.trayLink}>{saving ? 'FILING...' : 'FILE IT FOR ME >'}</Text>
                  </Pressable>
                  {remainingAfter > 0 && !saving && (
                    <Pressable onPress={fileRest} hitSlop={8}>
                      <Text style={styles.trayLink}>FILE ALL HERE ({remainingAfter + 1}) &gt;</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.trayTitle, { color: colors.mint }]}>
                  +{totalQty} CARD{totalQty > 1 ? 'S' : ''}!
                </Text>
                <Text style={styles.trayName} numberOfLines={1}>
                  {queue.length > 1 ? `${queue.length} cards filed` : `${firstCardName} filed`}
                </Text>
              </View>
              <View style={{ width: 140 }}>
                {nextSet ? (
                  <RetroButton label="NEXT SET" onPress={goNextSet} />
                ) : (
                  <RetroButton label="DONE" onPress={done} />
                )}
              </View>
            </>
          )}
        </View>
      )}

      {showPop && (
        <Animated.View entering={ZoomIn.springify()} exiting={FadeOut} pointerEvents="none" style={styles.popOverlay}>
          <Text style={styles.popText}>{popText}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 },
  errorText: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 20, textAlign: 'center' },
  container: { padding: 16, paddingBottom: 24, gap: 12 },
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  slot: { aspectRatio: 0.716 },
  owned: { flex: 1, borderColor: colors.ink, backgroundColor: colors.cream },
  ownedTarget: { borderColor: colors.yellow },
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
  emptyTarget: { borderWidth: 3, borderStyle: 'solid', borderColor: colors.yellow },
  targetGlow: { backgroundColor: 'rgba(255, 224, 122, 0.35)' },
  emptyNumber: { fontFamily: fonts.mono, color: colors.mint },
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
  tray: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.ink,
    borderTopWidth: 3,
    borderColor: colors.yellow,
    paddingHorizontal: 16,
    paddingTop: 12,
    zIndex: 10,
    elevation: 10,
    overflow: 'visible',
  },
  trayCard: {
    width: 64,
    height: 89,
    backgroundColor: colors.cream,
    borderWidth: 3,
    borderColor: colors.cream,
    zIndex: 20,
    elevation: 20,
  },
  trayTitle: { fontFamily: fonts.pixel, fontSize: 11, color: colors.pinkText },
  trayName: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream },
  trayHint: { fontFamily: fonts.mono, fontSize: 17, color: colors.lavender },
  trayLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2 },
  trayLink: { fontFamily: fonts.mono, fontSize: 19, color: colors.mint, marginTop: 2 },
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