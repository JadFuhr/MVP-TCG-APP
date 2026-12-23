import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RetroButton } from '../../components/RetroButton';
import { parseEuro, SEALED_TYPES, SealedType } from '../../lib/sealed';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

export default function SealedEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;

  const [loaded, setLoaded] = useState(!editing);
  const [name, setName] = useState('');
  const [type, setType] = useState<SealedType>('booster_box');
  const [qty, setQty] = useState(1);
  const [paid, setPaid] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // When editing, fill the form with the saved values
  useEffect(() => {
    if (!id) return;
    supabase
      .from('sealed_items')
      .select('name, product_type, quantity, purchase_price_eur, current_value_eur')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          setMessage(error?.message ?? 'Could not load this item.');
        } else {
          setName(data.name);
          setType(data.product_type);
          setQty(data.quantity);
          setPaid(data.purchase_price_eur != null ? String(data.purchase_price_eur) : '');
          setValue(data.current_value_eur != null ? String(data.current_value_eur) : '');
        }
        setLoaded(true);
      });
  }, [id]);

  async function save() {
    setMessage(null);
    const cleanName = name.trim();
    const paidNum = parseEuro(paid);
    const valueNum = parseEuro(value);

    if (!cleanName) {
      setMessage('Give it a name, e.g. "Surging Sparks booster box".');
      return;
    }
    if (Number.isNaN(paidNum) || Number.isNaN(valueNum)) {
      setMessage('Prices should be numbers, like 54.99 or 54,99.');
      return;
    }

    const row = {
      name: cleanName,
      product_type: type,
      quantity: qty,
      purchase_price_eur: paidNum,
      current_value_eur: valueNum,
    };

    setSaving(true);
    const { error } = editing
      ? await supabase.from('sealed_items').update({ ...row, updated_at: new Date().toISOString() }).eq('id', id!)
      : await supabase.from('sealed_items').insert(row);
    setSaving(false);

    if (error) {
      setMessage(error.message);
      return;
    }
    router.back();
  }

  function confirmDelete() {
    Alert.alert('Remove this item?', `${name.trim() || 'This item'} will be removed from your stash.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('sealed_items').delete().eq('id', id!);
          if (error) Alert.alert('Could not remove', error.message);
          else router.back();
        },
      },
    ]);
  }

  if (!loaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: editing ? 'EDIT SEALED' : 'ADD SEALED' }} />

      <View style={styles.panel}>
        <Text style={styles.label}>NAME</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Surging Sparks booster box"
          placeholderTextColor={colors.border}
          maxLength={80}
        />

        <Text style={styles.label}>TYPE</Text>
        <View style={styles.chips}>
          {SEALED_TYPES.map((t) => (
            <Pressable key={t.key} onPress={() => setType(t.key)} style={[styles.chip, type === t.key && styles.chipActive]}>
              <Text style={[styles.chipText, type === t.key && styles.chipTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>QUANTITY</Text>
        <View style={styles.stepper}>
          <Pressable style={styles.square} onPress={() => setQty(Math.max(1, qty - 1))} accessibilityLabel="Fewer">
            <Text style={styles.squareText}>-</Text>
          </Pressable>
          <Text style={styles.qty}>{qty}</Text>
          <Pressable style={styles.square} onPress={() => setQty(qty + 1)} accessibilityLabel="More">
            <Text style={styles.squareText}>+</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>PAID EACH (€)</Text>
        <TextInput
          style={styles.input}
          value={paid}
          onChangeText={setPaid}
          keyboardType="decimal-pad"
          placeholder="Optional, e.g. 54.99"
          placeholderTextColor={colors.border}
        />

        <Text style={styles.label}>WORTH NOW EACH (€)</Text>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={setValue}
          keyboardType="decimal-pad"
          placeholder="Optional, check Cardmarket"
          placeholderTextColor={colors.border}
        />

        {message && <Text style={styles.message}>{message}</Text>}

        <View style={{ marginTop: 6 }}>
          <RetroButton label={saving ? 'SAVING...' : editing ? 'SAVE CHANGES' : 'ADD TO STASH'} onPress={save} disabled={saving} />
        </View>
      </View>

      {editing && <RetroButton label="REMOVE FROM STASH" variant="secondary" onPress={confirmDelete} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  container: { padding: 16, paddingBottom: 40, gap: 16 },
  panel: {
    gap: 10,
    padding: 14,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
  },
  label: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText, marginTop: 4 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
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
  qty: { fontFamily: fonts.mono, fontSize: 32, color: colors.cream, minWidth: 28, textAlign: 'center' },
  message: { fontFamily: fonts.mono, fontSize: 19, color: colors.pinkText },
});