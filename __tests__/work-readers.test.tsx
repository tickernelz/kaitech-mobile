import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();
const mockFinal = jest.fn();
const mockSettle = jest.fn();
const mockRefresh = jest.fn(async () => undefined);
const mockRpc = jest.fn();
const mockInvalidate = jest.fn();

jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u1_a', origin: 'https://lab0.test', name: 'Dewi' } }), onAccountForgotten: () => () => undefined }));
jest.mock('../src/api/odoo', () => ({ rpc: (...args: unknown[]) => mockRpc(...args), ApiError: class ApiError extends Error {} }));
jest.mock('../src/features/mom/FinalPanel', () => ({ finalKey: (meeting: number) => `mom.final.${meeting}`, useFinal: () => mockFinal() }));
jest.mock('../src/features/mom/final', () => ({ settleEdit: (...args: unknown[]) => mockSettle(...args) }));
jest.mock('../src/api/resource', () => ({ invalidate: (key: string) => mockInvalidate(key) }));

require('../src/i18n');
const { CompareScreen } = require('../src/features/mom/CompareScreen') as typeof import('../src/features/mom/CompareScreen');
const { documents, readDocument, initialsOf } = require('../src/features/reader/documents') as typeof import('../src/features/reader/documents');
const { toneOfStatus } = require('../src/features/reader/TableReader') as typeof import('../src/features/reader/TableReader');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

const edit = (id: number, state = 'proposed') => ({
  id,
  mode: 'manual',
  modeLabel: 'Manual',
  comment: 'Threshold not settled yet',
  state,
  stateLabel: state === 'proposed' ? 'Proposed' : 'Applied',
  proposedBy: 'Dewi',
  placeholders: [],
  lines: [{ id: id * 10, section: 'decisions', sectionLabel: 'Decisions', index: 0, before: 'Old decision text', after: 'New decision text', removed: false }],
});

const view = (edits: ReturnType<typeof edit>[], editable = true) => ({
  meetingId: 7,
  programmeId: 3,
  meeting: 'Gap Sales',
  programme: 'Gudang',
  versionLabel: '2',
  editable,
  edits,
  paper: { meetingDate: '3 Nov 2026' },
});

beforeEach(() => {
  mockPush.mockClear();
  mockFinal.mockReset();
  mockSettle.mockReset();
  mockRefresh.mockClear();
  mockRpc.mockReset();
  mockInvalidate.mockClear();
});

describe('Banding versi', () => {
  test('shows the current and the proposed text of each changed item side by side', async () => {
    mockFinal.mockReturnValue({ data: view([edit(1)]), error: undefined, refresh: mockRefresh });
    await render(framed(<CompareScreen programme={3} meeting={7} />));
    expect(screen.getByText('Old decision text')).toBeTruthy();
    expect(screen.getByText('New decision text')).toBeTruthy();
    expect(screen.getByText('Threshold not settled yet')).toBeTruthy();
  });

  test('using the proposed version applies that change on the server and reloads the minutes', async () => {
    mockFinal.mockReturnValue({ data: view([edit(1), edit(2)]), error: undefined, refresh: mockRefresh });
    mockSettle.mockResolvedValue(edit(2, 'applied'));
    await render(framed(<CompareScreen programme={3} meeting={7} />));
    await act(async () => fireEvent.press(screen.getByTestId('compare-edit-1')));
    await act(async () => fireEvent.press(screen.getByTestId('compare-apply')));
    expect(mockSettle).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 2, true);
    expect(mockInvalidate).toHaveBeenCalledWith('u1_a:mom.final.7');
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('a refused change keeps the screen and says why', async () => {
    mockFinal.mockReturnValue({ data: view([edit(1)]), error: undefined, refresh: mockRefresh });
    mockSettle.mockRejectedValue(new Error('This change no longer fits the minutes.'));
    await render(framed(<CompareScreen programme={3} meeting={7} />));
    await act(async () => fireEvent.press(screen.getByTestId('compare-discard')));
    expect(mockSettle).toHaveBeenCalledWith(expect.anything(), 1, false);
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  test('nothing to compare shows an empty state and no buttons', async () => {
    mockFinal.mockReturnValue({ data: view([]), error: undefined, refresh: mockRefresh });
    await render(framed(<CompareScreen programme={3} meeting={7} />));
    expect(screen.getByTestId('compare-empty')).toBeTruthy();
    expect(screen.queryByTestId('compare-apply')).toBeNull();
  });

  test('someone who may not change the minutes can compare but not apply', async () => {
    mockFinal.mockReturnValue({ data: view([edit(1)], false), error: undefined, refresh: mockRefresh });
    await render(framed(<CompareScreen programme={3} meeting={7} />));
    expect(screen.getByText('New decision text')).toBeTruthy();
    expect(screen.queryByTestId('compare-apply')).toBeNull();
  });
});

describe('documents of a programme', () => {
  const account = { id: 'u1_a' } as never;

  test('lists live documents of that programme only, newest first, with who changed them', async () => {
    mockRpc.mockResolvedValue({ length: 1, records: [{ id: 9, name: 'SOP Retur', write_date: '2026-12-03 10:00:00', write_uid: { id: 2, display_name: 'Sari Rahayu' }, final_state: 'final' }] });
    const page = await documents(account, 3, ' retur ');
    const [, model, method, , kwargs] = mockRpc.mock.calls[0];
    expect([model, method]).toEqual(['ck.source.text', 'web_search_read']);
    expect(kwargs.domain).toEqual([['engagement_id', '=', 3], ['kind', '=', 'document'], ['final_state', '!=', 'withdrawn'], ['name', 'ilike', 'retur']]);
    expect(page).toEqual({ total: 1, lines: [{ id: 9, name: 'SOP Retur', changedAt: '2026-12-03 10:00:00', changedBy: 'Sari Rahayu', changedById: 2, state: 'final' }] });
  });

  test('reading a document returns its text, and an empty body stays empty', async () => {
    mockRpc.mockResolvedValue([{ id: 9, name: 'SOP Retur', body: false, write_date: '2026-12-03 10:00:00', write_uid: false, final_state: 'draft', engagement_id: { id: 3, display_name: 'Gudang' } }]);
    await expect(readDocument(account, 9)).resolves.toMatchObject({ body: '', changedBy: '', programme: 3, programmeName: 'Gudang' });
  });

  test('a document the server no longer returns fails instead of showing nothing', async () => {
    mockRpc.mockResolvedValue([]);
    await expect(readDocument(account, 9)).rejects.toThrow();
  });

  test('initials take the first letter of the first two names', () => {
    expect(initialsOf('sari  rahayu putri')).toBe('SR');
    expect(initialsOf('')).toBe('');
  });
});

describe('table status colours', () => {
  test('known words in English and Indonesian get a tone, anything else stays neutral', () => {
    expect(toneOfStatus('Dipakai')).toBe('ok');
    expect(toneOfStatus(' servis ')).toBe('warn');
    expect(toneOfStatus('Rejected')).toBe('danger');
    expect(toneOfStatus('Tersedia')).toBe('neutral');
  });
});
