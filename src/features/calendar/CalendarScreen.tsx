import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { readableWidth, useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { StateView } from '../../ui/Blocks';
import { Fab } from '../../ui/Fab';
import { fabClearance } from '../../ui/fabSpace';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { rememberProgramme } from '../discovery/store';
import { agendaPath, readAgenda, type AgendaItem } from './api';
import { addDays, clockOf, deviceZone, itemsByDay, todayIn, weekOf } from './time';
import { WeekStrip } from './WeekStrip';
import { dateFormat } from '../../i18n/intlCache';

export function monthTitle(day: string, locale: string): string {
  return dateFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

export function CalendarScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  const [zone, setZone] = useState<string | null>(null);
  const today = todayIn(zone ?? deviceZone());
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const week = weekOf(day);
  const page = useResource(agendaPath(week[0], week[6]), (account) => readAgenda(account, week[0], week[6]), 60_000);
  const serverZone = page.data?.tz ?? null;
  if (serverZone && serverZone !== zone) setZone(serverZone);
  const shownZone = serverZone ?? zone ?? deviceZone();
  const byDay = useMemo(() => itemsByDay(page.data?.items ?? [], shownZone), [page.data, shownZone]);
  const items = byDay.get(day) ?? [];
  const listBottom = useBottomInset(fabClearance);
  const connection = useConnection({ shown: page.data !== undefined, failed: page.error !== undefined && page.data !== undefined, refresh: () => void page.refresh() });

  const record = (item: AgendaItem) => {
    if (!active || !item.meetingId) return;
    if (item.engagementId) rememberProgramme(active.id, item.engagementId);
    router.push({ pathname: '/mom/new', params: { meeting: String(item.meetingId) } });
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="calendar">
      <PushHeader
        title={monthTitle(day, locale)}
        actions={
          <>
            <IconButton icon="chevronLeft" label={t('calendar.previousWeek')} onPress={() => setPicked(addDays(day, -7))} testID="calendar-previous" />
            <IconButton icon="forward" label={t('calendar.nextWeek')} onPress={() => setPicked(addDays(day, 7))} testID="calendar-next" />
          </>
        }
      />
      <WeekStrip day={day} today={today} onPick={setPicked} testID="calendar-day" />
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        contentContainerStyle={{ ...styles.list, paddingBottom: listBottom }}
        refreshControl={<Refresh onRefresh={page.refresh} />}
        testID="calendar-agenda"
        ListHeaderComponent={
          <View style={styles.head}>
            <ConnectionBanner notice={connection.notice} onRetry={() => void page.refresh()} parentGap={space.sm} testID="calendar-connection" />
            {day !== today ? (
              <Pressable accessibilityRole="button" onPress={() => setPicked(null)} style={styles.todayLink} hitSlop={{ top: 14, bottom: 14 }} testID="calendar-today">
                <Text variant="button" tone="link">
                  {t('calendar.backToToday')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) => (
          <AgendaCard
            item={item}
            clock={item.allDay ? t('calendar.allDay') : clockOf(item, shownZone)}
            onOpen={item.eventId ? () => router.push({ pathname: '/calendar/[id]', params: { id: String(item.eventId), zone: shownZone } }) : undefined}
            onRecord={item.canRecord ? () => record(item) : undefined}
          />
        )}
        ListEmptyComponent={
          <StateView
            offline={!connection.online && page.data === undefined}
            loading={page.loading && page.data === undefined}
            error={page.data === undefined ? page.error : undefined}
            empty={{ title: t('calendar.empty'), body: t('calendar.emptyBody'), icon: 'calendar' }}
            onRetry={() => void page.refresh()}
            testID="calendar"
          />
        }
      />
      <Fab icon="add" label={t('calendar.add')} onPress={() => router.push({ pathname: '/calendar/new', params: { day, zone: shownZone } })} testID="calendar-add" />
    </SafeAreaView>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

function AgendaCard({ item, clock, onOpen, onRecord }: { item: AgendaItem; clock: string; onOpen?: () => void; onRecord?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  const meta =
    item.kind === 'task'
      ? [t('calendar.taskDue'), item.project?.name].filter(Boolean).join(' · ')
      : [item.location, item.attendeeCount > 1 ? t('calendar.people', { count: item.attendeeCount }) : ''].filter(Boolean).join(' · ');
  const call = item.videocallUrl;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={`calendar-item-${item.key}`}>
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={[clock, item.title, meta].filter(Boolean).join(', ')}
        disabled={!onOpen}
        onPress={onOpen}
        style={({ pressed }) => [styles.cardMain, pressed && { backgroundColor: colors.surface2 }]}
        testID={`calendar-open-${item.key}`}>
        <Text variant="button" tone="inkSoft" style={styles.clock}>
          {clock}
        </Text>
        <View style={styles.cardText}>
          <Text variant="row" numberOfLines={lines}>
            {item.title}
          </Text>
          {meta ? (
            <Text variant="footnote" tone="inkSoft" numberOfLines={lines}>
              {meta}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {onRecord ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('calendar.recordFor', { title: item.title })}
          onPress={onRecord}
          hitSlop={{ top: space.xs, bottom: space.xs }}
          style={({ pressed }) => [styles.record, { backgroundColor: pressed ? colors.surface2 : colors.select }]}
          testID={`calendar-record-${item.key}`}>
          <Icon name="mic" size={20} color={colors.selectInk} />
          <Text variant="button" style={{ color: colors.selectInk }}>
            {t('calendar.record')}
          </Text>
        </Pressable>
      ) : call ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('calendar.joinCall', { title: item.title })} onPress={() => void Linking.openURL(call)} style={styles.call} testID={`calendar-call-${item.key}`}>
          <Icon name="phone" size={22} color={colors.inkSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  head: { gap: space.sm, paddingBottom: space.sm },
  todayLink: { alignSelf: 'flex-start', minHeight: 20 },
  gap: { height: space.sm },
  card: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  cardMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  clock: { minWidth: 39, fontVariant: ['tabular-nums'] },
  cardText: { flex: 1, gap: 2 },
  record: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40, paddingHorizontal: space.x18, marginRight: space.md, borderRadius: radius.card },
  call: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginRight: space.xs },
});
