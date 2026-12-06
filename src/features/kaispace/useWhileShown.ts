import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { networkOnline } from '../../api/network';

export function useWhileShown(run: () => void, everyMs: number) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setInterval> | null = null;
      const tick = () => {
        if (networkOnline()) latest.current();
      };
      const start = () => {
        if (!timer) timer = setInterval(tick, everyMs);
      };
      const stop = () => {
        if (timer) clearInterval(timer);
        timer = null;
      };
      if (AppState.currentState === 'active') start();
      const subscription = AppState.addEventListener('change', (next) => {
        if (next !== 'active') return stop();
        tick();
        start();
      });
      return () => {
        stop();
        subscription.remove();
      };
    }, [everyMs]),
  );
}
