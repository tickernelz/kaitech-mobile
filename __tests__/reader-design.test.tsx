import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import '../src/i18n';
import { DocumentReader } from '../src/features/reader/DocumentReader';
import { TableReader } from '../src/features/reader/TableReader';
import { avatarTint, colorsFor } from '../src/theme/tokens';

jest.mock('@shopify/flash-list', () => {
  const { createElement, forwardRef } = jest.requireActual('react');
  const { FlatList } = jest.requireActual('react-native');
  return { FlashList: forwardRef((props: object, ref: unknown) => createElement(FlatList, { ...props, ref })) };
});
let mockWindow: 'compact' | 'expanded' = 'compact';
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow }) }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));

const colors = colorsFor('light');
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

describe('Tabel on a tablet (figcraft Tablet · Tabel)', () => {
  afterEach(() => {
    mockWindow = 'compact';
  });

  it('pads the table 20 dp from the panel and its cells 16 dp, as the wide frame draws', async () => {
    mockWindow = 'expanded';
    await render(
      <TableReader
        columns={[{ key: 'asset', label: 'Aset' }]}
        items={[{ id: 31, asset: 'KT-LP-031' }]}
        keyOf={(item) => String(item.id)}
        cellsOf={(item) => ({ cells: [item.asset] })}
        testID="table"
      />,
    );
    expect(flat('table-head')).toMatchObject({ paddingHorizontal: 16, paddingVertical: 10 });
    expect(flat('table-row-31')).toMatchObject({ paddingHorizontal: 16, paddingVertical: 12 });
    expect(StyleSheet.flatten(screen.getByTestId('table').props.contentContainerStyle)).toMatchObject({ paddingHorizontal: 20 });
  });
});

describe('Tabel · Baca as the design draws it', () => {
  it('draws one bordered card: a surface2 head, rows with no dividers, a 14/20 semibold first cell and a hugging status pill', async () => {
    const items = [
      { id: 31, asset: 'KT-LP-031', holder: 'Dewi Lestari', status: 'Dipakai' },
      { id: 33, asset: 'KT-LP-033', holder: 'Gudang IT', status: 'Tersedia' },
    ];
    await render(
      <TableReader
        columns={[{ key: 'asset', label: 'Aset' }, { key: 'holder', label: 'Pemegang' }]}
        items={items}
        keyOf={(item) => String(item.id)}
        cellsOf={(item) => ({ cells: [item.asset, item.holder], status: { label: item.status, tone: item.status === 'Dipakai' ? 'ok' : 'neutral' } })}
        statusLabel="Status"
        onOpen={() => undefined}
        testID="table"
      />,
    );
    expect(flat('table-head')).toMatchObject({ backgroundColor: colors.surface2, paddingVertical: 10, paddingHorizontal: 14, gap: 8, borderTopLeftRadius: 10 });
    const first = flat('table-row-31');
    expect(first).toMatchObject({ minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, gap: 8, borderLeftWidth: 1, borderRightWidth: 1 });
    expect(first.borderBottomWidth).toBeUndefined();
    expect(flat('table-row-33')).toMatchObject({ borderBottomWidth: 1, borderBottomLeftRadius: 10 });
    expect(StyleSheet.flatten(screen.getByText('KT-LP-031').props.style)).toMatchObject({ fontSize: 14, lineHeight: 20, color: colors.ink });
    expect(StyleSheet.flatten(screen.getByText('Gudang IT').props.style)).toMatchObject({ fontSize: 14, lineHeight: 20, color: colors.inkSoft });
    const pills = screen.getAllByTestId('status-pill').map((pill) => StyleSheet.flatten(pill.props.style));
    expect(pills[0]).toMatchObject({ backgroundColor: colors.okBand, gap: 5, paddingVertical: 3, paddingHorizontal: 8 });
    expect(pills[1]).toMatchObject({ backgroundColor: colors.neutralBand });
  });
});

describe('Dokumen · Baca as the design draws it', () => {
  it('tints the author avatar per person, puts an info icon in the 10/12 note, and spaces blocks 12 dp apart', async () => {
    await render(<DocumentReader title="SOP Retur Barang" byline={{ initials: 'SR', seed: 3, text: 'Sari Rahayu · diubah kemarin' }} body="Isi" note={{ tone: 'warn', text: 'Draf' }} footer={null} testID="doc" />);
    expect(flat('doc-avatar')).toMatchObject({ backgroundColor: avatarTint(3, colors).fill, width: 24, height: 24 });
    expect(flat('doc-note')).toMatchObject({ backgroundColor: colors.warnBand, flexDirection: 'row', gap: 8, paddingVertical: 10, paddingHorizontal: 12 });
    expect(StyleSheet.flatten(screen.getByText('Draf').props.style)).toMatchObject({ fontSize: 13, lineHeight: 18, color: colors.warnInk });
    expect(StyleSheet.flatten(screen.getByText('SOP Retur Barang').parent?.parent?.props.contentContainerStyle)).toMatchObject({ gap: 12, paddingTop: 16, paddingBottom: 12 });
  });
});
