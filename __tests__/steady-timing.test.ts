import { duration, withSteadyTiming } from '../src/theme/motion';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: { bezier: () => ({ factory: () => (value: number) => value }) },
  defineAnimation: (_: unknown, factory: () => unknown) => factory(),
  useReducedMotion: () => false,
}));

type Steady = { current: number; callback?: (finished: boolean) => void; onStart: (animation: Steady, value: number, now: number) => void; onFrame: (animation: Steady, now: number) => boolean };

function run(from: number, to: number, frames: number[]) {
  const animation = withSteadyTiming(to, duration.base) as unknown as Steady;
  animation.onStart(animation, from, frames[0]);
  const seen: number[] = [];
  for (const now of frames.slice(1)) {
    const done = animation.onFrame(animation, now);
    seen.push(animation.current);
    if (done) break;
  }
  return seen;
}

it('keeps growing after a long blocked frame instead of jumping to full height', () => {
  const seen = run(0, 1, [0, 600, 611, 622]);
  expect(seen[0]).toBeGreaterThan(0);
  expect(seen[0]).toBeLessThan(0.5);
  expect(seen[2]).toBeLessThan(1);
});

it('keeps shrinking after a long blocked frame instead of vanishing in one frame', () => {
  const seen = run(1, 0, [0, 400, 411]);
  expect(seen[0]).toBeGreaterThan(0.5);
  expect(seen[1]).toBeGreaterThan(0);
});

it('lands on the target after the duration of steady frames', () => {
  const frames = Array.from({ length: 40 }, (_, index) => index * 11);
  const seen = run(1, 0, frames);
  expect(seen.at(-1)).toBe(0);
  expect(seen.filter((value) => value > 0 && value < 1).length).toBeGreaterThan(10);
});
