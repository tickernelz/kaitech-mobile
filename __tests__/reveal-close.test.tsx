import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Reveal } from '../src/ui/Reveal';

const mockRunning: { callback?: (finished?: boolean) => void }[] = [];

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => ({ factory: () => (value: number) => value }) },
    useReducedMotion: () => false,
    runOnJS: (fn: (...args: unknown[]) => void) => fn,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    defineAnimation: (toValue: unknown, factory: () => { callback?: (finished?: boolean) => void }) => {
      mockRunning.push(factory());
      return toValue;
    },
  };
});

beforeEach(() => {
  jest.useFakeTimers();
  mockRunning.length = 0;
});
afterEach(() => jest.useRealTimers());

it('keeps a closing banner until its animation has finished, however long the UI thread was busy', async () => {
  const view = await render(
    <Reveal shown>
      <Text>Offline</Text>
    </Reveal>,
  );
  await view.rerender(
    <Reveal shown={false}>
      <Text>Offline</Text>
    </Reveal>,
  );
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(screen.getByText('Offline')).toBeTruthy();
  await act(async () => {
    mockRunning.at(-1)?.callback?.(true);
  });
  expect(screen.queryByText('Offline')).toBeNull();
});

it('stays open when it is shown again before the close finished', async () => {
  const view = await render(
    <Reveal shown>
      <Text>Offline</Text>
    </Reveal>,
  );
  await view.rerender(
    <Reveal shown={false}>
      <Text>Offline</Text>
    </Reveal>,
  );
  const closing = mockRunning.at(-1);
  await view.rerender(
    <Reveal shown>
      <Text>Offline</Text>
    </Reveal>,
  );
  await act(async () => {
    closing?.callback?.(false);
  });
  expect(screen.getByText('Offline')).toBeTruthy();
});
