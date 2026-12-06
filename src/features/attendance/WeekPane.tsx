import { useRouter } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useResource } from '../../api/resource';
import { space, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { IconButton } from '../../ui/IconButton';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { historyPath, readHistory, type HistoryDay, type Today } from './api';
import { DayRow, shownDays, useWithdrawDay } from './HistoryScreen';

export function WeekPane({ today, facts }: { today: Today; facts: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const from = today.week[0]?.date ?? today.date;
  const history = useResource<HistoryDay[]>(historyPath(from, today.date), (account) => readHistory(account, from, today.date), 60_000);
  const days = useMemo(() => shownDays(history.data ?? [], today.date), [history.data, today.date]);
  const withdraw = useWithdrawDay(() => void history.refresh());
  const openHistory = () => router.push('/attendance/history');
  return (
    <View style={[styles.fill, { backgroundColor: colors.canvas }]} testID="attendance-week-pane">
      <PushHeader
        title={t('attendance.todayTitle')}
        back={false}
        actions={<IconButton icon="history" label={t('attendance.history')} color={colors.onSpine} onPress={openHistory} testID="attendance-history" />}
      />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {facts}
        <View style={styles.head}>
          <Text variant="headline" accessibilityRole="header" style={styles.fill}>
            {t('attendance.thisWeek')}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('attendance.history')} onPress={openHistory} hitSlop={space.md} testID="attendance-week-history">
            <Text variant="button" tone="primary">
              {t('attendance.historyLink')}
            </Text>
          </Pressable>
        </View>
        {history.data ? (
          <View testID="attendance-week-days">
            {days.map((day, index) => (
              <DayRow key={day.date} day={day} first={index === 0} last={index === days.length - 1} tz={today.tz} onWithdraw={() => void withdraw(day)} />
            ))}
          </View>
        ) : (
          <StateView loading={!history.error} error={history.error} onRetry={() => void history.refresh()} testID="attendance-week-days" />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: space.x20, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2, minHeight: 24 },
});
