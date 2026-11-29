import { act, renderHook } from '@testing-library/react-native';
import { duration, useArrival } from '../src/theme/motion';

jest.mock('react-native-reanimated', () => ({ __esModule: true, Easing: { bezier: () => () => 0 }, useReducedMotion: () => false }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('animates content that arrives after the screen waited, then settles', async () => {
  const view = await renderHook(({ waiting }: { waiting: boolean }) => useArrival(waiting), { initialProps: { waiting: true } });
  await view.rerender({ waiting: false });
  expect(view.result.current).toBe(true);
  await act(async () => {
    jest.advanceTimersByTime(duration.slow);
  });
  expect(view.result.current).toBe(false);
});

it('shows content that is already there at mount without animating', async () => {
  const view = await renderHook(({ waiting }: { waiting: boolean }) => useArrival(waiting), { initialProps: { waiting: false } });
  expect(view.result.current).toBe(false);
});
