import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { disabledOpacity, radius, useTheme, type MaterialColors } from '../theme';
import { duration, easing } from '../theme/motion';
import { useReduceMotion } from '../theme/reduceMotion';

const track = { width: 52, height: 32, edge: 2 } as const;
const thumb = { off: 16, on: 24 } as const;
const inside = track.height - 2 * track.edge;
const travel = track.width - track.height;

export function switchLook(material: MaterialColors) {
  return {
    off: { track: material.surfaceVariant, edge: material.outline, thumb: material.outline },
    on: { track: material.primary, edge: material.primary, thumb: material.onPrimary },
  };
}

export function Switch({ value, disabled, testID }: { value: boolean; disabled?: boolean; testID?: string }) {
  const { material } = useTheme();
  const reduceMotion = useReduceMotion();
  const look = switchLook(material);
  const progress = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    const to = value ? 1 : 0;
    progress.set(reduceMotion ? to : withTiming(to, { duration: duration.base, easing: easing.standard }));
  }, [value, reduceMotion, progress]);
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [look.off.track, look.on.track]),
    borderColor: interpolateColor(progress.get(), [0, 1], [look.off.edge, look.on.edge]),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [look.off.thumb, look.on.thumb]),
    transform: [{ translateX: travel * (progress.get() - 1) }, { scale: (thumb.off + (thumb.on - thumb.off) * progress.get()) / thumb.on }],
  }));
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={disabled ? styles.disabled : null} testID={testID}>
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.thumb, thumbStyle]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: track.width, height: track.height, borderRadius: radius.pill, borderWidth: track.edge },
  thumb: { position: 'absolute', top: (inside - thumb.on) / 2, left: travel + (inside - thumb.on) / 2, width: thumb.on, height: thumb.on, borderRadius: radius.pill },
  disabled: { opacity: disabledOpacity },
});
