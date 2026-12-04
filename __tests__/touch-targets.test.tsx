import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

const { ToggleRow } = require('../src/ui/List') as typeof import('../src/ui/List');
const { reach, reachBelow, shortfall, touchTarget } = require('../src/ui/touch') as typeof import('../src/ui/touch');
const { wrappableName } = require('../src/features/chat/media/kind') as typeof import('../src/features/chat/media/kind');
const { ChipRow, FilterChip } = require('../src/ui/Chips') as typeof import('../src/ui/Chips');

describe('a settings switch row', () => {
  test('a tap anywhere on the row flips the switch', async () => {
    const onChange = jest.fn();
    await render(<ToggleRow title="Tap to record" detail="Hold is the default" value={false} onChange={onChange} testID="tap-to-record" />);
    await act(async () => fireEvent.press(screen.getByText('Tap to record')));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  test('a tap on a row that is on turns it off', async () => {
    const onChange = jest.fn();
    await render(<ToggleRow title="Picture in picture" value onChange={onChange} testID="pip" />);
    await act(async () => fireEvent.press(screen.getByTestId('pip')));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  test('a disabled row ignores the tap', async () => {
    const onChange = jest.fn();
    await render(<ToggleRow title="Daily summary" value={false} onChange={onChange} disabled testID="daily" />);
    await act(async () => fireEvent.press(screen.getByTestId('daily')));
    expect(onChange).not.toHaveBeenCalled();
  });

  test('screen readers hear one switch with its title, hint and state', async () => {
    await render(<ToggleRow title="Out of office" detail="Replies for you" value onChange={() => undefined} testID="away" />);
    const row = screen.getByTestId('away');
    expect(row.props.accessibilityRole).toBe('switch');
    expect(row.props.accessibilityLabel).toBe('Out of office');
    expect(row.props.accessibilityHint).toBe('Replies for you');
    expect(row.props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(screen.getByRole('switch', { name: 'Out of office' })).toBe(row);
  });
});

describe('touch reach', () => {
  test('a control shorter than 48 dp is reached evenly on both sides', () => {
    expect(touchTarget).toBe(48);
    expect(shortfall(36)).toBe(6);
    expect(reach(32, 36)).toEqual({ top: 8, bottom: 8, left: 6, right: 6 });
    expect(32 + 2 * shortfall(32)).toBeGreaterThanOrEqual(touchTarget);
    expect(27 + 2 * shortfall(27)).toBeGreaterThanOrEqual(touchTarget);
  });

  test('a control right under another one reaches up only to the gap and takes the rest below', () => {
    expect(reachBelow(32, 4)).toEqual({ top: 4, bottom: 12, left: 0, right: 0 });
    expect(reachBelow(48, 4)).toEqual({ top: 4, bottom: 0, left: 0, right: 0 });
    expect(reachBelow(32, 4, 48)).toEqual({ top: 4, bottom: 12, left: 0, right: 0 });
    expect(reach(40, 64, 48)).toEqual({ top: 4, bottom: 4, left: 0, right: 0 });
  });

  test('a control already 48 dp or larger gets no extra reach', () => {
    expect(reach(48)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    expect(reach(60, 120)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});

describe('a chip strip with the Android reach', () => {
  test('the GIF category strip stays 48 dp tall without reaching into the grid below', async () => {
    await render(
      <ChipRow reach={48} role="tablist" style={{ marginVertical: 0 }} testID="strip">
        <FilterChip reach={48} label="Trending" selected onPress={() => undefined} testID="chip" />
      </ChipRow>,
    );
    const strip = screen.getByTestId('strip');
    const padding = StyleSheet.flatten(strip.props.contentContainerStyle).paddingVertical;
    const chip = screen.getByTestId('chip');
    const height = StyleSheet.flatten(chip.props.style).minHeight;
    expect(StyleSheet.flatten(strip.props.style).marginVertical).toBe(0);
    expect(chip.props.hitSlop.top).toBe(padding);
    expect(chip.props.hitSlop.bottom).toBe(padding);
    expect(height + 2 * padding).toBe(48);
  });
});

describe('a long file name on a file card', () => {
  test('may wrap after its separators instead of inside a word', () => {
    expect(wrappableName('Laporan_Keuangan-Q3.2026.pdf')).toBe('Laporan_\u200BKeuangan-\u200BQ3.\u200B2026.\u200Bpdf');
  });

  test('keeps a name without separators, a trailing separator and an empty name as they are', () => {
    expect(wrappableName('notes')).toBe('notes');
    expect(wrappableName('draft_')).toBe('draft_');
    expect(wrappableName('')).toBe('');
  });
});
