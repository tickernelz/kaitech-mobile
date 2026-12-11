import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { radius, space, stroke, useTheme } from '../../../theme';
import { Pressable } from '../../../ui/Pressable';
import { Text } from '../../../ui/Text';
import { centeredOffset, fitScale } from './viewport';

export type ZoomRequest = { kind: 'fit' | 'actual'; token: number };

const maxScale = 3;
const tapSlop = 12;

function clampPan(value: number, content: number, viewport: number, scale: number) {
  'worklet';
  const limit = Math.max(0, (content * scale - viewport) / 2);
  return Math.min(limit, Math.max(-limit, value));
}

function applyZoom(
  scale: SharedValue<number>,
  x: SharedValue<number>,
  y: SharedValue<number>,
  next: number,
  contentWidth: number,
  contentHeight: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  'worklet';
  scale.value = withTiming(next);
  x.value = withTiming(clampPan(x.value, contentWidth, viewportWidth, next));
  y.value = withTiming(clampPan(y.value, contentHeight, viewportHeight, next));
}

export function FlowViewport({
  width,
  height,
  fitLabel,
  onZoom,
  onBackgroundPress,
  children,
  testID,
}: {
  width: number;
  height: number;
  fitLabel?: string;
  onZoom?: (scale: number) => void;
  onBackgroundPress?: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [percent, setPercent] = useState(100);
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const fitRef = useRef(1);
  const started = useRef(false);
  const zoomRef = useRef(onZoom);
  const press = useCallback(() => onBackgroundPress?.(), [onBackgroundPress]);
  const report = useCallback((next: number) => {
    setPercent(Math.round(next * 100));
    zoomRef.current?.(next);
  }, []);
  useEffect(() => {
    zoomRef.current = onZoom;
  });
  const fit = fitScale({ width, height }, viewport);
  useEffect(() => {
    fitRef.current = fit;
  }, [fit]);
  const pinch = usePinchGesture({
    onBegin: () => {
      'worklet';
      startScale.value = scale.value;
    },
    onUpdate: (event) => {
      'worklet';
      const next = Math.min(maxScale, Math.max(fitRef.current, startScale.value * event.scale));
      scale.value = next;
      x.value = clampPan(x.value, width, viewport.width, next);
      y.value = clampPan(y.value, height, viewport.height, next);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(report, scale.value);
    },
  });
  const pan = usePanGesture({
    onBegin: () => {
      'worklet';
      startX.value = x.value;
      startY.value = y.value;
    },
    onUpdate: (event) => {
      'worklet';
      x.value = clampPan(startX.value + event.translationX, width, viewport.width, scale.value);
      y.value = clampPan(startY.value + event.translationY, height, viewport.height, scale.value);
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDistance: tapSlop,
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) return;
      const next = scale.value > fitRef.current * 1.05 ? fitRef.current : Math.min(maxScale, Math.max(fitRef.current * 2, 1));
      scale.value = withTiming(next);
      x.value = withTiming(clampPan(x.value, width, viewport.width, next));
      y.value = withTiming(clampPan(y.value, height, viewport.height, next));
      scheduleOnRN(report, next);
    },
  });
  const singleTap = useTapGesture({
    numberOfTaps: 1,
    maxDistance: tapSlop,
    requireToFail: doubleTap,
    onDeactivate: (event) => {
      'worklet';
      if (!event.canceled) scheduleOnRN(press);
    },
  });
  const taps = useExclusiveGestures(doubleTap, singleTap);
  const gesture = useSimultaneousGestures(pinch, pan, taps);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <View
      style={styles.fill}
      testID={testID}
      onLayout={(event) => {
        const next = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
        setViewport(next);
        if (!started.current) {
          started.current = true;
          applyZoom(scale, x, y, fitScale({ width, height }, next), width, height, next.width, next.height);
          report(fitScale({ width, height }, next));
        }
      }}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[
            { position: 'absolute', left: centeredOffset(width, viewport.width), top: centeredOffset(height, viewport.height), width, height },
            style,
          ]}>
          <View style={{ width, height }}>{children}</View>
        </Animated.View>
      </GestureDetector>
      {fitLabel ? (
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fitLabel}
            onPress={() => {
              const next = fitScale({ width, height }, viewport);
              applyZoom(scale, x, y, next, width, height, viewport.width, viewport.height);
              report(next);
            }}
            style={[styles.button, { borderColor: colors.line, backgroundColor: colors.surface }]}
            testID={testID ? testID + '-fit' : undefined}>
            <Text variant="label">{fitLabel}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              applyZoom(scale, x, y, 1, width, height, viewport.width, viewport.height);
              report(1);
            }}
            style={[styles.button, { borderColor: colors.line, backgroundColor: colors.surface }]}
            testID={testID ? testID + '-actual' : undefined}>
            <Text variant="label">{percent}%</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  controls: { position: 'absolute', right: space.md, bottom: space.md, gap: space.xs, alignItems: 'flex-end' },
  button: { minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.sm, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
});
