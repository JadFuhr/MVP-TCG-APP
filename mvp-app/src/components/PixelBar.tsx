import { View } from 'react-native';
import { colors } from '../lib/theme';

export function PixelBar({ value, total, segments = 10 }: { value: number; total: number; segments?: number }) {
  let filled = total > 0 ? Math.round((value / total) * segments) : 0;
  if (value > 0) filled = Math.max(1, filled); // any progress shows at least one block
  if (value < total) filled = Math.min(segments - 1, filled); // only a finished set fills the bar

  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
      {Array.from({ length: segments }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 12,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: i < filled ? colors.mint : colors.panel,
          }}
        />
      ))}
    </View>
  );
}