import { createElement, type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Screen } from '../src/ui/Screen';
import { capsuleHeightFallback, setCapsuleRoom } from '../src/layout/capsuleRoom';
import '../src/i18n';

jest.mock('expo-sqlite/kv-store', () => ({
  getItemSync: () => null,
  setItemSync: () => undefined,
  removeItemSync: () => undefined,
}));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 47, bottom: 0, left: 0, right: 0 };

function renderScreen(element: ReactElement) {
  return render(createElement(SafeAreaProvider, { initialMetrics: { frame, insets } }, element));
}

type Node = { type: string; props: { contentContainerStyle?: unknown }; children?: Node[] };

function findScroll(node: Node | null): Node | null {
  if (!node) return null;
  if (node.type.includes('ScrollView')) return node;
  for (const child of node.children ?? []) {
    const found = findScroll(child);
    if (found) return found;
  }
  return null;
}

function scrollPad(view: ReturnType<typeof render>): number {
  const style = StyleSheet.flatten(findScroll(view.toJSON() as unknown as Node)?.props.contentContainerStyle) as { paddingBottom: number };
  return style.paddingBottom;
}

beforeEach(() => {
  setCapsuleRoom({ shown: false, bottom: 0, height: capsuleHeightFallback });
});

it('keeps the bottom padding its caller asked for while the capsule is hidden', async () => {
  const view = await renderScreen(createElement(Screen, { scroll: true, contentStyle: { paddingBottom: 40 } }, createElement(Text, null, 'body')));
  expect(scrollPad(view)).toBe(40);
});

it('raises the caller bottom padding to the capsule top while recording', async () => {
  const view = await renderScreen(createElement(Screen, { scroll: true, contentStyle: { paddingBottom: 40 } }, createElement(Text, null, 'body')));
  await act(async () => setCapsuleRoom({ shown: true, bottom: 84, height: 56 }));
  expect(scrollPad(view)).toBe(84 + 56 + 12);
});

it('leaves the footer to carry the capsule room, so the scroll stops above it', async () => {
  const view = await renderScreen(createElement(Screen, { scroll: true, footer: createElement(View, { testID: 'foot' }), contentStyle: { paddingBottom: 40 } }, createElement(Text, null, 'body')));
  await act(async () => setCapsuleRoom({ shown: true, bottom: 84, height: 56 }));
  expect(scrollPad(view)).toBe(40);
  const footer = screen.getByTestId('screen-footer');
  expect((StyleSheet.flatten(footer.props.style) as { paddingBottom: number }).paddingBottom).toBe(84 + 56 + 12);
});
