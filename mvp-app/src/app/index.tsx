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
          onPress={() => supabase.auth.signOut()}
          style={{ marginTop: 24, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10, borderWidth: 1, borderColor: '#ccc' }}
        >
          <Text style={{ fontSize: 16 }}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}