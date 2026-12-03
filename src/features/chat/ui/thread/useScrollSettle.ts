import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useCallback, useEffect, useMemo, useRef } from 'react';

const momentumWaitMs = 2000;

export function useScrollSettle(onSettle: () => void) {
  const moving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onSettle);
  useEffect(() => {
    latest.current = onSettle;
  }, [onSettle]);
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => clear, [clear]);
  return useMemo(() => {
    const start = () => {
      clear();
      moving.current = true;
    };
    const settle = () => {
      clear();
      if (!moving.current) return;
      moving.current = false;
      latest.current();
    };
    return {
      isMoving: () => moving.current,
      onDragStart: start,
      onDragEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        clear();
        if (!Math.abs(event.nativeEvent.velocity?.y ?? 0)) {
          settle();
          return;
        }
        timer.current = setTimeout(settle, momentumWaitMs);
      },
      onMomentumScrollBegin: () => {
        start();
        timer.current = setTimeout(settle, momentumWaitMs);
      },
      onMomentumScrollEnd: settle,
    };
  }, [clear]);
}
