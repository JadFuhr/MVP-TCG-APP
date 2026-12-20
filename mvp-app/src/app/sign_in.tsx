import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RetroButton } from '../components/RetroButton';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../lib/theme';

export default function SignIn() {
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isSignUp = mode === 'signUp';

  async function submit() {
    setMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = username.trim();

    if (!cleanEmail || password.length < 6) {
      setMessage('Enter your email and a password of at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (isSignUp) {
        if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanName)) {
          setMessage('Usernames are 3–20 letters, numbers or underscores.');
          return;
        }

        const { data: available, error: checkError } = await supabase.rpc('username_available', {
          name: cleanName,
        });
        if (checkError) throw checkError;
        if (!available) {
          setMessage('That username is taken.');
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { username: cleanName } },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage('Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
      }
    } catch (err: any) {
      setMessage(err.message ?? 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Image
            source={require('../../assets/images/splash-icon.png')}
            style={styles.mascot}
            contentFit="contain"
            accessibilityLabel="Packrat, the app's mascot, holding a booster pack"
          />
          <Text style={styles.title}>PACKRAT TCG</Text>
          <Text style={styles.subtitle}>{isSignUp ? 'Start your collection' : 'Welcome back, collector'}</Text>

          <View style={styles.panel}>
            {isSignUp && (
              <View style={styles.field}>
                <Text style={styles.label}>USERNAME</Text>
                <TextInput
                  style={styles.input}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="e.g. jad_collects"
                  placeholderTextColor={colors.border}
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>EMAIL</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={colors.border}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>PASSWORD</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                placeholder="At least 6 characters"
                placeholderTextColor={colors.border}
              />
            </View>

            {message && <Text style={styles.message}>{message}</Text>}

            {busy ? (
              <ActivityIndicator color={colors.mint} style={{ marginVertical: 14 }} />
            ) : (
              <RetroButton label={isSignUp ? 'CREATE ACCOUNT' : 'SIGN IN'} onPress={submit} />
            )}
          </View>

          <Pressable
            style={styles.switch}
            hitSlop={8}
            onPress={() => {
              setMode(isSignUp ? 'signIn' : 'signUp');
              setMessage(null);
            }}
          >
            <Text style={styles.switchText}>
              {isSignUp ? 'Already have an account? SIGN IN >' : 'New here? CREATE AN ACCOUNT >'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 10 },
  mascot: { width: 128, height: 128, alignSelf: 'center' },
  title: { fontFamily: fonts.pixel, fontSize: 20, color: colors.cream, textAlign: 'center', marginTop: 8 },
  subtitle: { fontFamily: fonts.mono, fontSize: 22, color: colors.lavender, textAlign: 'center', marginBottom: 12 },
  panel: {
    gap: 14,
    padding: 16,
    backgroundColor: colors.panel,
    borderWidth: 3,
    borderColor: colors.ink,
    borderRightWidth: 6,
    borderBottomWidth: 6,
  },
  field: { gap: 6 },
  label: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText },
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
  message: { fontFamily: fonts.mono, fontSize: 19, color: colors.pinkText },
  switch: { alignItems: 'center', paddingVertical: 14 },
  switchText: { fontFamily: fonts.mono, fontSize: 20, color: colors.mint },
});