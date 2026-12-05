const mockKv = new Map<string, string>();
const mockSecure = new Map<string, string>();
const mockFiles = new Set<string>();
const mockRevoke = jest.fn(async () => undefined);

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (key: string) => mockSecure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSecure.set(key, value),
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockKv.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockKv.set(key, value),
    removeItemSync: (key: string) => mockKv.delete(key),
    getAllKeysSync: () => [...mockKv.keys()],
  },
}));
jest.mock('expo-file-system', () => {
  const pathOf = (parts: unknown[]) => parts.map((part) => (typeof part === 'string' ? part : (part as { uri: string }).uri)).join('/');
  const under = (root: string) => [...mockFiles].filter((path) => path === root || path.startsWith(`${root}/`));
  class Entry {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = pathOf(parts);
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    get exists() {
      return under(this.uri).length > 0;
    }
    create() {
      mockFiles.add(this.uri);
    }
    write() {
      mockFiles.add(this.uri);
    }
    delete() {
      for (const path of under(this.uri)) mockFiles.delete(path);
    }
    list() {
      const names = new Set(under(this.uri).filter((path) => path !== this.uri).map((path) => path.slice(this.uri.length + 1).split('/')[0]));
      return [...names].map((name) => new Entry(this.uri, name));
    }
  }
  return { Directory: Entry, File: Entry, Paths: { document: { uri: 'document' }, cache: { uri: 'cache' } } };
});
jest.mock('../src/lock/lock', () => ({ resetLock: jest.fn() }));
jest.mock('../src/auth/oauth', () => ({ revokeDevice: mockRevoke, checkSession: jest.fn() }));

type Session = typeof import('../src/auth/session');

const origin = 'https://lab0.kaitech.io';
const grant = (userId: number) => ({ token: `t${userId}`, deviceId: userId, userId, partnerId: userId + 100, db: 'lab0', name: `User ${userId}`, login: `user${userId}@kaitech.example` });

function load<T>(path: string): T {
  let loaded!: T;
  jest.isolateModules(() => {
    loaded = require(path) as T;
  });
  return loaded;
}

type Instance = { name: string; write: (account: string) => void };

const instances: Instance[] = [
  {
    name: 'email drafts and the chosen mailbox',
    write: (account) => {
      const email = require('../src/features/email/store') as typeof import('../src/features/email/store');
      email.writeEmailDraft(account, email.draftTarget('new', 3, null), { to: 'a@b.c', cc: '', subject: 'Hi', body: 'text', savedAt: 1 });
      email.writeEmailDraft(account, email.draftTarget('reply', null, 12), { to: '', cc: '', subject: '', body: 'reply', savedAt: 2 });
      email.chooseMailbox(account, 3);
    },
  },
  {
    name: 'Discovery drafts and the last programme',
    write: (account) => {
      const discovery = require('../src/features/discovery/store') as typeof import('../src/features/discovery/store');
      discovery.writeDraft(account, 4, null, 'new question');
      discovery.writeDraft(account, 4, 41, 'follow-up');
      discovery.flushDrafts();
      discovery.rememberProgramme(account, 4);
    },
  },
  {
    name: 'the Tasks mode',
    write: (account) => {
      const tasks = require('../src/features/tasks/mode') as typeof import('../src/features/tasks/mode');
      tasks.setTasksMode(account, 'tickets');
    },
  },
  {
    name: 'voice note drafts',
    write: (account) => {
      const voice = require('../src/features/chat/voice/draft') as typeof import('../src/features/chat/voice/draft');
      voice.writeVoiceDraft(account, 8, { parts: ['a.m4a'], durationMs: 900, levels: [1] });
      voice.partFile(account, 8, 'a.m4a').write('audio');
    },
  },
  {
    name: 'device wallpapers',
    write: (account) => {
      const data = require('../src/auth/accountData') as typeof import('../src/auth/accountData');
      mockFiles.add(`document/${data.wallpaperFolder}/${data.wallpaperPrefix(account)}all-1.jpg`);
      mockKv.set(`appearance.devicePhotos.${account}`, JSON.stringify({ all: `${data.wallpaperPrefix(account)}all-1.jpg` }));
    },
  },
];

function stored(account: string) {
  return { keys: [...mockKv.keys()].filter((key) => key.includes(account)), files: [...mockFiles].filter((path) => path.includes(account)) };
}

async function previousLaunch(instance: Instance) {
  const session = load<Session>('../src/auth/session');
  const leaving = await session.addAccount(origin, grant(7));
  const staying = await session.addAccount(origin, grant(8));
  jest.isolateModules(() => {
    instance.write(leaving.id);
    instance.write(staying.id);
  });
  return { leaving: leaving.id, staying: staying.id };
}

beforeEach(() => {
  mockKv.clear();
  mockSecure.clear();
  mockFiles.clear();
  mockRevoke.mockReset().mockResolvedValue(undefined);
});

describe.each(instances)('$name of an account leaving the phone', (instance) => {
  it('are deleted by a sign-out on a launch that never loaded the screen module', async () => {
    const { leaving, staying } = await previousLaunch(instance);
    const before = stored(leaving);
    const kept = stored(staying);
    expect(before.keys.length + before.files.length).toBeGreaterThan(0);
    const session = load<Session>('../src/auth/session');
    expect(await session.signOut(leaving)).toBe('revoked');
    expect(stored(leaving)).toEqual({ keys: [], files: [] });
    expect(stored(staying)).toEqual(kept);
  });

  it('are deleted when the server cannot be reached to revoke the device', async () => {
    const { leaving } = await previousLaunch(instance);
    mockRevoke.mockRejectedValue(new Error('offline'));
    const session = load<Session>('../src/auth/session');
    expect(await session.signOut(leaving)).toBe('local');
    expect(stored(leaving)).toEqual({ keys: [], files: [] });
  });

  it('are deleted when the account is removed without signing out', async () => {
    const { leaving } = await previousLaunch(instance);
    const session = load<Session>('../src/auth/session');
    await session.removeAccount(leaving);
    expect(stored(leaving)).toEqual({ keys: [], files: [] });
  });
});

describe('forgetAccountData', () => {
  const { forgetAccountData, tableExportFolder } = require('../src/auth/accountData') as typeof import('../src/auth/accountData');

  it('deletes keys that carry the account id as a segment and leaves look-alike ids alone', () => {
    for (const key of ['voice.rate.u7_ab', 'resource:u7_ab:chat.list', 'records|u7_ab|x', 'voice.rate.u7_abc', 'voice.rate.u77_ab', 'activeAccount']) mockKv.set(key, '1');
    forgetAccountData('u7_ab');
    expect([...mockKv.keys()]).toEqual(['voice.rate.u7_abc', 'voice.rate.u77_ab', 'activeAccount']);
  });

  it('deletes the shared table export folder', () => {
    mockFiles.add(`cache/${tableExportFolder}/1f2e/report.xlsx`);
    forgetAccountData('u7_ab');
    expect([...mockFiles]).toEqual([]);
  });
});
