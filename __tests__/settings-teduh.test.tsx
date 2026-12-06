import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { Access } from '../src/auth/access';

const mockStore = new Map<string, string>();
const mockAppDevices = jest.fn(async (): Promise<unknown[]> => [
  { id: 3, name: 'Laptop', platform: 'android', signedInAt: '2026-10-01 08:00:00', lastUsedAt: '2026-10-02 08:00:00', current: false },
  { id: 9, name: 'Mblu 21', platform: 'android', signedInAt: '2026-11-28 08:00:00', lastUsedAt: '2026-11-28 09:00:00', current: true },
]);
const mockChange = jest.fn(async (_account: unknown, _patch: unknown): Promise<string | null> => null);
const mockSignOut = jest.fn(async (_id: string) => 'revoked');
const mockConfirm = jest.fn(async (_options: unknown) => true);
const mockWriteMe = jest.fn(async (..._args: unknown[]) => undefined);
const mockSetChannels = jest.fn(async (..._args: unknown[]): Promise<void> => undefined);
const mockPush = jest.fn();
let mockMailboxes: { mailboxes: { id: number; email: string }[]; max_attachment_bytes: number } = { mailboxes: [], max_attachment_bytes: 0 };
const mockAccount: { id: string; origin: string; db: string; userId: number; partnerId: number; name: string; login: string; access?: Access } = { id: 'u7_x', origin: 'https://lab0.test', db: 'lab0', userId: 7, partnerId: 8, name: 'Dewi Lestari', login: 'dewi@example.com' };

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: (key: string) => mockStore.get(key) ?? null, setItemSync: (key: string, value: string) => mockStore.set(key, value), removeItemSync: (key: string) => mockStore.delete(key) },
}));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount }), onAccountForgotten: () => undefined, accountKnown: () => true, signOut: (id: string) => mockSignOut(id), markExpired: jest.fn() }));
jest.mock('../src/features/chat/ui/Avatar', () => ({ Avatar: () => null }));
jest.mock('../src/features/call/call', () => ({ pictureInPictureSupported: () => false }));
jest.mock('../src/features/call/pipSetting', () => ({ usePictureInPictureAllowed: () => false, setPictureInPictureAllowed: jest.fn() }));
jest.mock('../src/lock/lock', () => ({ useLock: () => ({ enabled: true, locked: false }), setLockEnabled: jest.fn() }));
jest.mock('../src/lock/useLockLabel', () => ({ useLockLabel: () => ({ method: 'biometric', label: 'biometrics', ready: true }) }));
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), confirm: (options: unknown) => mockConfirm(options) }));
jest.mock('../src/features/people/card', () => ({ personCard: jest.fn(async () => ({ title: 'Consultant' })) }));
jest.mock('../src/features/appearance/appearance', () => ({
  ...jest.requireActual('../src/features/appearance/appearance'),
  useChatAppearance: () => ({ theme: 'system', background: { kind: 'default' }, conversations: {} }),
  changeAppearance: (account: unknown, patch: unknown) => mockChange(account, patch),
}));
jest.mock('../src/features/account/security', () => ({ appDevices: () => mockAppDevices() }));
jest.mock('../src/features/email/api', () => ({ ...jest.requireActual('../src/features/email/api'), mailboxes: async () => mockMailboxes }));
jest.mock('../src/features/account/odoo', () => ({
  ...jest.requireActual('../src/features/account/odoo'),
  readMe: jest.fn(async () => ({ email: 'dewi@example.com', phone: '', tz: 'Asia/Jakarta', lang: 'en_US', signature: '', notificationType: 'email', outOfOfficeFrom: '', outOfOfficeTo: '', outOfOfficeMessage: '', calendarPrivacy: 'public', totpEnabled: false })),
  writeMe: (...args: unknown[]) => mockWriteMe(...args),
  discussSettings: jest.fn(async () => ({ id: 4, channelNotifications: 'mentions' })),
  setChannelNotifications: (...args: unknown[]) => mockSetChannels(...args),
}));
jest.mock('../src/features/discovery/api', () => ({
  ...jest.requireActual('../src/features/discovery/api'),
  briefing: jest.fn(async () => ({ items: [], daily: { on: false, channel: 'WhatsApp', reaches: false } })),
}));

require('../src/i18n');

const team: Access = { role: 'internal', capabilities: ['team'] };
const client: Access = { role: 'external', capabilities: ['client.home'] };

const Settings = (require('../src/app/settings/index') as typeof import('../src/app/settings/index')).default;
const Quality = (require('../src/app/settings/recording-quality') as typeof import('../src/app/settings/recording-quality')).default;
const Notifications = (require('../src/app/settings/notifications') as typeof import('../src/app/settings/notifications')).default;

const { invalidate } = require('../src/api/resource') as typeof import('../src/api/resource');

beforeEach(() => {
  jest.clearAllMocks();
  invalidate('');
  mockStore.clear();
  mockAccount.access = team;
  mockMailboxes = { mailboxes: [], max_attachment_bytes: 0 };
});

describe('Settings (Setelan)', () => {
  it('shows this phone as connected and active, with the job title next to the email', async () => {
    await render(<Settings />);
    const phone = screen.getByTestId('settings-this-phone');
    await waitFor(() => expect(within(phone).getByText('This Mblu 21')).toBeTruthy());
    expect(within(phone).getByText('Connected Nov 28')).toBeTruthy();
    expect(within(phone).getByText('Active')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Consultant \u00b7 dewi@example.com')).toBeTruthy());
    expect(screen.getByText('Lock with biometrics')).toBeTruthy();
  });

  it('names the phone without a date when the server lists no current device', async () => {
    mockAppDevices.mockResolvedValueOnce([]);
    await render(<Settings />);
    await waitFor(() => expect(within(screen.getByTestId('settings-this-phone')).getByText('This phone')).toBeTruthy());
    expect(within(screen.getByTestId('settings-this-phone')).queryByText(/Connected/)).toBeNull();
  });

  it('saves Upload only over Wi-Fi on the phone when the switch is turned on', async () => {
    await render(<Settings />);
    expect(screen.getByTestId('settings-upload-wifi').props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByTestId('settings-upload-wifi'));
    expect(mockStore.get('mom.uploadWifiOnly')).toBe('1');
    expect(screen.getByTestId('settings-upload-wifi').props.accessibilityState).toMatchObject({ checked: true });
  });

  it('shows the connected email account and opens it, and has no row while no email is connected', async () => {
    const view = await render(<Settings />);
    await waitFor(() => expect(screen.getByTestId('settings-recording-quality')).toBeTruthy());
    expect(screen.queryByTestId('settings-email')).toBeNull();
    mockMailboxes = { mailboxes: [{ id: 12, email: 'dewi@kaitech.example' }], max_attachment_bytes: 0 };
    invalidate('');
    await view.rerender(<Settings />);
    await waitFor(() => expect(within(screen.getByTestId('settings-email')).getByText('dewi@kaitech.example')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('settings-email'));
    expect(mockPush).toHaveBeenCalledWith('/settings/email');
  });

  it('leaves upload and recording choices out for a client account, which cannot record meetings', async () => {
    mockAccount.access = client;
    await render(<Settings />);
    expect(screen.getByTestId('settings-this-phone')).toBeTruthy();
    expect(screen.queryByTestId('settings-upload-wifi')).toBeNull();
    expect(screen.queryByTestId('settings-recording-quality')).toBeNull();
    expect(screen.getByTestId('settings-sign-out')).toBeTruthy();
  });

  it('changes the theme from the segment and says so when the server refuses it', async () => {
    mockChange.mockResolvedValueOnce('refused');
    await render(<Settings />);
    await fireEvent.press(screen.getByTestId('settings-theme-dark'));
    expect(mockChange).toHaveBeenCalledWith(mockAccount, { theme: 'dark' });
    await waitFor(() => expect(screen.getByTestId('settings-theme-error')).toHaveTextContent('Could not save. Try again.'));
  });

  it('signs this phone out only after the confirmation', async () => {
    mockConfirm.mockResolvedValueOnce(false);
    await render(<Settings />);
    await fireEvent.press(screen.getByTestId('settings-sign-out'));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    expect(mockSignOut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('settings-sign-out'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledWith('u7_x'));
  });
});

describe('Recording quality', () => {
  it('stores the chosen quality and shows it on the Settings row', async () => {
    await render(<Quality />);
    expect(screen.getByTestId('recording-quality-standard').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('AAC mono 128 kbps \u00b7 about 55 MB per hour')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('recording-quality-high'));
    expect(mockStore.get('mom.recordingQuality')).toBe('high');
    expect(screen.getByTestId('recording-quality-high').props.accessibilityState).toMatchObject({ selected: true });
    await render(<Settings />);
    expect(within(screen.getByTestId('settings-recording-quality')).getByText('AAC mono 128 kbps')).toBeTruthy();
  });
});

describe('Notification settings', () => {
  it('sends the chosen channel default and delivery to the server', async () => {
    await render(<Notifications />);
    await waitFor(() => expect(screen.getByTestId('notifications-channels-mentions').props.accessibilityState).toMatchObject({ selected: true }));
    await fireEvent.press(screen.getByTestId('notifications-channels-all'));
    await waitFor(() => expect(mockSetChannels).toHaveBeenCalledWith(mockAccount, 4, 'all'));
    await fireEvent.press(screen.getByTestId('notifications-delivery-inbox'));
    await waitFor(() => expect(mockWriteMe).toHaveBeenCalledWith(mockAccount, { notification_type: 'inbox' }));
  });

  it('shows why a choice did not save', async () => {
    mockSetChannels.mockRejectedValueOnce(new Error('boom'));
    await render(<Notifications />);
    await waitFor(() => expect(screen.getByTestId('notifications-channels-all')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('notifications-channels-all'));
    await waitFor(() => expect(screen.getByTestId('notifications-error')).toBeTruthy());
  });
});
