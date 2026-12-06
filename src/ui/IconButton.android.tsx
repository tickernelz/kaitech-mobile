import type { ComponentRef, Ref } from 'react';
import { StyleSheet, type View } from 'react-native';
import { Pressable } from './Pressable';
import { disabledOpacity, radius, useTheme } from '../theme';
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
  const { colors, material } = useTheme();
  const ink = filled ? material.onPrimary : (color ?? colors.ink);
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      android_ripple={{ color: `${ink}1A`, foreground: true }}
      style={[styles.button, { backgroundColor: filled ? material.primary : 'transparent', opacity: disabled ? disabledOpacity : 1 }]}>
      <Icon name={icon} color={ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: radius.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
