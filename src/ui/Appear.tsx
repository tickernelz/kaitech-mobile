import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { duration, useMotion, withSteadyTiming } from '../theme/motion';

type Props = { animate?: boolean; style?: StyleProp<ViewStyle>; testID?: string; children: ReactNode };

export function Appear({ animate = true, ...props }: Props) {
  const time = useMotion(duration.base) ?? 0;
  const [fades] = useState(animate && time > 0);
  if (!fades) {
    return (
      <View style={props.style} testID={props.testID}>
        {props.children}
      </View>
    );
  }
  return <FadeIn time={time} {...props} />;
}

function FadeIn({ time, style, testID, children }: Props & { time: number }) {
  const opacity = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  useEffect(() => {
    opacity.set(withSteadyTiming(1, time));
  }, [opacity, time]);
  return (
    <Animated.View style={[style, fade]} testID={testID}>
      {children}
    </Animated.View>
  );
}
