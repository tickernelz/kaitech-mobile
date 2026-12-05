import type { ComponentRef, Ref } from 'react';
import { StyleSheet, type View } from 'react-native';
import { Pressable } from './Pressable';
import { radius, useTheme } from '../theme';
import { Icon, type IconName } from './icons';

export function IconButton({
  icon,
  label,
  onPress,
  testID,
  filled = false,
  disabled,
  color,
  ref,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
  filled?: boolean;
  disabled?: boolean;
  color?: string;
  ref?: Ref<ComponentRef<typeof View>>;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: filled ? colors.primary : pressed ? colors.surface2 : 'transparent', opacity: disabled ? 0.4 : 1 },
      ]}>
      <Icon name={icon} color={filled ? colors.onPrimary : (color ?? colors.ink)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
