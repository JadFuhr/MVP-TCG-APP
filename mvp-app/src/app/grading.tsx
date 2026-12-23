import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { euro, thumbUrl } from '../lib/format';
import { parseEuro } from '../lib/sealed';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

const COMPANIES = ['PSA', 'CGC', 'BGS', 'ACE','TAG', 'OTHER'] as const;
type Company = (typeof COMPANIES)[number];
const COUNTRY = 'IE';

type Card = { name: string; number: string; set_name: string; image_url: string | null; price_eur: number | null };
type Service = {
  id: number;
  company: string;
  service: string;
  fee_eur: number;
  max_value_eur: number | null;
  min_cards: number;
  turnaround: string | null;
  notes: string | null;
  checked_on: string;
};
type Ship = {
  company: string;
  send_eur: number | null;
  return_eur: number | null;
  notes: string | null;
  checked_on: string;
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  integer,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  placeholder: string;
  integer?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        keyboardType={integer ? 'number-pad' : 'decimal-pad'}
        placeholder={placeholder}
        placeholderTextColor={colors.border}
      />
    </View>
  );
}

function Line({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={[styles.lineValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

const signed = (n: number) => `${n >= 0 ? '+' : '-'}${euro(Math.abs(n))}`;
const niceDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Grading() {
  const { cardId } = useLocalSearchParams<{ cardId?: string }>();

  const [card, setCard] = useState<Card | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [shipRows, setShipRows] = useState<Ship[]>([]);
  const [loadError, setLoadError] = useState(false);

  const [company, setCompany] = useState<Company>('PSA');
  const [manualId, setManualId] = useState<number | null>(null); // a tier you tapped yourself

  const [raw, setRaw] = useState('');
  const [fee, setFee] = useState('');
  const [shipCost, setShipCost] = useState('');
  const [cards, setCards] = useState('1');
  const [high, setHigh] = useState('');
  const [low, setLow] = useState('');
  const [chance, setChance] = useState(50);

  // Card (if opened from a card page)
  useEffect(() => {
    if (!cardId) return;
    supabase
      .from('card_search')
      .select('name, number, set_name, image_url, price_eur')
      .eq('id', cardId)
      .single()
      .then(({ data }) => {
        if (!data) return;
        setCard(data as Card);
        if (data.price_eur != null) setRaw(String(data.price_eur));
      });
  }, [cardId]);

  // Grading prices and shipping
  useEffect(() => {
    Promise.all([
      supabase.from('grading_services').select('*').eq('active', true).order('fee_eur'),
      supabase.from('grading_shipping').select('*').eq('from_country', COUNTRY),
    ]).then(([s, sh]) => {
      if (s.error || sh.error) setLoadError(true);
      setServices((s.data ?? []).map((r: any) => ({ ...r, fee_eur: Number(r.fee_eur), max_value_eur: r.max_value_eur == null ? null : Number(r.max_value_eur) })));
      setShipRows((sh.data ?? []).map((r: any) => ({ ...r, send_eur: r.send_eur == null ? null : Number(r.send_eur), return_eur: r.return_eur == null ? null : Number(r.return_eur) })));
    });
  }, []);

  // ---- Inputs as numbers ----
  const rawN = parseEuro(raw);
  const feeN = parseEuro(fee);
  const shipInput = parseEuro(shipCost);
  const highN = parseEuro(high);
  const lowInput = parseEuro(low);
  const cardsN = Math.max(1, parseInt(cards, 10) || 1);

  // The value you'd declare: what it's worth graded, or raw if you haven't said yet
  const declared = [highN, rawN].find((n) => n != null && !Number.isNaN(n)) ?? 0;

  // ---- Pick the service tier ----
  const companyServices = useMemo(() => services.filter((s) => s.company === company), [services, company]);

  const autoPick = useMemo(() => {
    const fits = companyServices.find(
      (s) => (s.max_value_eur == null || s.max_value_eur >= declared) && s.min_cards <= cardsN,
    );
    return fits ?? companyServices[companyServices.length - 1] ?? null;
  }, [companyServices, declared, cardsN]);

  const picked = companyServices.find((s) => s.id === manualId) ?? autoPick;
  const ship = shipRows.find((r) => r.company === company) ?? null;

  // Fill the fee and shipping whenever the tier, company or card count changes.
  // You can still type over them afterwards.
  useEffect(() => {
    if (company === 'OTHER') return;
    setFee(picked ? picked.fee_eur.toFixed(2) : '');
    if (ship && (ship.send_eur != null || ship.return_eur != null)) {
      const total = (ship.send_eur ?? 0) + (ship.return_eur ?? 0);
      setShipCost((total / cardsN).toFixed(2));
    } else {
      setShipCost('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company, picked?.id, ship?.company, cardsN]);

  function pickCompany(c: Company) {
    setCompany(c);
    setManualId(null);
    if (c === 'OTHER') {
      setFee('');
      setShipCost('');
    }
  }

  // ---- The maths ----
  const invalid = [rawN, feeN, highN, lowInput, shipInput].some((n) => Number.isNaN(n as number));
  const ready = !invalid && rawN != null && feeN != null && highN != null;

  let result: null | {
    cost: number;
    expected: number;
    gain: number;
    best: number;
    worst: number;
    breakEven: number;
    verdict: 'WORTH GRADING' | 'BORDERLINE' | 'KEEP IT RAW';
  } = null;

  if (ready) {
    const lowN = lowInput ?? rawN!;
    const p = chance / 100;
    const cost = feeN! + (shipInput ?? 0);
    const expected = p * highN! + (1 - p) * lowN;
    const gain = expected - cost - rawN!;
    const margin = Math.max(5, rawN! * 0.1);
    result = {
      cost,
      expected,
      gain,
      best: highN! - cost - rawN!,
      worst: lowN - cost - rawN!,
      breakEven: rawN! + cost,
      verdict: gain > margin ? 'WORTH GRADING' : gain >= -margin ? 'BORDERLINE' : 'KEEP IT RAW',
    };
  }

  const verdictColor =
    result?.verdict === 'WORTH GRADING' ? colors.mint : result?.verdict === 'BORDERLINE' ? colors.yellow : colors.pinkText;

  // ---- Little info lines under the tier ----
  const tierWarnings: string[] = [];
  if (picked && picked.max_value_eur != null && declared > picked.max_value_eur)
    tierWarnings.push(`${picked.service} only covers cards up to ${euro(picked.max_value_eur)}.`);
  if (picked && cardsN < picked.min_cards) tierWarnings.push(`${picked.service} needs at least ${picked.min_cards} cards.`);

  const checkedOn = [picked?.checked_on, ship?.checked_on].filter(Boolean).sort()[0];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {card && (
        <View style={styles.cardRow}>
          <Image source={thumbUrl(card.image_url)} style={styles.thumb} contentFit="contain" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardName} numberOfLines={1}>{card.name}</Text>
            <Text style={styles.cardMeta} numberOfLines={1}>
              {card.set_name} · {card.number}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>GRADING COMPANY</Text>
        <View style={styles.chips}>
          {COMPANIES.map((c) => (
            <Pressable key={c} onPress={() => pickCompany(c)} style={[styles.chip, company === c && styles.chipActive]}>
              <Text style={[styles.chipText, company === c && styles.chipTextActive]}>{c}</Text>
            </Pressable>
          ))}
        </View>

        {company !== 'OTHER' && companyServices.length > 0 && (
          <>
            <Text style={styles.label}>SERVICE LEVEL</Text>
            <View style={styles.chips}>
              {companyServices.map((s) => {
                const active = picked?.id === s.id;
                return (
                  <Pressable key={s.id} onPress={() => setManualId(s.id)} style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {s.service} {euro(s.fee_eur)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {picked && (
              <Text style={styles.hint}>
                {manualId == null ? 'Cheapest tier for this card. ' : ''}
                {picked.max_value_eur != null ? `Cards up to ${euro(picked.max_value_eur)}. ` : ''}
                {picked.turnaround ? `${picked.turnaround}. ` : ''}
                {picked.notes ?? ''}
              </Text>
            )}
            {tierWarnings.map((w) => (
              <Text key={w} style={styles.warn}>{w}</Text>
            ))}
          </>
        )}

        {loadError && <Text style={styles.warn}>Couldn't load grading prices. Enter them yourself below.</Text>}

        <Field label="CARDS IN SUBMISSION" value={cards} onChange={setCards} placeholder="1" integer />
        <Field label="GRADING FEE PER CARD (€)" value={fee} onChange={setFee} placeholder="Check the grader's current fees" />
        <Field label="SHIPPING PER CARD (€)" value={shipCost} onChange={setShipCost} placeholder="Optional" />

        {company !== 'OTHER' && ship && (
          <Text style={styles.hint}>
            From Ireland: {ship.send_eur != null ? `${euro(ship.send_eur)} to send` : 'sending cost unknown'},{' '}
            {ship.return_eur != null ? `${euro(ship.return_eur)} to return` : 'return cost not published, so add it yourself'}
            {cardsN > 1 ? `, split over ${cardsN} cards` : ''}. {ship.notes ?? ''}
          </Text>
        )}
        {checkedOn && company !== 'OTHER' && (
          <Text style={styles.checked}>Prices checked {niceDate(checkedOn)}. Always confirm on the grader's site.</Text>
        )}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>VALUES</Text>
        <Field label="RAW VALUE NOW (€)" value={raw} onChange={setRaw} placeholder="e.g. 40" />
        <Field label="IF IT GETS THE GRADE YOU HOPE (€)" value={high} onChange={setHigh} placeholder="e.g. what a 10 sells for" />
        <Field label="IF IT GRADES LOWER (€)" value={low} onChange={setLow} placeholder="Optional, defaults to raw value" />

        <Text style={styles.label}>CHANCE OF THAT TOP GRADE</Text>
        <View style={styles.stepper}>
          <Pressable style={styles.square} onPress={() => setChance(Math.max(0, chance - 10))} accessibilityLabel="Lower chance">
            <Text style={styles.squareText}>-</Text>
          </Pressable>
          <Text style={styles.chance}>{chance}%</Text>
          <Pressable style={styles.square} onPress={() => setChance(Math.min(100, chance + 10))} accessibilityLabel="Higher chance">
            <Text style={styles.squareText}>+</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.result, result && { borderColor: verdictColor }]}>
        {invalid ? (
          <Text style={styles.waiting}>Prices should be numbers, like 54.99 or 54,99.</Text>
        ) : !result ? (
          <Text style={styles.waiting}>Fill in the grading fee, raw value and top-grade value to see the verdict.</Text>
        ) : (
          <>
            <Text style={[styles.verdict, { color: verdictColor }]}>{result.verdict}</Text>
            <Line label="Cost to grade (per card)" value={euro(result.cost)} />
            <Line label="Expected graded value" value={euro(result.expected)} />
            <Line
              label="Expected gain vs selling raw"
              value={signed(result.gain)}
              color={result.gain >= 0 ? colors.mint : colors.pinkText}
            />
            <Line label="Best case" value={signed(result.best)} color={result.best >= 0 ? colors.mint : colors.pinkText} />
            <Line label="Worst case" value={signed(result.worst)} color={result.worst >= 0 ? colors.mint : colors.pinkText} />
            <Line label="Break-even graded value" value={euro(result.breakEven)} />
          </>
        )}
      </View>

      <Text style={styles.note}>
        These are estimates. Fees, tiers and shipping change often, so check the grader's site and recent sold prices for
        graded copies before sending anything off.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 14 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 72, backgroundColor: colors.ink },
  cardName: { fontFamily: fonts.mono, fontSize: 28, color: colors.cream },
  cardMeta: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  panel: {
    gap: 12,
    padding: 14,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
  },
  panelTitle: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText },
  label: { fontFamily: fonts.pixel, fontSize: 9, color: colors.lavender },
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
  hint: { fontFamily: fonts.mono, fontSize: 17, color: colors.lavender },
  warn: { fontFamily: fonts.mono, fontSize: 17, color: colors.yellow },
  checked: { fontFamily: fonts.mono, fontSize: 16, color: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    minWidth: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: colors.bg,
    borderWidth: 3,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.mint, borderColor: colors.cream },
  chipText: { fontFamily: fonts.mono, fontSize: 20, color: colors.cream },
  chipTextActive: { color: colors.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  square: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
  },
  squareText: { fontFamily: fonts.pixel, fontSize: 14, color: colors.cream },
  chance: { fontFamily: fonts.mono, fontSize: 32, color: colors.cream, minWidth: 64, textAlign: 'center' },
  result: { gap: 8, padding: 16, backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.border },
  waiting: { fontFamily: fonts.mono, fontSize: 19, color: colors.lavender },
  verdict: { fontFamily: fonts.pixel, fontSize: 16, marginBottom: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineLabel: { fontFamily: fonts.mono, fontSize: 19, color: colors.lavender, flex: 1 },
  lineValue: { fontFamily: fonts.mono, fontSize: 21, color: colors.cream },
  note: { fontFamily: fonts.mono, fontSize: 16, color: colors.border },
});