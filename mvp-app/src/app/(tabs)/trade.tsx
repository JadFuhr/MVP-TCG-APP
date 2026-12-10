import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts } from '../../lib/theme';

export default function TradeTab() {
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <Text style={styles.heading}>TRADE</Text>
      <View style={styles.box}>
        <Text style={styles.soon}>COMING SOON</Text>
        <Text style={styles.body}>
          List your haves and wants, and find collectors near you with cards you need.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  heading: { fontFamily: fonts.pixel, fontSize: 16, color: colors.cream, marginTop: 16, marginBottom: 14 },
  box: {
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.yellow,
    padding: 20,
    gap: 12,
  },
  soon: { fontFamily: fonts.pixel, fontSize: 12, color: colors.pinkText },
  body: { fontFamily: fonts.mono, fontSize: 22, color: colors.cream },
});