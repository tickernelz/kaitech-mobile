import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { duration, useMotion, withSteadyTiming } from '../theme/motion';

export function Reveal({
  shown,
  gap = 0,
  parentGap = 0,
  testID,
  children,
}: {
  shown: boolean;
  gap?: number;
  parentGap?: number;
  testID?: string;
  children: ReactNode;
}) {
  const time = useMotion(duration.base) ?? 0;
  const [mounted, setMounted] = useState(shown);
  const [kept, setKept] = useState<ReactNode>(children);
  const progress = useSharedValue(shown ? 1 : 0);
  const height = useSharedValue(0);
  if (shown && !mounted) setMounted(true);
  if (!shown && mounted && time === 0) setMounted(false);
  if (shown && kept !== children) setKept(children);
  useEffect(() => {
    if (!time) {
      progress.set(shown ? 1 : 0);
      return;
    }
    const closed = (finished?: boolean) => {
      'worklet';
      if (finished && !shown) runOnJS(setMounted)(false);
    };
    progress.set(withSteadyTiming(shown ? 1 : 0, time, closed));
  }, [shown, time, progress]);
  const style = useAnimatedStyle(() => {
    const open = progress.get();
    if (open === 1) return { opacity: 1, height: 'auto' };
    return { opacity: open, height: height.get() * open };
  });
  if (!mounted) return null;
  return (
    <Animated.View style={[styles.clip, parentGap ? { marginBottom: -parentGap } : null, style]} testID={testID}>
      <View style={{ paddingTop: gap, paddingBottom: parentGap }} onLayout={(event: LayoutChangeEvent) => height.set(event.nativeEvent.layout.height)}>
        {shown ? children : kept}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
