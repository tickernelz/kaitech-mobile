jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { kaispaceHost: 'kaispace.io' } } } }));
jest.mock('expo-secure-store', () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0, getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));

import { guestInviteFrom, isKaispaceLink, isKaispacePush, kaispacePushHref, roomFromPush, stashGuestLink, takeGuestInvite } from '../src/features/kaispace/links';
import { redirectSystemPath } from '../src/app/+native-intent';

const token = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345';

describe('KaiSpace guest links', () => {
  test('reads the invite token and zone of a workspace guest link', () => {
    expect(guestInviteFrom(`https://kaispace.io/@kaitech?guest=${token}&zone=zone-7`)).toEqual({ baseUrl: 'https://kaispace.io', token, zone: 'zone-7' });
    expect(guestInviteFrom(`https://KaiSpace.io/@kaitech/?guest=${token}#x`)).toEqual({ baseUrl: 'https://kaispace.io', token, zone: null });
  });

  test.each([
    ['another host', `https://kaispace.example/@kaitech?guest=${token}`],
    ['a look-alike subdomain', `https://kaispace.io.evil.example/@kaitech?guest=${token}`],
    ['a host ending in the KaiSpace name', `https://evilkaispace.io/@kaitech?guest=${token}`],
    ['a KaiSpace subdomain', `https://www.kaispace.io/@kaitech?guest=${token}`],
    ['credentials before the host', `https://kaispace.io@evil.example/@kaitech?guest=${token}`],
    ['credentials naming the host', `https://evil@kaispace.io/@kaitech?guest=${token}`],
    ['a port', `https://kaispace.io:8443/@kaitech?guest=${token}`],
    ['plain http', `http://kaispace.io/@kaitech?guest=${token}`],
    ['a custom scheme', `kaitech://kaispace.io/@kaitech?guest=${token}`],
    ['no guest token', 'https://kaispace.io/@kaitech?zone=a'],
    ['two guest tokens', `https://kaispace.io/@kaitech?guest=${token}&guest=${token}`],
    ['a short token', 'https://kaispace.io/@kaitech?guest=abc'],
    ['a token with script characters', `https://kaispace.io/@kaitech?guest=${token}%27%3B`],
    ['a zone with a slash', `https://kaispace.io/@kaitech?guest=${token}&zone=a%2Fb`],
    ['two zones', `https://kaispace.io/@kaitech?guest=${token}&zone=a&zone=b`],
    ['a path below the workspace', `https://kaispace.io/@kaitech/admin?guest=${token}`],
    ['the login page', `https://kaispace.io/login?guest=${token}`],
    ['broken escapes', `https://kaispace.io/@kaitech?guest=${token}&zone=%E0%A4%A`],
  ])('refuses %s', (_, url) => {
    expect(guestInviteFrom(url)).toBeNull();
  });

  test('only the KaiSpace host counts as a KaiSpace link', () => {
    expect(isKaispaceLink('https://kaispace.io/@kaitech')).toBe(true);
    expect(isKaispaceLink('https://lab0.kaitech.io/kaitech_mobile/callback?code=1')).toBe(false);
    expect(isKaispaceLink('https://kaispace.io.evil.example/@kaitech')).toBe(false);
  });

  test('a KaiSpace link opens the guest screen, which takes its invite once', () => {
    const first = redirectSystemPath({ path: `https://kaispace.io/@kaitech?guest=${token}&zone=z1`, initial: true });
    expect(first).toMatch(/^\/guest\?link=\d+$/);
    expect(takeGuestInvite()).toEqual({ baseUrl: 'https://kaispace.io', token, zone: 'z1' });
    expect(takeGuestInvite()).toBeNull();
    const second = redirectSystemPath({ path: 'https://kaispace.io/@kaitech', initial: false });
    expect(second).not.toBe(first);
    expect(takeGuestInvite()).toBeNull();
  });

  test('links from other hosts never reach the guest screen', () => {
    expect(redirectSystemPath({ path: `https://kaispace.example/@kaitech?guest=${token}`, initial: true })).toBe(`https://kaispace.example/@kaitech?guest=${token}`);
    expect(redirectSystemPath({ path: '/guest', initial: true })).toBe('/guest');
    expect(takeGuestInvite()).toBeNull();
  });

  test('a newer link replaces the stashed one', () => {
    stashGuestLink(`https://kaispace.io/@kaitech?guest=${token}`);
    stashGuestLink('https://kaispace.io/@kaitech?guest=bad');
    expect(takeGuestInvite()).toBeNull();
  });
});

describe('KaiSpace pushes', () => {
  test('a room push names the room and its zone', () => {
    expect(roomFromPush({ route: 'kaispace/room/kaitech-hq', zone_id: 'z-1' })).toEqual({ slug: 'kaitech-hq', zone: 'z-1' });
    expect(roomFromPush({ route: 'kaispace/room/kaitech-hq', zone_id: 'a/b' })).toEqual({ slug: 'kaitech-hq', zone: null });
  });

  test.each([{ route: 'kaispace/room/' }, { route: 'kaispace/room/a/b' }, { route: 'kaispace/room/-x' }, { route: 'kaispace' }, { route: 5 }, {}])('ignores %p as a room', (data) => {
    expect(roomFromPush(data)).toBeNull();
  });

  test('a room push opens that room, in its zone when it names one', () => {
    expect(kaispacePushHref({ type: 'kaispace_zone_meeting_started', route: 'kaispace/room/kaitech-hq', room_slug: 'kaitech-hq', zone_id: 'z-1' })).toEqual({ pathname: '/kaispace/[slug]', params: { slug: 'kaitech-hq', zone: 'z-1' } });
    expect(kaispacePushHref({ type: 'kaispace_guest_waiting', route: 'kaispace/room/kaitech-hq' })).toEqual({ pathname: '/kaispace/[slug]', params: { slug: 'kaitech-hq' } });
  });

  test('a KaiSpace push without a usable room opens the lobby, and other pushes are left alone', () => {
    expect(kaispacePushHref({ route: 'kaispace/room/../../x' })).toBe('/kaispace');
    expect(kaispacePushHref({ model: 'discuss.channel', res_id: 3 })).toBeNull();
  });

  test('any other kaispace route still counts as a KaiSpace push', () => {
    expect(isKaispacePush({ route: 'kaispace/room/a/b' })).toBe(true);
    expect(isKaispacePush({ route: 'mom/1' })).toBe(false);
  });
});
