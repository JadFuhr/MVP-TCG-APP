import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fonts } from '../lib/theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
};

export function RetroButton({ label, onPress, variant = 'primary', disabled = false }: Props) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.secondary,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.text, { color: primary ? colors.ink : colors.cream }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    paddingHorizontal: 16,
  },
  primary: { backgroundColor: colors.pink, borderColor: colors.ink },
  secondary: { backgroundColor: colors.panel, borderColor: colors.ink },
  pressed: {
    borderRightWidth: 3,
    borderBottomWidth: 3,
    transform: [{ translateX: 3 }, { translateY: 3 }],
  },
  disabled: { opacity: 0.5 },
  text: { fontFamily: fonts.mono, fontSize: 24 },
});