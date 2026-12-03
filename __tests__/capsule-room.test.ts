import { act, renderHook } from '@testing-library/react-native';
import { capsuleHeightFallback, capsuleRoomGap, setCapsuleRoom, setThreadOverlap, threadOverlapOf, useCapsulePadding } from '../src/layout/capsuleRoom';

beforeEach(() => {
  setCapsuleRoom({ shown: false, bottom: 0, height: capsuleHeightFallback });
  for (const channel of [9, 10]) setThreadOverlap(channel, null);
});

describe('capsule room', () => {
  it('keeps the base padding while the capsule is hidden', async () => {
    const view = await renderHook(() => useCapsulePadding(16, 24));
    expect(view.result.current).toBe(16);
  });

  it('clears the capsule top plus a paragraph gap above a safe area', async () => {
    const view = await renderHook(() => useCapsulePadding(16, 24));
    await act(async () => setCapsuleRoom({ shown: true, bottom: 84, height: 56 }));
    expect(view.result.current).toBe(84 + 56 + capsuleRoomGap - 24);
  });

  it('never shrinks below the screen own bottom padding', async () => {
    const view = await renderHook(() => useCapsulePadding(200, 0));
    await act(async () => setCapsuleRoom({ shown: true, bottom: 8, height: 56 }));
    expect(view.result.current).toBe(200);
  });

  it('grows when a larger capsule reports its measured height', async () => {
    const view = await renderHook(() => useCapsulePadding(16, 0));
    await act(async () => setCapsuleRoom({ shown: true, bottom: 8, height: 64 }));
    expect(view.result.current).toBe(8 + 64 + capsuleRoomGap);
  });

  it('tracks and clears the composer overlap per channel', () => {
    expect(threadOverlapOf(9)).toBeNull();
    setThreadOverlap(9, 68);
    expect(threadOverlapOf(9)).toBe(68);
    setThreadOverlap(9, 120);
    expect(threadOverlapOf(9)).toBe(120);
    setThreadOverlap(10, 72);
    setThreadOverlap(9, null);
    expect(threadOverlapOf(9)).toBeNull();
    expect(threadOverlapOf(10)).toBe(72);
    expect(threadOverlapOf(null)).toBeNull();
  });
});
