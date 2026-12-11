import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

export type ZoomRequest = { kind: 'fit' | 'actual'; token: number };

const maxScale = 3;
const tapSlop = 12;

function clampAxis(value: number, content: number, viewport: number, factor: number) {
  'worklet';
  const limit = Math.max(0, (content * factor - viewport) / 2);
  return Math.min(limit, Math.max(-limit, value));
}

function zoomTo(
  scale: SharedValue<number>,
  x: SharedValue<number>,
  y: SharedValue<number>,
  next: number,
  contentWidth: number,
  contentHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  fit: number,
) {
  'worklet';
  scale.value = withTiming(next);
  x.value = withTiming(clampAxis(x.value, contentWidth, viewportWidth, next / fit));
  y.value = withTiming(clampAxis(y.value, contentHeight, viewportHeight, next / fit));
}

export function FlowViewport({
  width,
  height,
  zoomRequest,
  onZoom,
  onBackgroundPress,
  children,
  testID,
}: {
  width: number;
  height: number;
  zoomRequest?: ZoomRequest;
  onZoom?: (scale: number, fit: number) => void;
  onBackgroundPress?: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const fit = viewport.width && viewport.height ? Math.min(viewport.width / width, viewport.height / height) : 1;
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const zoomRef = useRef(onZoom);
  const fitRef = useRef(fit);
  useEffect(() => {
    zoomRef.current = onZoom;
    fitRef.current = fit;
  });
  const report = useCallback((next: number) => zoomRef.current?.(next, fitRef.current), []);
  const press = useCallback(() => onBackgroundPress?.(), [onBackgroundPress]);
  const settle = (next: number) => {
    'worklet';
    scale.value = withTiming(next);
    x.value = withTiming(clampAxis(x.value, viewport.width * fit, viewport.width, next / fit));
    y.value = withTiming(clampAxis(y.value, viewport.height * fit, viewport.height, next / fit));
    scheduleOnRN(report, next);
  };
  const pinch = usePinchGesture({
    onBegin: () => {
      'worklet';
      startScale.value = scale.value;
    },
    onUpdate: (event) => {
      'worklet';
      const next = Math.min(maxScale, Math.max(fit, startScale.value * event.scale));
      scale.value = next;
      x.value = clampAxis(x.value, viewport.width * fit, viewport.width, next / fit);
      y.value = clampAxis(y.value, viewport.height * fit, viewport.height, next / fit);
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
      x.value = clampAxis(startX.value + event.translationX, viewport.width * fit, viewport.width, scale.value / fit);
      y.value = clampAxis(startY.value + event.translationY, viewport.height * fit, viewport.height, scale.value / fit);
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDistance: tapSlop,
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) return;
      settle(scale.value > fit * 1.05 ? fit : Math.min(maxScale, fit * 2));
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
  const requestToken = zoomRequest?.token ?? 0;
  const requestKind = zoomRequest?.kind ?? 'fit';
  useEffect(() => {
    if (!requestToken || !viewport.width) return;
    const next = requestKind === 'fit' ? fit : 1;
    scheduleOnUI(zoomTo, scale, x, y, next, viewport.width * fit, viewport.height * fit, viewport.width, viewport.height, fit);
    zoomRef.current?.(next, fit);
  }, [requestToken, requestKind, viewport.width, viewport.height, fit, scale, x, y]);
  return (
    <View style={styles.fill} testID={testID} onLayout={(event) => setViewport({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.fill, style]}>
          <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, overflow: 'hidden' } });
