import { render, screen } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
let mockOnWifi = false;

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (key: string) => mockStore.get(key) ?? null, setItemSync: (key: string, value: string) => mockStore.set(key, value), removeItemSync: (key: string) => mockStore.delete(key) },
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value };
});
jest.mock('../src/features/mom/recorder', () => ({ clock: () => '00:00:00', useRecorderClock: () => ({ durationMs: 0, levels: [] }) }));
jest.mock('../src/features/mom/uploads', () => ({ discard: jest.fn(), dismiss: jest.fn(), retry: jest.fn(), useOnWifi: () => mockOnWifi }));

const upload = {
  key: 'w1',
  account: 'u1_a',
  programme: { id: 7, name: 'HKR' },
  meeting: { id: 3, name: 'Kickoff' },
  title: 'Kickoff',
  filename: 'kickoff.m4a',
  mimetype: 'audio/mp4',
  size: 3 * 1024 * 1024,
  file: 'Audio/mom-w1.m4a',
  durationMs: 1000,
  createdAt: 0,
  etags: {},
  checksums: {},
  state: 'waiting' as const,
  attempts: 1,
};

require('../src/i18n');
const { UploadCard } = require('../src/features/mom/parts') as typeof import('../src/features/mom/parts');
const { setUploadWifiOnly } = require('../src/features/mom/devicePrefs') as typeof import('../src/features/mom/devicePrefs');

beforeEach(() => {
  setUploadWifiOnly(true);
  mockOnWifi = false;
});

it('says a recording waits for Wi-Fi and offers no retry while the setting holds it on mobile data', async () => {
  await render(<UploadCard upload={upload} />);
  expect(screen.getByTestId('upload-line')).toHaveTextContent('Waiting for Wi-Fi · 3 MB');
  expect(screen.queryByTestId('upload-retry')).toBeNull();
});

it('keeps the connection wording and the retry on Wi-Fi', async () => {
  mockOnWifi = true;
  await render(<UploadCard upload={upload} />);
  expect(screen.getByTestId('upload-line')).toHaveTextContent('Waiting for a connection · 0%');
  expect(screen.getByTestId('upload-retry')).toBeTruthy();
});
