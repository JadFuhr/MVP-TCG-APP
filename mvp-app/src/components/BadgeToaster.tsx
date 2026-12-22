import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { NewBadge, onNewBadges } from '../lib/badges';
import { colors, fonts } from '../lib/theme';

const FAMILY_LABEL: Record<string, string> = {
  pokedex: 'POKÉDEX',
  region: 'REGION',
  set: 'SET COMPLETE',
  master: 'MASTER SET',
};

export function BadgeToaster() {
  const [queue, setQueue] = useState<NewBadge[]>([]);

  useEffect(() => onNewBadges((badges) => setQueue((q) => [...q, ...badges])), []);

  const current = queue[0];

  // Buzz, then move to the next badge after a few seconds
  useEffect(() => {
    if (!current) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), 2800);
    return () => clearTimeout(timer);
  }, [current]);

  if (!current) return null;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View key={current.badge_id} entering={ZoomIn.springify()} exiting={FadeOut} style={styles.wrap}>
        <Pressable onPress={() => setQueue((q) => q.slice(1))} style={styles.card} accessibilityRole="alert">
          <Text style={styles.kicker}>BADGE UNLOCKED!</Text>
          <Text style={styles.family}>{FAMILY_LABEL[current.family] ?? ''}</Text>
          <Text style={styles.name}>{current.name}</Text>
          <Text style={styles.hint}>tap to close</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: '32%', left: 24, right: 24, alignItems: 'center' },
  card: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 22,
    paddingHorizontal: 16,
    backgroundColor: colors.ink,
    borderWidth: 4,
    borderColor: colors.yellow,
    borderRightWidth: 8,
    borderBottomWidth: 8,
  },
  kicker: { fontFamily: fonts.pixel, fontSize: 14, color: colors.yellow, textAlign: 'center' },
  family: { fontFamily: fonts.pixel, fontSize: 9, color: colors.pinkText },
  name: { fontFamily: fonts.mono, fontSize: 34, color: colors.cream, textAlign: 'center' },
  hint: { fontFamily: fonts.mono, fontSize: 16, color: colors.lavender },
});