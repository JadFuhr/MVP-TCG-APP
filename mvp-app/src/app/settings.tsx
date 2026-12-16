import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RetroButton } from '../components/RetroButton';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

type Visibility = 'public' | 'friends' | 'private';

const VISIBILITY: { key: Visibility; label: string; hint: string }[] = [
  { key: 'public', label: 'PUBLIC', hint: 'Anyone signed in can see your binders.' },
  { key: 'friends', label: 'FRIENDS', hint: 'Only your friends can see your binders.' },
  { key: 'private', label: 'PRIVATE', hint: 'Only you can see your binders.' },
];

// Wrap a CSV value in quotes if it contains a comma, quote or new line
function csvCell(value: unknown) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function Settings() {
  const { session } = useAuth();
  const userId = session?.user.id;

  const [loaded, setLoaded] = useState(false);
  const [username, setUsername] = useState('');
  const [savedName, setSavedName] = useState('');
  const [nameMsg, setNameMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [visibility, setVisibility] = useState<Visibility>('friends');
  const [hideValue, setHideValue] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from('profiles')
      .select('username, visibility, hide_value')
      .eq('id', userId)
      .single()
      .then(({ data }) => {
        if (data) {
          setUsername(data.username);
          setSavedName(data.username);
          setVisibility(data.visibility);
          setHideValue(data.hide_value);
        }
        setLoaded(true);
      });
  }, [userId]);

  async function saveUsername() {
    const name = username.trim();
    setNameMsg(null);
    if (!userId || name === savedName) return;

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(name)) {
      setNameMsg({ text: 'Use 3–20 letters, numbers or underscores.', ok: false });
      return;
    }

    // Changing only capital letters of your own name is always allowed
    if (name.toLowerCase() !== savedName.toLowerCase()) {
      const { data: available } = await supabase.rpc('username_available', { name });
      if (!available) {
        setNameMsg({ text: 'That username is taken.', ok: false });
        return;
      }
    }

    const { error } = await supabase.from('profiles').update({ username: name }).eq('id', userId);
    if (error) {
      setNameMsg({ text: error.code === '23505' ? 'That username is taken.' : error.message, ok: false });
      return;
    }
    setSavedName(name);
    setNameMsg({ text: 'Saved!', ok: true });
  }

  async function savePrivacy(change: { visibility?: Visibility; hide_value?: boolean }) {
    if (!userId) return;
    if (change.visibility) setVisibility(change.visibility);
    if (change.hide_value !== undefined) setHideValue(change.hide_value);
    const { error } = await supabase.from('profiles').update(change).eq('id', userId);
    if (error) Alert.alert('Could not save', error.message);
  }

  async function exportCsv() {
    setExporting(true);
    try {
      // Fetch in pages of 1,000, the most Supabase returns per request
      const rows: any[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('collection_items_valued')
          .select('name, set_name, number, official_count, variant, condition, language, quantity, unit_price_eur, added_at')
          .order('added_at')
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }

      const header = [
        'Name',
        'Set',
        'Number',
        'Set size',
        'Variant',
        'Condition',
        'Language',
        'Quantity',
        'Price each (EUR)',
        'Value (EUR)',
        'Added',
      ];
      const lines = rows.map((r) =>
        [
          r.name,
          r.set_name,
          r.number,
          r.official_count ?? '',
          r.variant,
          r.condition,
          r.language,
          r.quantity,
          r.unit_price_eur ?? '',
          r.unit_price_eur != null ? (r.quantity * Number(r.unit_price_eur)).toFixed(2) : '',
          String(r.added_at ?? '').slice(0, 10),
        ]
          .map(csvCell)
          .join(',')
      );
      const csv = [header.join(','), ...lines].join('\n');

      const file = new File(Paths.cache, `collection-${new Date().toISOString().slice(0, 10)}.csv`);
      if (file.exists) file.delete();
      file.create();
      file.write(csv);

      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export collection' });
    } catch (err: any) {
      Alert.alert('Export failed', err?.message ?? String(err));
    } finally {
      setExporting(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, binders and collection. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: deleteAccount },
      ]
    );
  }

  async function deleteAccount() {
    setDeleting(true);
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) {
      setDeleting(false);
      Alert.alert('Could not delete account', error.message);
      return;
    }
    await supabase.auth.signOut(); // returns you to the sign-in screen
  }

  if (!loaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  const visHint = VISIBILITY.find((v) => v.key === visibility)?.hint;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>USERNAME</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={(t) => {
            setUsername(t);
            setNameMsg(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {nameMsg && (
          <Text style={[styles.message, { color: nameMsg.ok ? colors.mint : colors.pinkText }]}>{nameMsg.text}</Text>
        )}
        <RetroButton label="SAVE USERNAME" onPress={saveUsername} disabled={username.trim() === savedName} />
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>PRIVACY</Text>
        <View style={styles.chips}>
          {VISIBILITY.map((v) => (
            <Pressable
              key={v.key}
              onPress={() => savePrivacy({ visibility: v.key })}
              style={[styles.chip, visibility === v.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, visibility === v.key && styles.chipTextActive]}>{v.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>{visHint}</Text>

        <Pressable
          onPress={() => savePrivacy({ hide_value: !hideValue })}
          style={[styles.toggle, hideValue && styles.chipActive]}
        >
          <Text style={[styles.chipText, hideValue && styles.chipTextActive]}>
            HIDE COLLECTION VALUE: {hideValue ? 'ON' : 'OFF'}
          </Text>
        </Pressable>
        <Text style={styles.hint}>When on, other people never see what your collection is worth.</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>YOUR DATA</Text>
        <Text style={styles.hint}>Download your whole collection as a spreadsheet (CSV). It's your data, always.</Text>
        <RetroButton
          label={exporting ? 'EXPORTING...' : 'EXPORT COLLECTION'}
          onPress={exportCsv}
          variant="secondary"
          disabled={exporting}
        />
      </View>

      <View style={[styles.panel, styles.danger]}>
        <Text style={styles.panelTitle}>DELETE ACCOUNT</Text>
        <Text style={styles.hint}>Removes your account, binders and collection for good.</Text>
        <RetroButton
          label={deleting ? 'DELETING...' : 'DELETE MY ACCOUNT'}
          onPress={confirmDelete}
          disabled={deleting}
        />
      </View>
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
  danger: { borderColor: colors.pink },
  panelTitle: { fontFamily: fonts.pixel, fontSize: 10, color: colors.pinkText },
  input: {
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.border,
    color: colors.cream,
    fontFamily: fonts.mono,
    fontSize: 24,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  message: { fontFamily: fonts.mono, fontSize: 19 },
  hint: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  chipActive: { backgroundColor: colors.mint, borderColor: colors.cream },
  chipText: { fontFamily: fonts.mono, fontSize: 20, color: colors.cream },
  chipTextActive: { color: colors.ink },
  toggle: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    marginTop: 6,
  },
});