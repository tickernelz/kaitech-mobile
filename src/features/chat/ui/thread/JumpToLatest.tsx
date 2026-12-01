import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { space, useTheme } from '../../../../theme';
import { glassMaterial } from '../../../../ui/glassMaterial';
import { glassEdge } from '../../../../ui/pill';
import { useReduceMotion } from '../../../../theme/reduceMotion';
import { duration, easing, shift } from '../../../../theme/motion';
import { Pressable } from '../../../../ui/Pressable';
import { Text } from '../../../../ui/Text';
import { Icon } from '../../../../ui/icons';
import { touchTarget } from '../../../../ui/touch';

const face = 40;
const announceEveryMs = 1500;

export function JumpToLatest({ shown, count, mentioned, bottom, onPress }: { shown: boolean; count: number; mentioned: boolean; bottom: number; onPress: () => void }) {
  const { t } = useTranslation('chat');
  const { colors, scheme } = useTheme();
  const glass = glassMaterial(scheme, 'thick');
  const reduceMotion = useReduceMotion();
  const visible = useSharedValue(shown ? 1 : 0);
  const saidAt = useRef(0);
  const sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(count);
  useEffect(() => {
    latest.current = count;
  }, [count]);

  useEffect(() => {
    visible.set(reduceMotion ? (shown ? 1 : 0) : withTiming(shown ? 1 : 0, { duration: duration.base, easing: easing.standard }));
  }, [shown, reduceMotion, visible]);

  useEffect(() => {
    if (!shown || !count || sayTimer.current) return;
    sayTimer.current = setTimeout(
      () => {
        sayTimer.current = null;
        saidAt.current = Date.now();
        AccessibilityInfo.announceForAccessibility(t('thread.newBelow', { count: latest.current }));
      },
      Math.max(0, saidAt.current + announceEveryMs - Date.now()),
    );
  }, [count, shown, t]);

  useEffect(
    () => () => {
      if (sayTimer.current) clearTimeout(sayTimer.current);
    },
    [],
  );

  const motion = useAnimatedStyle(() => ({ opacity: visible.get(), transform: [{ translateY: (1 - visible.get()) * shift.large }] }));
  const label = !count ? t('thread.jumpLatest') : mentioned ? t('thread.jumpLatestMention', { count }) : t('thread.jumpLatestCount', { count });

  return (
    <Animated.View pointerEvents={shown ? 'box-none' : 'none'} style={[styles.dock, { bottom }, motion]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'yes' : 'no-hide-descendants'}
        onPress={onPress}
        android_ripple={{ color: colors.line, borderless: true, radius: face / 2 }}
        style={styles.target}
        testID="thread-jump-latest">
        <View style={[styles.face, { backgroundColor: colors.surface, borderColor: glass.edge, boxShadow: glass.shadow }]}>
          <Icon name="chevronDown" size={24} color={colors.ink} />
        </View>
        {count ? (
          <View style={[styles.count, { backgroundColor: colors.primary }]} testID="thread-jump-count">
            <Text variant="label" style={[styles.countText, { color: colors.onPrimary }]}>
              {mentioned ? '@ ' : ''}
              {count > 99 ? '99+' : count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', right: space.lg },
  target: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  face: {
    width: face,
    height: face,
    borderRadius: face / 2,
    borderWidth: glassEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: space.xs, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
});
