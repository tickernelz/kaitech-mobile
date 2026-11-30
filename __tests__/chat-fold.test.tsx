jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => () => 0 },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined } }));
const mockMotion = { reduced: false };
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => mockMotion.reduced }));
jest.mock('../src/auth/session', () => {
  const forgotten: ((id: string) => void)[] = [];
  return { forgotten, onAccountForgotten: (listener: (id: string) => void) => forgotten.push(listener) };
});
require('../src/i18n');
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PixelRatio, Text } from 'react-native';
import { foldLines, holdBottom, holdEnd, isFoldOpen, mayFold, pickCut, resetFolds, setFoldOpen, shouldFold } from '../src/features/chat/fold';
import { Fold } from '../src/features/chat/ui/Fold';
import { useFoldLines, useFoldProbe } from '../src/features/chat/ui/foldProbe';

const line = 24;
const long = 'Selisih stok bulan lalu datang dari penerimaan yang dicatat sebelum QC. '.repeat(12);

function Body({ testID }: { testID: string }) {
  const probe = useFoldProbe();
  const lines = useFoldLines();
  return (
    <Text testID={testID} numberOfLines={lines?.('body')} onTextLayout={probe?.text('body')}>
      {long}
    </Text>
  );
}

async function laidOut(testID: string, count: number, height = line) {
  const lines = Array.from({ length: count }, (_, index) => ({ x: 0, y: index * height, width: 200, height, text: '', ascender: 18, descender: 6, capHeight: 14, xHeight: 10 }));
  await fireEvent(screen.getByTestId(testID), 'textLayout', { nativeEvent: { lines }, currentTarget: null });
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
}

function fold(foldKey: string, text = long) {
  return (
    <Fold foldKey={foldKey} text={text} base={13} line={line} fill="#FFFFFF">
      <Body testID={`text-${foldKey}`} />
    </Fold>
  );
}

function clipOf(key: string) {
  return screen.queryByTestId(`fold-box-${key}`)?.props.style;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
  mockMotion.reduced = false;
  resetFolds();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('fold rules', () => {
  test('the limit is 13 lines on a tall list, half the list on a short one, and never under six', () => {
    expect(foldLines(24, 640, 13)).toBe(13);
    expect(foldLines(24, 400, 13)).toBe(8);
    expect(foldLines(31.2, 200, 13)).toBe(6);
  });

  test('short text is never measured, long text or many line breaks are', () => {
    expect(mayFold('Oke, noted.', 13)).toBe(false);
    expect(mayFold('x'.repeat(161), 13)).toBe(true);
    expect(mayFold('a\nb\nc\nd\ne\nf\ng', 13)).toBe(true);
  });

  test('a message folds only when at least four lines would hide', () => {
    expect(shouldFold(16 * line, 13, line)).toBe(false);
    expect(shouldFold(17 * line, 13, line)).toBe(true);
  });

  test('the cut is the last line end under the limit', () => {
    expect(pickCut([24, 48, 300, 312, 336], 312)).toBe(312);
    expect(pickCut([24, 48, 290, 330], 312)).toBe(290);
    expect(pickCut([400], 312)).toBeNull();
  });
});

describe('Fold', () => {
  test('a short message renders only its text', async () => {
    await render(fold('m1', 'Oke, noted.'));
    expect(screen.queryByTestId('fold-m1')).toBeNull();
    expect(clipOf('m1')).toBeUndefined();
  });

  test('text exactly three lines over the limit stays whole', async () => {
    await render(fold('m2'));
    await laidOut('text-m2', 16);
    expect(screen.queryByTestId('fold-m2')).toBeNull();
    expect(clipOf('m2')).toBeUndefined();
  });

  test('a long message folds at a line end, opens in place and folds again', async () => {
    await render(fold('m3'));
    await laidOut('text-m3', 40);
    expect(screen.getByText('Read more')).toBeTruthy();
    expect(screen.getByTestId('fold-m3').props.accessibilityState).toEqual({ expanded: false });
    expect(clipOf('m3')).toEqual({ maxHeight: 13 * line, overflow: 'hidden' });

    await fireEvent.press(screen.getByTestId('fold-m3'));
    expect(isFoldOpen('m3')).toBe(true);
    expect(screen.getByText('Show less')).toBeTruthy();
    expect(screen.getByTestId('fold-m3').props.accessibilityState).toEqual({ expanded: true });
    expect(clipOf('m3')).toBeUndefined();
    const reveal = screen.getByTestId('fold-reveal', { includeHiddenElements: true });
    expect(reveal.props.pointerEvents).toBe('none');
    expect(reveal.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(reveal.props.accessible).toBe(false);

    await fireEvent.press(screen.getByTestId('fold-m3'));
    expect(isFoldOpen('m3')).toBe(false);
    expect(screen.getByText('Read more')).toBeTruthy();
  });

  test('reduced motion opens with no fading layer', async () => {
    mockMotion.reduced = true;
    await render(fold('m4'));
    await laidOut('text-m4', 40);
    await fireEvent.press(screen.getByTestId('fold-m4'));
    expect(screen.queryByTestId('fold-reveal', { includeHiddenElements: true })).toBeNull();
  });

  test('a recycled row takes the open state of its new message, not of the old one', async () => {
    const view = await render(fold('m5'));
    await laidOut('text-m5', 40);
    await fireEvent.press(screen.getByTestId('fold-m5'));
    await view.rerender(fold('m6'));
    await laidOut('text-m6', 40);
    expect(screen.getByTestId('fold-m6').props.accessibilityState).toEqual({ expanded: false });
    await view.rerender(fold('m5'));
    expect(screen.getByTestId('fold-m5').props.accessibilityState).toEqual({ expanded: true });
  });

  test('larger system text measures again with the scaled line', async () => {
    const view = await render(fold('m7'));
    await laidOut('text-m7', 40);
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1.3);
    await view.rerender(fold('m7'));
    expect(screen.queryByTestId('fold-m7')).toBeNull();
    await laidOut('text-m7', 40, line * 1.3);
    expect(clipOf('m7').maxHeight).toBe(Math.ceil(13 * line * 1.3));
  });

  test('a recycled row showing the same long text folds without measuring again', async () => {
    const view = await render(fold('m10'));
    await laidOut('text-m10', 40);
    await view.rerender(fold('m11'));
    expect(screen.getByTestId('fold-m11').props.accessibilityState).toEqual({ expanded: false });
    expect(clipOf('m11')).toEqual({ maxHeight: 13 * line, overflow: 'hidden' });
  });

  test('a long text whose layout never reports shows whole instead of staying clipped', async () => {
    await render(fold('m12', long + ' Satu kalimat lagi.'));
    expect(clipOf('m12')?.overflow).toBe('hidden');
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(clipOf('m12')).toBeUndefined();
    expect(screen.queryByTestId('fold-m12')).toBeNull();
  });

  test('a scroller whose scrollToEnd is reassigned stays held while a message opens', () => {
    const first = jest.fn();
    const second = jest.fn();
    const scroller = { scrollToEnd: first };
    holdEnd(scroller);
    holdBottom();
    Object.assign(scroller, { scrollToEnd: second });
    scroller.scrollToEnd({ animated: false });
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    scroller.scrollToEnd({ animated: false });
    expect(second).toHaveBeenCalledWith({ animated: false });
    expect(first).not.toHaveBeenCalled();
  });

  test('a folded text lays out only the lines it shows plus one hidden line, and all of them once opened', async () => {
    await render(fold('m13'));
    expect(screen.getByTestId('text-m13').props.numberOfLines).toBeUndefined();
    await laidOut('text-m13', 40);
    expect(screen.getByTestId('text-m13').props.numberOfLines).toBe(14);
    await fireEvent.press(screen.getByTestId('fold-m13'));
    expect(screen.getByTestId('text-m13').props.numberOfLines).toBeUndefined();
  });

  test('signing out forgets every opened message', () => {
    setFoldOpen('m8', true);
    const { forgotten } = jest.requireMock('../src/auth/session') as { forgotten: ((id: string) => void)[] };
    forgotten.forEach((listener) => listener('account'));
    expect(isFoldOpen('m8')).toBe(false);
  });
});
