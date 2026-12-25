import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p';
import { VT323_400Regular } from '@expo-google-fonts/vt323';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BadgeToaster } from '../components/BadgeToaster';
import { AuthProvider, useAuth } from '../lib/auth';
import { colors, fonts } from '../lib/theme';

function RootNavigator() {
  const { session, loading } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ PressStart2P_400Regular, VT323_400Regular });

  if (loading || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.mint} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.ink },
        headerTintColor: colors.cream,
        headerTitleStyle: { fontFamily: fonts.pixel, fontSize: 12 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="binder/[setId]" options={{ title: '' }} />
        <Stack.Screen name="card/[id]" options={{ title: '' }} />
        <Stack.Screen name="collection" options={{ title: 'COLLECTION' }} />
        <Stack.Screen name="pokedex" options={{ title: 'NATIONAL DEX' }} />
        <Stack.Screen name="settings" options={{ title: 'SETTINGS' }} />
        <Stack.Screen name="badges" options={{ title: 'BADGES' }} />
        <Stack.Screen name="sealed/index" options={{ title: 'SEALED' }} />
        <Stack.Screen name="sealed/edit" options={{ title: '' }} />
        <Stack.Screen name="grading" options={{ title: 'GRADING' }} />
        <Stack.Screen name="friends" options={{ title: 'FRIENDS' }} />
        <Stack.Screen name="user/[username]" options={{ title: 'PROFILE' }} />
        <Stack.Screen name="view-binder" options={{ title: '' }} />
        <Stack.Screen name="trade/[userId]" options={{ title: 'TRADE' }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign_in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <RootNavigator />
        <BadgeToaster />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}