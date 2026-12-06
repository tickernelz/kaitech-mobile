import { act, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockAccess = { role: null, capabilities: ['team'] };
let mockReduce = true;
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
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('../src/auth/useAccess', () => ({ useAccess: () => mockAccess }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => mockReduce }));

require('../src/i18n');
const { useTabScenes } = require('../src/layout/TabScenes') as typeof import('../src/layout/TabScenes');
const { duration } = require('../src/theme/motion') as typeof import('../src/theme/motion');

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
  mockReduce = true;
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
  const routes = [route('index'), route('work')];
  const view = await render(frame(<Slot routes={routes} focused="index" loaded={['index']} />));
  await view.rerender(frame(<Slot routes={routes} focused="work" loaded={['index', 'work']} />));
  expect(screen.getByTestId('tab-placeholder')).toBeTruthy();
  expect(screen.getByText('Work')).toBeTruthy();
  expect(screen.queryByTestId('content-work')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(50);
  });
  expect(screen.queryByTestId('tab-placeholder')).toBeNull();
  expect(screen.getByTestId('content-work')).toBeTruthy();
});

test('after launch the team tabs mount hidden, one per idle moment, without a placeholder', async () => {
  const routes = ['home', 'index', 'tasks', 'work'].map(route);
  await render(frame(<Slot routes={routes} focused="index" loaded={['index']} />));
  expect(Object.keys(renders())).toEqual(['index']);
  await act(async () => {
    jest.advanceTimersByTime(2500);
  });
  await idle(2);
  expect(Object.keys(renders()).sort()).toEqual(['home', 'index']);
  await idle(3);
  expect(Object.keys(renders()).sort()).toEqual(['home', 'index', 'tasks', 'work']);
  expect(mockPrefetch.mock.calls).toEqual([['/home'], ['/'], ['/tasks'], ['/work']]);
  expect(screen.queryByTestId('tab-placeholder')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('screen-work', { includeHiddenElements: true }).props.style).display).toBe('none');
});

const sceneStyle = (key: string) => StyleSheet.flatten(screen.getByTestId(`screen-${key}`, { includeHiddenElements: true }).props.style);

test('the tab left behind stays drawn under the one fading in until the fade ends, so no frame shows the bare canvas', async () => {
  mockReduce = false;
  const routes = [route('index'), route('tasks')];
  const view = await render(frame(<Slot routes={routes} focused="tasks" loaded={['index', 'tasks']} />));
  await view.rerender(frame(<Slot routes={routes} focused="index" loaded={['index', 'tasks']} />));
  expect(sceneStyle('tasks')).toMatchObject({ display: 'flex', position: 'absolute', zIndex: 0 });
  expect(sceneStyle('index')).toMatchObject({ display: 'flex', zIndex: 1 });
  expect(screen.getByTestId('screen-tasks', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
  await act(async () => {
    jest.advanceTimersByTime(duration.slow - 1);
  });
  expect(sceneStyle('tasks').display).toBe('flex');
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(sceneStyle('tasks').display).toBe('none');
  expect(sceneStyle('index')).toMatchObject({ display: 'flex', zIndex: 1 });
});

test('with Reduce Motion the tab left behind hides at once', async () => {
  const routes = [route('index'), route('tasks')];
  const view = await render(frame(<Slot routes={routes} focused="tasks" loaded={['index', 'tasks']} />));
  await view.rerender(frame(<Slot routes={routes} focused="index" loaded={['index', 'tasks']} />));
  expect(sceneStyle('tasks').display).toBe('none');
  expect(sceneStyle('index').display).toBe('flex');
});

test('a client account mounts only its own tabs in the background', async () => {
  mockAccess = { role: null, capabilities: ['client.home'] };
  const routes = ['home', 'index', 'tasks', 'work'].map(route);
  await render(frame(<Slot routes={routes} focused="index" loaded={['index']} />));
  await act(async () => {
    jest.advanceTimersByTime(2500);
  });
  await idle(6);
  expect(Object.keys(renders()).sort()).toEqual(['home', 'index']);
  expect(mockPrefetch.mock.calls).toEqual([['/home'], ['/']]);
});
