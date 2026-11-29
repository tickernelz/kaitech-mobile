import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { duration, easing, useMotion, withSteadyTiming } from '../theme/motion';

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
  const waiting = useRef(false);
  const wanted = useRef(shown);
  if (shown && !mounted) setMounted(true);
  if (!shown && mounted && time === 0) setMounted(false);
  if (shown && kept !== children) setKept(children);
  useEffect(() => {
    wanted.current = shown;
    waiting.current = false;
    if (time === 0) {
      progress.set(shown ? 1 : 0);
      return;
    }
    const open = progress.get();
    if (shown) {
      if (open === 1) return;
      if (height.get() > 0) progress.set(withSteadyTiming(1, time, easing.resize));
      else waiting.current = true;
      return;
    }
    if (!mounted) return;
    const gone = () => {
      if (wanted.current) return;
      height.set(0);
      setMounted(false);
    };
    progress.set(
      withSteadyTiming(0, time, easing.resize, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(gone);
      }),
    );
  }, [shown, mounted, time, progress, height]);
  const frame = useAnimatedStyle(() => {
    const open = progress.get();
    if (open === 1) return { opacity: 1, height: 'auto' };
    return { opacity: open, height: height.get() * open };
  });
  const float = useAnimatedStyle(() => ({ position: progress.get() === 1 ? 'relative' : 'absolute' }));
  if (!mounted) return null;
  const content = shown ? children : kept;
  if (time === 0) {
    return (
      <View style={{ paddingTop: gap }} testID={testID}>
        {content}
      </View>
    );
  }
  const measure = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    height.set(next);
    if (!waiting.current || next <= 0) return;
    waiting.current = false;
    progress.set(withSteadyTiming(1, time, easing.resize));
  };
  return (
    <Animated.View style={[styles.clip, parentGap ? { marginBottom: -parentGap } : null, frame]} testID={testID}>
      <Animated.View style={[styles.content, { paddingTop: gap, paddingBottom: parentGap }, float]} onLayout={measure}>
        {content}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  content: { top: 0, left: 0, right: 0 },
});
