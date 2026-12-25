import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

type FriendRow = {
  friendship_id: string;
  user_id: string;
  username: string;
  direction: 'friend' | 'incoming' | 'outgoing';
  since: string;
};

type Found = { id: string; username: string };

function SmallButton({
  label,
  onPress,
  tone = 'cream',
  disabled,
}: {
  label: string;
  onPress: () => void;
  tone?: 'mint' | 'pink' | 'cream';
  disabled?: boolean;
}) {
  const bg = tone === 'mint' ? colors.mint : tone === 'pink' ? colors.pink : colors.cream;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.small,
        { backgroundColor: bg, opacity: disabled ? 0.5 : 1 },
        pressed && !disabled && { transform: [{ translateX: 2 }, { translateY: 2 }] },
      ]}
    >
      <Text style={styles.smallText}>{label}</Text>
    </Pressable>
  );
}

// Tap a name to open their profile
function UserName({ username }: { username: string }) {
  return (
    <Pressable
      style={{ flex: 1 }}
      hitSlop={6}
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/user/[username]' as any, params: { username } })}
    >
      <Text style={styles.name} numberOfLines={1}>@{username}</Text>
    </Pressable>
  );
}

export default function Friends() {
  const [me, setMe] = useState<string | null>(null);
  const [rows, setRows] = useState<FriendRow[]>([]);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession();
    setMe(s.session?.user.id ?? null);
    const { data, error } = await supabase.rpc('list_friends');
    if (error) setMessage(error.message);
    setRows((data as FriendRow[]) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Search usernames as you type
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setFound([]);
      return;
    }
    const timer = setTimeout(async () => {
      let request = supabase
        .from('profiles')
        .select('id, username')
        .ilike('username', `%${text.replace(/[\\%_]/g, '\\$&')}%`)
        .not('username', 'is', null)
        .order('username')
        .limit(20);
      if (me) request = request.neq('id', me);
      const { data } = await request;
      setFound((data as Found[]) ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, me]);

  const byUser = new Map(rows.map((r) => [r.user_id, r]));
  const incoming = rows.filter((r) => r.direction === 'incoming');
  const friends = rows.filter((r) => r.direction === 'friend');
  const outgoing = rows.filter((r) => r.direction === 'outgoing');

  async function run(action: () => PromiseLike<{ error: { message: string } | null; data?: unknown }>) {
    setBusy(true);
    setMessage(null);
    const { error, data } = await action();
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return null;
    }
    await load();
    return data;
  }

  async function add(username: string) {
    const result = await run(() => supabase.rpc('send_friend_request', { p_username: username }));
    if (result === 'sent') setMessage(`Request sent to @${username}`);
    else if (result === 'accepted') setMessage(`You're now friends with @${username}`);
    else if (result === 'already_sent') setMessage(`You already asked @${username}`);
    else if (result === 'already_friends') setMessage(`You're already friends with @${username}`);
  }

  function respond(row: FriendRow, accept: boolean) {
    run(() => supabase.rpc('respond_friend_request', { p_id: row.friendship_id, p_accept: accept })).then(() => {
      if (accept) setMessage(`You're now friends with @${row.username}`);
    });
  }

  function remove(row: FriendRow) {
    const isFriend = row.direction === 'friend';
    Alert.alert(
      isFriend ? 'Remove friend?' : 'Cancel request?',
      isFriend ? `@${row.username} won't see your friends-only collection any more.` : `@${row.username}`,
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: isFriend ? 'Remove' : 'Cancel request',
          style: 'destructive',
          onPress: () => run(() => supabase.rpc('remove_friend', { p_other: row.user_id })),
        },
      ]
    );
  }

  function actionFor(user: Found) {
    const r = byUser.get(user.id);
    if (!r) return <SmallButton label="ADD" tone="mint" onPress={() => add(user.username)} disabled={busy} />;
    if (r.direction === 'friend') return <Text style={styles.tag}>FRIENDS</Text>;
    if (r.direction === 'outgoing') return <Text style={styles.tag}>SENT</Text>;
    return <SmallButton label="ACCEPT" tone="mint" onPress={() => respond(r, true)} disabled={busy} />;
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>FIND COLLECTORS</Text>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="Search by username"
          placeholderTextColor={colors.border}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {query.trim().length >= 2 && found.length === 0 && <Text style={styles.muted}>No collectors found</Text>}
        {found.map((u) => (
          <View key={u.id} style={styles.row}>
            <UserName username={u.username} />
            {actionFor(u)}
          </View>
        ))}
      </View>

      {message && <Text style={styles.message}>{message}</Text>}

      {incoming.length > 0 && (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>REQUESTS ({incoming.length})</Text>
          {incoming.map((r) => (
            <View key={r.friendship_id} style={styles.row}>
              <UserName username={r.username} />
              <View style={styles.actions}>
                <SmallButton label="ACCEPT" tone="mint" onPress={() => respond(r, true)} disabled={busy} />
                <SmallButton label="NO" tone="pink" onPress={() => respond(r, false)} disabled={busy} />
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>FRIENDS ({friends.length})</Text>
        {friends.length === 0 && <Text style={styles.muted}>Search for a username above to add your first friend.</Text>}
        {friends.map((r) => (
          <View key={r.friendship_id} style={styles.row}>
            <UserName username={r.username} />
            <SmallButton label="REMOVE" onPress={() => remove(r)} disabled={busy} />
          </View>
        ))}
      </View>

      {outgoing.length > 0 && (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>SENT ({outgoing.length})</Text>
          {outgoing.map((r) => (
            <View key={r.friendship_id} style={styles.row}>
              <UserName username={r.username} />
              <SmallButton label="CANCEL" onPress={() => remove(r)} disabled={busy} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 14 },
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
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
  name: { fontFamily: fonts.mono, fontSize: 24, color: colors.cream, textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', gap: 8 },
  muted: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  message: { fontFamily: fonts.mono, fontSize: 19, color: colors.yellow },
  tag: { fontFamily: fonts.pixel, fontSize: 9, color: colors.mint },
  small: {
    minHeight: 36,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.ink,
  },
  smallText: { fontFamily: fonts.pixel, fontSize: 9, color: colors.ink },
});