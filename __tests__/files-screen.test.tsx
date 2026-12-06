import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BackHandler, StyleSheet } from 'react-native';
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
jest.mock('expo-router', () => ({ useFocusEffect: require('./fixtures/focus').useFocusEffect, useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: mockBack, canGoBack: () => true, replace: jest.fn() }) }));
const { screenFocus } = require('./fixtures/focus') as typeof import('./fixtures/focus');
const mockAccount = { id: 'u9_a', name: 'Dewi Lestari', partnerId: 3, userId: 9, origin: 'https://a.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockActive ?? mockAccount }) }));
let mockActive: { id: string } | null = null;
const mockBearer = jest.fn();
const mockBearerFile = jest.fn();
const mockRpc = jest.fn();
jest.mock('../src/api/odoo', () => ({
  ...jest.requireActual('../src/api/odoo'),
  bearer: (...args: unknown[]) => mockBearer(...args),
  bearerFile: (...args: unknown[]) => mockBearerFile(...args),
  rpc: (...args: unknown[]) => mockRpc(...args),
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
let mockWindow: 'expanded' | null = null;
jest.mock('../src/layout/windowClass', () => {
  const actual = jest.requireActual('../src/layout/windowClass');
  return { ...actual, useWindowClass: () => (mockWindow ? { windowClass: mockWindow, width: 1192, height: 772, landscape: true, short: false } : actual.useWindowClass()) };
});
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

const mockPick = jest.fn();
jest.mock('expo-document-picker', () => ({ getDocumentAsync: (...args: unknown[]) => mockPick(...args) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'k-0000000000000001' }));
const mockFiles: { copied: [string, string][]; deleted: string[] } = { copied: [], deleted: [] };
jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) => parts.map((part) => (typeof part === 'string' ? part : (part as { uri: string }).uri)).join('/');
  class Entry {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return true;
    }
    delete() {
      mockFiles.deleted.push(this.uri);
    }
    create() {}
    copy(target: { uri: string }) {
      mockFiles.copied.push([this.uri, target.uri]);
    }
  }
  return { File: Entry, Directory: Entry, Paths: { cache: 'file:///cache', document: 'file:///doc' } };
});
const mockLimit = { value: null as number | null };
jest.mock('../src/features/chat/limits', () => ({ useUploadLimit: () => mockLimit.value }));
jest.mock('../src/features/chat/chat', () => ({
  useChat: (select: (state: unknown) => unknown) =>
    select({ conversations: [{ id: 41, type: 'group', name: 'Tim Discovery', archived: false, agent: false, bot: null }, { id: 42, type: 'chat', name: 'Kai', archived: false, agent: true, bot: null }] }),
}));

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/files/api') as typeof import('../src/features/files/api');
const format = require('../src/features/files/format') as typeof import('../src/features/files/format');
const { FilesScreen } = require('../src/features/files/FilesScreen') as typeof import('../src/features/files/FilesScreen');

const rawFile = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  name: `Opname-${id}.pdf`,
  mimetype: 'application/pdf',
  size: 2_516_582,
  created_at: '2026-12-01 02:12:00',
  created_by: { id: 9, name: 'Dewi Lestari' },
  space: 'mine',
  place: { kind: 'mine', id: null, name: null },
  project: null,
  can_change_access: true,
  has_thumbnail: false,
  ...over,
});
const files = (rows: unknown[], next: string | null = null) => api.pageFrom({ files: rows, next_cursor: next });

beforeEach(() => {
  screenFocus.focused = true;
  for (const mock of [mockPush, mockBack, mockBearer, mockBearerFile, mockRpc, mockInvalidate, mockUpdate, mockNotice, mockPick]) mock.mockReset();
  for (const key of Object.keys(mockData)) delete mockData[key];
  mockPaths.length = 0;
  mockLimit.value = null;
  mockFiles.copied = [];
  mockFiles.deleted = [];
  mockWindow = null;
  mockActive = null;
});

describe('file answers', () => {
  it('keeps the fields it knows and drops rows without an id', () => {
    const page = api.pageFrom({ files: [rawFile(3, { space: 'odd', place: { kind: 'nowhere' } }), { name: 'no id' }, 'junk'], next_cursor: 'c2' });
    expect(page.next).toBe('c2');
    expect(page.files).toHaveLength(1);
    expect(page.files[0]).toMatchObject({ id: 3, space: 'mine', place: { kind: 'mine' }, canChangeAccess: true, createdBy: { id: 9, name: 'Dewi Lestari' } });
    expect(api.pageFrom(null)).toEqual({ files: [], next: null });
    expect(api.foldersFrom({ projects: [{ id: 5, name: 'Gudang', file_count: 14 }, { name: 'no id' }] })).toEqual([{ id: 5, name: 'Gudang', fileCount: 14 }]);
  });

  it('names the kind of a file by its type, then by its extension', () => {
    expect(format.tileOf({ name: 'a.PDF', mimetype: '' }).icon).toBe('pdf');
    expect(format.tileOf({ name: 'stock.xlsx', mimetype: 'application/octet-stream' }).fill).toBe('okBand');
    expect(format.tileOf({ name: 'gudang.jpg', mimetype: 'image/jpeg' }).icon).toBe('image');
    expect(format.tileOf({ name: 'archive.zip', mimetype: 'application/zip' }).icon).toBe('file');
    expect(format.sizeText(2_516_582, 'id-ID')).toBe('2,4 MB');
    expect(format.sizeText(880_640, 'en-US')).toBe('860 KB');
    expect(format.sizeText(410, 'en-US')).toBe('410 B');
  });

  it('says today with the time, yesterday by name, and older days by date', () => {
    const now = new Date(2026, 11, 5, 15, 0);
    const today = new Date(2026, 11, 5, 9, 12);
    const stamp = (at: Date) => at.toISOString().slice(0, 19).replace('T', ' ');
    expect(format.whenOf(stamp(today), now, 'id-ID')).toEqual({ kind: 'today', time: '09.12' });
    expect(format.whenOf(stamp(new Date(2026, 11, 4, 9)), now, 'id-ID')).toEqual({ kind: 'yesterday' });
    expect(format.whenOf(stamp(new Date(2026, 10, 1, 9)), now, 'en-US')?.kind).toBe('date');
    expect(format.whenOf(null, now, 'en-US')).toBeNull();
  });

  it('uploads with the key and the project as form fields', async () => {
    mockBearerFile.mockResolvedValue({ file: rawFile(8), replayed: false });
    const file = await api.uploadFile(mockAccount as never, { uri: 'file:///x.pdf', mimeType: 'application/pdf' }, 'k-0000000000000009', { place: 'project', projectId: 5 });
    expect(file.id).toBe(8);
    expect(mockBearerFile).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/files', 'file:///x.pdf', 'application/pdf', { key: 'k-0000000000000009', project_id: '5' });
    await api.uploadFile(mockAccount as never, { uri: 'file:///x.pdf', mimeType: 'application/pdf' }, 'k-0000000000000009', { place: 'task', taskId: 8 });
    expect(mockBearerFile).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/files', 'file:///x.pdf', 'application/pdf', { key: 'k-0000000000000009', task_id: '8' });
  });

  it('tells places apart by kind and id', () => {
    expect(api.samePlace({ place: 'task', taskId: 3 }, { place: 'task', taskId: 3 })).toBe(true);
    expect(api.samePlace({ place: 'project', projectId: 3 }, { place: 'task', taskId: 3 })).toBe(false);
    expect(api.samePlace({ place: 'mine' }, { place: 'mine' })).toBe(true);
    expect(api.placeOf(api.fileFrom(rawFile(1, { place: { kind: 'task', id: 4, name: 'T' } }))!)).toEqual({ place: 'task', taskId: 4 });
    expect(api.placeOf(api.fileFrom(rawFile(1, { space: 'shared', place: { kind: 'chat', id: 4, name: 'C' } }))!)).toBeNull();
  });
});

describe('Files on a landscape tablet (figcraft Tablet · Berkas)', () => {
  it('lists at 460 dp, shows a picked file beside the list, and uploads from the header', async () => {
    mockWindow = 'expanded';
    mockData[api.filesPath('mine', null, '')] = files([rawFile(1), rawFile(2, { name: 'Selisih.xlsx', size: 880_640, place: { kind: 'project', id: 4, name: 'Gudang Contoh' } })]);
    await render(framed(<FilesScreen />));
    expect(StyleSheet.flatten(screen.getByTestId('pane-list').props.style).width).toBe(460);
    expect(screen.getByTestId('files-pick')).toHaveTextContent('Choose a file to see it here.');
    expect(screen.getByTestId('files-upload').props.accessibilityRole).toBe('button');
    expect(screen.queryByTestId('files-upload-surface')).toBeNull();
    await fireEvent.press(screen.getByTestId('files-file-2'));
    expect(mockBearerFile).not.toHaveBeenCalled();
    expect(screen.getByTestId('files-file-2').props.accessibilityState.selected).toBe(true);
    const facts = screen.getByTestId('files-pane-facts');
    expect(facts).toHaveTextContent('Gudang Contoh', { exact: false });
    expect(facts).toHaveTextContent('Dewi Lestari', { exact: false });
    await fireEvent.press(screen.getByTestId('files-pane-share'));
    expect(screen.getByText('Share to')).toBeTruthy();
  });

  it('switching to an account whose list holds the same file id shows no pane for the file picked under the other account', async () => {
    mockWindow = 'expanded';
    mockData[api.filesPath('mine', null, '')] = files([rawFile(2)]);
    const view = await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-file-2'));
    expect(screen.getByTestId('files-pane')).toBeTruthy();
    mockActive = { ...mockAccount, id: 'u2_b' };
    await view.rerender(framed(<FilesScreen />));
    expect(screen.queryByTestId('files-pane')).toBeNull();
    expect(screen.getByTestId('files-pick')).toBeTruthy();
  });
});

describe('Files screen', () => {
  it('lists my files and opens the row menu', async () => {
    mockData[api.filesPath('mine', null, '')] = files([rawFile(1), rawFile(2, { name: 'Selisih.xlsx', mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })]);
    await render(framed(<FilesScreen />));
    expect(screen.getByTestId('files-file-1')).toBeTruthy();
    expect(screen.getByText('Selisih.xlsx')).toBeTruthy();
    expect(screen.getByTestId('files-upload')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('files-file-1-more'));
    expect(screen.getByText('Change access')).toBeTruthy();
    expect(screen.getByText('Share to a chat')).toBeTruthy();
  });

  it('shows team projects as folders, then the files of the one opened', async () => {
    mockData['files.folders.'] = [{ id: 5, name: 'Gudang Contoh', fileCount: 14 }];
    mockData[api.filesPath('project', 5, '')] = files([rawFile(7, { space: 'project', place: { kind: 'project', id: 5, name: 'Gudang Contoh' } })]);
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-space-project'));
    expect(screen.queryByTestId('files-upload')).toBeNull();
    expect(screen.getByText('14 files')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('files-folder-5'));
    expect(screen.getByTestId('files-file-7')).toBeTruthy();
    expect(screen.getByTestId('files-upload')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('files-trail-root'));
    expect(screen.getByTestId('files-folder-5')).toBeTruthy();
  });

  it('goes up from a project folder to the folder list on Android back, and leaves Files only from there', async () => {
    let handlers: (() => boolean)[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler as () => boolean);
      return { remove: () => (handlers = handlers.filter((item) => item !== handler)) };
    });
    mockData['files.folders.'] = [{ id: 5, name: 'Gudang Contoh', fileCount: 14 }];
    mockData[api.filesPath('project', 5, '')] = files([rawFile(7, { space: 'project', place: { kind: 'project', id: 5, name: 'Gudang Contoh' } })]);
    await render(framed(<FilesScreen initialSpace="project" initialFolder={{ id: 5, name: 'Gudang Contoh', fileCount: 0 }} />));
    expect(screen.getByTestId('files-file-7')).toBeTruthy();
    let handled = false;
    await act(async () => {
      handled = handlers.at(-1)?.() ?? false;
    });
    expect(handled).toBe(true);
    expect(screen.getByTestId('files-folder-5')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
    expect(handlers).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('files-folder-5'));
    expect(handlers).toHaveLength(1);
    jest.restoreAllMocks();
  });

  it('leaves Android back to the screen pushed over a project folder, such as the PDF viewer', async () => {
    const navigator = jest.fn(() => true);
    let handlers: (() => boolean)[] = [navigator];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler as () => boolean);
      return { remove: () => (handlers = handlers.filter((item) => item !== handler)) };
    });
    mockData[api.filesPath('project', 5, '')] = files([rawFile(7, { space: 'project', place: { kind: 'project', id: 5, name: 'Gudang Contoh' } })]);
    const element = () => <FilesScreen initialSpace="project" initialFolder={{ id: 5, name: 'Gudang Contoh', fileCount: 0 }} />;
    const view = await render(framed(element()));
    expect(handlers).toHaveLength(2);
    screenFocus.focused = false;
    await view.rerender(framed(element()));
    await act(async () => {
      handlers.at(-1)?.();
    });
    expect(navigator).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('files-file-7')).toBeTruthy();
    screenFocus.focused = true;
    await view.rerender(framed(element()));
    expect(handlers).toHaveLength(2);
    jest.restoreAllMocks();
  });

  it('opens straight into the project a search result named, with its search', async () => {
    mockData[api.filesPath('project', 5, 'Opname')] = files([rawFile(7, { name: 'Opname.pdf', space: 'project', place: { kind: 'task', id: 81, name: 'Opname' } })]);
    await render(framed(<FilesScreen initialQuery="Opname" initialSpace="project" initialFolder={{ id: 5, name: 'Gudang Contoh', fileCount: 0 }} />));
    expect(screen.getByTestId('files-file-7')).toBeTruthy();
    expect(screen.getByTestId('files-search')).toBeTruthy();
  });

  it('says so when nothing was shared and offers no upload there', async () => {
    mockData[api.filesPath('shared', null, '')] = files([]);
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-space-shared'));
    expect(screen.getByTestId('files-empty')).toBeTruthy();
    expect(screen.getByText('Nobody has shared a file with you in chat yet')).toBeTruthy();
    expect(screen.queryByTestId('files-upload')).toBeNull();
  });

  it('refuses a file over the server limit before sending it', async () => {
    mockLimit.value = 1024;
    mockData[api.filesPath('mine', null, '')] = files([]);
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/big.pdf', name: 'big.pdf', size: 4096, mimeType: 'application/pdf' }] });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-upload'));
    expect(mockBearerFile).not.toHaveBeenCalled();
    expect(mockNotice).toHaveBeenCalledWith('This file is too large. The limit is 1 KB.');
  });

  it('uploads a picked file to my files and refreshes the lists', async () => {
    mockData[api.filesPath('mine', null, '')] = files([]);
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/DocumentPicker/x1.pdf', name: 'a.pdf', size: 10, mimeType: 'application/pdf' }] });
    mockBearerFile.mockResolvedValue({ file: rawFile(9, { name: 'a.pdf' }), replayed: false });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-upload'));
    expect(mockFiles.copied).toEqual([['file:///cache/DocumentPicker/x1.pdf', 'file:///cache/files-upload/k-0000000000000001/a.pdf']]);
    expect(mockBearerFile).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/files', 'file:///cache/files-upload/k-0000000000000001/a.pdf', 'application/pdf', { key: 'k-0000000000000001' });
    expect(mockFiles.deleted).toEqual(['file:///cache/DocumentPicker/x1.pdf', 'file:///cache/files-upload/k-0000000000000001']);
    expect(mockInvalidate).toHaveBeenCalledWith('u9_a:files.');
    expect(mockNotice).toHaveBeenCalledWith('a.pdf uploaded');
  });

  it('tells the reason when the server refuses the upload', async () => {
    mockData[api.filesPath('mine', null, '')] = files([]);
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/DocumentPicker/x1.pdf', name: 'a.pdf', size: 10, mimeType: 'application/pdf' }] });
    mockBearerFile.mockRejectedValue(new ApiError('file_too_large', 413));
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-upload'));
    expect(mockNotice).toHaveBeenCalledWith('This file is too large.');
    expect(mockInvalidate).not.toHaveBeenCalled();
    expect(mockFiles.deleted).toContain('file:///cache/files-upload/k-0000000000000001');
  });

  it('asks where in the project before picking a file to upload there', async () => {
    mockData['files.folders.'] = [{ id: 5, name: 'Gudang Contoh', fileCount: 3 }];
    mockData[api.filesPath('project', 5, '')] = files([]);
    mockRpc.mockResolvedValue({ records: [{ id: 81, display_name: 'Opname gudang' }] });
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/DocumentPicker/x1.pdf', name: 'a.pdf', size: 10, mimeType: 'application/pdf' }] });
    mockBearerFile.mockResolvedValue({ file: rawFile(9, { name: 'a.pdf' }), replayed: false });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-space-project'));
    await fireEvent.press(screen.getByTestId('files-folder-5'));
    await fireEvent.press(screen.getByTestId('files-upload'));
    expect(mockPick).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('files-place-task-81')).toBeTruthy());
    expect(mockRpc.mock.calls[0][1]).toBe('project.task');
    await fireEvent.press(screen.getByTestId('files-place-task-81'));
    await fireEvent.press(screen.getByTestId('files-access-save'));
    expect(mockBearerFile).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/files', expect.any(String), 'application/pdf', { key: 'k-0000000000000001', task_id: '81' });
  });

  it('moves a file onto a task of a project from the access sheet', async () => {
    mockData[api.filesPath('mine', null, '')] = files([rawFile(1)]);
    mockRpc.mockResolvedValue({ records: [{ id: 81, display_name: 'Opname gudang' }] });
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/files/projects') return { projects: [{ id: 5, name: 'Gudang Contoh', file_count: 3 }] };
      if (path === '/kaitech_mobile/files/1/access') return { file: rawFile(1, { space: 'project', place: { kind: 'task', id: 81, name: 'Opname gudang' } }) };
      throw new Error(path);
    });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-file-1-more'));
    await fireEvent.press(screen.getByText('Change access'));
    await waitFor(() => expect(screen.getByTestId('files-place-project-5')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('files-place-project-5'));
    await waitFor(() => expect(screen.getByTestId('files-place-task-81')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('files-place-task-81'));
    await fireEvent.press(screen.getByTestId('files-access-save'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/files/1/access', { method: 'POST', body: { place: 'task', task_id: 81 } });
    expect(mockNotice).toHaveBeenCalledWith('Opname-1.pdf moved to Opname gudang');
  });

  it('moves a file into a project from the access sheet', async () => {
    mockData[api.filesPath('mine', null, '')] = files([rawFile(1)]);
    mockRpc.mockResolvedValue({ records: [] });
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/files/projects') return { projects: [{ id: 5, name: 'Gudang Contoh', file_count: 3 }] };
      if (path === '/kaitech_mobile/files/1/access') return { file: rawFile(1, { space: 'project', place: { kind: 'project', id: 5, name: 'Gudang Contoh' } }) };
      throw new Error(path);
    });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-file-1-more'));
    await fireEvent.press(screen.getByText('Change access'));
    await waitFor(() => expect(screen.getByTestId('files-place-project-5')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('files-place-project-5'));
    await fireEvent.press(screen.getByTestId('files-access-save'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/files/1/access', { method: 'POST', body: { place: 'project', project_id: 5 } });
    expect(mockNotice).toHaveBeenCalledWith('Opname-1.pdf moved to Gudang Contoh');
  });

  it('keeps the access sheet open with the reason when the move is refused', async () => {
    mockData[api.filesPath('mine', null, '')] = files([rawFile(1)]);
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/files/projects') return { projects: [{ id: 5, name: 'Gudang Contoh', file_count: 3 }] };
      throw new ApiError('not_allowed', 403);
    });
    mockRpc.mockResolvedValue({ records: [] });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-file-1-more'));
    await fireEvent.press(screen.getByText('Change access'));
    await waitFor(() => expect(screen.getByTestId('files-place-project-5')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('files-place-project-5'));
    await fireEvent.press(screen.getByTestId('files-access-save'));
    expect(screen.getByTestId('files-access-problem')).toHaveTextContent("You don't have the right to do this.");
  });

  it('shares to a chat and reuses the key when the share is retried', async () => {
    mockData[api.filesPath('mine', null, '')] = files([rawFile(1)]);
    mockBearer.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ message_id: 3, channel_id: 41, replayed: false });
    await render(framed(<FilesScreen />));
    await fireEvent.press(screen.getByTestId('files-file-1-more'));
    await fireEvent.press(screen.getByText('Share to a chat'));
    expect(screen.queryByTestId('files-share-42')).toBeNull();
    await fireEvent.press(screen.getByTestId('files-share-41'));
    await fireEvent.press(screen.getByTestId('files-share-send'));
    expect(screen.getByTestId('files-share-problem')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('files-share-send'));
    const keys = mockBearer.mock.calls.map((call) => (call[2] as { body: { key: string } }).body.key);
    expect(keys).toEqual(['k-0000000000000001', 'k-0000000000000001']);
    expect(mockNotice).toHaveBeenCalledWith('Sent to Tim Discovery');
  });
});
