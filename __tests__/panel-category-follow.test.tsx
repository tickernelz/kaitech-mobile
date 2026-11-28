import { act, fireEvent, render, screen } from '@testing-library/react-native';
import '../src/i18n';
import type { Sticker } from '../src/features/chat/types';
import { EmojiTab } from '../src/features/chat/ui/composer/panel/EmojiTab';
import { StickerTab } from '../src/features/chat/ui/composer/panel/StickerTab';

type Row = { type: 'header' | 'row'; section: string };
type ListProps = {
  data: Row[];
  onScroll?: (event: { nativeEvent: { contentOffset: { y: number } } }) => void;
  onViewableItemsChanged?: (info: { viewableItems: { item: Row; index: number; key: string; isViewable: boolean }[]; changed: [] }) => void;
};

const mockList: { props: ListProps | null } = { props: null };
const mockTops = (rows: Row[]) => rows.reduce<number[]>((acc, _, index) => [...acc, index ? acc[index - 1] + (rows[index - 1].type === 'header' ? 32 : 46) : 0], []);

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
          props.onViewableItemsChanged?.({ viewableItems: [index - 1, index, index + 1].map((at) => ({ item: props.data[at], index: at, key: String(at), isViewable: true })), changed: [] });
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

function headerTop(section: string) {
  const rows = mockList.props?.data ?? [];
  return mockTops(rows)[rows.findIndex((row) => row.type === 'header' && row.section === section)];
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
    await scrollTo((headerTop('travel') + headerTop('activities')) / 2);
    expect(selectedTab()).toEqual(['emoji-tab-travel']);
    await scrollTo(headerTop('activities') - 23);
    expect(selectedTab()).toEqual(['emoji-tab-travel']);
    await scrollTo(headerTop('activities'));
    expect(selectedTab()).toEqual(['emoji-tab-activities']);
  });
});

describe('sticker source tab follows the list', () => {
  const sticker = (id: number, packId: number) => ({ source: 'pack', id, packId, alt: `s${id}`, animated: false, width: 128, height: 128, url: `/s/${id}.webp`, poster: `/s/${id}.png` }) satisfies Sticker;
  const pack = (id: number) => ({ id, name: `Pack ${id}`, stickers: Array.from({ length: 9 }, (_, at) => sticker(id * 100 + at, id)) });
  const shelf = { ok: true as const, value: { packs: [pack(1), pack(2), pack(3)], recent: [], favorites: [] } };

  beforeEach(async () => {
    await render(<StickerTab shelf={shelf} origin="https://lab0.test" onPick={() => undefined} onSearching={() => undefined} onShelfChanged={() => undefined} />);
  });

  it('keeps the tapped pack when the list lands with a sliver of the previous one showing', async () => {
    await fireEvent.press(screen.getByTestId('sticker-source-pack-2'));
    await act(async () => new Promise((done) => setTimeout(done, 0)));
    expect(selectedTab()).toEqual(['sticker-source-pack-2']);
  });

  it('marks the pack whose header is at the top while scrolling by hand', async () => {
    await scrollTo(headerTop('pack-2') - 23);
    expect(selectedTab()).toEqual(['sticker-source-pack-1']);
    await scrollTo(headerTop('pack-3') + 10);
    expect(selectedTab()).toEqual(['sticker-source-pack-3']);
  });
});
