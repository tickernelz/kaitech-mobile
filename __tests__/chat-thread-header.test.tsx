jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined } }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Path: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/features/call/ui/CallButton', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return { CallButton: () => createElement(View, { style: { width: 48, height: 48 }, testID: 'call-start' }) };
});
require('../src/i18n');
import { render, screen } from '@testing-library/react-native';
import { measure, type Scene } from './fixtures/measure';
import { ThreadHeader, type ThreadHeaderProps } from '../src/features/chat/ui/thread/ThreadHeader';

const phone = 412;
const name = 'Uji Chat Web (ZHA-7238)';

function header(width: number, extra: Partial<ThreadHeaderProps> = {}, testID = 'thread-title'): Scene {
  return {
    width,
    testID,
    element: (
      <ThreadHeader
        channelId={7}
        name={name}
        subtitle="12 members"
        typing={false}
        status={null}
        call
        onBack={() => undefined}
        onMore={() => undefined}
        {...extra}
      />
    ),
  };
}

describe('thread header as the design draws it', () => {
  it('lays the bar out as the Chat · Grup frame: back 48 at 2, title at 54 and 256 wide, call and more 48 ending 6 dp from the edge', () => {
    const box = measure({
      bar: header(phone, {}, 'thread-bar'),
      back: header(phone, {}, 'thread-back'),
      title: header(phone),
      call: header(phone, {}, 'call-start'),
      more: header(phone, {}, 'thread-more'),
    });
    expect(box.bar.top).toBe(24);
    expect(box.bar.height).toBe(56);
    expect([box.back.left, box.back.width]).toEqual([2, 48]);
    expect([box.title.left, box.title.width]).toEqual([54, 256]);
    expect([box.call.left, box.call.width]).toEqual([310, 48]);
    expect([box.more.left, box.more.right]).toEqual([358, 6]);
  });

  it('shows no avatar in the bar', async () => {
    await render(header(phone).element);
    for (const id of ['avatar-initials', 'avatar-photo', 'k-mark']) expect(screen.queryByTestId(id)).toBeNull();
  });

  it('lets the title wrap to two lines under large text and keeps one line otherwise', async () => {
    await render(header(phone, { largeText: true }).element);
    expect(screen.getByTestId('thread-title').props.numberOfLines).toBe(2);
    await render(header(phone).element);
    expect(screen.getByTestId('thread-title').props.numberOfLines).toBe(1);
  });

  it('starts the title 16 dp from the edge when there is no back button, as in two-pane', () => {
    const box = measure({ title: header(1194, { onBack: undefined }) }).title;
    expect(box.left).toBe(16);
  });
});
