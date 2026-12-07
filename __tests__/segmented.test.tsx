import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

require('../src/i18n');
const { Segmented } = require('../src/ui/Blocks') as typeof import('../src/ui/Blocks');

const options = [
  { value: 'notes', label: 'Minutes' },
  { value: 'items', label: 'Items 12' },
  { value: 'transcript', label: 'Transcript' },
  { value: 'final', label: 'Final MoM' },
];

const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe('the shared segmented control', () => {
  test('a scrolling strip sizes each segment to its own label, so a long label is never squeezed', async () => {
    await render(<Segmented options={options} value="notes" onChange={() => undefined} inset={16} testID="meeting-tab" />);
    for (const option of options) {
      expect(style(`meeting-tab-${option.value}`)).toMatchObject({ flexGrow: 0, flexShrink: 0 });
    }
  });

  test('a fixed strip shares the width evenly between its segments', async () => {
    await render(<Segmented options={options.slice(0, 2)} value="notes" onChange={() => undefined} testID="view" />);
    for (const option of options.slice(0, 2)) expect(style(`view-${option.value}`)).toMatchObject({ flexGrow: 1, flexBasis: 0 });
  });

  test('every segment reaches the 48 dp touch target through its slop, since the track padding cannot be tapped', async () => {
    await render(<Segmented options={options} value="notes" onChange={() => undefined} inset={16} testID="meeting-tab" />);
    const segment = screen.getByTestId('meeting-tab-notes');
    expect(style('meeting-tab-notes').minHeight + segment.props.hitSlop.top + segment.props.hitSlop.bottom).toBeGreaterThanOrEqual(48);
  });

  test('a label may take a second line instead of an ellipsis, while the control text stops growing at 1.3 times', async () => {
    await render(<Segmented options={options} value="notes" onChange={() => undefined} testID="view" />);
    const label = screen.getByText('Items 12');
    expect(label.props.numberOfLines).toBe(2);
    expect(label.props.maxFontSizeMultiplier).toBe(1.3);
  });

  test('the chosen segment is a tab with its selected state', async () => {
    await render(<Segmented options={options} value="transcript" onChange={() => undefined} testID="meeting-tab" />);
    expect(screen.getByTestId('meeting-tab-transcript').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('meeting-tab-notes').props.accessibilityState).toEqual({ selected: false });
  });
});
