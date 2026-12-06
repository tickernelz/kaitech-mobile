import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space, stroke, useTheme } from '../../theme';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import type { Column, Row, TableInfo } from './api';
import { useCellText } from './hooks';

export function rowColumns(table: Pick<TableInfo, 'columns' | 'kanban'>): Column[] {
  const seen = new Set(table.columns.map((column) => column.name));
  const group = table.kanban && !seen.has(table.kanban.groupBy) ? [{ name: table.kanban.groupBy, label: table.kanban.label, type: 'char' as const, required: false, readonly: true, selection: null, relationLabel: null, widget: null }] : [];
  return [...table.columns, ...group];
}

export function RowSheet({ table, row, onClose }: { table: TableInfo; row: Row; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const text = useCellText();
  const facts = rowColumns(table).map((column) => ({ column, value: text(column, row.values[column.name]) }));
  return (
    <Sheet title={row.displayName || t('tables.row')} detail={table.name} onClose={onClose} testID="table-row-sheet">
      {facts.map(({ column, value }, index) => (
        <View key={column.name} style={[styles.fact, index > 0 && { borderTopWidth: stroke.thin, borderTopColor: colors.line }]} accessible accessibilityLabel={`${column.label}: ${value || t('tables.emptyValue')}`} testID={`row-fact-${column.name}`}>
          <Text variant="footnote" tone="inkSoft">
            {column.label}
          </Text>
          <Text variant="body" tone={value ? 'ink' : 'inkFaint'} selectable>
            {value || t('tables.emptyValue')}
          </Text>
        </View>
      ))}
      <Text variant="footnote" tone="inkSoft" style={styles.note}>
        {t('tables.editOnWeb')}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fact: { gap: 2, paddingVertical: space.sm, paddingHorizontal: space.sm },
  note: { paddingHorizontal: space.sm, paddingTop: space.sm },
});
