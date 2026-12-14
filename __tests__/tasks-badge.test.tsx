import { renderHook } from '@testing-library/react-native';

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: jest.fn(), removeItemSync: jest.fn(), getAllKeysSync: () => [] }));
const mockData: Record<string, unknown> = {};
const mockPaths: (string | null)[] = [];
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    mockPaths.push(path);
    return { data: path ? mockData[path] : undefined, loading: false, refresh: jest.fn() };
  },
  update: jest.fn(),
}));
jest.mock('../src/auth/session', () => ({ accountKnown: () => true, onAccountForgotten: () => () => undefined }));
let mockTeam = true;
jest.mock('../src/auth/useAccess', () => ({ useCan: () => mockTeam }));

const { useLateActivities } = require('../src/features/activity/useActivityOverview') as typeof import('../src/features/activity/useActivityOverview');

beforeEach(() => {
  for (const key of Object.keys(mockData)) delete mockData[key];
  mockPaths.length = 0;
  mockTeam = true;
});

describe('Tugas badge', () => {
  it('adds my late project tasks to late activities on other records, without counting task reminders twice', async () => {
    mockData['activity.systray'] = {
      groups: [
        { model: 'project.task', name: 'Task', overdue: 3, today: 0, planned: 0, total: 3 },
        { model: 'kaitech.contract', name: 'Contract', overdue: 2, today: 0, planned: 0, total: 2 },
      ],
      meetings: [],
    };
    mockData['tasks.late'] = 4;
    const { result } = await renderHook(() => useLateActivities());
    expect(result.current).toBe(6);
  });

  it('is zero before anything loads, and reads nothing for a client account', async () => {
    const { result } = await renderHook(() => useLateActivities());
    expect(result.current).toBe(0);
    mockTeam = false;
    mockPaths.length = 0;
    await renderHook(() => useLateActivities());
    expect(mockPaths).toEqual([null, null]);
  });
});
