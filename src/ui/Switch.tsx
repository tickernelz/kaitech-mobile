import { StyleSheet, View } from 'react-native';
import { disabledOpacity, radius, space, stroke, useTheme } from '../theme';

export function Switch({ value, disabled, testID }: { value: boolean; disabled?: boolean; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.track,
        value ? { backgroundColor: colors.primary, borderColor: colors.primary, justifyContent: 'flex-end' } : { backgroundColor: colors.surface2, borderColor: colors.inkFaint },
        disabled && { opacity: disabledOpacity },
      ]}
      testID={testID}>
      <View style={[value ? styles.on : styles.off, { backgroundColor: value ? colors.onPrimary : colors.inkFaint }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: 48, height: 28, borderRadius: radius.pill, borderWidth: stroke.thin, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs - 1 },
  on: { width: 20, height: 20, borderRadius: 10 },
  off: { width: 16, height: 16, borderRadius: 8, marginLeft: 2 },
});
