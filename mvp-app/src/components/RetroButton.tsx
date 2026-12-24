import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts } from '../lib/theme';

const SHADOW = 4;

type Variant = 'primary' | 'secondary' | 'danger';

const VARIANTS: Record<Variant, { bg: string; text: string }> = {
  primary: { bg: colors.pink, text: colors.ink },     // the main action on a screen
  secondary: { bg: colors.cream, text: colors.ink },  // other actions and menu items
  danger: { bg: colors.bg, text: colors.pinkText },   // sign out, delete
};

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function RetroButton({ label, onPress, variant = 'primary', disabled, style }: Props) {
  const v = VARIANTS[variant] ?? VARIANTS.primary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.wrap, disabled && styles.disabled, style]}
    >
      {({ pressed }) => {
        const down = pressed && !disabled;
        return (
          <>
            <View style={styles.shadow} />
            <View style={[styles.face, { backgroundColor: v.bg }, down && styles.faceDown]}>
              <Text style={[styles.label, { color: v.text }]}>{label}</Text>
            </View>
          </>
        );
      }}
    </Pressable>
  );
}

export default RetroButton;

const styles = StyleSheet.create({
  // Leaves room on the right and bottom for the shadow
  wrap: { paddingRight: SHADOW, paddingBottom: SHADOW },
  // Solid block behind the button, offset down and right
  shadow: {
    position: 'absolute',
    left: SHADOW,
    top: SHADOW,
    right: 0,
    bottom: 0,
    backgroundColor: colors.ink,
  },
  face: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.ink,
  },
  // Pressed: slides onto the shadow
  faceDown: { transform: [{ translateX: SHADOW }, { translateY: SHADOW }] },
  label: { fontFamily: fonts.pixel, fontSize: 11, textAlign: 'center', lineHeight: 16 },
  disabled: { opacity: 0.5 },
});