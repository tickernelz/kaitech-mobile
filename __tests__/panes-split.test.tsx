import { act, render, renderHook, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { BackHandler, Text } from 'react-native';

const mockPush = jest.fn();
let mockWindow: 'compact' | 'medium' | 'expanded' = 'expanded';
let mockAccount = 'u1_a';
let mockScreenFocused = true;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(() => (mockScreenFocused ? effect() : undefined), [effect]) }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: mockAccount } }) }));
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow }) }));
jest.mock('../src/ui/cover', () => ({ useCovered: () => false, hideWhen: () => 'auto' }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

const { Panes } = require('../src/layout/Panes') as typeof import('../src/layout/Panes');
const { useSplit } = require('../src/layout/split') as typeof import('../src/layout/split');

let mounts = 0;
function List() {
  useEffect(() => {
    mounts += 1;
  }, []);
  return <Text>list</Text>;
}

const flat = (testID: string) => Object.assign({}, ...[screen.getByTestId(testID).props.style].flat(3).filter(Boolean));
const href = (id: number) => ({ pathname: '/approvals/[source]/[id]' as const, params: { source: 'leave', id: String(id) } });

beforeEach(() => {
  mockPush.mockClear();
  mockWindow = 'expanded';
  mockAccount = 'u1_a';
  mockScreenFocused = true;
  mounts = 0;
});

describe('Panes', () => {
  test('a landscape tablet shows the list at the figcraft width beside the detail', async () => {
    await render(<Panes list={<List />} detail={<Text>detail</Text>} width={420} />);
    expect(flat('pane-list').width).toBe(420);
    expect(screen.getByText('detail')).toBeTruthy();
  });

  test('rotating between landscape and portrait keeps the same list mounted, so its scroll and drafts survive', async () => {
    const tree = () => <Panes list={<List />} detail={<Text>detail</Text>} width={420} />;
    const view = await render(tree());
    mockWindow = 'medium';
    await view.rerender(tree());
    expect(screen.queryByText('detail')).toBeNull();
    expect(flat('pane-list').width).toBeUndefined();
    mockWindow = 'expanded';
    await view.rerender(tree());
    expect(screen.getByText('detail')).toBeTruthy();
    expect(mounts).toBe(1);
  });
});

describe('useSplit', () => {
  test('a phone or portrait tablet opens the detail as its own screen', async () => {
    mockWindow = 'compact';
    const { result } = await renderHook(() => useSplit(href));
    await act(async () => result.current.open(7));
    expect(mockPush).toHaveBeenCalledWith(href(7));
    expect(result.current.selected).toBeNull();
  });

  test('a landscape tablet selects in place, and turning to portrait opens the selected detail as a screen', async () => {
    const { result, rerender } = await renderHook(() => useSplit(href));
    await act(async () => result.current.open(7));
    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current.selected).toBe(7);
    mockWindow = 'medium';
    await rerender({});
    expect(mockPush).toHaveBeenCalledWith(href(7));
    expect(result.current.selected).toBeNull();
    mockWindow = 'expanded';
    await rerender({});
    expect(result.current.selected).toBeNull();
  });

  test('turning the tablet back and forth pushes the chosen detail once, not once per turn', async () => {
    const { result, rerender } = await renderHook(() => useSplit(href));
    await act(async () => result.current.open(7));
    for (const window of ['medium', 'expanded', 'medium', 'expanded', 'medium'] as const) {
      mockWindow = window;
      await rerender({});
    }
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(href(7));
  });

  test('a screen covered by another one keeps its choice and pushes nothing when the tablet turns', async () => {
    mockScreenFocused = false;
    const { result, rerender } = await renderHook(() => useSplit(href));
    await act(async () => result.current.open(7));
    mockWindow = 'medium';
    await rerender({});
    expect(mockPush).not.toHaveBeenCalled();
    mockWindow = 'expanded';
    await rerender({});
    expect(result.current.selected).toBe(7);
  });

  test('another account never sees the selection, and Android Back clears it before leaving the screen', async () => {
    const back = jest.spyOn(BackHandler, 'addEventListener');
    const { result, rerender } = await renderHook(() => useSplit(href));
    await act(async () => result.current.open(7));
    mockAccount = 'u2_b';
    await rerender({});
    expect(result.current.selected).toBeNull();
    mockAccount = 'u1_a';
    await rerender({});
    expect(result.current.selected).toBe(7);
    const handler = back.mock.calls.at(-1)?.[1] as () => boolean;
    let handled = false;
    await act(async () => {
      handled = handler();
    });
    expect(handled).toBe(true);
    expect(result.current.selected).toBeNull();
    back.mockRestore();
  });
});
