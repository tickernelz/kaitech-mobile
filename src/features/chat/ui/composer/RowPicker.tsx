import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useSession } from '../../../../auth/session';
import { space, useTheme } from '../../../../theme';
import { useErrorText } from '../../../../ui/Blocks';
import { SearchField } from '../../../../ui/SearchField';
import { Sheet, SheetItem } from '../../../../ui/Sheet';
import { Text } from '../../../../ui/Text';
import { readRows, readTables, type Row, type TableSummary } from '../../../tables/api';

const settleMs = 300;

export function RowPicker({ onClose, onPick }: { onClose: () => void; onPick: (table: TableSummary, row: Row) => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const [tables, setTables] = useState<TableSummary[] | null>(null);
  const [table, setTable] = useState<TableSummary | null>(null);
  const [typed, setTyped] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    readTables(active).then(
      (found) => {
        if (!live) return;
        setTables(found);
        if (found.length === 1) setTable(found[0]);
      },
      (failed: unknown) => {
        if (live) setError(failed);
      },
    );
    return () => {
      live = false;
    };
  }, [active]);

  useEffect(() => {
    if (!active || !table) return;
    let live = true;
    const timer = setTimeout(
      () => {
        readRows(active, table.id, { q: typed.trim() || undefined, limit: 20 }).then(
          (page) => {
            if (!live) return;
            setRows(page.rows);
            setError(null);
          },
          (failed: unknown) => {
            if (live) setError(failed);
          },
        );
      },
      typed ? settleMs : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, table, typed]);

  const back = tables && tables.length > 1 && table ? () => { setTable(null); setRows(null); setTyped(''); } : undefined;
  const waiting = !error && (table ? rows === null : tables === null);

  return (
    <Sheet title={table ? table.name : t('slash.baseTitle')} onClose={onClose} onBack={back} testID="row-picker">
      {table ? <SearchField label={t('slash.baseSearch')} value={typed} onChangeText={setTyped} autoCorrect={false} testID="row-picker-search" /> : null}
      {error ? (
        <Text variant="footnote" tone="danger" testID="row-picker-error">
          {errorText(error)}
        </Text>
      ) : null}
      {waiting ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {!table && tables && !tables.length ? (
        <Text variant="callout" tone="inkSoft" testID="row-picker-no-tables">
          {t('slash.baseNoTables')}
        </Text>
      ) : null}
      {!table ? (tables ?? []).map((one) => <SheetItem key={one.id} icon="table" label={one.name} next onPress={() => setTable(one)} testID={`row-picker-table-${one.id}`} />) : null}
      {table && rows && !rows.length ? (
        <Text variant="callout" tone="inkSoft" testID="row-picker-none">
          {t('slash.baseNone')}
        </Text>
      ) : null}
      {table ? (rows ?? []).map((row) => <SheetItem key={row.id} icon="table" label={row.displayName} onPress={() => onPick(table, row)} testID={`row-picker-row-${row.id}`} />) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space.lg },
});
