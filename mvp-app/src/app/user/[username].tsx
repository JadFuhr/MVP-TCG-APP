import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PixelBar } from '../../components/PixelBar';
import { RetroButton } from '../../components/RetroButton';
import { DEX_TOTAL } from '../../lib/dex';
import { euro } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

type SetRow = { set_id: string; name: string; series: string | null; owned: number; total: number };

type Profile = {
  id: string;
  username: string;
  bio: string | null;
  visibility: 'public' | 'friends' | 'private' | string;
  relationship: 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';
  friendship_id: string | null;
  can_view: boolean;
  cards?: number;
  unique_cards?: number;
  species?: number;
  badges?: number;
  value?: number | null;
  sets?: SetRow[];
};

const VISIBILITY: Record<string, string> = { public: 'PUBLIC', friends: 'FRIENDS ONLY', private: 'PRIVATE' };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function UserProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!username) return;
    const { data, error } = await supabase.rpc('get_profile', { p_username: username });
    if (error) {
      setError(error.message);
      return;
    }
    if (!data) {
      setNotFound(true);
      return;
    }
    setProfile(data as Profile);
  }, [username]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    const { error } = await action();
    setBusy(false);
    if (error) Alert.alert('Something went wrong', error.message);
    await load();
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }
  if (notFound) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>No collector called @{username}</Text>
      </View>
    );
  }
  if (!profile) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  const p = profile;

  function friendButton() {
    switch (p.relationship) {
      case 'self':
        return <Text style={styles.note}>This is your profile. Change privacy in Settings.</Text>;
      case 'friend':
        return <Text style={styles.friendTag}>FRIENDS ✓</Text>;
      case 'outgoing':
        return (
          <RetroButton
            label="REQUEST SENT · CANCEL"
            variant="secondary"
            disabled={busy}
            onPress={() => run(() => supabase.rpc('remove_friend', { p_other: p.id }))}
          />
        );
      case 'incoming':
        return (
          <View style={styles.twoButtons}>
            <View style={{ flex: 1 }}>
              <RetroButton
                label="ACCEPT"
                disabled={busy}
                onPress={() =>
                  run(() => supabase.rpc('respond_friend_request', { p_id: p.friendship_id, p_accept: true }))
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <RetroButton
                label="DECLINE"
                variant="danger"
                disabled={busy}
                onPress={() =>
                  run(() => supabase.rpc('respond_friend_request', { p_id: p.friendship_id, p_accept: false }))
                }
              />
            </View>
          </View>
        );
      default:
        return (
          <RetroButton
            label="ADD FRIEND"
            disabled={busy}
            onPress={() => run(() => supabase.rpc('send_friend_request', { p_username: p.username }))}
          />
        );
    }
  }

  const sets = p.sets ?? [];

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: '' }} />

      <View style={styles.header}>
        <Text style={styles.username}>@{p.username}</Text>
        <Text style={styles.visibility}>{VISIBILITY[p.visibility] ?? p.visibility.toUpperCase()}</Text>
        {p.bio ? <Text style={styles.bio}>{p.bio}</Text> : null}
      </View>

      {friendButton()}

      {!p.can_view ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>COLLECTION LOCKED</Text>
          <Text style={styles.note}>
            {p.visibility === 'private'
              ? `@${p.username} keeps their collection private.`
              : `Only @${p.username}'s friends can see their collection.`}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.stats}>
            <Stat label="CARDS" value={String(p.cards ?? 0)} />
            <Stat label="UNIQUE" value={String(p.unique_cards ?? 0)} />
            <Stat label="POKÉDEX" value={`${p.species ?? 0}/${DEX_TOTAL}`} />
            <Stat label="BADGES" value={String(p.badges ?? 0)} />
          </View>
          <View style={styles.valueBox}>
            <Text style={styles.statLabel}>COLLECTION VALUE</Text>
            <Text style={styles.value}>{p.value == null ? 'HIDDEN' : euro(p.value)}</Text>
          </View>

          <View style={styles.panel}>
            <Text style={styles.panelTitle}>BINDERS ({sets.length})</Text>
            {sets.length === 0 && <Text style={styles.note}>No cards yet.</Text>}
            {sets.map((s) => (
              <Pressable
                key={s.set_id}
                style={({ pressed }) => [styles.setRow, pressed && { opacity: 0.7 }]}
                onPress={() =>
                  router.push({
                    pathname: '/view-binder' as any,
                    params: { userId: p.id, setId: s.set_id, username: p.username },
                  })
                }
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.setName} numberOfLines={1}>{s.name}</Text>
                  <PixelBar value={s.owned} total={s.total} />
                </View>
                <Text style={styles.setCount}>
                  {s.owned}/{s.total}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24 },
  errorText: { color: colors.pinkText, fontFamily: fonts.mono, fontSize: 20, textAlign: 'center' },
  container: { padding: 16, paddingBottom: 40, gap: 14 },
  header: { gap: 4 },
  username: { fontFamily: fonts.mono, fontSize: 38, color: colors.cream, lineHeight: 40 },
  visibility: { fontFamily: fonts.pixel, fontSize: 9, color: colors.lavender },
  bio: { fontFamily: fonts.mono, fontSize: 20, color: colors.cream, marginTop: 4 },
  note: { fontFamily: fonts.mono, fontSize: 19, color: colors.lavender },
  friendTag: { fontFamily: fonts.pixel, fontSize: 11, color: colors.mint },
  twoButtons: { flexDirection: 'row', gap: 10 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    padding: 12,
    gap: 4,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
  },
  statValue: { fontFamily: fonts.mono, fontSize: 32, color: colors.yellow },
  statLabel: { fontFamily: fonts.pixel, fontSize: 9, color: colors.lavender },
  valueBox: { padding: 12, gap: 4, backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.mint },
  value: { fontFamily: fonts.mono, fontSize: 36, color: colors.mint },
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
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  setName: { fontFamily: fonts.mono, fontSize: 22, color: colors.cream },
  setCount: { fontFamily: fonts.mono, fontSize: 20, color: colors.lavender },
});