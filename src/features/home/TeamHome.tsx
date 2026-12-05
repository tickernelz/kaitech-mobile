import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { readableWidth, useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { SearchButton } from '../../ui/SearchButton';
import { radius, space, stroke, useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { ConnectionBanner } from '../../ui/Banner';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { Fab } from '../../ui/Fab';
import { fabClearance } from '../../ui/fabSpace';
import { Icon, type IconName } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { ToggleRow } from '../../ui/List';
import { Pressable } from '../../ui/Pressable';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { useDueLabel } from '../activity/due';
import type { Activity, Meeting } from '../activity/odoo';
import { offersDaily } from '../activity/rules';
import { useActivityOverview } from '../activity/useActivityOverview';
import { useChat } from '../chat/chat';
import { ticketHref } from '../chat/ui/coworker/Tickets';
import { briefing, setDailyBriefing, type Briefing } from '../discovery/api';
import { openConversation, rememberProgramme } from '../discovery/store';
import { useRecording } from '../mom/recorder';
import { useInbox } from '../notifications/NotificationsScreen';
import { useTicketPage } from '../tasks/TicketsPane';
import { homeWaiting, nearDeadlines, type Waiting } from './rows';

const shownPerSection = 3;

export function TeamHome() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { short } = useWindowClass();
  const errorText = useErrorText();
  const tabSpace = useTabBarSpace();
  const listBottom = useCapsulePadding(tabSpace + (short ? space.lg : fabClearance));
  const due = useDueLabel();
  const agents = useChat((state) => state.features.on.includes('agents'));
  const discovery = useResource('activity.discovery', briefing, 30_000, true);
  const activities = useActivityOverview();
  const tickets = useTicketPage('waiting', agents);
  const notices = useInbox();
  const recording = useRecording();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const waiting = useMemo(() => homeWaiting(tickets.data?.rows ?? [], discovery.data?.items ?? []), [tickets.data, discovery.data]);
  const deadlines = useMemo(() => nearDeadlines(activities.data?.activities ?? [], new Date()), [activities.data]);
  const meetings = activities.data?.meetings ?? [];
  const daily = discovery.data ? offersDaily(discovery.data.daily) : null;
  const unread = notices.data?.items.length ?? 0;
  const unreadMore = !!notices.data?.more;
  const loaded = discovery.data !== undefined || activities.data !== undefined;
  const failedAll = !loaded && (discovery.error !== undefined || activities.error !== undefined);
  const connection = useConnection({ shown: loaded, failed: loaded && (discovery.error !== undefined || activities.error !== undefined), refresh: () => void refresh() });

  async function refresh() {
    await Promise.all([discovery.refresh(), activities.refresh(), agents ? tickets.refresh() : Promise.resolve(), notices.refresh()]);
  }

  const record = () => router.push(recording && recording.account === active?.id ? '/mom/record' : '/mom/new');

  const openWaiting = (item: Waiting) => {
    if (!active) return;
    if (item.kind === 'ticket') {
      router.push(ticketHref(item.row.id));
      return;
    }
    const brief = item.item;
    rememberProgramme(active.id, brief.engagement_id);
    if (brief.kind === 'card' && brief.packet_id) {
      router.push({
        pathname: '/program/card/[id]',
        params: { id: String(brief.packet_id), programme: String(brief.engagement_id), ...(brief.conversation_id ? { conversation: String(brief.conversation_id) } : {}) },
      });
    } else if (brief.conversation_id) {
      openConversation(active.id, brief.engagement_id, brief.conversation_id);
      router.push({ pathname: '/program/[id]/coworker', params: { id: String(brief.engagement_id), conversation: String(brief.conversation_id) } });
    } else {
      router.push({ pathname: '/program/[id]/coworker', params: { id: String(brief.engagement_id), prefill: t('activity.askAbout', { headline: brief.headline }) } });
    }
  };

  const toggleDaily = async (on: boolean) => {
    if (!active || !discovery.key || saving) return;
    setSaving(true);
    setFailed(null);
    try {
      const next = await setDailyBriefing(active, on);
      update<Briefing | undefined>(discovery.key, (current) => (current ? { ...current, daily: next } : current));
    } catch (error) {
      setFailed(errorText(error));
    } finally {
      setSaving(false);
    }
  };

  const time = (meeting: Meeting) => {
    if (meeting.allDay) return t('activities.allDay');
    const start = new Date(meeting.start.replace(' ', 'T') + 'Z');
    return Number.isNaN(start.getTime()) ? '' : new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(start);
  };

  const bell = (
    <View>
      <IconButton icon="bell" label={unread ? t(unreadMore ? 'notices.openUnreadMore' : 'notices.openUnread', { count: unread }) : t('notices.open')} onPress={() => router.push('/notifications')} testID="home-notifications" />
      {unread ? <View pointerEvents="none" style={[styles.dot, { backgroundColor: colors.danger }]} testID="home-notifications-dot" /> : null}
    </View>
  );

  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-home">
      <TopAppBar
        title={t('tabs.home')}
        actions={
          <>
            {short ? <IconButton icon="mic" label={t('home.record')} onPress={record} testID="home-record" /> : null}
            <SearchButton />
            {bell}
          </>
        }
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: listBottom }]}
        refreshControl={<Refresh onRefresh={refresh} />}
        showsVerticalScrollIndicator={false}
        testID="home-scroll">
        <ConnectionBanner notice={connection.notice} onRetry={() => void refresh()} parentGap={space.lg} testID="home-connection" />
        {!loaded ? (
          failedAll || !connection.online ? (
            <StateView offline={!connection.online} error={discovery.error ?? activities.error} onRetry={() => void refresh()} testID="home" />
          ) : (
            <HomeSkeleton />
          )
        ) : (
          <>
            {meetings.length ? (
              <Group testID="home-meetings">
                {meetings.map((meeting, index) => (
                  <Line
                    key={meeting.id}
                    first={index === 0}
                    icon="calendar"
                    tone="select"
                    title={[time(meeting), meeting.name].filter(Boolean).join(' ')}
                    trailing={
                      <Pressable accessibilityRole="button" accessibilityLabel={t('home.recordMeeting', { name: meeting.name })} onPress={record} hitSlop={4} style={[styles.pill, { backgroundColor: colors.select }]} testID={`home-meeting-record-${meeting.id}`}>
                        <Icon name="mic" size={20} color={colors.selectInk} />
                        <Text variant="button" style={{ color: colors.selectInk }}>
                          {t('home.record')}
                        </Text>
                      </Pressable>
                    }
                    testID={`home-meeting-${meeting.id}`}
                  />
                ))}
              </Group>
            ) : null}
            <SectionHead title={t('home.waiting')} count={waiting.length} testID="home-waiting-head" />
            {waiting.length ? (
              <Group testID="home-waiting">
                {waiting.slice(0, shownPerSection).map((item, index) => (
                  <Line
                    key={item.key}
                    first={index === 0}
                    icon={item.kind === 'ticket' ? 'ticket' : item.icon}
                    tone="warn"
                    title={item.title}
                    detail={item.detail}
                    onPress={() => openWaiting(item)}
                    testID={`home-waiting-${item.key}`}
                  />
                ))}
              </Group>
            ) : (
              <Note text={t('home.waitingNone')} testID="home-waiting-none" />
            )}
            {waiting.length > shownPerSection && agents ? (
              <Link label={t('home.allTickets')} onPress={() => router.navigate({ pathname: '/tasks', params: { mode: 'tickets' } })} testID="home-waiting-all" />
            ) : null}
            <SectionHead
              title={t('home.deadlines')}
              action={deadlines.length ? { label: t('home.all'), onPress: () => router.navigate({ pathname: '/tasks', params: { mode: 'tasks' } }) } : undefined}
              testID="home-deadlines-head"
            />
            {deadlines.length ? (
              <Group testID="home-deadlines">
                {deadlines.slice(0, shownPerSection).map((activity, index) => (
                  <DeadlineLine key={activity.id} activity={activity} first={index === 0} when={due(activity.deadline, true)} onPress={() => router.navigate({ pathname: '/tasks', params: { mode: 'tasks' } })} />
                ))}
              </Group>
            ) : (
              <Note text={t('home.deadlinesNone')} testID="home-deadlines-none" />
            )}
            {daily ? (
              <View style={[styles.daily, { borderColor: colors.line, backgroundColor: colors.surface }]} testID="activity-daily">
                {daily === 'toggle' ? (
                  <ToggleRow
                    title={t('activity.daily', { channel: discovery.data?.daily.channel })}
                    value={!!discovery.data?.daily.on}
                    onChange={(on) => void toggleDaily(on)}
                    disabled={saving}
                    testID="activity-daily-toggle"
                  />
                ) : (
                  <Text variant="footnote" tone="inkSoft" style={styles.hint} testID="activity-daily-hint">
                    {t('activity.dailyNeedsLink', { channel: discovery.data?.daily.channel })}
                  </Text>
                )}
                {failed ? (
                  <Text variant="footnote" tone="dangerInk" style={styles.hint} accessibilityLiveRegion="polite">
                    {failed}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      {short ? null : <Fab icon="mic" label={t('home.record')} onPress={record} testID="home-record" />}
    </SafeAreaView>
  );
}

function SectionHead({ title, count, action, testID }: { title: string; count?: number; action?: { label: string; onPress: () => void }; testID: string }) {
  return (
    <View style={styles.head} accessibilityRole="header" testID={testID}>
      <Text variant="headline" style={styles.fill}>
        {title}
      </Text>
      {count ? (
        <Text variant="button" tone="inkSoft">
          {String(count)}
        </Text>
      ) : null}
      {action ? <Link label={action.label} onPress={action.onPress} testID={`${testID}-action`} /> : null}
    </View>
  );
}

const linkSlop = { top: space.md, bottom: space.md, left: space.sm, right: space.sm };

function Link({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={linkSlop} style={styles.link} testID={testID}>
      <Text variant="button" tone="primary">
        {label}
      </Text>
    </Pressable>
  );
}

function Group({ children, testID }: { children: React.ReactNode; testID: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={testID}>
      {children}
    </View>
  );
}

function Note({ text, testID }: { text: string; testID: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={testID}>
      <Text variant="footnote" tone="inkSoft">
        {text}
      </Text>
    </View>
  );
}

type Tone = 'warn' | 'danger' | 'select' | 'neutral';

function Line({
  first,
  icon,
  tone,
  title,
  detail,
  chip,
  trailing,
  onPress,
  testID,
}: {
  first: boolean;
  icon: IconName;
  tone: Tone;
  title: string;
  detail?: string;
  chip?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const band = { warn: colors.warnBand, danger: colors.dangerBand, select: colors.select, neutral: colors.surface2 }[tone];
  const ink = { warn: colors.warnInk, danger: colors.dangerInk, select: colors.selectInk, neutral: colors.inkSoft }[tone];
  const lines = useOneLineUntilScaled();
  const body = (
    <>
      <View style={[styles.tile, { backgroundColor: band }]}>
        <Icon name={icon} size={22} color={ink} />
      </View>
      <View style={styles.text}>
        <Text variant="row" numberOfLines={lines}>
          {title}
        </Text>
        {chip}
        {detail ? (
          <Text variant="footnote" tone="inkSoft" numberOfLines={lines}>
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
    </>
  );
  const divider = first ? null : <View style={[styles.divider, { backgroundColor: colors.line }]} />;
  if (!onPress) {
    return (
      <>
        {divider}
        <View style={styles.line} testID={testID}>
          {body}
        </View>
      </>
    );
  }
  return (
    <>
      {divider}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
        onPress={onPress}
        android_ripple={{ color: colors.select }}
        style={({ pressed }) => [styles.line, pressed && { backgroundColor: colors.surface2 }]}
        testID={testID}>
        {body}
      </Pressable>
    </>
  );
}

function DeadlineLine({ activity, first, when, onPress }: { activity: Activity; first: boolean; when: string; onPress: () => void }) {
  const { t } = useTranslation();
  const late = activity.state === 'overdue';
  const title = activity.summary || activity.typeName;
  return (
    <Line
      first={first}
      icon={late ? 'flag' : 'clock'}
      tone={late ? 'danger' : 'neutral'}
      title={title}
      chip={
        <View style={styles.meta}>
          <Chip label={t(`tasks.state.${activity.state}`)} tone={late ? 'danger' : activity.state === 'today' ? 'warn' : 'neutral'} />
          <Text variant="footnote" tone="inkSoft">
            {when}
          </Text>
        </View>
      }
      detail={activity.resName || undefined}
      onPress={onPress}
      testID={`home-deadline-${activity.id}`}
    />
  );
}

function HomeSkeleton() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const bar = (width: number, height: number) => <View style={{ width, height, borderRadius: radius.sm, backgroundColor: colors.surface2 }} />;
  const block = (rows: number) => (
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={styles.line}>
          <View style={[styles.tile, { backgroundColor: colors.surface2 }]} />
          <View style={styles.bars}>
            {bar(170, 14)}
            {bar(120, 12)}
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.skeleton} accessibilityLabel={t('home.loading')} accessibilityRole="progressbar" testID="home-loading">
      {bar(130, 16)}
      {block(3)}
      {bar(110, 16)}
      {block(2)}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 2, minHeight: 24 },
  link: { minHeight: 24, justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  divider: { height: stroke.thin, marginLeft: space.xxl * 2 },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  note: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40, paddingHorizontal: space.x18, borderRadius: radius.card },
  dot: { position: 'absolute', top: 12, left: 29, width: 9, height: 9, borderRadius: 4.5 },
  daily: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  hint: { padding: space.md },
  skeleton: { gap: space.md },
  bars: { gap: space.sm },
});
