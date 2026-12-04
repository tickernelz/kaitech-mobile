import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

const { Fab } = require('../src/ui/Fab') as typeof import('../src/ui/Fab');
const { TabBarSpace, tabBarCover } = require('../src/layout/tabBar') as typeof import('../src/layout/tabBar');
const { colorsFor, space } = require('../src/theme/tokens') as typeof import('../src/theme/tokens');

const metrics = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const colors = colorsFor('light');

function fab(onPress = jest.fn(), tabSpace = 0) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <TabBarSpace value={tabSpace}>
        <Fab icon="add" label="New task" onPress={onPress} testID="task-new" />
      </TabBarSpace>
    </SafeAreaProvider>
  );
}

const surface = () => StyleSheet.flatten(screen.getByTestId('task-new-surface').props.style);

describe('Kaitech Teduh floating action button', () => {
  test('shows its label beside the icon on a solid primary fill and runs its action once', async () => {
    const onPress = jest.fn();
    await render(fab(onPress));
    expect(screen.getByText('New task')).toBeTruthy();
    expect(surface().backgroundColor).toBe(colors.primary);
    const button = screen.getByTestId('task-new');
    expect(button.props.accessibilityLabel).toBe('New task');
    expect(button.props.accessibilityRole).toBe('button');
    await act(async () => fireEvent.press(button));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('is at least the 48 dp touch target', async () => {
    await render(fab());
    expect(surface().minHeight).toBeGreaterThanOrEqual(48);
  });

  test('sits above the bottom tab bar inside the tabs and above the safe area outside them', async () => {
    const view = await render(fab(jest.fn(), tabBarCover(16)));
    expect(surface().bottom).toBe(tabBarCover(16) + space.lg);
    await view.rerender(fab(jest.fn(), 0));
    expect(surface().bottom).toBe(16 + space.lg);
  });
});
