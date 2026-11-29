import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { defineAnimation, useAnimatedStyle, useSharedValue, type Animation, type EasingFunction } from 'react-native-reanimated';
import { duration, easing, useMotion } from '../theme/motion';

const longestStepMs = 34;

type Fade = Animation<Fade> & { current: number; elapsed: number; last: number; ease: EasingFunction };

export function withSteadyFade(time: number): number {
  'worklet';
  return defineAnimation<Fade, Fade>(1, () => {
    'worklet';
    const onStart = (animation: Fade, value: number, now: number) => {
      animation.current = value;
      animation.elapsed = 0;
      animation.last = now;
      animation.ease = easing.standard.factory();
    };
    const onFrame = (animation: Fade, now: number) => {
      animation.elapsed += Math.min(Math.max(now - animation.last, 0), longestStepMs);
      animation.last = now;
      if (animation.elapsed >= time) {
        animation.current = 1;
        return true;
      }
      animation.current = animation.ease(animation.elapsed / time);
      return false;
    };
    return { onStart, onFrame, current: 0, toValue: 1, elapsed: 0, last: 0, ease: (value: number) => value, reduceMotion: false } as Fade;
  }) as unknown as number;
}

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
    opacity.set(withSteadyFade(time));
  }, [opacity, time]);
  return (
    <Animated.View style={[style, fade]} testID={testID}>
      {children}
    </Animated.View>
  );
}
