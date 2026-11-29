import { useMemo } from 'react';
import { useTheme } from '../theme';
import { useReduceMotion } from '../theme/reduceMotion';

export function useStackOptions() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  return useMemo(
    () => ({ headerShown: false, contentStyle: { backgroundColor: colors.canvas }, ...(reduceMotion ? { animation: 'none' as const } : {}) }),
    [colors.canvas, reduceMotion],
  );
}
