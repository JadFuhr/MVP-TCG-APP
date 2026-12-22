import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PixelBar } from '../components/PixelBar';
import { checkForNewBadges } from '../lib/badges';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

type Def = {
  id: string;
  family: 'pokedex' | 'region';
  name: string;
  description: string;
  threshold: number | null;
  region_start: number | null;
  region_end: number | null;
};

type SetRow = {
  id: string;
  name: string;
  owned_cards: number;
  owned_variants: number;
  total_cards: number;
  total_variants: number;
};

// Supabase returns at most 1,000 rows per request, so fetch in pages
async function fetchDexNumbers(): Promise<number[]> {
  const out: number[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('my_dex').select('dex').order('dex').range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []).map((r: any) => r.dex as number));
    if (!data || data.length < 1000) break;
  }
  return out;
}

function Badge({ earned, title, progress, wide }: { earned: boolean; title: string; progress: string; wide?: boolean }) {
  return (
    <View style={[styles.badge, wide ? styles.badgeWide : styles.badgeSmall, earned ? styles.earned : styles.locked]}>
      <Text style={[styles.badgeTitle, { color: earned ? colors.ink : colors.lavender }]} numberOfLines={2}>
        {title}
      </Text>
      <Text style={[styles.badgeProgress, { color: earned ? colors.ink : colors.border }]}>
        {earned ? 'EARNED' : progress}
      </Text>
    </View>
  );
}

export default function Badges() {
  const [defs, setDefs] = useState<Def[] | null>(null);
  const [earned, setEarned] = useState<Set<string>>(new Set());
  const [dex, setDex] = useState<number[]>([]);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Award anything earned since last time (shows the pop-up), then load everything
  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          await checkForNewBadges();
          const [defRes, mineRes, dexNums, progRes, listRes] = await Promise.all([
            supabase.from('badge_defs').select('id, family, name, description, threshold, region_start, region_end').order('sort'),
            supabase.from('user_badges').select('badge_id'),
            fetchDexNumbers(),
            supabase.from('my_set_progress').select('set_id, owned_cards, owned_variants'),
            supabase.from('set_list').select('id, name, total_cards, total_variants'),
          ]);
          if (defRes.error) throw defRes.error;

          setDefs((defRes.data ?? []) as Def[]);
          setEarned(new Set((mineRes.data ?? []).map((r: any) => r.badge_id)));
          setDex(dexNums);

          const totals = new Map((listRes.data ?? []).map((s: any) => [s.id, s]));
          setSets(
            (progRes.data ?? [])
              .map((p: any) => {
                const t: any = totals.get(p.set_id) ?? {};
                return {
                  id: p.set_id,
                  name: t.name ?? p.set_id,
                  owned_cards: Number(p.owned_cards),
                  owned_variants: Number(p.owned_variants),
                  total_cards: Number(t.total_cards ?? 0),
                  total_variants: Number(t.total_variants ?? 0),
                };
              })
              .sort((a, b) => b.owned_cards / (b.total_cards || 1) - a.owned_cards / (a.total_cards || 1))
          );
        } catch (err: any) {
          setError(String(err?.message ?? err));
        }
      })();
    }, [])
  );

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!defs) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  const speciesCount = dex.length;
  const dexDefs = defs.filter((d) => d.family === 'pokedex');
  const regionDefs = defs.filter((d) => d.family === 'region');
  const totalEarned = earned.size;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <View style={styles.summary}>
        <Text style={styles.summaryLabel}>BADGES EARNED</Text>
        <Text style={styles.summaryValue}>{totalEarned}</Text>
      </View>

      <Text style={styles.section}>POKÉDEX</Text>
      <Text style={styles.sub}>{speciesCount} different Pokémon collected</Text>
      <View style={styles.grid}>
        {dexDefs.map((d) => (
          <Badge
            key={d.id}
            earned={earned.has(d.id)}
            title={d.threshold === 1025 ? 'ALL 1025' : String(d.threshold)}
            progress={`${Math.min(speciesCount, d.threshold ?? 0)}/${d.threshold}`}
          />
        ))}
      </View>

      <Text style={styles.section}>REGIONS</Text>
      <View style={styles.grid}>
        {regionDefs.map((d) => {
          const size = (d.region_end ?? 0) - (d.region_start ?? 0) + 1;
          const have = dex.filter((n) => n >= (d.region_start ?? 0) && n <= (d.region_end ?? 0)).length;
          return (
            <Badge
              key={d.id}
              wide
              earned={earned.has(d.id)}
              title={d.name.replace(' Complete', '').toUpperCase()}
              progress={`${have}/${size}`}
            />
          );
        })}
      </View>

      <Text style={styles.section}>YOUR SETS</Text>
      {sets.length === 0 ? (
        <Text style={styles.sub}>File some cards to start earning set badges.</Text>
      ) : (
        sets.map((s) => (
          <View key={s.id} style={styles.setRow}>
            <Text style={styles.setName} numberOfLines={1}>{s.name}</Text>
            <View style={styles.setLine}>
              <Text style={[styles.setTag, earned.has(`set-${s.id}`) && styles.setTagEarned]}>COMPLETE</Text>
              <PixelBar value={s.owned_cards} total={s.total_cards} />
              <Text style={styles.setCount}>
                {s.owned_cards}/{s.total_cards}
              </Text>
            </View>
            <View style={styles.setLine}>
              <Text style={[styles.setTag, earned.has(`master-${s.id}`) && styles.setTagEarned]}>MASTER</Text>
              <PixelBar value={s.owned_variants} total={s.total_variants} />
              <Text style={styles.setCount}>
                {s.owned_variants}/{s.total_variants}
              </Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 },
  errorText: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 20, textAlign: 'center' },
  container: { padding: 16, paddingBottom: 40, gap: 10 },
  summary: {
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.yellow,
    padding: 16,
    alignItems: 'center',
    marginBottom: 6,
  },
  summaryLabel: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText },
  summaryValue: { fontFamily: fonts.mono, fontSize: 48, color: colors.yellow },
  section: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText, marginTop: 14 },
  sub: { fontFamily: fonts.mono, fontSize: 19, color: colors.lavender },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  badge: {
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    borderWidth: 3,
  },
  badgeSmall: { width: '23%' },
  badgeWide: { width: '48.5%' },
  earned: { backgroundColor: colors.yellow, borderColor: colors.ink, borderRightWidth: 5, borderBottomWidth: 5 },
  locked: { backgroundColor: colors.panel, borderColor: colors.border, borderStyle: 'dashed', borderRadius: 1 },
  badgeTitle: { fontFamily: fonts.mono, fontSize: 22, textAlign: 'center' },
  badgeProgress: { fontFamily: fonts.mono, fontSize: 15 },
  setRow: {
    gap: 6,
    padding: 10,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
  },
  setName: { fontFamily: fonts.mono, fontSize: 22, color: colors.cream },
  setLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  setTag: { fontFamily: fonts.mono, fontSize: 15, color: colors.border, width: 72 },
  setTagEarned: { color: colors.yellow },
  setCount: { fontFamily: fonts.mono, fontSize: 16, color: colors.lavender, minWidth: 60, textAlign: 'right' },
});