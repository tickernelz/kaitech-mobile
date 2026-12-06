import { useCallback, useEffect } from 'react';
import { useFrameCallback, useSharedValue, type FrameInfo, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { moveIntervalMs, step, type Direction, type Grid } from './model';

export function useWalker({
  grid,
  x,
  y,
  walking,
  onMove,
  onStop,
}: {
  grid: Grid | null;
  x: SharedValue<number>;
  y: SharedValue<number>;
  walking: SharedValue<boolean>;
  onMove: (x: number, y: number, direction: Direction) => void;
  onStop: (x: number, y: number, direction: Direction) => void;
}) {
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const field = useSharedValue<Grid | null>(null);
  const facing = useSharedValue<Direction>('down');
  const sent = useSharedValue(0);
  useEffect(() => field.set(grid), [grid, field]);
  const frame = useCallback(
    (info: FrameInfo) => {
      'worklet';
      const map = field.get();
      if (!map) return;
      const next = step(map, x.get(), y.get(), dx.get(), dy.get(), Math.min(info.timeSincePreviousFrame ?? 16, 64));
      if (next) {
        x.set(next.x);
        y.set(next.y);
        facing.set(next.direction);
        walking.set(true);
        if (info.timestamp - sent.get() >= moveIntervalMs) {
          sent.set(info.timestamp);
          scheduleOnRN(onMove, next.x, next.y, next.direction);
        }
      } else if (walking.get()) {
        walking.set(false);
        sent.set(0);
        scheduleOnRN(onStop, x.get(), y.get(), facing.get());
      }
    },
    [field, x, y, dx, dy, facing, walking, sent, onMove, onStop],
  );
  useFrameCallback(frame);
  return { dx, dy };
}
