import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme';

const kPath =
  'M0.18 0C1 0.03 4.24 0.46 4.25 5.02L4.25 7.21C4.25 6.98 4.45 6.8 4.7 6.8L8.5 6.8L8.5 3.4L12.75 3.4L12.75 6.8L8.5 6.8L8.5 10.2L8.49 10.2C8.58 11.08 9.05 11.91 9.83 12.53C10.62 13.16 11.65 13.54 12.75 13.6L12.75 13.6L16.64 13.6C16.84 13.6 17 13.75 17 13.93L17 17L12.75 17L12.75 16.99C10.53 16.93 8.42 16.19 6.84 14.93C5.26 13.67 4.34 11.98 4.26 10.2L4.25 10.2L4.25 17C4.23 17 0 16.5 0 13.3L0 13.3L0 0L0.18 0ZM17 3.03C17 3.24 16.82 3.4 16.6 3.4L12.75 3.4L12.75 0L17 0L17 3.03Z';

export const KMark = memo(function KMark({ size = 40 }: { size?: number }) {
  const { colors } = useTheme();
  const glyph = Math.round(size * 0.55);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.2), backgroundColor: colors.kmarkBg, alignItems: 'center', justifyContent: 'center' }}
      testID="k-mark">
      <Svg width={glyph} height={glyph} viewBox="0 0 17 17">
        <Path d={kPath} fill={colors.kmark} />
      </Svg>
    </View>
  );
});
