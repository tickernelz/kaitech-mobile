import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { duration, easing, useMotion } from '../theme/motion';

export function Appear({ animate = true, style, testID, children }: { animate?: boolean; style?: StyleProp<ViewStyle>; testID?: string; children: ReactNode }) {
  const time = useMotion(duration.base) ?? 0;
  const opacity = useSharedValue(animate && time ? 0 : 1);
  useEffect(() => {
    if (opacity.get() < 1) opacity.set(withTiming(1, { duration: time, easing: easing.standard }));
  }, [opacity, time]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View style={[style, fade]} testID={testID}>
      {children}
    </Animated.View>
  );
}
