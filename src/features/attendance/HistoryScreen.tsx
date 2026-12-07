import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { confirm, inform } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { employeeMissing, historyPath, readHistory, readToday, todayPath, withdrawCorrection, type HistoryDay, type Today } from './api';
import { clockOf, dayNumber, monthRange, monthTitle, statusChip, weekday } from './format';
import { rowStyles } from './parts';

const tallyKeys = ['present', 'late', 'absent'] as const;

export function shownDays(days: HistoryDay[], today: string): HistoryDay[] {
  return days.filter((day) => day.date <= today && (day.attendances.length > 0 || day.corrections.length > 0 || (day.status !== 'off' && day.status !== 'upcoming'))).reverse();
}

export function tally(days: HistoryDay[]): { present: number; late: number; absent: number } {
  return {
    present: days.filter((day) => day.status === 'present').length,
    late: days.filter((day) => day.status === 'late').length,
    absent: days.filter((day) => day.status === 'absent').length,
  };
}

export function useWithdrawDay(after: () => void) {
  const { t } = useTranslation();
  const { active } = useSession();
  const errorText = useErrorText();
  return async (day: HistoryDay) => {
    const pending = day.corrections.find((one) => one.state === 'pending');
    if (!active || !pending) return;
    const go = await confirm({ title: t('attendance.withdrawTitle'), body: t('attendance.withdrawBody'), confirm: t('attendance.withdraw'), cancel: t('attendance.keep'), danger: true, testID: 'history-withdraw-dialog' });
    if (!go) return;
    try {
      await withdrawCorrection(active, pending.id);
      showNotice(t('attendance.withdrawn'));
    } catch (error) {
      haptic.error();
      await inform({ title: t('attendance.withdrawFailed'), body: errorText(error), testID: 'history-withdraw-failed' });
    } finally {
      invalidate(`${active.id}:attendance.`);
      after();
    }
  };
}

export function HistoryScreen() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { colors } = useTheme();
  const bottom = useBottomInset(space.lg);
  const today = useResource<Today>(todayPath, readToday, 30_000, true);
  const date = today.data?.date ?? new Date().toISOString().slice(0, 10);
  const current = { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) - 1 };
  const [shown, setShown] = useState(current);
  const range = monthRange(shown.year, shown.month);
  const history = useResource<HistoryDay[]>(historyPath(range.from, range.to), (account) => readHistory(account, range.from, range.to), 60_000);
  const days = useMemo(() => shownDays(history.data ?? [], date), [history.data, date]);
  const counts = useMemo(() => tally(days), [days]);
  const missing = !history.data && employeeMissing(history.error);
  const atCurrent = shown.year === current.year && shown.month === current.month;
  const tz = today.data?.tz ?? 'UTC';
  const step = (delta: number) => setShown(({ year, month }) => ({ year: year + Math.floor((month + delta) / 12), month: (month + delta + 12) % 12 }));

  const withdraw = useWithdrawDay(() => void history.refresh());

  const head = (
    <View style={styles.head}>
      <View style={styles.month}>
        <IconButton icon="chevronLeft" label={t('date.previous')} color={colors.inkSoft} onPress={() => step(-1)} testID="history-previous" />
        <Text variant="headline" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.monthTitle} testID="history-month">
          {monthTitle(shown.year, shown.month, locale)}
        </Text>
        {atCurrent ? <View style={styles.spacer} /> : <IconButton icon="forward" label={t('date.next')} color={colors.inkSoft} onPress={() => step(1)} testID="history-next" />}
      </View>
      {history.data ? (
        <View style={[styles.tally, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="history-tally">
          {tallyKeys.map((key) => (
            <View key={key} style={rowStyles.fill} accessible accessibilityLabel={`${counts[key]} ${t(`attendance.tally.${key}`)}`}>
              <Text variant="display" style={styles.tnum} testID={`history-tally-${key}`}>
                {counts[key]}
              </Text>
              <Text variant="footnote" tone="inkSoft">
                {t(`attendance.tally.${key}`)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="attendance-history-screen">
      <PushHeader title={t('attendance.historyTitle')} fallback="/attendance" />
      <FlatList
        data={history.data ? days : []}
        keyExtractor={(day) => day.date}
        ListHeaderComponent={head}
        ListEmptyComponent={
          <StateView
            loading={!history.data && !history.error}
            error={history.data || missing ? undefined : history.error}
            empty={history.data ? { title: t('attendance.historyEmpty'), icon: 'calendar' } : missing ? { title: t('discovery.errors.employee_missing'), icon: 'fingerprint' } : undefined}
            onRetry={missing ? undefined : () => void history.refresh()}
            testID="history"
          />
        }
        renderItem={({ item, index }) => <DayRow day={item} first={index === 0} last={index === days.length - 1} tz={tz} onWithdraw={() => void withdraw(item)} />}
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
        refreshControl={<Refresh onRefresh={history.refresh} />}
        showsVerticalScrollIndicator={false}
        testID="history-list"
      />
    </SafeAreaView>
  );
}

export function DayRow({ day, first, last, tz, onWithdraw }: { day: HistoryDay; first: boolean; last: boolean; tz: string; onWithdraw: () => void }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { colors } = useTheme();
  const chip = statusChip[day.status];
  const spans = day.attendances.map((one) => t('attendance.span', { from: clockOf(one.checkIn, tz, locale), to: one.checkOut ? clockOf(one.checkOut, tz, locale) : t('attendance.running') }));
  const title = spans.length ? spans.join(', ') : t(`attendance.dayTitle.${day.status}`);
  const pending = day.corrections.some((one) => one.state === 'pending');
  const body = (
    <>
      <View style={styles.date}>
        <Text variant="row">{dayNumber(day.date)}</Text>
        <Text variant="footnote" tone="inkSoft">
          {weekday(day.date, locale)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text variant="row" numberOfLines={2}>
          {title}
        </Text>
        {chip ? (
          <View style={styles.chips}>
            <Chip label={t(chip.key as 'attendance.status.present')} tone={chip.tone} />
          </View>
        ) : null}
      </View>
    </>
  );
  const shape = [styles.row, { backgroundColor: colors.surface, borderColor: colors.line }, first && styles.firstRow, last && styles.lastRow];
  return (
    <View>
      {first ? null : <View style={[styles.rule, { backgroundColor: colors.line }]} />}
      {pending ? (
        <Pressable accessibilityRole="button" accessibilityHint={t('attendance.withdrawHint')} onPress={onWithdraw} style={({ pressed }) => [...shape, pressed && { backgroundColor: colors.surface2 }]} testID={`history-day-${day.date}`}>
          {body}
        </Pressable>
      ) : (
        <View style={shape} accessible testID={`history-day-${day.date}`}>
          {body}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { gap: space.md, paddingBottom: space.md },
  month: { flexDirection: 'row', alignItems: 'center' },
  monthTitle: { flex: 1, textAlign: 'center' },
  spacer: { width: 48 },
  tally: { flexDirection: 'row', gap: space.sm, paddingVertical: space.md, paddingHorizontal: space.x14, borderRadius: radius.card, borderWidth: stroke.thin },
  tnum: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.md, minHeight: 64, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin },
  firstRow: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  lastRow: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  rule: { position: 'absolute', top: 0, left: 64, right: stroke.thin, height: stroke.thin, zIndex: 1 },
  date: { width: 40, alignItems: 'center' },
  text: { flex: 1, gap: space.xs },
  chips: { flexDirection: 'row' },
});
