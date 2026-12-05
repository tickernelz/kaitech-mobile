const mockStore = new Map<string, string>();
const mockMade: { options: { bitRate: number; web: { bitsPerSecond: number } } }[] = [];

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockStore.set(key, value),
  },
}));
jest.mock('expo-audio', () => ({
  AudioQuality: { HIGH: 96 },
  IOSOutputFormat: { MPEG4AAC: 'aac ' },
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestNotificationPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-audio/build/utils/options', () => ({ createRecordingOptions: (options: unknown) => options }));
jest.mock('expo-audio/build/AudioModule', () => ({
  __esModule: true,
  default: {
    AudioRecorder: class {
      uri = 'file:///doc/Audio/mom-r.m4a';
      options: { bitRate: number; web: { bitsPerSecond: number } };
      constructor(given: { bitRate: number; web: { bitsPerSecond: number } }) {
        this.options = given;
        mockMade.push(this);
      }
      addListener() {
        return { remove: () => undefined };
      }
      async prepareToRecordAsync() {}
      record() {}
      pause() {}
      async stop() {}
      release() {}
      getStatus() {
        return { durationMillis: 0 };
      }
    },
  },
}));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn(async () => ({ granted: true })) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'r' }));
jest.mock('expo-file-system', () => ({ File: class {} }));
jest.mock('../src/audio/meeting', () => ({ setMeetingRecording: jest.fn() }));
jest.mock('../src/auth/session', () => ({ onAccountForgotten: jest.fn() }));
jest.mock('../src/ui/permission', () => ({ askPermission: jest.fn(async () => true) }));
jest.mock('../src/features/mom/clock', () => ({ useRecordingClock: jest.fn() }));
jest.mock('../src/features/mom/uploads', () => ({
  documentPath: (uri: string) => uri,
  enqueue: jest.fn(),
  localFile: () => ({ exists: false, delete: jest.fn() }),
  recordingPrefix: 'mom-',
}));

type Recorder = typeof import('../src/features/mom/recorder');
type Prefs = typeof import('../src/features/mom/devicePrefs');

const setup = { account: 'u1_a', programme: { id: 7, name: 'HKR' }, meeting: { name: 'Kickoff', heldOn: '2026-12-05' }, title: 'Kickoff' };

function load(): { recorder: Recorder; prefs: Prefs } {
  let recorder!: Recorder;
  let prefs!: Prefs;
  jest.isolateModules(() => {
    recorder = require('../src/features/mom/recorder');
    prefs = require('../src/features/mom/devicePrefs');
  });
  return { recorder, prefs };
}

beforeEach(() => {
  mockStore.clear();
  mockMade.length = 0;
});

it('records at the quality chosen in Settings and keeps that bit rate on the recording', async () => {
  mockStore.set('mom.recordingQuality', 'high');
  const { recorder } = load();
  await expect(recorder.start(setup)).resolves.toBe('started');
  expect(mockMade[0].options).toMatchObject({ bitRate: 128_000, web: { bitsPerSecond: 128_000 } });
  expect(recorder.getRecording()?.bitRate).toBe(128_000);
});

it('records at 64 kbps when nothing or an unknown quality is stored', async () => {
  mockStore.set('mom.recordingQuality', 'lossless');
  const { recorder } = load();
  await recorder.start(setup);
  expect(mockMade[0].options.bitRate).toBe(64_000);
});

it('leaves a running recording at its quality and uses a new choice from the next recording', async () => {
  const { recorder, prefs } = load();
  await recorder.start(setup);
  prefs.setRecordingQuality('saver');
  expect(mockStore.get('mom.recordingQuality')).toBe('saver');
  expect(recorder.getRecording()?.bitRate).toBe(64_000);
  await recorder.discardRecording();
  await recorder.start(setup);
  expect(mockMade.map((made) => made.options.bitRate)).toEqual([64_000, 32_000]);
  expect(recorder.getRecording()?.bitRate).toBe(32_000);
});
