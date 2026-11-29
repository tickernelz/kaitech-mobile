import { Switch as NativeSwitch, View } from 'react-native';
import { useTheme } from '../theme';

export function Switch({ value, disabled, testID }: { value: boolean; disabled?: boolean; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <NativeSwitch value={value} disabled={disabled} trackColor={{ true: colors.primary, false: colors.lineStrong }} ios_backgroundColor={colors.lineStrong} testID={testID} />
    </View>
  );
}
