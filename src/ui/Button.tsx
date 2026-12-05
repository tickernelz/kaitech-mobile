import { ActivityIndicator, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { disabledOpacity, radius, space, useTheme } from '../theme';
import { duration, easing } from '../theme/motion';
import { useReduceMotion } from '../theme/reduceMotion';
import { Icon, type IconName } from './icons';
import { Pressable } from './Pressable';
import { Text } from './Text';

export type ButtonKind = 'primary' | 'secondary' | 'outline' | 'plain' | 'danger';

export function Button({
  label,
  kind = 'primary',
  icon,
  busy = false,
  height = 48,
  disabled,
  style,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, 'children' | 'style'> & { label: string; kind?: ButtonKind; icon?: IconName; busy?: boolean; height?: 40 | 44 | 48; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const inactive = disabled || busy;
  const fill = { primary: colors.primary, secondary: colors.select, outline: 'transparent', plain: 'transparent', danger: colors.dangerBand }[kind];
  const ink = { primary: colors.onPrimary, secondary: colors.selectInk, outline: colors.ink, plain: colors.primary, danger: colors.dangerInk }[kind];
  const edge = kind === 'outline' ? colors.line : fill;
  const press = (to: number) => {
    if (!reduceMotion) scale.set(withTiming(to, { duration: duration.quick, easing: easing.standard }));
  };
  return (
    <Animated.View style={[styles.shape, { backgroundColor: fill, borderColor: edge, opacity: inactive && !busy ? disabledOpacity : 1 }, animated, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!inactive, busy }}
        accessibilityLabel={label}
        disabled={inactive}
        android_ripple={{ color: `${ink}1A`, foreground: true }}
        onPressIn={(event) => {
          press(0.97);
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          press(1);
          onPressOut?.(event);
        }}
        style={[styles.base, { minHeight: height - 2 }]}
        hitSlop={height < 48 ? { top: (48 - height) / 2, bottom: (48 - height) / 2 } : undefined}
        {...props}>
        {busy ? (
          <ActivityIndicator color={ink} />
        ) : (
          <>
            {icon ? <Icon name={icon} size={20} color={ink} /> : null}
            <Text variant="button" style={[styles.label, { color: ink }]}>
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shape: { borderRadius: radius.field, borderWidth: 1, overflow: 'hidden' },
  base: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.x18 - 1, alignItems: 'center', justifyContent: 'center' },
  label: { textAlign: 'center' },
});
