import { FlashList } from '@shopify/flash-list';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, space, stroke, touch, useTheme, type Colors } from '../../theme';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';

export type TableTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';
export type TableColumn = { key: string; label: string };
export type TableCell = { cells: string[]; status?: { label: string; tone: TableTone } };

const paint: Record<TableTone, [keyof Colors, keyof Colors]> = {
  ok: ['okBand', 'okInk'],
  warn: ['warnBand', 'warnInk'],
  danger: ['dangerBand', 'dangerInk'],
  info: ['infoBand', 'infoInk'],
  neutral: ['neutralBand', 'neutralInk'],
};

const toneWords: [TableTone, string[]][] = [
  ['ok', ['done', 'ok', 'approved', 'accepted', 'complete', 'completed', 'paid', 'in use', 'final', 'selesai', 'disetujui', 'diterima', 'lunas', 'dipakai', 'resmi', 'aktif', 'active']],
  ['warn', ['pending', 'waiting', 'in review', 'review', 'draft', 'partial', 'repair', 'menunggu', 'tertunda', 'draf', 'ditinjau', 'servis']],
  ['danger', ['late', 'blocked', 'overdue', 'rejected', 'failed', 'cancelled', 'terlambat', 'ditolak', 'gagal', 'batal', 'dibatalkan']],
  ['info', ['open', 'new', 'in progress', 'planned', 'terbuka', 'baru', 'berjalan', 'rencana']],
];

export function toneOfStatus(label: string): TableTone {
  const said = label.trim().toLowerCase();
  return toneWords.find(([, words]) => words.includes(said))?.[0] ?? 'neutral';
}

export function StatusPill({ label, tone }: { label: string; tone: TableTone }) {
  const { colors } = useTheme();
  const [band, ink] = paint[tone];
  return (
    <View style={[styles.pill, { backgroundColor: colors[band] }]} testID="status-pill">
      <View style={[styles.dot, { backgroundColor: colors[ink] }]} />
      <Text variant="label" numberOfLines={1} style={{ color: colors[ink] }}>
        {label}
      </Text>
    </View>
  );
}

export function TableReader<T>({
  columns,
  items,
  keyOf,
  cellsOf,
  statusLabel,
  onOpen,
  onEndReached,
  empty,
  header,
  footer,
  refreshControl,
  rowTestID = 'table-row',
  testID,
}: {
  columns: TableColumn[];
  items: T[];
  keyOf: (item: T) => string;
  cellsOf: (item: T) => TableCell;
  statusLabel?: string;
  onOpen?: (item: T) => void;
  onEndReached?: () => void;
  empty?: ReactElement;
  header?: ReactElement;
  footer?: ReactElement;
  refreshControl?: ReactElement;
  rowTestID?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  const wide = useWindowClass().windowClass !== 'compact';
  const head = (
    <>
      {header}
      {items.length ? (
        <View style={[styles.head, wide && styles.wideCells, { backgroundColor: colors.surface2, borderColor: colors.line }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID ? `${testID}-head` : undefined}>
          {columns.map((column, index) => (
            <Text key={column.key} variant="label" tone="inkSoft" numberOfLines={1} style={styles.cell}>
              {column.label}
            </Text>
          ))}
          {statusLabel ? (
            <Text variant="label" tone="inkSoft" numberOfLines={1} style={styles.status}>
              {statusLabel}
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );
  return (
    <FlashList
      data={items}
      keyExtractor={keyOf}
      ListHeaderComponent={head}
      ListFooterComponent={footer}
      ListEmptyComponent={empty}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      refreshControl={refreshControl}
      contentContainerStyle={wide ? styles.wideContent : styles.content}
      testID={testID}
      renderItem={({ item, index }) => {
        const cells = cellsOf(item);
        const last = index === items.length - 1;
        const label = [...cells.cells.map((cell, at) => (cell ? `${columns[at]?.label ?? ''}: ${cell}` : '')), cells.status ? `${statusLabel ?? ''}: ${cells.status.label}` : ''].filter(Boolean).join(', ');
        return (
          <Pressable
            accessibilityRole={onOpen ? 'button' : undefined}
            accessibilityLabel={label}
            disabled={!onOpen}
            onPress={onOpen ? () => onOpen(item) : undefined}
            testID={`${rowTestID}-${keyOf(item)}`}
            style={({ pressed }) => [
              styles.row,
              wide && styles.wideCells,
              { borderColor: colors.line, backgroundColor: pressed ? colors.surface2 : colors.surface },
              last && styles.lastRow,
            ]}>
            {columns.map((column, at) => (
              <Text key={column.key} variant={at ? 'callout' : 'button'} tone={at ? 'inkSoft' : 'ink'} numberOfLines={lines} style={styles.cell}>
                {cells.cells[at] ?? ''}
              </Text>
            ))}
            {statusLabel ? <View style={styles.status}>{cells.status ? <StatusPill label={cells.status.label} tone={cells.status.tone} /> : null}</View> : null}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  wideContent: { paddingHorizontal: space.x20, paddingBottom: space.xxl },
  wideCells: { paddingHorizontal: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.x14, paddingVertical: space.x10, borderTopWidth: stroke.thin, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touch.min, paddingHorizontal: space.x14, paddingVertical: space.md, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin },
  lastRow: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  cell: { flex: 1 },
  status: { flexShrink: 0 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.x5, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.x3 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
});
