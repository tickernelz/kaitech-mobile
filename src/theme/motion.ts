import { useEffect, useState } from 'react';
import { defineAnimation, Easing, type Animation, type AnimationCallback } from 'react-native-reanimated';
import { useReduceMotion } from './reduceMotion';

export const duration = { quick: 120, base: 180, slow: 240, hero: 320, axis: 300 } as const;

export const easing = {
  standard: Easing.bezier(0.25, 1, 0.5, 1),
  expo: Easing.bezier(0.16, 1, 0.3, 1),
  exit: Easing.bezier(0.5, 0, 0.75, 0),
  resize: Easing.bezier(0.2, 0, 0, 1),
} as const;

export const shift = { small: 4, large: 8 } as const;

function springOf(dampingRatio: number, stiffness: number) {
  return { stiffness, damping: 2 * dampingRatio * Math.sqrt(stiffness), mass: 1 };
}

export const spring = {
  spatialFast: springOf(0.6, 800),
  spatial: springOf(0.8, 380),
  spatialSlow: springOf(0.8, 200),
  effectsFast: springOf(1, 3800),
  effects: springOf(1, 1600),
} as const;

export const stagger = 60;

export function useMotion<T>(animation: T): T | undefined {
  return useReduceMotion() ? undefined : animation;
}

export function useArrival(waiting: boolean): boolean {
  const [armed, setArmed] = useState(waiting);
  if (waiting && !armed) setArmed(true);
  useEffect(() => {
    if (waiting || !armed) return;
    const settled = setTimeout(() => setArmed(false), duration.slow);
    return () => clearTimeout(settled);
  }, [waiting, armed]);
  return armed;
}

const longestStepMs = 34;

type Steady = Animation<Steady> & { current: number; from: number; elapsed: number; last: number; ease: (value: number) => number };

export function withSteadyTiming(toValue: number, time: number, curve = easing.standard, callback?: AnimationCallback): number {
  'worklet';
  return defineAnimation<Steady, Steady>(toValue, () => {
    'worklet';
    const onStart = (animation: Steady, value: number, now: number) => {
      animation.from = value;
      animation.current = value;
      animation.elapsed = 0;
      animation.last = now;
      animation.ease = curve.factory();
    };
    const onFrame = (animation: Steady, now: number) => {
      animation.elapsed += Math.min(Math.max(now - animation.last, 0), longestStepMs);
      animation.last = now;
      if (animation.elapsed >= time) {
        animation.current = toValue;
        return true;
      }
      animation.current = animation.from + (toValue - animation.from) * animation.ease(animation.elapsed / time);
      return false;
    };
    return { onStart, onFrame, callback, current: toValue, toValue, from: toValue, elapsed: 0, last: 0, ease: (value: number) => value, reduceMotion: false } as unknown as Steady;
  }) as unknown as number;
}
