import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { StateView, useErrorText } from '../../ui/Blocks';
import { useAlive } from '../../ui/useAlive';
import { Button } from '../../ui/Button';
import { ChipChoices } from '../../ui/Chips';
import { Icon } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { ToggleRow } from '../../ui/List';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { showNotice } from '../../ui/undo';
import { DateGrid } from '../activity/DateGrid';
import { deviceZone, localStamp, slots, zoneToUtc } from '../calendar/time';
import { createRow, infoPath, readOptions, readTable, type Column, type Input, type Option } from './api';
import { checkDraft, type Draft, type Problems } from './form';
import { dateFormat } from '../../i18n/intlCache';

const settleMs = 300;

type Picking = { column: Column; part: 'day' | 'time' | 'choice' | 'options' } | null;

export function NewRowScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const alive = useAlive();
  const { active } = useSession();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  const errorText = useErrorText();
  const info = useResource(infoPath(id), (account) => readTable(account, id), 60_000);
  const table = info.data;
  const bottom = useBottomInset(space.md);
  const key = useRef(randomUUID());
  const [draft, setDraft] = useState<Draft>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Record<string, Option[]>>({});
  const [problems, setProblems] = useState<Problems>({});
  const [serverField, setServerField] = useState<{ field: string; text: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking>(null);
  const [busy, setBusy] = useState(false);
  const zone = deviceZone();
  const dayFormat = dateFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });

  const touched = () => {
    key.current = randomUUID();
    setServerField(null);
    setProblem(null);
  };
  const put = (name: string, value: Input) => {
    touched();
    setDraft((current) => ({ ...current, [name]: value }));
    setProblems(({ [name]: _gone, ...rest }) => rest);
  };
  const type = (name: string, value: string) => {
    touched();
    setTexts((current) => ({ ...current, [name]: value }));
    setProblems(({ [name]: _gone, ...rest }) => rest);
  };

  const save = async () => {
    if (!active || !table || busy) return;
    const checked = checkDraft(table.form, draft, texts);
    setProblems(checked.problems);
    if (Object.keys(checked.problems).length) {
      setProblem(t('tables.fixFields'));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const row = await createRow(active, table.id, checked.values, key.current);
      invalidate(`${active.id}:tables.rows.${table.id}.`);
      invalidate(`${active.id}:tables.groups.${table.id}`);
      invalidate(`${active.id}:${infoPath(table.id)}`);
      showNotice(t('tables.created', { name: row.displayName }));
      if (alive()) router.back();
    } catch (error) {
      const field = error instanceof ApiError && typeof error.body?.field === 'string' ? error.body.field : null;
      if (field && table.form.some((column) => column.name === field)) setServerField({ field, text: errorText(error) });
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const shownValue = (column: Column): string => {
    const value = draft[column.name];
    if (value === undefined || value === null || value === '') return '';
    if (column.type === 'selection') return column.selection?.find(([one]) => one === value)?.[1] ?? String(value);
    if (column.type === 'many2one' || column.type === 'many2many') return (names[column.name] ?? []).map((one) => one.name).join(', ');
    if (column.type === 'date') return dayFormat.format(new Date(`${String(value)}T00:00:00Z`));
    if (column.type === 'datetime') {
      const local = localStamp(zone, String(value));
      return `${dayFormat.format(new Date(`${local.slice(0, 10)}T00:00:00Z`))} ${local.slice(11, 16).replace(':', '.')}`;
    }
    return String(value);
  };

  const field = (column: Column) => {
    const label = column.required ? t('tables.requiredLabel', { label: column.label }) : column.label;
    const said = problems[column.name] ? t(`tables.problem.${problems[column.name]}`) : serverField?.field === column.name ? serverField.text : null;
    let body;
    switch (column.type) {
      case 'char':
      case 'text':
      case 'html':
        body = <TextField label={label} value={texts[column.name] ?? ''} onChangeText={(value) => type(column.name, value)} multiline={column.type !== 'char'} testID={`row-field-${column.name}`} />;
        break;
      case 'integer':
      case 'float':
      case 'monetary':
        body = <TextField label={label} value={texts[column.name] ?? ''} onChangeText={(value) => type(column.name, value)} keyboardType={column.type === 'integer' ? 'number-pad' : 'decimal-pad'} testID={`row-field-${column.name}`} />;
        break;
      case 'boolean':
        body = (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <ToggleRow title={column.label} value={draft[column.name] === true} onChange={(value) => put(column.name, value)} testID={`row-field-${column.name}`} />
          </View>
        );
        break;
      default:
        body = (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${shownValue(column) || t('tables.choose')}`}
            onPress={() => setPicking({ column, part: column.type === 'date' || column.type === 'datetime' ? 'day' : column.type === 'selection' ? 'choice' : 'options' })}
            style={({ pressed }) => [styles.choice, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: said ? colors.dangerInk : colors.line }]}
            testID={`row-field-${column.name}`}>
            <View style={styles.flex}>
              <Text variant="footnote" tone="inkSoft">
                {label}
              </Text>
              <Text variant="bodyStrong" tone={shownValue(column) ? 'ink' : 'inkFaint'} numberOfLines={2}>
                {shownValue(column) || t('tables.choose')}
              </Text>
            </View>
            <Icon name="chevronDown" size={20} color={colors.inkSoft} />
          </Pressable>
        );
    }
    return (
      <View key={column.name} style={styles.field}>
        {body}
        {said ? (
          <Text variant="footnote" tone="dangerInk" testID={`row-field-${column.name}-problem`}>
            {said}
          </Text>
        ) : null}
      </View>
    );
  };

  const pickedColumn = picking?.column;
  const pickedDay = pickedColumn ? draft[pickedColumn.name] : undefined;
  const dayOfPicked = typeof pickedDay === 'string' ? (pickedColumn?.type === 'datetime' ? localStamp(zone, pickedDay).slice(0, 10) : pickedDay) : localStamp(zone, new Date().toISOString().slice(0, 19).replace('T', ' ')).slice(0, 10);

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="table-new-row">
      <PushHeader title={t('tables.newRow')} subtitle={table?.name} />
      {!table ? (
        <StateView loading={info.loading} error={info.error} onRetry={() => void info.refresh()} testID="table-new-row" />
      ) : !table.canCreate ? (
        <StateView empty={{ title: t('tables.cannotCreate'), body: t('tables.webNote'), icon: 'lock' }} testID="table-new-row-refused" />
      ) : (
        <KeyboardAvoidingView behavior="padding" style={styles.fill}>
          <KeyboardAwareScrollView style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" bottomOffset={space.xl}>
            {table.form.map(field)}
          </KeyboardAwareScrollView>
          <View style={[styles.footer, { paddingBottom: bottom, backgroundColor: colors.surface, borderTopColor: colors.line }]}>
            {problem ? (
              <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="table-new-row-problem">
                {problem}
              </Text>
            ) : null}
            <Button label={t('tables.saveRow')} busy={busy} onPress={() => void save()} testID="table-new-row-save" />
          </View>
        </KeyboardAvoidingView>
      )}
      {picking?.part === 'day' && pickedColumn ? (
        <Sheet title={pickedColumn.label} onClose={() => setPicking(null)} testID="row-day-sheet">
          <DateGrid
            value={dayOfPicked}
            onChange={(day) => {
              if (pickedColumn.type === 'date') {
                put(pickedColumn.name, day);
                setPicking(null);
              } else {
                const clock = typeof pickedDay === 'string' ? localStamp(zone, pickedDay).slice(11, 16) : '09:00';
                put(pickedColumn.name, zoneToUtc(day, clock, zone));
                setPicking({ column: pickedColumn, part: 'time' });
              }
            }}
            testID="row-day-grid"
          />
        </Sheet>
      ) : null}
      {picking?.part === 'time' && pickedColumn ? (
        <Sheet title={pickedColumn.label} onClose={() => setPicking(null)} testID="row-time-sheet">
          <ChipChoices<string>
            role="radio"
            wrap
            options={slots.map((slot) => ({ value: slot, label: slot.replace(':', '.') }))}
            value={typeof pickedDay === 'string' ? localStamp(zone, pickedDay).slice(11, 16) : ''}
            onChange={(slot) => {
              put(pickedColumn.name, zoneToUtc(dayOfPicked, slot, zone));
              setPicking(null);
            }}
            testID="row-time-slots"
          />
        </Sheet>
      ) : null}
      {picking?.part === 'choice' && pickedColumn ? (
        <Sheet title={pickedColumn.label} onClose={() => setPicking(null)} testID="row-choice-sheet">
          {(pickedColumn.selection ?? []).map(([value, label]) => (
            <SheetItem
              key={value}
              label={label}
              selected={draft[pickedColumn.name] === value}
              onPress={() => {
                put(pickedColumn.name, value);
                setPicking(null);
              }}
              testID={`row-choice-${value}`}
            />
          ))}
        </Sheet>
      ) : null}
      {picking?.part === 'options' && pickedColumn && table ? (
        <OptionsSheet
          table={table.id}
          column={pickedColumn}
          chosen={names[pickedColumn.name] ?? []}
          onClose={() => setPicking(null)}
          onDone={(options) => {
            setNames((current) => ({ ...current, [pickedColumn.name]: options }));
            put(pickedColumn.name, pickedColumn.type === 'many2many' ? options.map((one) => one.id) : (options[0]?.id ?? null));
            setPicking(null);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function OptionsSheet({ table, column, chosen, onClose, onDone }: { table: number; column: Column; chosen: Option[]; onClose: () => void; onDone: (options: Option[]) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const many = column.type === 'many2many';
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<Option[] | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const [picked, setPicked] = useState<Option[]>(chosen);

  useEffect(() => {
    if (!active) return;
    let live = true;
    const timer = setTimeout(
      () => {
        readOptions(active, table, column.name, typed.trim()).then(
          (options) => {
            if (!live) return;
            setFound(options);
            setFailed(null);
          },
          (error: unknown) => {
            if (live) setFailed(error);
          },
        );
      },
      typed ? settleMs : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, table, column.name, typed]);

  const listed = [...picked, ...(found ?? []).filter((one) => !picked.some((held) => held.id === one.id))];
  const choose = (option: Option) => {
    if (!many) {
      onDone([option]);
      return;
    }
    setPicked((current) => (current.some((one) => one.id === option.id) ? current.filter((one) => one.id !== option.id) : [...current, option]));
  };

  return (
    <Sheet
      title={column.label}
      onClose={onClose}
      testID="row-options-sheet"
      footer={
        many ? (
          <Button label={t('tables.doneCount', { count: picked.length })} onPress={() => onDone(picked)} testID="row-options-done" />
        ) : !column.required && picked.length ? (
          <Button kind="outline" label={t('tables.clear')} onPress={() => onDone([])} testID="row-options-clear" />
        ) : undefined
      }>
      <SearchField label={t('tables.findOption', { name: column.relationLabel ?? column.label })} value={typed} onChangeText={setTyped} autoCorrect={false} testID="row-options-search" />
      {failed ? (
        <Text variant="footnote" tone="dangerInk" testID="row-options-error">
          {errorText(failed)}
        </Text>
      ) : null}
      {found === null && !failed ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {found && !listed.length ? (
        <Text variant="callout" tone="inkSoft" testID="row-options-none">
          {t('tables.noOptions')}
        </Text>
      ) : null}
      {listed.map((option) => (
        <SheetItem key={option.id} label={option.name} selected={picked.some((one) => one.id === option.id)} onPress={() => choose(option)} testID={`row-option-${option.id}`} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  field: { gap: space.xs },
  footer: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: stroke.thin },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.field, borderWidth: stroke.thin },
  loading: { paddingVertical: space.lg },
});
