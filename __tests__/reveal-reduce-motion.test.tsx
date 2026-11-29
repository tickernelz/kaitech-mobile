import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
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
    useReducedMotion: () => true,
    defineAnimation: (value: unknown) => value,
  };
});

const { Reveal } = require('../src/ui/Reveal') as typeof import('../src/ui/Reveal');

const banner = (shown: boolean) => (
  <Reveal shown={shown} gap={12}>
    <Text testID="banner">offline</Text>
  </Reveal>
);

test('with Reduce Motion a banner leaves in the same render that hides it', async () => {
  const view = await render(banner(true));
  expect(screen.getByTestId('banner')).toBeTruthy();
  await view.rerender(banner(false));
  expect(screen.queryByTestId('banner')).toBeNull();
});

test('with Reduce Motion a banner arrives at full height in the same render that shows it', async () => {
  const view = await render(banner(false));
  expect(screen.queryByTestId('banner')).toBeNull();
  await view.rerender(banner(true));
  let node = screen.getByTestId('banner').parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style) ?? {};
    expect(style.height).not.toBe(0);
    expect(style.opacity).not.toBe(0);
    node = node.parent;
  }
});
