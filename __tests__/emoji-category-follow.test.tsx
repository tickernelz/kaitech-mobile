import { act, fireEvent, render, screen } from '@testing-library/react-native';
import '../src/i18n';
import { EmojiTab } from '../src/features/chat/ui/composer/panel/EmojiTab';
import type { EmojiRow } from '../src/features/chat/ui/composer/panel/logic';

type ListProps = {
  data: EmojiRow[];
  onScroll?: (event: { nativeEvent: { contentOffset: { y: number } } }) => void;
  onViewableItemsChanged?: (info: { viewableItems: { item: EmojiRow; index: number }[]; changed: [] }) => void;
};

const mockList: { props: ListProps | null } = { props: null };
const mockTops = (rows: EmojiRow[]) => rows.reduce<number[]>((acc, _, index) => [...acc, index ? acc[index - 1] + (rows[index - 1].type === 'header' ? 32 : 46) : 0], []);

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), withTiming: (value: unknown) => value, useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }), useAnimatedStyle: (style: () => object) => style() };
});
jest.mock('@shopify/flash-list', () => {
  const { createElement, forwardRef, useImperativeHandle } = jest.requireActual('react');
  const { FlatList } = jest.requireActual('react-native');
  return {
    FlashList: forwardRef((props: ListProps, ref: unknown) => {
      mockList.props = props;
      const tops = mockTops(props.data);
      useImperativeHandle(ref, () => ({
        getLayout: (index: number) => ({ x: 0, y: tops[index], width: 360, height: 46 }),
        scrollToIndex: ({ index }: { index: number }) => {
          props.onScroll?.({ nativeEvent: { contentOffset: { y: tops[index] - 0.6 } } });
          props.onViewableItemsChanged?.({ viewableItems: [index - 1, index, index + 1].map((at) => ({ item: props.data[at], index: at })), changed: [] });
        },
      }));
      return createElement(FlatList, props);
    }),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('../src/auth/session', () => ({ getSession: () => ({ activeId: 'a' }), onAccountForgotten: () => undefined }));
jest.mock('../src/features/chat/ui/useCookie', () => ({ useCookie: () => undefined }));

const selectedTab = () => screen.getAllByRole('tab', { selected: true }).map((node) => node.props.testID);

async function scrollTo(y: number) {
  await act(async () => mockList.props?.onScroll?.({ nativeEvent: { contentOffset: { y } } }));
}

describe('emoji category tab follows the list', () => {
  beforeEach(async () => {
    await render(<EmojiTab onPick={() => undefined} onBackspace={() => undefined} onSearching={() => undefined} stickers={[]} origin="https://lab0.test" onSticker={() => undefined} onSearchGif={() => undefined} />);
  });

  it('keeps the tapped category when the list lands with a sliver of the previous one showing', async () => {
    await fireEvent.press(screen.getByTestId('emoji-tab-food'));
    expect(selectedTab()).toEqual(['emoji-tab-food']);
  });

  it('marks the category whose header is at the top while scrolling by hand', async () => {
    const rows = mockList.props?.data ?? [];
    const tops = mockTops(rows);
    const header = (section: string) => rows.findIndex((row) => row.type === 'header' && row.section === section);
    await scrollTo((tops[header('travel')] + tops[header('activities')]) / 2);
    expect(selectedTab()).toEqual(['emoji-tab-travel']);
    await scrollTo(tops[header('activities')] - 23);
    expect(selectedTab()).toEqual(['emoji-tab-travel']);
    await scrollTo(tops[header('activities')]);
    expect(selectedTab()).toEqual(['emoji-tab-activities']);
  });
});
