import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { paneWidth, readableWidth, useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { SearchButton } from '../../ui/SearchButton';
import { radius, space, stroke, touch, useTheme } from '../../theme';
import { panelHeadHeight, TopAppBar } from '../../ui/AppBar';
import { ConnectionBanner } from '../../ui/Banner';
import { Chip, StateView } from '../../ui/Blocks';
import { Fab } from '../../ui/Fab';
import { useFabClearance } from '../../ui/fabSpace';
import { Icon, type IconName } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { Pressable } from '../../ui/Pressable';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { useDueLabel } from '../activity/due';
import type { Activity, Meeting } from '../activity/odoo';
import type { Conversation } from '../chat/types';
import { useActivityOverview } from '../activity/useActivityOverview';
import { useChat } from '../chat/chat';
import { listed } from '../chat/listFilters';
import { Avatar } from '../chat/ui/Avatar';
import { UploadCard } from '../mom/parts';
import { useUploads } from '../mom/uploads';
import { longDay } from '../attendance/format';
import { ticketHref } from '../chat/ui/coworker/Tickets';
import { briefing } from '../discovery/api';
import { openConversation, rememberProgramme } from '../discovery/store';
import { useOpenRecorder } from '../mom/useOpenRecorder';
import { useInbox } from '../notifications/NotificationsScreen';
import { useTicketPage } from '../tasks/TicketsPane';
import { approvalHref } from '../approvals/InboxScreen';
import { useWaitingApprovals } from '../approvals/useApprovals';
import { AttendanceCard, useAttendanceToday } from '../attendance/AttendanceCard';
import { dismissFailures, useUndismissedFailures } from './dismissedFailures';
import { homeWaiting, nearDeadlines, nearFailures, type Waiting } from './rows';

const shownPerSection = 3;

export function TeamHome() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { short, windowClass } = useWindowClass();
  const rail = windowClass !== 'compact';
  const split = windowClass === 'expanded';
  const tabSpace = useTabBarSpace();
  const fabClearance = useFabClearance();
  const listBottom = useCapsulePadding(tabSpace + (short || rail ? space.lg : fabClearance));
  const due = useDueLabel();
  const agents = useChat((state) => state.features.on.includes('agents'));
  const discovery = useResource('activity.discovery', briefing, 30_000, true);
  const activities = useActivityOverview();
  const tickets = useTicketPage('waiting', agents);
  const notices = useInbox();
  const approvals = useWaitingApprovals();
  const attendance = useAttendanceToday();
  const approvalLabel = t('approvals.title');
  const uploads = useUploads(split ? (active?.id ?? null) : null);
  const conversations = useChat((state) => state.conversations);
  const features = useChat((state) => state.features);
  const recent = useMemo(() => listed(conversations, features), [conversations, features]);

  const waiting = useMemo(
    () => homeWaiting(approvals.items, approvalLabel, tickets.data?.rows ?? [], discovery.data?.items ?? []),
    [approvals.items, approvalLabel, tickets.data, discovery.data],
  );
  const waitingCount = waiting.length + Math.max(0, approvals.count - approvals.items.length);
  const deadlines = useMemo(() => nearDeadlines(activities.data?.activities ?? [], new Date()), [activities.data]);
  const failureIds = useMemo(() => nearFailures(activities.data?.activities ?? [], new Date()).map((activity) => activity.id), [activities.data]);
  const failuresShown = useUndismissedFailures(active?.id ?? null, failureIds);
  const meetings = activities.data?.meetings ?? [];
  const unread = notices.data?.items.length ?? 0;
  const unreadMore = !!notices.data?.more;
  const loaded = discovery.data !== undefined || activities.data !== undefined;
  const failedAll = !loaded && (discovery.error !== undefined || activities.error !== undefined);
  const connection = useConnection({ shown: loaded, failed: loaded && (discovery.error !== undefined || activities.error !== undefined), refresh: () => void refresh() });

  async function refresh() {
    await Promise.all([discovery.refresh(), activities.refresh(), agents ? tickets.refresh() : Promise.resolve(), notices.refresh(), approvals.refresh(), attendance.refresh()]);
  }

  const record = useOpenRecorder();

  const openWaiting = (item: Waiting) => {
    if (!active) return;
    if (item.kind === 'approval') {
      router.push(approvalHref(item.item));
      return;
    }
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

  const meetingsGroup = meetings.length ? (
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
  ) : null;

  const side = split ? (
    <HomeSide
      meetings={meetingsGroup}
      uploads={uploads.length ? <UploadCard upload={uploads[0]} /> : null}
      chats={recent.filter((one) => !one.archived).slice(0, shownPerSection)}
      onCalendar={() => router.push('/calendar')}
      onRecordings={() => router.push('/mom/list/recordings')}
      onChats={() => router.navigate('/')}
      onChat={(id) => router.navigate({ pathname: '/', params: { channel: String(id) } })}
    />
  ) : null;

  return (
    <SafeAreaView edges={['right']} style={[styles.fill, split && styles.row, { backgroundColor: colors.canvas }]} testID="tab-home">
      <View style={styles.fill}>
        <TopAppBar
          title={t('tabs.home')}
          subtitle={split && attendance.data ? longDay(attendance.data.date, i18n.language) : undefined}
          actions={
            <>
              {short && !rail ? <IconButton icon="mic" label={t('home.record')} onPress={record} testID="home-record" /> : null}
              <SearchButton />
              {bell}
            </>
          }
        />
        <ScrollView
          contentContainerStyle={[styles.content, split && styles.wide, { paddingBottom: listBottom }]}
          refreshControl={<Refresh onRefresh={refresh} />}
          showsVerticalScrollIndicator={false}
          testID="home-scroll">
          <ConnectionBanner notice={connection.notice} onRetry={() => void refresh()} parentGap={space.lg} testID="home-connection" />
          {attendance.data ? <AttendanceCard today={attendance.data} /> : null}
          {!loaded ? (
            failedAll || !connection.online ? (
              <StateView offline={!connection.online} error={discovery.error ?? activities.error} onRetry={() => void refresh()} testID="home" />
            ) : (
              <HomeSkeleton />
            )
          ) : (
            <>
              {split ? null : meetingsGroup}
              <SectionHead title={t('home.waiting')} count={waitingCount} testID="home-waiting-head" />
              {waiting.length ? (
                <Group testID="home-waiting">
                  {waiting.slice(0, shownPerSection).map((item, index) => (
                    <Line
                      key={item.key}
                      first={index === 0}
                      icon={item.kind === 'ticket' ? 'ticket' : item.kind === 'approval' ? 'approval' : item.icon}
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
              {approvals.count > waiting.slice(0, shownPerSection).filter((item) => item.kind === 'approval').length ? (
                <Link label={t('home.allApprovals')} onPress={() => router.push('/approvals')} testID="home-waiting-approvals" />
              ) : null}
              {waiting.length > shownPerSection && agents ? (
                <Link label={t('home.allTickets')} onPress={() => router.navigate({ pathname: '/tasks', params: { mode: 'tickets' } })} testID="home-waiting-all" />
              ) : null}
              <SectionHead
                title={t('home.deadlines')}
                action={deadlines.length ? { label: t('home.all'), onPress: () => router.navigate({ pathname: '/tasks', params: { mode: 'tasks' } }) } : undefined}
                testID="home-deadlines-head"
              />
              {failuresShown ? (
                <FailureBanner
                  count={failuresShown}
                  onOpen={() => router.navigate({ pathname: '/tasks', params: { mode: 'tasks' } })}
                  onDismiss={() => (active ? dismissFailures(active.id, failureIds) : undefined)}
                />
              ) : null}
              {deadlines.length ? (
                <Group testID="home-deadlines">
                  {deadlines.slice(0, shownPerSection).map((activity, index) => (
                    <DeadlineLine key={activity.id} activity={activity} first={index === 0} when={due(activity.deadline, true)} onPress={() => router.navigate({ pathname: '/tasks', params: { mode: 'tasks' } })} />
                  ))}
                </Group>
              ) : (
                <Note text={t('home.deadlinesNone')} testID="home-deadlines-none" />
              )}
            </>
          )}
        </ScrollView>
      </View>
      {side}
      {short || rail ? null : <Fab icon="mic" label={t('home.record')} onPress={record} testID="home-record" />}
    </SafeAreaView>
  );
}

function HomeSide({
  meetings,
  uploads,
  chats,
  onCalendar,
  onRecordings,
  onChats,
  onChat,
}: {
  meetings: React.ReactNode;
  uploads: React.ReactNode;
  chats: Conversation[];
  onCalendar: () => void;
  onRecordings: () => void;
  onChats: () => void;
  onChat: (id: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const lines = useOneLineUntilScaled();
  return (
    <View style={{ width: paneWidth.homeSide }} testID="home-side">
      <View style={{ paddingTop: top, backgroundColor: colors.spine, borderBottomWidth: stroke.thin, borderColor: colors.line }}>
        <View style={{ height: panelHeadHeight }} />
      </View>
      <ScrollView contentContainerStyle={styles.sideBody} showsVerticalScrollIndicator={false}>
        <SectionHead title={t('home.agendaToday')} action={{ label: t('home.calendar'), onPress: onCalendar }} testID="home-agenda-head" />
        {meetings ?? <Note text={t('home.meetingsNone')} testID="home-meetings-none" />}
        {uploads ? (
          <>
            <SectionHead title={t('home.uploads')} action={{ label: t('home.see'), onPress: onRecordings }} testID="home-uploads-head" />
            {uploads}
          </>
        ) : null}
        <SectionHead title={t('home.recentChats')} action={{ label: t('home.all'), onPress: onChats }} testID="home-chats-head" />
        {chats.length ? (
          <Group testID="home-chats">
            {chats.map((chat, index) => (
              <Pressable
                key={chat.id}
                accessibilityRole="button"
                accessibilityLabel={[chat.name, chat.last?.text].filter(Boolean).join(', ')}
                onPress={() => onChat(chat.id)}
                style={({ pressed }) => [styles.chat, pressed && { backgroundColor: colors.surface2 }]}
                testID={`home-chat-${chat.id}`}>
                {index ? <View style={[styles.chatRule, { backgroundColor: colors.line }]} /> : null}
                <Avatar name={chat.name} seed={chat.id} partnerId={chat.partnerId} photo={chat.photo} size={36} />
                <View style={styles.text}>
                  <Text variant="row" numberOfLines={lines}>
                    {chat.name}
                  </Text>
                  {chat.last?.text ? (
                    <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
                      {chat.last.text}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </Group>
        ) : (
          <Note text={t('home.chatsNone')} testID="home-chats-none" />
        )}
      </ScrollView>
    </View>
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


function Link({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.link} testID={testID}>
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

function FailureBanner({ count, onOpen, onDismiss }: { count: number; onOpen: () => void; onDismiss: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="home-failures">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.failures', { count })}
        accessibilityHint={t('home.failuresOpen')}
        onPress={onOpen}
        style={({ pressed }) => [styles.bannerText, pressed && { opacity: 0.7 }]}
        testID="home-failures-open">
        <Icon name="alert" size={20} color={colors.dangerInk} />
        <Text variant="footnote" tone="inkSoft" style={styles.fill}>
          {t('home.failures', { count })}
        </Text>
      </Pressable>
      <IconButton icon="close" label={t('home.failuresDismiss')} onPress={onDismiss} testID="home-failures-dismiss" />
    </View>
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
  const block = (rows: [number, number][]) => (
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {rows.map(([title, detail], index) => (
        <View key={index} style={styles.line}>
          <View style={[styles.tile, { backgroundColor: colors.surface2 }]} />
          <View style={styles.bars}>
            {bar(title, 14)}
            {bar(detail, 12)}
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.skeleton} accessibilityLabel={t('home.loading')} accessibilityRole="progressbar" testID="home-loading">
      {bar(130, 16)}
      {block([
        [190, 150],
        [170, 200],
        [200, 120],
      ])}
      {bar(110, 16)}
      {block([
        [180, 110],
        [200, 130],
      ])}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  wide: { padding: space.x20, maxWidth: undefined },
  row: { flexDirection: 'row' },
  sideBody: { padding: space.x20, gap: space.md },
  chat: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  chatRule: { position: 'absolute', top: 0, left: 60, right: 0, height: stroke.thin },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 2, minHeight: 24 },
  link: { minHeight: touch.min, minWidth: touch.min, marginVertical: -space.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm, marginRight: -space.sm },
  text: { flex: 1, gap: space.xs },
  divider: { height: stroke.thin, marginLeft: space.xxl * 2 },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  note: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.md },
  banner: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.card, borderWidth: stroke.thin, paddingLeft: space.md, paddingRight: space.xs },
  bannerText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40, paddingHorizontal: space.x18, borderRadius: radius.card },
  dot: { position: 'absolute', top: 12, left: 29, width: 9, height: 9, borderRadius: 4.5 },
  skeleton: { gap: space.x14 },
  bars: { gap: space.sm },
});
