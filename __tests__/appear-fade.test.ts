import { duration, withSteadyTiming } from '../src/theme/motion';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  Easing: { bezier: () => ({ factory: () => (value: number) => value }) },
  defineAnimation: (_: unknown, factory: () => unknown) => factory(),
  useReducedMotion: () => false,
}));

type Fade = { current: number; onStart: (fade: Fade, value: number, now: number) => void; onFrame: (fade: Fade, now: number) => boolean };

function run(frames: number[], from = 0, to = 1) {
  const fade = withSteadyTiming(to, duration.base) as unknown as Fade;
  fade.onStart(fade, from, frames[0]);
  return frames.slice(1).map((now) => (fade.onFrame(fade, now), fade.current));
}

it('keeps fading after a long blocked frame instead of jumping to the end', () => {
  const seen = run([0, 400, 411, 422]);
  expect(seen[0]).toBeLessThan(0.25);
  expect(seen[2]).toBeLessThan(1);
});

it('finishes after the fade duration of steady frames', () => {
  const frames = Array.from({ length: 40 }, (_, index) => index * 11);
  const seen = run(frames);
  expect(seen.at(-1)).toBe(1);
  expect(seen.filter((value) => value > 0 && value < 1).length).toBeGreaterThan(10);
});

it('closes from where it stands after a blocked frame', () => {
  const seen = run([0, 400, 411], 1, 0);
  expect(seen[0]).toBeGreaterThan(0.75);
  expect(seen[1]).toBeGreaterThan(0);
});
