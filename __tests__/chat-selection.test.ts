import { act, renderHook } from '@testing-library/react-native';

let mockAccountId: string | null = 'u1_a';
const mockListeners = new Set<() => void>();
jest.mock('../src/features/chat/chat', () => ({
  getChat: () => ({ accountId: mockAccountId }),
  subscribeChat: (listener: () => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));

const { focusedMessage, selectChannel, selectedChannel, useSelectedChannel } = require('../src/features/chat/selection') as typeof import('../src/features/chat/selection');

function switchTo(account: string | null) {
  mockAccountId = account;
  mockListeners.forEach((listener) => listener());
}

beforeEach(() => {
  mockAccountId = 'u1_a';
  selectChannel(null);
});

describe('chat selection on a landscape tablet', () => {
  test('the conversation open beside the list belongs to the account that opened it', async () => {
    const { result } = await renderHook(() => useSelectedChannel());
    await act(async () => selectChannel(42, 900));
    expect(result.current).toBe(42);
    expect(focusedMessage()).toBe(900);
    await act(async () => switchTo('u2_b'));
    expect(result.current).toBeNull();
    expect(selectedChannel()).toBeNull();
    expect(focusedMessage()).toBeNull();
    await act(async () => switchTo('u1_a'));
    expect(result.current).toBe(42);
  });

  test('a channel picked after switching is the new account own', async () => {
    await act(async () => selectChannel(42));
    switchTo('u2_b');
    await act(async () => selectChannel(42));
    expect(selectedChannel()).toBe(42);
    switchTo('u1_a');
    expect(selectedChannel()).toBeNull();
  });
});
