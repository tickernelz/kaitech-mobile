import { useEffect, useRef } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { radius, useTheme } from '../theme';
import { spring } from '../theme/motion';
import { Text } from '../ui/Text';
import type { TabName } from './tabs';

export function TabBadge({ name, text, reduceMotion, style }: { name: TabName; text: string | undefined; reduceMotion: boolean; style?: ViewStyle }) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const shown = useRef(text);
  useEffect(() => {
    const before = shown.current;
    shown.current = text;
    if (!text || text === before || reduceMotion) return;
    scale.set(before ? 1.25 : 0.4);
    scale.set(withSpring(1, spring.spatialFast));
  }, [text, reduceMotion, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  if (!text) return null;
  return (
    <Animated.View style={[styles.badge, { backgroundColor: colors.danger }, style, pop]} testID={`tab-badge-${name}`}>
      <Text variant="label" maxFontSizeMultiplier={1.2} style={[styles.text, { color: colors.onDanger }]}>
        {text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', minWidth: 18, minHeight: 18, paddingHorizontal: 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
