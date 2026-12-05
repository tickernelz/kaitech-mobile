import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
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

function renderScreen(ui: React.ReactElement) {
  return render(<SafeAreaProvider initialMetrics={{ frame, insets }}>{ui}</SafeAreaProvider>);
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

function scrollPad(view: Awaited<ReturnType<typeof render>>): number {
  const style = StyleSheet.flatten(findScroll(view.toJSON() as unknown as Node)?.props.contentContainerStyle as StyleProp<ViewStyle>) as { paddingBottom: number };
  return style.paddingBottom;
}

beforeEach(() => {
  setCapsuleRoom({ shown: false, bottom: 0, height: capsuleHeightFallback });
});

it('keeps the bottom padding its caller asked for while the capsule is hidden', async () => {
  const view = await renderScreen(
    <Screen scroll contentStyle={{ paddingBottom: 40 }}>
      <Text>body</Text>
    </Screen>,
  );
  expect(scrollPad(view)).toBe(40);
});

it('raises the caller bottom padding to the capsule top while recording', async () => {
  const view = await renderScreen(
    <Screen scroll contentStyle={{ paddingBottom: 40 }}>
      <Text>body</Text>
    </Screen>,
  );
  await act(async () => setCapsuleRoom({ shown: true, bottom: 84, height: 56 }));
  expect(scrollPad(view)).toBe(84 + 56 + 12);
});

it('leaves the footer to carry the capsule room, so the scroll stops above it', async () => {
  const view = await renderScreen(
    <Screen scroll footer={<View testID="foot" />} contentStyle={{ paddingBottom: 40 }}>
      <Text>body</Text>
    </Screen>,
  );
  await act(async () => setCapsuleRoom({ shown: true, bottom: 84, height: 56 }));
  expect(scrollPad(view)).toBe(40);
  const footer = screen.getByTestId('screen-footer');
  expect((StyleSheet.flatten(footer.props.style) as { paddingBottom: number }).paddingBottom).toBe(84 + 56 + 12);
});

it('lets a header own the top inset so the bar colour runs under the status bar, and keeps the top edge without one', async () => {
  await renderScreen(
    <Screen edges={['top', 'bottom']} testID="with-header" header={<View testID="bar" />}>
      <Text>body</Text>
    </Screen>,
  );
  expect(screen.getByTestId('with-header').props.edges).toMatchObject({ top: 'off', bottom: 'additive' });
  await renderScreen(
    <Screen edges={['top', 'bottom']} testID="bare">
      <Text>body</Text>
    </Screen>,
  );
  expect(screen.getByTestId('bare').props.edges).toMatchObject({ top: 'additive', bottom: 'additive' });
});
