import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
});
jest.mock('@shopify/flash-list', () => {
  const { createElement, Fragment } = require('react');
  return {
    FlashList: ({ ListHeaderComponent, ListEmptyComponent, ListFooterComponent, data, renderItem }: { ListHeaderComponent?: unknown; ListEmptyComponent?: unknown; ListFooterComponent?: unknown; data: unknown[]; renderItem: (row: { item: unknown; index: number }) => unknown }) =>
      createElement(Fragment, null, ListHeaderComponent, data.length ? data.map((item, index) => createElement(Fragment, { key: index }, renderItem({ item, index }))) : ListEmptyComponent, ListFooterComponent),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: mockBack, canGoBack: () => true, replace: jest.fn() }) }));
const mockAccount = { id: 'u9_a', name: 'Dewi Lestari', partnerId: 3, userId: 9, origin: 'https://a.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }) }));
const mockBearer = jest.fn();
const mockBearerFile = jest.fn();
jest.mock('../src/api/odoo', () => ({
  ...jest.requireActual('../src/api/odoo'),
  bearer: (...args: unknown[]) => mockBearer(...args),
  bearerFile: (...args: unknown[]) => mockBearerFile(...args),
  bearerHeaders: async () => ({ Authorization: 'Bearer t' }),
}));
const mockData: Record<string, unknown> = {};
const mockPaths: (string | null)[] = [];
const mockInvalidate = jest.fn();
const mockUpdate = jest.fn();
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    mockPaths.push(path);
    return { data: path ? mockData[path] : undefined, loading: false, error: undefined, refresh: async () => undefined, key: path };
  },
  update: (...args: unknown[]) => mockUpdate(...args),
  invalidate: (...args: unknown[]) => mockInvalidate(...args),
}));
const mockNotice = jest.fn();
let mockWindow: 'compact' | 'expanded' = 'compact';
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow, width: mockWindow === 'compact' ? 360 : 1192, height: 800, landscape: mockWindow !== 'compact', short: false }) }));
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

jest.mock('expo-crypto', () => ({ randomUUID: () => 'k-0000000000000003' }));

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/tables/api') as typeof import('../src/features/tables/api');
const format = require('../src/features/tables/format') as typeof import('../src/features/tables/format');
const form = require('../src/features/tables/form') as typeof import('../src/features/tables/form');
const { TableScreen } = require('../src/features/tables/TableScreen') as typeof import('../src/features/tables/TableScreen');
const { NewRowScreen } = require('../src/features/tables/NewRowScreen') as typeof import('../src/features/tables/NewRowScreen');

const columns = [
  { name: 'name', label: 'Aset', type: 'char', required: true, readonly: false, selection: null, relation_label: null, widget: null },
  { name: 'holder_id', label: 'Pemegang', type: 'many2one', required: false, readonly: false, selection: null, relation_label: 'Employee', widget: null },
  { name: 'state', label: 'Status', type: 'selection', required: false, readonly: false, selection: [['used', 'Dipakai'], ['free', 'Tersedia'], ['repair', 'Servis']], relation_label: null, widget: 'badge' },
];
const rawTable = (over: Record<string, unknown> = {}) => ({
  table: {
    id: 12,
    name: 'Inventaris Laptop',
    model: 'x_laptop',
    views: ['list', 'kanban', 'calendar', 'gallery'],
    can_create: true,
    row_count: 42,
    columns,
    kanban: { group_by: 'state', label: 'Status' },
    calendar: { date_start: 'bought_on', date_stop: null, all_day: null },
    gallery: { image_field: 'image_512' },
    form: [
      columns[0],
      columns[1],
      columns[2],
      { name: 'price', label: 'Harga', type: 'monetary', required: false, readonly: false, selection: null, relation_label: null, widget: null },
      { name: 'tag_ids', label: 'Tag', type: 'many2many', required: false, readonly: false, selection: null, relation_label: 'Tag', widget: null },
      { name: 'active', label: 'Aktif', type: 'boolean', required: false, readonly: false, selection: null, relation_label: null, widget: null },
    ],
    ...over,
  },
});
const rawRow = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  display_name: `KT-LP-0${id}`,
  values: { name: `KT-LP-0${id}`, holder_id: { id: 4, name: 'Dewi Lestari' }, state: 'used', bought_on: '2026-12-08' },
  group: 'used',
  has_image: false,
  ...over,
});
const info = (over: Record<string, unknown> = {}) => api.infoFrom(rawTable(over));

beforeEach(() => {
  for (const mock of [mockPush, mockBack, mockBearer, mockInvalidate, mockUpdate, mockNotice]) mock.mockReset();
  for (const key of Object.keys(mockData)) delete mockData[key];
  mockPaths.length = 0;
  mockWindow = 'compact';
});

describe('table answers', () => {
  it('reads the table and drops columns of unknown types', () => {
    const table = api.infoFrom(rawTable({ columns: [...columns, { name: 'blob', label: 'Blob', type: 'binary' }], views: ['kanban', 'odd'] }));
    expect(table.columns.map((column) => column.name)).toEqual(['name', 'holder_id', 'state']);
    expect(table.views).toEqual(['list', 'kanban']);
    expect(table.kanban).toEqual({ groupBy: 'state', label: 'Status' });
    expect(() => api.infoFrom({})).toThrow(ApiError);
  });

  it('writes each value the way the person reads it', () => {
    const words = { yes: 'Ya', no: 'Tidak' };
    const [name, holder, state] = info().columns;
    expect(format.cellText(holder, { id: 4, name: 'Dewi' }, 'id-ID', 'Asia/Jakarta', words)).toBe('Dewi');
    expect(format.cellText(state, 'repair', 'id-ID', 'Asia/Jakarta', words)).toBe('Servis');
    expect(format.cellText(name, null, 'id-ID', 'Asia/Jakarta', words)).toBe('');
    expect(format.cellText({ ...name, type: 'boolean' }, false, 'id-ID', 'Asia/Jakarta', words)).toBe('Tidak');
    expect(format.cellText({ ...name, type: 'monetary' }, 1250000, 'id-ID', 'Asia/Jakarta', words)).toBe('1.250.000,00');
    expect(format.cellText({ ...name, type: 'datetime' }, '2026-12-06 23:30:00', 'en-US', 'Asia/Jakarta', words)).toBe('Dec 7, 2026 06.30');
    expect(format.cellText({ ...name, type: 'many2many' }, [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], 'en-US', 'UTC', words)).toBe('A, B');
  });

  it('uses the kanban selection as the status column', () => {
    expect(format.listShape(info())).toMatchObject({ status: { name: 'state' }, shown: [{ name: 'name' }, { name: 'holder_id' }] });
    expect(format.listShape(info({ kanban: null, columns: columns.slice(0, 2) })).status).toBeNull();
  });

  it('checks numbers before sending and leaves empty required fields to the server defaults', () => {
    const table = info();
    expect(form.checkDraft(table.form, {}, { price: '12,5x' })).toEqual({ values: { active: false }, problems: { price: 'number' } });
    expect(form.checkDraft(table.form, { holder_id: 4, tag_ids: [1, 2], state: 'free' }, { name: ' KT-LP-050 ', price: '1.250,5' }).problems).toEqual({ price: 'number' });
    const ok = form.checkDraft(table.form, { holder_id: 4, tag_ids: [], state: 'free' }, { name: ' KT-LP-050 ', price: '1250,5' });
    expect(ok).toEqual({ values: { name: 'KT-LP-050', holder_id: 4, state: 'free', price: 1250.5, active: false }, problems: {} });
  });

  it('turns a pasted row link into its table and row and back', () => {
    const href = api.rowUrl('https://a.test', 12, 31);
    expect(href).toBe('https://a.test/odoo/action-12/31');
    expect(api.rowOf(href, 'https://a.test')).toEqual({ table: 12, row: 31 });
    expect(api.rowOf('https://other.test/odoo/action-12/31', 'https://a.test')).toBeNull();
    expect(api.rowOf('https://a.test/odoo/action-12', 'https://a.test')).toBeNull();
  });
});

describe('Table on a tablet (figcraft Tablet · Tabel)', () => {
  it('puts New row beside the view chips instead of a floating button, and it still opens the form', async () => {
    mockWindow = 'expanded';
    mockData[api.infoPath(12)] = info();
    mockData[api.rowsPath(12, {})] = api.rowsFrom({ rows: [rawRow(31)], next_cursor: null, total: 1 });
    await render(framed(<TableScreen id={12} />));
    expect(screen.queryByTestId('table-new-surface')).toBeNull();
    await fireEvent.press(screen.getByTestId('table-new'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/tables/[id]/new', params: { id: '12' } });
  });
});

describe('Table screen', () => {
  it('reads rows as a list with a status pill and opens one', async () => {
    mockData[api.infoPath(12)] = info();
    mockData[api.rowsPath(12, {})] = api.rowsFrom({ rows: [rawRow(31), rawRow(33, { values: { name: 'KT-LP-033', holder_id: null, state: 'free' } })], next_cursor: null, total: 2 });
    await render(framed(<TableScreen id={12} />));
    expect(screen.getByText('Table · 42 rows')).toBeTruthy();
    expect(screen.getByText('Dipakai')).toBeTruthy();
    expect(screen.getByText('Tersedia')).toBeTruthy();
    expect(screen.getByTestId('table-note')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('table-row-31'));
    expect(screen.getByTestId('table-row-sheet')).toBeTruthy();
    expect(screen.getByTestId('row-fact-holder_id')).toHaveTextContent('PemegangDewi Lestari');
    await fireEvent.press(screen.getByTestId('table-new'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/tables/[id]/new', params: { id: '12' } });
  });

  it('opens the row a pasted link names once it is loaded', async () => {
    mockData[api.infoPath(12)] = info();
    mockData[api.rowsPath(12, {})] = api.rowsFrom({ rows: [rawRow(31), rawRow(32)], next_cursor: null, total: 2 });
    await render(framed(<TableScreen id={12} focusRow={32} />));
    expect(screen.getByTestId('table-row-sheet-title')).toHaveTextContent('KT-LP-032');
  });

  it('lays the kanban out by the server groups and loads each lane with its group', async () => {
    mockData[api.infoPath(12)] = info();
    mockData['tables.groups.12'] = [
      { key: 'used', label: 'Dipakai', count: 2 },
      { key: 'none', label: null, count: 0 },
    ];
    mockData[api.rowsPath(12, { group: 'used', limit: 20 })] = api.rowsFrom({ rows: [rawRow(31)], next_cursor: 'c2', total: 2 });
    mockData[api.rowsPath(12, { group: 'none', limit: 20 })] = api.rowsFrom({ rows: [], next_cursor: null, total: 0 });
    mockBearer.mockResolvedValue({ rows: [rawRow(34)], next_cursor: null, total: 2 });
    await render(framed(<TableScreen id={12} />));
    await fireEvent.press(screen.getByTestId('table-view-kanban'));
    expect(screen.getByTestId('table-lane-used')).toBeTruthy();
    expect(screen.getByText('Not set')).toBeTruthy();
    expect(screen.getByText('Empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('table-lane-more-used'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/tables/12/rows', { query: { limit: 20, group: 'used', cursor: 'c2' } });
    expect(screen.getByTestId('table-card-34')).toBeTruthy();
  });

  it('asks the calendar for the shown week and puts rows on their day', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-07T05:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    mockData[api.infoPath(12)] = info();
    mockData[api.rowsPath(12, { start: '2026-12-07', end: '2026-12-13', limit: 100 })] = api.rowsFrom({ rows: [rawRow(31)], next_cursor: null, total: 1 });
    await render(framed(<TableScreen id={12} />));
    await fireEvent.press(screen.getByTestId('table-view-calendar'));
    expect(screen.getByTestId('table-calendar-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('table-day-2026-12-08'));
    expect(screen.getByTestId('table-card-31')).toBeTruthy();
    jest.useRealTimers();
  });

  it('shows gallery tiles with a placeholder when a row has no picture', async () => {
    mockData[api.infoPath(12)] = info();
    mockData[api.rowsPath(12, {})] = api.rowsFrom({ rows: [rawRow(31)], next_cursor: null, total: 1 });
    await render(framed(<TableScreen id={12} />));
    await fireEvent.press(screen.getByTestId('table-view-gallery'));
    expect(screen.getByTestId('table-tile-31')).toBeTruthy();
  });

  it('keys a row picture by the account so another account never gets it from the cache', async () => {
    mockData[api.infoPath(12)] = info();
    mockData[api.rowsPath(12, {})] = api.rowsFrom({ rows: [rawRow(31, { has_image: true })], next_cursor: null, total: 1 });
    await render(framed(<TableScreen id={12} />));
    await fireEvent.press(screen.getByTestId('table-view-gallery'));
    const image = await screen.findByTestId('table-image-31');
    expect(image.props.source).toEqual(expect.arrayContaining([expect.objectContaining({ cacheKey: 'u9_a:table:12:row:31' })]));
    expect(image.props.cachePolicy).toBe('memory');
  });

  it('hides views the table does not have and the new row button without the right', async () => {
    mockData[api.infoPath(12)] = info({ views: ['list'], can_create: false, kanban: null });
    mockData[api.rowsPath(12, {})] = api.rowsFrom({ rows: [], next_cursor: null, total: 0 });
    await render(framed(<TableScreen id={12} />));
    expect(screen.queryByTestId('table-views')).toBeNull();
    expect(screen.queryByTestId('table-new')).toBeNull();
    expect(screen.queryByTestId('table-filter')).toBeNull();
    expect(screen.getByTestId('table-rows-empty')).toBeTruthy();
  });
});

describe('New row', () => {
  it('marks a number it cannot read without sending, and a required field the server could not fill under that field', async () => {
    mockData[api.infoPath(12)] = info();
    mockBearer.mockRejectedValue(new ApiError('required_missing', 400, null, null, { error: 'invalid_request', error_code: 'required_missing', field: 'name' }));
    await render(framed(<NewRowScreen id={12} />));
    await fireEvent.changeText(screen.getByTestId('row-field-price'), 'dua');
    await fireEvent.press(screen.getByTestId('table-new-row-save'));
    expect(screen.getByTestId('row-field-price-problem')).toHaveTextContent('Write a number.');
    expect(mockBearer).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('row-field-price'), '2');
    await fireEvent.press(screen.getByTestId('table-new-row-save'));
    expect(screen.getByTestId('row-field-name-problem')).toHaveTextContent('Fill in every required field.');
  });

  it('sends typed values with picked relations and shows a field refusal under the field', async () => {
    mockData[api.infoPath(12)] = info();
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/tables/12/options') return { options: [{ id: 4, name: 'Dewi Lestari' }] };
      throw new ApiError('value_invalid', 400, null, null, { error: 'invalid_request', error_code: 'value_invalid', field: 'price' });
    });
    await render(framed(<NewRowScreen id={12} />));
    await fireEvent.changeText(screen.getByTestId('row-field-name'), 'KT-LP-050');
    await fireEvent.changeText(screen.getByTestId('row-field-price'), '1250,5');
    await fireEvent.press(screen.getByTestId('row-field-holder_id'));
    await waitFor(() => expect(screen.getByTestId('row-option-4')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('row-option-4'));
    await fireEvent.press(screen.getByTestId('row-field-state'));
    await fireEvent.press(screen.getByTestId('row-choice-free'));
    await fireEvent.press(screen.getByTestId('table-new-row-save'));
    const sent = mockBearer.mock.calls.find((call) => call[1] === '/kaitech_mobile/tables/12/rows');
    expect(sent?.[2]).toEqual({ method: 'POST', body: { values: { name: 'KT-LP-050', holder_id: 4, state: 'free', price: 1250.5, active: false }, key: 'k-0000000000000003' } });
    expect(screen.getByTestId('row-field-price-problem')).toHaveTextContent("One of the values isn't valid.");
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('saves a row and refreshes the table', async () => {
    mockData[api.infoPath(12)] = info();
    mockBearer.mockResolvedValue({ row: rawRow(50, { display_name: 'KT-LP-050' }), replayed: false });
    await render(framed(<NewRowScreen id={12} />));
    await fireEvent.changeText(screen.getByTestId('row-field-name'), 'KT-LP-050');
    await fireEvent.press(screen.getByTestId('table-new-row-save'));
    expect(mockInvalidate).toHaveBeenCalledWith('u9_a:tables.rows.12.');
    expect(mockNotice).toHaveBeenCalledWith('KT-LP-050 added');
    expect(mockBack).toHaveBeenCalled();
  });
});
