import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RetroButton } from '../../components/RetroButton';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { colors, fonts } from '../../lib/theme';

export default function MeTab() {
  const { session } = useAuth();
  const [username, setUsername] = useState<string | null>(null);
  const [badgeCount, setBadgeCount] = useState<number | null>(null);

  // Reload on focus, so a changed username or new badges show straight away
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      supabase
        .from('profiles')
        .select('username')
        .eq('id', session.user.id)
        .single()
        .then(({ data }) => setUsername(data?.username ?? null));
      supabase
        .from('user_badges')
        .select('badge_id', { count: 'exact', head: true })
        .then(({ count }) => setBadgeCount(count ?? 0));
    }, [session])
  );

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <Text style={styles.heading}>PLAYER</Text>

      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(username ?? '?').slice(0, 2).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>@{username ?? '...'}</Text>
          <Text style={styles.email} numberOfLines={1}>{session?.user.email}</Text>
          {badgeCount !== null && (
            <Text style={styles.badges}>
              {badgeCount} {badgeCount === 1 ? 'BADGE' : 'BADGES'}
            </Text>
          )}
        </View>
      </View>

      <View style={{ gap: 14 }}>
        <RetroButton label="SETTINGS" variant="secondary" onPress={() => router.push('/settings')} />
        <RetroButton label="MY COLLECTION" variant = "secondary" onPress={() => router.push('/collection')} />
        <RetroButton label="BADGES" variant="secondary" onPress={() => router.push('/badges')} />
        <RetroButton label="SEALED PRODUCTS" variant="secondary" onPress={() => router.push('/sealed')} />
        <RetroButton label="FRIENDS" variant="secondary" onPress={() => router.push('/friends')} />
        <RetroButton label="SIGN OUT" variant="secondary" onPress={() => supabase.auth.signOut()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  heading: { fontFamily: fonts.pixel, fontSize: 16, color: colors.cream, marginTop: 16, marginBottom: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    padding: 14,
    marginBottom: 24,
  },
  avatar: {
    width: 56,
    height: 56,
    backgroundColor: colors.mint,
    borderWidth: 3,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.pixel, fontSize: 14, color: colors.ink },
  name: { fontFamily: fonts.mono, fontSize: 28, color: colors.cream },
  email: { fontFamily: fonts.mono, fontSize: 18, color: colors.lavender },
  badges: { fontFamily: fonts.pixel, fontSize: 9, color: colors.yellow, marginTop: 4 },
});