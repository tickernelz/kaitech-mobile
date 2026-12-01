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

  it('goes straight down without animation when two messages arrive within 300 ms', async () => {
    const { scrollToEnd, arrive } = await followAt(now);
    await arrive('m2', 0);
    await arrive('m3', 120);
    await arrive('m4', 120);
    expect(scrollToEnd.mock.calls).toEqual([[{ animated: true }], [{ animated: false }], [{ animated: false }]]);
  });
});
