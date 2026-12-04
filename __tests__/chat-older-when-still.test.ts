import { act, renderHook } from '@testing-library/react-native';
import { useScrollSettle } from '../src/features/chat/ui/thread/useScrollSettle';

const drag = (velocity: number) => ({ nativeEvent: { velocity: { x: 0, y: velocity } } }) as never;

async function thread() {
  const settled = jest.fn();
  const hook = await renderHook(() => useScrollSettle(settled));
  return { settled, scroll: () => hook.result.current, unmount: hook.unmount };
}

describe('older rows join a thread only once it stops scrolling', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('reports moving through a fling and settles once when the momentum ends', async () => {
    const t = await thread();
    expect(t.scroll().isMoving()).toBe(false);
    await act(async () => t.scroll().onDragStart());
    expect(t.scroll().isMoving()).toBe(true);
    await act(async () => t.scroll().onDragEnd(drag(5)));
    await act(async () => t.scroll().onMomentumScrollBegin());
    expect(t.settled).not.toHaveBeenCalled();
    await act(async () => t.scroll().onMomentumScrollEnd());
    expect(t.scroll().isMoving()).toBe(false);
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it('settles right after a slow drag that ends without a fling', async () => {
    const t = await thread();
    await act(async () => t.scroll().onDragStart());
    await act(async () => t.scroll().onDragEnd(drag(0)));
    expect(t.scroll().isMoving()).toBe(false);
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it('settles after a fling that never reports its end', async () => {
    const t = await thread();
    await act(async () => t.scroll().onDragStart());
    await act(async () => t.scroll().onDragEnd(drag(5)));
    await act(async () => jest.advanceTimersByTime(1999));
    expect(t.settled).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it('settles when momentum starts but never reports its end', async () => {
    const t = await thread();
    await act(async () => t.scroll().onDragStart());
    await act(async () => t.scroll().onDragEnd(drag(5)));
    await act(async () => t.scroll().onMomentumScrollBegin());
    expect(t.scroll().isMoving()).toBe(true);
    await act(async () => jest.advanceTimersByTime(2000));
    expect(t.scroll().isMoving()).toBe(false);
    expect(t.settled).toHaveBeenCalledTimes(1);
  });

  it('does not settle again when the list was already still', async () => {
    const t = await thread();
    await act(async () => t.scroll().onMomentumScrollEnd());
    expect(t.settled).not.toHaveBeenCalled();
  });

  it('drops a pending settle when the thread closes mid-fling', async () => {
    const t = await thread();
    await act(async () => t.scroll().onDragStart());
    await act(async () => t.scroll().onDragEnd(drag(5)));
    await t.unmount();
    await act(async () => jest.advanceTimersByTime(3000));
    expect(t.settled).not.toHaveBeenCalled();
  });
});
