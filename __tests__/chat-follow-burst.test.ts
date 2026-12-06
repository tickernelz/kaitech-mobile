import { act, renderHook } from '@testing-library/react-native';
import { useFollowBottom } from '../src/features/chat/ui/thread/useFollowBottom';

jest.mock('../src/features/chat/chat', () => ({ setThreadAtBottom: jest.fn() }));

async function followAt(now: { ms: number }) {
  const scrollToEnd = jest.fn();
  const list = { current: { getNativeScrollRef: () => ({ scrollToEnd }) } } as never;
  const hook = await renderHook(({ newest }: { newest: string }) => useFollowBottom(12, list, newest, false, true), { initialProps: { newest: 'm1' } });
  const arrive = async (newest: string, afterMs: number) => {
    now.ms += afterMs;
    await hook.rerender({ newest });
    await act(async () => {
      hook.result.current.onContentSize();
      jest.advanceTimersByTime(20);
    });
  };
  return { scrollToEnd, arrive, result: () => hook.result.current };
}

describe('following new messages at the bottom of a thread', () => {
  const now = { ms: 1_000_000 };
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    jest.spyOn(Date, 'now').mockImplementation(() => now.ms);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('glides to one new message, and to the next one when it comes after the burst window', async () => {
    const { scrollToEnd, arrive } = await followAt(now);
    await arrive('m2', 0);
    await arrive('m3', 1000);
    expect(scrollToEnd.mock.calls).toEqual([[{ animated: true }], [{ animated: true }]]);
  });

  it('stays at the bottom when a scroll event from the cut glide arrives during a burst', async () => {
    const { arrive, result } = await followAt(now);
    await arrive('m2', 0);
    await arrive('m3', 120);
    await act(async () => {
      result().onScroll({ nativeEvent: { contentOffset: { y: 0 }, contentSize: { height: 3000 }, layoutMeasurement: { height: 800 } } } as never);
    });
    expect(result().away).toBe(false);
  });

  it('follows a new bubble taller than the leave distance when the list reports its grown height before the size change', async () => {
    const { scrollToEnd, arrive, result } = await followAt(now);
    const scrolled = (y: number, height: number) =>
      act(async () => {
        result().onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height }, layoutMeasurement: { height: 800 } } } as never);
      });
    await scrolled(2200, 3000);
    await act(async () => {
      result().jump();
      jest.advanceTimersByTime(1000);
    });
    scrollToEnd.mockClear();
    await scrolled(2200, 3300);
    await arrive('m2', 1000);
    expect(result().away).toBe(false);
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
  });

  it('follows a new bubble whose height reaches the list only after the size change scrolled to the old end', async () => {
    const scrollToEnd = jest.fn();
    const list = { current: { getNativeScrollRef: () => ({ scrollToEnd }) } } as never;
    const hook = await renderHook(({ newest }: { newest: string }) => useFollowBottom(12, list, newest, true, true), { initialProps: { newest: 'm1' } });
    const scrolled = (y: number, height: number) =>
      act(async () => {
        hook.result.current.onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height }, layoutMeasurement: { height: 800 } } } as never);
        jest.advanceTimersByTime(20);
      });
    await scrolled(2200, 3000);
    await hook.rerender({ newest: 'm2' });
    await act(async () => {
      hook.result.current.onContentSize();
      jest.advanceTimersByTime(800);
    });
    scrollToEnd.mockClear();
    await scrolled(2200, 3250);
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
    expect(hook.result.current.away).toBe(false);
  });

  it('stays at the bottom through the scroll events of its own scroll to the end and follows the row that grew meanwhile', async () => {
    const scrollToEnd = jest.fn();
    const list = { current: { getNativeScrollRef: () => ({ scrollToEnd }) } } as never;
    const hook = await renderHook(({ newest }: { newest: string }) => useFollowBottom(12, list, newest, true, true), { initialProps: { newest: 'm1' } });
    const scrolled = (y: number, height: number) =>
      act(async () => {
        hook.result.current.onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height }, layoutMeasurement: { height: 800 } } } as never);
        jest.advanceTimersByTime(20);
      });
    await scrolled(2200, 3000);
    await hook.rerender({ newest: 'm2' });
    await act(async () => {
      hook.result.current.onContentSize();
      jest.advanceTimersByTime(20);
    });
    await scrolled(1100, 3000);
    scrollToEnd.mockClear();
    await scrolled(2200, 3250);
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(hook.result.current.away).toBe(false);
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
  });

  it('keeps gliding to the end when the list grows during the glide', async () => {
    const { scrollToEnd, result } = await followAt(now);
    const scrolled = (y: number, height: number) =>
      act(async () => {
        result().onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height }, layoutMeasurement: { height: 800 } } } as never);
        jest.advanceTimersByTime(20);
      });
    await scrolled(2200, 3000);
    await act(async () => {
      result().jump();
      jest.advanceTimersByTime(20);
    });
    scrollToEnd.mockClear();
    await scrolled(2200, 3250);
    expect(scrollToEnd.mock.calls).toEqual([[{ animated: true }]]);
  });

  it('lets the reader leave the bottom when rows above are measured while the finger drags up', async () => {
    const scrollToEnd = jest.fn();
    const list = { current: { getNativeScrollRef: () => ({ scrollToEnd }) } } as never;
    const hook = await renderHook(({ newest }: { newest: string }) => useFollowBottom(12, list, newest, true, true), { initialProps: { newest: 'm1' } });
    const scrolled = (y: number, height: number) =>
      act(async () => {
        hook.result.current.onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height }, layoutMeasurement: { height: 800 } } } as never);
        jest.advanceTimersByTime(20);
      });
    await scrolled(2200, 3000);
    await act(async () => {
      hook.result.current.onHand();
    });
    await scrolled(2150, 3000);
    await act(async () => {
      hook.result.current.onContentSize();
      jest.advanceTimersByTime(20);
    });
    await scrolled(1900, 3100);
    await scrolled(1700, 3200);
    await act(async () => {
      hook.result.current.onDragEnd({ nativeEvent: { velocity: { y: 0 } } } as never);
      jest.advanceTimersByTime(1000);
    });
    expect(hook.result.current.away).toBe(true);
    scrollToEnd.mockClear();
    await hook.rerender({ newest: 'm2' });
    await act(async () => {
      hook.result.current.onContentSize();
      jest.advanceTimersByTime(20);
    });
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it('does not start a glide that would hold the bottom while the finger drags up', async () => {
    const { arrive, result } = await followAt(now);
    const scrolled = (y: number, height: number) =>
      act(async () => {
        result().onScroll({ nativeEvent: { contentOffset: { y }, contentSize: { height }, layoutMeasurement: { height: 800 } } } as never);
        jest.advanceTimersByTime(20);
      });
    await scrolled(2200, 3000);
    await act(async () => {
      result().onHand();
    });
    await arrive('m2', 1000);
    await scrolled(1700, 3000);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(result().away).toBe(true);
  });

  it('scrolls to the end again on the next frame, after Android has drawn the taller list', async () => {
    const scrollToEnd = jest.fn();
    const list = { current: { getNativeScrollRef: () => ({ scrollToEnd }) } } as never;
    const hook = await renderHook(({ newest }: { newest: string }) => useFollowBottom(12, list, newest, true, true), { initialProps: { newest: 'm1' } });
    await hook.rerender({ newest: 'm2' });
    await act(async () => {
      hook.result.current.onContentSize();
      jest.advanceTimersByTime(100);
    });
    expect(scrollToEnd.mock.calls).toEqual([[{ animated: false }], [{ animated: false }]]);
  });

  it('does not scroll to the end again once the finger is down', async () => {
    const scrollToEnd = jest.fn();
    const list = { current: { getNativeScrollRef: () => ({ scrollToEnd }) } } as never;
    const hook = await renderHook(({ newest }: { newest: string }) => useFollowBottom(12, list, newest, true, true), { initialProps: { newest: 'm1' } });
    await hook.rerender({ newest: 'm2' });
    await act(async () => {
      hook.result.current.onContentSize();
      hook.result.current.onHand();
      jest.advanceTimersByTime(100);
    });
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
  });

  it('snaps to the end when a glide settles, in case the glide aimed at an end the list has since passed', async () => {
    const { scrollToEnd, arrive } = await followAt(now);
    await arrive('m2', 0);
    scrollToEnd.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(800);
    });
    expect(scrollToEnd.mock.calls).toEqual([[{ animated: false }]]);
  });

  it('leaves the bottom when the user scrolls up past the leave distance', async () => {
    const { result } = await followAt(now);
    await act(async () => {
      result().onScroll({ nativeEvent: { contentOffset: { y: 2200 }, contentSize: { height: 3000 }, layoutMeasurement: { height: 800 } } } as never);
      result().onHand();
      result().onScroll({ nativeEvent: { contentOffset: { y: 1900 }, contentSize: { height: 3000 }, layoutMeasurement: { height: 800 } } } as never);
    });
    expect(result().away).toBe(true);
  });

  it('goes straight down without animation when two messages arrive within 300 ms', async () => {
    const { scrollToEnd, arrive } = await followAt(now);
    await arrive('m2', 0);
    await arrive('m3', 120);
    await arrive('m4', 120);
    expect(scrollToEnd.mock.calls).toEqual([[{ animated: true }], [{ animated: false }], [{ animated: false }]]);
  });
});
