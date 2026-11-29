import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { radius, space, useTheme } from '../../../../theme';
import { duration, easing, useMotion } from '../../../../theme/motion';

const bubbles: { mine: boolean; width: DimensionValue; height: number }[] = [
  { mine: false, width: '58%', height: 44 },
  { mine: false, width: '42%', height: 44 },
  { mine: true, width: '64%', height: 64 },
  { mine: false, width: '70%', height: 84 },
  { mine: true, width: '38%', height: 44 },
  { mine: true, width: '52%', height: 44 },
  { mine: false, width: '46%', height: 64 },
];

const pulseMs = 700;

export function ThreadSkeleton({ inset }: { inset: number }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const animate = useMotion(true);
  const entering = useMotion(FadeIn.delay(duration.quick).duration(duration.base).easing(easing.standard));
  const exiting = useMotion(FadeOut.duration(duration.base).easing(easing.standard));
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!animate) return;
    pulse.set(withRepeat(withSequence(withTiming(0.55, { duration: pulseMs }), withTiming(1, { duration: pulseMs })), -1));
  }, [animate, pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      pointerEvents="none"
      style={styles.fill}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('thread.loading')}
      testID="thread-skeleton">
      <Animated.View style={[styles.column, { paddingBottom: space.md + inset }, style]}>
        {bubbles.map((bubble, index) => (
          <View
            key={index}
            style={[styles.bubble, { width: bubble.width, height: bubble.height, alignSelf: bubble.mine ? 'flex-end' : 'flex-start', backgroundColor: bubble.mine ? colors.select : colors.surface2 }]}
          />
        ))}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' },
  column: { gap: space.sm, paddingHorizontal: space.md },
  bubble: { borderRadius: radius.card },
});
