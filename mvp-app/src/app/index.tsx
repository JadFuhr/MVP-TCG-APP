import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

export default function Home() {
  const { session } = useAuth();
  const [username, setUsername] = useState<string | null>(null);
  const [cardCount, setCardCount] = useState<number | null>(null);

  useEffect(() => {
    if (!session) return;

    supabase
      .from('profiles')
      .select('username')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => setUsername(data?.username ?? null));

    supabase
      .from('cards')
      .select('*', { count: 'exact', head: true })
      .then(({ count }) => setCardCount(count));
  }, [session]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}>
        <Text style={{ fontSize: 24, fontWeight: '700' }}>
          {username ? `Hi, @${username}` : 'Loading...'}
        </Text>
        <Text style={{ fontSize: 16, color: '#444' }}>
          {cardCount !== null ? `${cardCount.toLocaleString()} cards ready to collect` : ' '}
        </Text>

        <Pressable
          onPress={() => router.push('/collection')}
          style={{ marginTop: 24, width: 220, paddingVertical: 14, borderRadius: 10, backgroundColor: '#222', alignItems: 'center' }}
        >
          <Text style={{ fontSize: 16, color: '#fff', fontWeight: '600' }}>My collection</Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/search')}
          style={{ width: 220, paddingVertical: 14, borderRadius: 10, borderWidth: 1, borderColor: '#222', alignItems: 'center' }}
        >
          <Text style={{ fontSize: 16, fontWeight: '600' }}>Search cards</Text>
        </Pressable>

        <Pressable
          onPress={() => supabase.auth.signOut()}
          style={{ marginTop: 12, paddingVertical: 10, paddingHorizontal: 20 }}
        >
          <Text style={{ fontSize: 15, color: '#666' }}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}