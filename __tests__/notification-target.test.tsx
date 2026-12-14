import { act, renderHook } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }) }));
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({ openURL: (url: string) => mockOpenURL(url) }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u9_a', origin: 'https://lab0.test' } }) }));
let mockTeam = true;
jest.mock('../src/auth/useAccess', () => ({ useCan: () => mockTeam }));
const mockRemember = jest.fn();
jest.mock('../src/features/discovery/store', () => ({ rememberProgramme: (...args: unknown[]) => mockRemember(...args) }));

const { pushTarget, recordTarget, useOpenTarget } = require('../src/features/notifications/target') as typeof import('../src/features/notifications/target');

beforeEach(() => {
  mockPush.mockClear();
  mockNavigate.mockClear();
  mockOpenURL.mockClear();
  mockRemember.mockClear();
  mockTeam = true;
});

describe('one target for pushes and inbox rows', () => {
  it('a task assignment push carries model and res_id as strings and lands on the task', () => {
    expect(pushTarget({ model: 'project.task', res_id: '4185', db: 'lab0', uid: '887' })).toEqual({ kind: 'task', id: 4185 });
  });

  it('maps chats, programmes and other records, and ignores a payload without a record', () => {
    expect(recordTarget('discuss.channel', 4, 11)).toEqual({ kind: 'chat', channelId: 4, messageId: 11 });
    expect(recordTarget('discuss.channel', '4')).toEqual({ kind: 'chat', channelId: 4 });
    expect(recordTarget('ck.engagement', 3)).toEqual({ kind: 'programme', id: 3 });
    expect(recordTarget('kaitech.contract', 8)).toEqual({ kind: 'web', model: 'kaitech.contract', id: 8 });
    expect(pushTarget({})).toBeNull();
    expect(pushTarget({ model: 'project.task', res_id: '0' })).toBeNull();
    expect(pushTarget({ model: 'project.task', res_id: 'x' })).toBeNull();
  });
});

describe('opening a target', () => {
  it('opens a task in the app for a team account', async () => {
    const { result } = await renderHook(() => useOpenTarget());
    await act(async () => result.current({ kind: 'task', id: 4185 }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: '4185' } });
    expect(mockOpenURL).not.toHaveBeenCalled();
  });

  it('sends a client account to the web for a task, since the Tasks screens are team-only', async () => {
    mockTeam = false;
    const { result } = await renderHook(() => useOpenTarget());
    await act(async () => result.current({ kind: 'task', id: 4185 }));
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockOpenURL).toHaveBeenCalledWith('https://lab0.test/odoo/project.task/4185');
  });

  it('keeps chats, programmes and records without a screen on their existing paths', async () => {
    const { result } = await renderHook(() => useOpenTarget());
    await act(async () => result.current({ kind: 'chat', channelId: 4, messageId: 11 }));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/', params: { channel: '4', message: '11' } });
    await act(async () => result.current({ kind: 'programme', id: 3 }));
    expect(mockRemember).toHaveBeenCalledWith('u9_a', 3);
    expect(mockNavigate).toHaveBeenLastCalledWith('/discovery');
    await act(async () => result.current({ kind: 'web', model: 'kaitech.contract', id: 8 }));
    expect(mockOpenURL).toHaveBeenCalledWith('https://lab0.test/odoo/kaitech.contract/8');
    await act(async () => result.current(null));
    expect(mockPush).not.toHaveBeenCalled();
  });
});
