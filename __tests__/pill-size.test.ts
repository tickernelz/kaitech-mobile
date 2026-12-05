import { callButtonSize, callPillThickness, pill } from '../src/ui/pill';
import { touchTarget } from '../src/ui/touch';

const length = (count: number, button: number) => count * button + (count - 1) * pill.call.gap + pill.call.endGap + 2 * pill.call.padding;

describe('shared pill sizes', () => {
  test('the composer field is the 44 dp design field, and its buttons still reach the touch target', () => {
    expect(pill.composer.height).toBe(44);
    expect(pill.composer.inside).toBe(pill.composer.height);
    expect(pill.composer.button).toBeGreaterThanOrEqual(touchTarget);
    expect(pill.call.button).toBeGreaterThan(touchTarget);
  });

  test.each([360, 393, 411])('a %i dp phone keeps the full call button size for the five pill controls', (width) => {
    expect(callButtonSize(5, width - 16)).toBe(pill.call.button);
    expect(length(5, callButtonSize(5, width - 16))).toBeLessThanOrEqual(width - 16);
  });

  test.each([320, 340])('a narrow %i dp phone shrinks the call buttons so the pill fits, never below the touch target', (width) => {
    const button = callButtonSize(5, width - 16);
    expect(button).toBeLessThan(pill.call.button);
    expect(button).toBeGreaterThanOrEqual(touchTarget);
    expect(length(5, button)).toBeLessThanOrEqual(width - 16);
  });

  test('the pill thickness follows the button size, so the call stage leaves room for it', () => {
    expect(callPillThickness(pill.call.button)).toBe(pill.call.button + 2 * pill.call.padding);
  });
});
