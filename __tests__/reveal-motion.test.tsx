import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

type Started = { toValue: number; callback?: (finished: boolean) => void };
const mockStarted: Started[] = [];

jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => ({ factory: () => (value: number) => value }) },
    useSharedValue: (initial: unknown) => {
      const kept = require('react').useRef(null);
      if (!kept.current) {
        let value = initial;
        kept.current = { get: () => value, set: (next: unknown) => (value = next) };
      }
      return kept.current;
    },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => false,
    defineAnimation: (_: unknown, factory: () => Started) => {
      const animation = factory();
      mockStarted.push(animation);
      return animation;
    },
  };
});

const { Reveal } = require('../src/ui/Reveal') as typeof import('../src/ui/Reveal');

const banner = (shown: boolean) => (
  <Reveal shown={shown} gap={12}>
    <Text testID="banner">offline</Text>
  </Reveal>
);

beforeEach(() => {
  mockStarted.length = 0;
});

test('a revealed row starts growing only once its content height is measured', async () => {
  const view = await render(banner(false));
  await view.rerender(banner(true));
  expect(screen.getByTestId('banner')).toBeTruthy();
  expect(mockStarted).toHaveLength(0);
  await act(async () => {
    await fireEvent(screen.getByTestId('banner'), 'layout', { nativeEvent: { layout: { height: 60 } } });
  });
  expect(mockStarted.map((animation) => animation.toValue)).toEqual([1]);
});

test('a hidden row leaves once its shrink finishes, not when it is interrupted', async () => {
  const view = await render(banner(true));
  await view.rerender(banner(false));
  const shrink = mockStarted.at(-1);
  expect(shrink?.toValue).toBe(0);
  await act(async () => shrink?.callback?.(false));
  expect(screen.getByTestId('banner')).toBeTruthy();
  await act(async () => shrink?.callback?.(true));
  expect(screen.queryByTestId('banner')).toBeNull();
});
