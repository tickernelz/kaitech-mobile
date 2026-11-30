import { act, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockAccess = { role: null, capabilities: ['team'] };
const mockPrefetch = jest.fn();

jest.mock('react-native-reanimated', () => {
  const { View: Plain } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View: Plain },
    Easing: chain(),
    defineAnimation: chain(),
    useSharedValue: (initial: unknown) => {
      const kept = require('react').useRef(null);
      if (!kept.current) {
        let value = initial;
        kept.current = { get: () => value, set: (next: unknown) => (value = next) };
      }
      return kept.current;
    },
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('expo-router', () => ({ router: { prefetch: (href: string) => mockPrefetch(href) } }));
jest.mock('expo-router/ui', () => {
  const { View: Plain } = require('react-native');
  return {
    defaultTabsSlotRender: (descriptor: { route: { key: string }; render: () => ReactNode }, options: { isFocused: boolean; loaded: boolean }) =>
      !options.loaded && !options.isFocused ? null : (
        <Plain key={descriptor.route.key} testID={`screen-${descriptor.route.key}`} style={{ display: options.isFocused ? 'flex' : 'none' }}>
          {descriptor.render()}
        </Plain>
      ),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('../src/auth/useAccess', () => ({ useAccess: () => mockAccess }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));

require('../src/i18n');
const { useTabScenes } = require('../src/layout/TabScenes') as typeof import('../src/layout/TabScenes');

const rendered = jest.fn();

function renders(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [name] of rendered.mock.calls as [string][]) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}

function Content({ name }: { name: string }) {
  rendered(name);
  return <Text testID={`content-${name}`}>{name}</Text>;
}

type Route = { key: string; name: string; params?: object };
const route = (name: string): Route => ({ key: name, name });

function Slot({ routes, focused, loaded }: { routes: Route[]; focused: string; loaded: string[] }) {
  const renderScene = useTabScenes();
  return (
    <View>
      {routes.map((entry) => {
        const element = <Content name={entry.name} />;
        return renderScene({ route: entry, render: () => element } as never, { index: 0, isFocused: entry.name === focused, loaded: loaded.includes(entry.name), detachInactiveScreens: true } as never);
      })}
    </View>
  );
}

const frame = (children: ReactNode) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 411, height: 914 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } }}>{children}</SafeAreaProvider>;

async function idle(moments: number) {
  for (let moment = 0; moment < moments; moment += 1) {
    await act(async () => {
      jest.advanceTimersByTime(5);
    });
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  mockAccess = { role: null, capabilities: ['team'] };
  rendered.mockClear();
  mockPrefetch.mockClear();
  (global as { requestIdleCallback?: unknown }).requestIdleCallback = (callback: () => void) => setTimeout(callback, 1);
  (global as { cancelIdleCallback?: unknown }).cancelIdleCallback = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
});

afterEach(() => {
  jest.useRealTimers();
});

test('switching tabs re-renders neither screen; a screen whose route changes renders again', async () => {
  const chat = route('index');
  const mom = route('mom');
  const view = await render(frame(<Slot routes={[chat, mom]} focused="index" loaded={['index', 'mom']} />));
  expect(renders()).toEqual({ index: 1, mom: 1 });
  await view.rerender(frame(<Slot routes={[chat, mom]} focused="mom" loaded={['index', 'mom']} />));
  await view.rerender(frame(<Slot routes={[chat, mom]} focused="index" loaded={['index', 'mom']} />));
  expect(renders()).toEqual({ index: 1, mom: 1 });
  await view.rerender(frame(<Slot routes={[{ ...chat, params: { channel: '7' } }, mom]} focused="index" loaded={['index', 'mom']} />));
  expect(renders()).toEqual({ index: 2, mom: 1 });
});

test('a tab first opened after launch shows its frame at once and its content on the next frame', async () => {
  const routes = [route('index'), route('discovery')];
  const view = await render(frame(<Slot routes={routes} focused="index" loaded={['index']} />));
  await view.rerender(frame(<Slot routes={routes} focused="discovery" loaded={['index', 'discovery']} />));
  expect(screen.getByTestId('tab-placeholder')).toBeTruthy();
  expect(screen.getByText('Discovery')).toBeTruthy();
  expect(screen.queryByTestId('content-discovery')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(50);
  });
  expect(screen.queryByTestId('tab-placeholder')).toBeNull();
  expect(screen.getByTestId('content-discovery')).toBeTruthy();
});

test('after launch the team tabs mount hidden, one per idle moment, without a placeholder', async () => {
  const routes = ['home', 'index', 'discovery', 'mom', 'activity'].map(route);
  await render(frame(<Slot routes={routes} focused="index" loaded={['index']} />));
  expect(Object.keys(renders())).toEqual(['index']);
  await act(async () => {
    jest.advanceTimersByTime(2500);
  });
  await idle(2);
  expect(Object.keys(renders()).sort()).toEqual(['discovery', 'index']);
  await idle(3);
  expect(Object.keys(renders()).sort()).toEqual(['activity', 'discovery', 'index', 'mom']);
  expect(mockPrefetch.mock.calls).toEqual([['/'], ['/discovery'], ['/mom'], ['/activity']]);
  expect(screen.queryByTestId('tab-placeholder')).toBeNull();
  expect(screen.getByTestId('screen-mom', { includeHiddenElements: true }).props.style).toEqual({ display: 'none' });
});

test('a client account mounts only its own tabs in the background', async () => {
  mockAccess = { role: null, capabilities: ['client.home'] };
  const routes = ['home', 'index', 'discovery', 'mom', 'activity'].map(route);
  await render(frame(<Slot routes={routes} focused="index" loaded={['index']} />));
  await act(async () => {
    jest.advanceTimersByTime(2500);
  });
  await idle(6);
  expect(Object.keys(renders()).sort()).toEqual(['home', 'index']);
  expect(mockPrefetch.mock.calls).toEqual([['/home'], ['/']]);
});
