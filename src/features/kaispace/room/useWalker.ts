import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useFrameCallback, useSharedValue, type FrameCallback, type FrameInfo, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { moveIntervalMs, step, type Direction, type Grid } from './model';

export function useWalker({
  grid,
  x,
  y,
  facing,
  walking,
  onMove,
  onStop,
}: {
  grid: Grid | null;
  x: SharedValue<number>;
  y: SharedValue<number>;
  facing: SharedValue<Direction>;
  walking: SharedValue<boolean>;
  onMove: (x: number, y: number, direction: Direction) => void;
  onStop: (x: number, y: number, direction: Direction) => void;
}) {
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const held = useSharedValue(false);
  const running = useSharedValue(false);
  const field = useSharedValue<Grid | null>(null);
  const sent = useSharedValue(0);
  const loopRef = useRef<FrameCallback | null>(null);
  useEffect(() => field.set(grid), [grid, field]);
  const pause = useCallback(() => {
    if (!running.get()) loopRef.current?.setActive(false);
  }, [running]);
  const frame = useCallback(
    (info: FrameInfo) => {
      'worklet';
      const map = field.get();
      const next = map ? step(map, x.get(), y.get(), dx.get(), dy.get(), Math.min(info.timeSincePreviousFrame ?? 16, 64)) : null;
      if (next) {
        x.set(next.x);
        y.set(next.y);
        facing.set(next.direction);
        walking.set(true);
        if (info.timestamp - sent.get() >= moveIntervalMs) {
          sent.set(info.timestamp);
          scheduleOnRN(onMove, next.x, next.y, next.direction);
        }
        return;
      }
      if (walking.get()) {
        walking.set(false);
        sent.set(0);
        scheduleOnRN(onStop, x.get(), y.get(), facing.get());
      }
      if (!held.get()) {
        running.set(false);
        scheduleOnRN(pause);
      }
    },
    [field, x, y, dx, dy, facing, walking, held, running, sent, onMove, onStop, pause],
  );
  const loop = useFrameCallback(frame, false);
  useLayoutEffect(() => {
    loopRef.current = loop;
  });
  const wake = useCallback(() => loopRef.current?.setActive(true), []);
  return { dx, dy, held, running, wake };
}
