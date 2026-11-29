import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 }, useReducedMotion: () => true }));

let mockChanged: ((reduced: boolean) => void) | undefined;

beforeAll(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((event: string, listener: (reduced: boolean) => void) => {
    if (event === 'reduceMotionChanged') mockChanged = listener;
    return { remove: () => undefined };
  }) as typeof AccessibilityInfo.addEventListener);
});

const { useMotion } = require('../src/theme/motion') as typeof import('../src/theme/motion');

it('follows Reduce Motion turned off and on again while the app runs', async () => {
  const { result } = await renderHook(() => useMotion('fade'));
  expect(result.current).toBeUndefined();
  await waitFor(() => expect(mockChanged).toBeDefined());
  await act(() => mockChanged?.(false));
  expect(result.current).toBe('fade');
  await act(() => mockChanged?.(true));
  expect(result.current).toBeUndefined();
});
