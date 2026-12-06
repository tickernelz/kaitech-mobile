import { memo, useCallback, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { radius, space, stroke, useTheme } from '../../theme';
import { colorsFor } from '../../theme/tokens';
import { Text } from '../../ui/Text';
import { keepEdgeGestures } from '../chat/voice/edgeGestures';
import { strokePath } from './format';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const inkWidth = 3;
const step = 1.5;
const exportScale = 2;
const padHeight = 200;
const lineLift = 44;
const paperInk = colorsFor('light').ink;

export type SignaturePadHandle = { picture: () => Promise<string | null> };

const Strokes = memo(function Strokes({ strokes, color }: { strokes: number[][]; color: string }) {
  return (
    <>
      {strokes.map((points, index) => (
        <Path key={index} d={strokePath(points)} stroke={color} strokeWidth={inkWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </>
  );
});

export function SignaturePad({ strokes, onStroke, ref, height = padHeight, testID }: { strokes: number[][]; onStroke: (points: number[]) => void; ref?: Ref<SignaturePadHandle>; height?: number; testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const paper = useRef<Svg>(null);
  const live = useSharedValue<number[]>([]);
  const bounds = useSharedValue({ width: 0, height: 0 });

  const layout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      bounds.set({ width, height });
      setSize((was) => (was.width === width && was.height === height ? was : { width, height }));
      keepEdgeGestures(event);
    },
    [bounds],
  );

  const commit = useCallback(
    (points: number[]) => {
      if (points.length >= 2) onStroke(points);
      live.set([]);
    },
    [live, onStroke],
  );

  const pan = usePanGesture({
    minDistance: 0,
    maxPointers: 1,
    shouldCancelWhenOutside: false,
    testID: testID ? `${testID}-pan` : undefined,
    onBegin: (event) => {
      'worklet';
      const box = bounds.get();
      live.set([Math.min(Math.max(event.x, 0), box.width), Math.min(Math.max(event.y, 0), box.height)]);
    },
    onUpdate: (event) => {
      'worklet';
      const box = bounds.get();
      const x = Math.min(Math.max(event.x, 0), box.width);
      const y = Math.min(Math.max(event.y, 0), box.height);
      live.modify((points) => {
        'worklet';
        const count = points.length;
        if (count >= 2 && Math.abs(points[count - 2] - x) < step && Math.abs(points[count - 1] - y) < step) return points;
        points.push(x, y);
        return points;
      });
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(commit, live.get().slice());
    },
  });

  const liveProps = useAnimatedProps(() => ({ d: strokePath(live.get()) }));

  useImperativeHandle(
    ref,
    () => ({
      picture: () =>
        new Promise<string | null>((resolve) => {
          const svg = paper.current;
          if (!svg || !size.width || !size.height) {
            resolve(null);
            return;
          }
          svg.toDataURL((base64) => resolve(base64 || null), { width: Math.round(size.width * exportScale), height: Math.round(size.height * exportScale) });
        }),
    }),
    [size],
  );

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        onLayout={layout}
        accessible
        accessibilityLabel={t('contracts.padLabel')}
        accessibilityHint={t('contracts.padHint')}
        style={[styles.pad, { height, backgroundColor: colors.surface, borderColor: colors.line }]}
        testID={testID}>
        {size.width ? (
          <>
            <Svg ref={paper} width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} style={StyleSheet.absoluteFill} pointerEvents="none">
              <Strokes strokes={strokes} color={paperInk} />
            </Svg>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} pointerEvents="none" />
            <View style={[styles.line, { top: height - lineLift, backgroundColor: colors.line }]} pointerEvents="none" />
            <Text variant="footnote" tone="inkFaint" style={[styles.hint, { top: height - lineLift + space.sm }]} pointerEvents="none">
              {t('contracts.padLine')}
            </Text>
            <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill} pointerEvents="none" testID={testID ? `${testID}-ink` : undefined}>
              <Strokes strokes={strokes} color={colors.ink} />
              <AnimatedPath animatedProps={liveProps} stroke={colors.ink} strokeWidth={inkWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  pad: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  line: { position: 'absolute', left: space.xl, right: space.xl, height: stroke.thin },
  hint: { position: 'absolute', left: space.xl },
});
