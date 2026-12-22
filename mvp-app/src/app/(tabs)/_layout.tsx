import { router, Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requestSearchReset } from '../../lib/searchReset';
import { colors, fonts } from '../../lib/theme';

const TABS: Record<string, { label: string; href: '/' | '/search' | '/trade' | '/me' }> = {
  index: { label: 'BINDER', href: '/' },
  search: { label: 'SEARCH', href: '/search' },
  trade: { label: 'TRADE', href: '/trade' },
  me: { label: 'ME', href: '/me' },
};

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state }) => (
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {state.routes.map((route, index) => {
            const tab = TABS[route.name];
            if (!tab) return null;
            const focused = state.index === index;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                onPress={() => {
                  if (focused) return;
                  // Arriving at SEARCH from the tab bar always starts a fresh search
                  if (route.name === 'search') requestSearchReset();
                  router.navigate(tab.href as any);
                }}
                style={[styles.tab, focused && styles.tabActive]}
              >
                <Text style={[styles.label, focused && styles.labelActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="trade" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.ink,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 3,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.pink, borderColor: colors.cream },
  label: { fontFamily: fonts.mono, fontSize: 21, color: colors.cream },
  labelActive: { color: colors.ink },
});