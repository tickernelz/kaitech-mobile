import * as DocumentPicker from 'expo-document-picker';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, type FormFile } from '../../api/odoo';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { StateView, useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { PickField } from '../../ui/PickField';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { useAlive } from '../../ui/useAlive';
import { showNotice } from '../../ui/undo';
import { DateGrid } from '../activity/DateGrid';
import { Sheet } from '../../ui/Sheet';
import { forget } from '../attendance/face';
import { amount, shortDay } from '../attendance/format';
import { employeeMissing } from '../attendance/api';
import { ActionBar, InfoNote, rowStyles } from '../attendance/parts';
import { askLeave, largestFileBytes, mostFiles, preview, readTypes, reasonLimit, typesPath, type LeaveType, type Preview, type Problem, type Step, type Substitute } from './api';
import { SubstituteSheet } from './SubstituteSheet';

type Translate = TFunction;
type Picking = 'type' | 'from' | 'to' | 'substitute' | null;

const substituteCodes = new Set(['substitute_required', 'substitute_is_self', 'substitute_not_found']);
const previewDelayMs = 300;

export function problemText(problem: Problem, substitute: string, t: Translate, locale: string): string {
  const range = problem.dateFrom && problem.dateTo ? `${shortDay(problem.dateFrom, locale)} – ${shortDay(problem.dateTo, locale)}` : '';
  switch (problem.code) {
    case 'quota_exceeded':
      return t('leave.problems.quota', { days: amount(problem.remaining ?? 0, locale) });
    case 'overlaps_own_leave':
      return t('leave.problems.overlap', { range });
    case 'no_working_day':
      return t('leave.problems.noWorkingDay');
    case 'substitute_on_leave':
      return t('leave.problems.onLeave', { name: substitute });
    case 'substitute_covering':
      return t('leave.problems.covering', { name: substitute });
    case 'substitute_not_working':
      return t('leave.problems.notWorking', { name: substitute });
    case 'substitute_required':
      return t('leave.problems.required');
    default:
      return t('leave.problems.other');
  }
}

export function fieldProblems(problems: Problem[], substitute: string, t: Translate, locale: string, tried: boolean): { dates: string | null; substitute: string | null } {
  const dates = problems.find((one) => !substituteCodes.has(one.code));
  const person = problems.find((one) => substituteCodes.has(one.code) && (tried || one.code !== 'substitute_required'));
  return { dates: dates ? problemText(dates, substitute, t, locale) : null, substitute: person ? problemText(person, substitute, t, locale) : null };
}

export function approvalNote(days: number, steps: Step[], t: Translate, locale: string): string {
  const head = t('leave.workdays', { count: days, days: amount(days, locale) });
  const manager = steps.find((one) => one.step === 'manager');
  const hr = steps.find((one) => one.step === 'hr');
  if (!manager && !hr) return `${head} ${t('leave.noApproval')}`;
  const managerNames = manager?.names.join(', ') || t('leave.manager');
  const hrNames = hr?.names.join(', ') || t('leave.hrTeam');
  if (manager && hr) return `${head} ${t('leave.byThen', { first: managerNames, then: hrNames })}`;
  return `${head} ${t('leave.by', { names: manager ? managerNames : hrNames })}`;
}

export function LeaveScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { colors } = useTheme();
  const { active } = useSession();
  const router = useRouter();
  const alive = useAlive();
  const errorText = useErrorText();
  const types = useResource<LeaveType[]>(typesPath, readTypes, 60_000);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [substitute, setSubstitute] = useState<Substitute | null>(null);
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<FormFile[]>([]);
  const [picking, setPicking] = useState<Picking>(null);
  const [answer, setAnswer] = useState<{ asked: string; preview: Preview | null } | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const asked = useRef(0);
  const held = useRef(new Set<string>());
  const list = types.data ?? [];
  const type = list.find((one) => one.id === typeId) ?? list.find((one) => one.remaining === null || one.remaining > 0) ?? list[0] ?? null;
  const payload = type && from && to && substitute ? `${type.id}|${from}|${to}|${substitute.id}|${reason.trim()}|${files.map((file) => file.uri).join(',')}` : '';
  const key = useMemo(() => (payload ? randomUUID() : ''), [payload]);

  useEffect(() => {
    const kept = held.current;
    return () => kept.forEach((uri) => forget(uri));
  }, []);

  const question = type && from && to ? `${type.id}|${from}|${to}|${substitute?.id ?? ''}` : '';
  const checked = answer && answer.asked === question ? answer.preview : null;

  useEffect(() => {
    if (!active || !type || !from || !to) return undefined;
    const turn = ++asked.current;
    const asking = `${type.id}|${from}|${to}|${substitute?.id ?? ''}`;
    const timer = setTimeout(() => {
      preview(active, type.id, from, to, substitute?.id ?? null)
        .then((found) => {
          if (asked.current === turn) setAnswer({ asked: asking, preview: found });
        })
        .catch(() => {
          if (asked.current === turn) setAnswer({ asked: asking, preview: null });
        });
    }, previewDelayMs);
    return () => clearTimeout(timer);
  }, [active, type, from, to, substitute]);

  const problems = fieldProblems(checked?.problems ?? [], substitute?.name ?? '', t, locale, tried);
  const missing = {
    from: tried && !from ? t('leave.pickDate') : null,
    to: tried && !to ? t('leave.pickDate') : null,
    substitute: tried && !substitute ? t('leave.problems.required') : null,
    reason: tried && !reason.trim() ? t('leave.reasonMissing') : null,
  };
  const datesWrong = Boolean(problems.dates || missing.from);

  const attach = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: ['application/pdf', 'image/jpeg', 'image/png'] });
    if (picked.canceled) return;
    const room = mostFiles - files.length;
    const added: FormFile[] = [];
    let tooBig = false;
    for (const asset of picked.assets) {
      held.current.add(asset.uri);
      if ((asset.size ?? 0) > largestFileBytes) {
        tooBig = true;
        forget(asset.uri);
        continue;
      }
      if (added.length < room) added.push({ uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/octet-stream', size: asset.size ?? undefined });
      else forget(asset.uri);
    }
    setFiles((now) => [...now, ...added]);
    if (tooBig) showNotice(t('leave.fileTooBig'));
    else if (picked.assets.length > room) showNotice(t('leave.filesTooMany', { count: mostFiles }));
  };

  const unattach = (uri: string) => {
    forget(uri);
    setFiles((now) => now.filter((file) => file.uri !== uri));
  };

  const send = async () => {
    if (!active || busy) return;
    setTried(true);
    setFailed(null);
    if (!type || !from || !to || !substitute || !reason.trim()) {
      haptic.error();
      return;
    }
    if (checked?.problems.length) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      await askLeave(active, { key, typeId: type.id, dateFrom: from, dateTo: to, substituteId: substitute.id, reason: reason.trim(), files });
      haptic.send();
      files.forEach((file) => forget(file.uri));
      invalidate(`${active.id}:leave.`);
      showNotice(t('leave.sent'));
      if (alive()) router.replace('/leave/requests');
    } catch (error) {
      haptic.error();
      if (error instanceof ApiError && error.status === 409 && !['key_conflict', 'key_busy', 'leave_refused'].includes(error.code)) {
        setAnswer({ asked: question, preview: await preview(active, type.id, from, to, substitute.id).catch(() => null) });
      }
      const said = error instanceof ApiError && typeof error.body?.message === 'string' && error.code === 'leave_refused' ? error.body.message : errorText(error);
      setFailed(said);
    } finally {
      setBusy(false);
    }
  };

  const header = <PushHeader title={t('leave.title')} fallback="/work" actions={<IconButton icon="history" label={t('leave.requests')} color={colors.onSpine} onPress={() => router.push('/leave/requests')} testID="leave-requests" />} />;

  if (!types.data) {
    const missing = employeeMissing(types.error);
    return (
      <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="leave">
        {header}
        <StateView
          loading={!missing && (types.loading || types.error === undefined)}
          error={missing ? undefined : types.error}
          empty={missing ? { title: t('discovery.errors.employee_missing'), icon: 'vacation' } : undefined}
          onRetry={() => void types.refresh()}
          testID="leave"
        />
      </SafeAreaView>
    );
  }

  if (!type) {
    return (
      <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="leave">
        {header}
        <StateView empty={{ title: t('leave.noTypes'), body: t('leave.noTypesBody'), icon: 'vacation' }} testID="leave" />
      </SafeAreaView>
    );
  }

  const fromField = (
    <PickField label={t('leave.from')} value={from ? shortDay(from, locale) : null} placeholder={t('leave.pickDate')} error={problems.dates ?? missing.from} onPress={() => setPicking('from')} chevron={false} style={datesWrong ? undefined : rowStyles.fill} testID="leave-from" />
  );
  const toField = <PickField label={t('leave.to')} value={to ? shortDay(to, locale) : null} placeholder={t('leave.pickDate')} error={missing.to} onPress={() => setPicking('to')} chevron={false} style={datesWrong ? undefined : rowStyles.fill} testID="leave-to" />;

  return (
    <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="leave">
      {header}
      <ScrollView contentContainerStyle={[rowStyles.content, styles.content]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} testID="leave-form">
        {type.remaining !== null ? (
          <View style={[styles.balance, { backgroundColor: colors.surface, borderColor: colors.line }]} accessible accessibilityLabel={t('leave.balanceSpoken', { days: amount(type.remaining, locale), name: type.name })} testID="leave-balance">
            <Text variant="display" style={styles.tnum}>
              {t('leave.daysShort', { days: amount(type.remaining, locale) })}
            </Text>
            <Text variant="footnote" tone="inkSoft">
              {t('leave.balance', { name: type.name })}
            </Text>
          </View>
        ) : null}
        <PickField label={t('leave.type')} value={type.name} onPress={() => setPicking('type')} testID="leave-type" />
        {datesWrong ? (
          <>
            {fromField}
            {toField}
          </>
        ) : (
          <View style={styles.pair}>
            {fromField}
            {toField}
          </View>
        )}
        <PickField label={t('leave.substitute')} value={substitute?.name ?? null} placeholder={t('leave.pickSubstitute')} error={problems.substitute ?? missing.substitute} onPress={() => setPicking('substitute')} testID="leave-substitute" />
        <TextField label={t('leave.reason')} value={reason} onChangeText={setReason} multiline maxLength={reasonLimit} error={missing.reason} style={styles.reason} testID="leave-reason" />
        {files.map((file) => (
          <View key={file.uri} style={[styles.file, { borderColor: colors.line, backgroundColor: colors.surface }]} testID="leave-file">
            <Icon name={file.type === 'application/pdf' ? 'pdf' : 'image'} size={20} color={colors.inkSoft} />
            <Text variant="callout" numberOfLines={1} style={rowStyles.fill}>
              {file.name}
            </Text>
            <IconButton icon="close" label={t('leave.removeFile', { name: file.name })} color={colors.inkSoft} onPress={() => unattach(file.uri)} testID="leave-file-remove" />
          </View>
        ))}
        {files.length < mostFiles ? (
          <Pressable accessibilityRole="button" onPress={() => void attach()} style={styles.attach} testID="leave-attach">
            <Icon name="attach" size={20} color={colors.primary} />
            <Text variant="button" tone="primary">
              {t('leave.attach')}
            </Text>
          </Pressable>
        ) : null}
        {checked && !checked.problems.length ? <InfoNote text={approvalNote(checked.days, checked.approvers, t, locale)} testID="leave-note" /> : null}
        {failed ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="leave-error">
            {failed}
          </Text>
        ) : null}
      </ScrollView>
      <ActionBar>
        <Button label={t('leave.send')} busy={busy} onPress={() => void send()} style={rowStyles.fill} testID="leave-send" />
      </ActionBar>
      {picking === 'type' ? (
        <Sheet title={t('leave.type')} onClose={() => setPicking(null)} testID="leave-types">
          {list.map((one) => (
            <TypeItem
              key={one.id}
              type={one}
              selected={one.id === type.id}
              onPress={() => {
                setTypeId(one.id);
                setPicking(null);
              }}
            />
          ))}
        </Sheet>
      ) : null}
      {picking === 'from' || picking === 'to' ? (
        <Sheet title={t(picking === 'from' ? 'leave.from' : 'leave.to')} onClose={() => setPicking(null)} testID="leave-date">
          <DateGrid
            value={(picking === 'from' ? from : to) ?? from ?? new Date().toISOString().slice(0, 10)}
            onChange={(iso) => {
              if (picking === 'from') {
                setFrom(iso);
                if (!to || to < iso) setTo(iso);
              } else {
                setTo(iso);
                if (!from || from > iso) setFrom(iso);
              }
              setPicking(null);
            }}
            testID="leave-date-grid"
          />
        </Sheet>
      ) : null}
      {picking === 'substitute' ? (
        <SubstituteSheet
          from={from}
          to={to}
          selected={substitute?.id ?? null}
          onPick={(one) => {
            setSubstitute(one);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

function TypeItem({ type, selected, onPress }: { type: LeaveType; selected: boolean; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const detail = type.remaining === null ? t('leave.noQuota') : t('leave.left', { days: amount(type.remaining, i18n.language) });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${type.name}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.item, (pressed || selected) && { backgroundColor: colors.surface2 }]}
      testID={`leave-type-${type.id}`}>
      <View style={rowStyles.fill}>
        <Text variant="bodyStrong">{type.name}</Text>
        <Text variant="footnote" tone="inkSoft">
          {detail}
        </Text>
      </View>
      {selected ? <Icon name="check" color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  balance: { borderRadius: radius.card, borderWidth: stroke.thin, paddingVertical: space.md, paddingHorizontal: space.x14 },
  tnum: { fontVariant: ['tabular-nums'] },
  pair: { flexDirection: 'row', gap: space.x10 },
  reason: { minHeight: 94, textAlignVertical: 'top' },
  attach: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, alignSelf: 'flex-start' },
  file: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, borderRadius: radius.card, borderWidth: stroke.thin, minHeight: 48 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.x14, minHeight: 56, paddingHorizontal: space.sm, paddingVertical: space.sm, borderRadius: radius.md },
});
