import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { supabase } from '../lib/supabase';

export default function Index() {
  const [status, setStatus] = useState('Connecting...');
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;

  useEffect(() => {
    supabase
      .from('sets')
      .select('name')
      .then(({ data, error }) => {
        if (error) {
          setStatus(`Error: ${error.message.slice(0, 150)}`);
        } else {
          setStatus(`Connected! Found: ${data.map((s) => s.name).join(', ')}`);
        }
      });
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 }}>
      <Text style={{ fontSize: 14, textAlign: 'center' }}>Using: {url}</Text>
      <Text style={{ fontSize: 18, textAlign: 'center' }}>{status}</Text>
    </View>
  );
}