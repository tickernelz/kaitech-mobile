import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { duration, easing, useMotion } from '../theme/motion';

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
    progress.set(withTiming(shown ? 1 : 0, { duration: time, easing: easing.standard }));
    if (shown) return;
    const gone = setTimeout(() => setMounted(false), time);
    return () => clearTimeout(gone);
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
