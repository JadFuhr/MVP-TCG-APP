import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GRID_SIZES, GridSize } from '../lib/binderPrefs';
import { colors, fonts } from '../lib/theme';

export function GridSizePicker({ value, onChange }: { value: GridSize; onChange: (n: GridSize) => void }) {
  return (
    <View style={styles.row}>
      {GRID_SIZES.map((n) => (
        <Pressable
          key={n}
          onPress={() => onChange(n)}
          accessibilityLabel={`${n} by ${n} pages`}
          style={[styles.button, value === n && styles.active]}
        >
          <Text style={[styles.text, value === n && styles.textActive]}>
            {n}x{n}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  button: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  active: { backgroundColor: colors.mint, borderColor: colors.cream },
  text: { fontFamily: fonts.mono, fontSize: 20, color: colors.cream },
  textActive: { color: colors.ink },
});