import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useFormatters } from '../../i18n';
import { EmptyPane } from '../../layout/EmptyPane';
import { Panes } from '../../layout/Panes';
import { useInRail } from '../../layout/railContext';
import { useSplit } from '../../layout/split';
import { useTabBarSpace } from '../../layout/tabBar';
import { paneWidth } from '../../layout/windowClass';
import { radius, space, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { ChipRow, FilterChip } from '../../ui/Chips';
import { ChoiceSheet } from '../../ui/ChoiceSheet';
import { Fab } from '../../ui/Fab';
import { useFabClearance } from '../../ui/fabSpace';
import { IconButton } from '../../ui/IconButton';
import { Icon } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { SearchField } from '../../ui/SearchField';
import { Text } from '../../ui/Text';
import { Avatar } from '../chat/ui/Avatar';
import { useChatFormat } from '../chat/ui/format';
import { parseServerDate } from '../discovery/dates';
import { filters, mailbox as readMailbox, mailboxes as readMailboxes, mailboxesPath, syncNow, syncPollMs, threadPage, threads, type Filter, type Mailbox, type ThreadLine, type Mailboxes, type ThreadPage } from './api';
import { ConnectScreen } from './ConnectScreen';
import { serverName, useEmailErrorText } from './parts';
import { chooseMailbox, chosenMailbox } from './store';
import { ThreadScreen } from './ThreadScreen';

const threadHref = (id: number) => ({ pathname: '/email/thread/[id]' as const, params: { id: String(id) } });

const settleMs = 300;

export function senderLine(thread: ThreadLine): string {
  const name = thread.partner?.name || thread.from;
  return thread.partner?.company && thread.partner.company !== name ? `${name} · ${thread.partner.company}` : name;
}

function seedOf(thread: ThreadLine): number {
  if (thread.partner) return thread.partner.id;
  let seed = 0;
  for (const char of thread.from) seed = (seed * 31 + char.charCodeAt(0)) % 100_000;
  return seed;
}

export function EmailHome() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const inRail = useInRail();
  const list = useResource<Mailboxes>(mailboxesPath, readMailboxes, 30_000, true);
  if (!list.data) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.canvas }]}>
        <PushHeader title={t('email.title')} back={!inRail} fallback="/work" />
        <StateView loading={!list.error} error={list.error} onRetry={() => void list.refresh()} testID="email-home" />
      </SafeAreaView>
    );
  }
  if (!list.data.mailboxes.length || !active) return <ConnectScreen inline />;
  const chosen = chosenMailbox(active.id);
  const mailbox = list.data.mailboxes.find((one) => one.id === chosen) ?? list.data.mailboxes[0];
  return <InboxScreen mailbox={mailbox} all={list.data.mailboxes} />;
}

function InboxScreen({ mailbox, all }: { mailbox: Mailbox; all: Mailbox[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const inRail = useInRail();
  const split = useSplit(threadHref);
  const errorText = useEmailErrorText();
  const { number } = useFormatters();
  const [filter, setFilter] = useState<Filter>('all');
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(false);
  const [extra, setExtra] = useState<{ path: string; rows: ThreadLine[] }>({ path: '', rows: [] });
  const [fetchingMore, setFetchingMore] = useState(false);
  const [syncFailed, setSyncFailed] = useState<unknown>(null);
  const tabSpace = useTabBarSpace();
  const fabClearance = useFabClearance();
  const bottom = useBottomInset((split.split ? 0 : fabClearance) + tabSpace);
  const syncing = mailbox.sync.state === 'syncing';

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), settleMs);
    return () => clearTimeout(timer);
  }, [typed]);

  const pagePath = `email.threads.${mailbox.id}.${filter}.${search}`;
  const page = useResource<ThreadPage>(pagePath, (account) => threads(account, mailbox.id, filter, search), 10_000);
  const first = page.data;
  const shown = useMemo(() => {
    const top = first?.threads ?? [];
    if (extra.path !== pagePath) return top;
    const onTop = new Set(top.map((row) => row.id));
    return [...top, ...extra.rows.filter((row) => !onTop.has(row.id))];
  }, [first, extra, pagePath]);
  const total = first?.total ?? 0;

  const refreshPage = page.refresh;
  const wasSyncing = useRef(syncing);
  useEffect(() => {
    if (wasSyncing.current && !syncing) void refreshPage();
    wasSyncing.current = syncing;
  }, [syncing, refreshPage]);

  useFocusEffect(
    useCallback(() => {
      if (!syncing || !active) return undefined;
      let live = true;
      const timer = setInterval(() => {
        void readMailbox(active, mailbox.id)
          .then((next) => {
            if (!live) return;
            update<Mailboxes>(`${active.id}:${mailboxesPath}`, (current) => ({
              max_attachment_bytes: current?.max_attachment_bytes ?? 0,
              mailboxes: (current?.mailboxes ?? [next]).map((one) => (one.id === next.id ? next : one)),
            }));
            if (next.sync.state === 'syncing') void refreshPage();
          })
          .catch(() => undefined);
      }, syncPollMs);
      return () => {
        live = false;
        clearInterval(timer);
      };
    }, [syncing, active, mailbox.id, refreshPage]),
  );

  const loadMore = async () => {
    if (!active || fetchingMore || !first || shown.length >= total) return;
    setFetchingMore(true);
    try {
      const next = await threads(active, mailbox.id, filter, search, shown.length, threadPage);
      const known = new Set(shown.map((one) => one.id));
      const added = next.threads.filter((row) => !known.has(row.id));
      setExtra((current) => ({ path: pagePath, rows: [...(current.path === pagePath ? current.rows : []), ...added] }));
    } catch {
      return;
    } finally {
      setFetchingMore(false);
    }
  };

  const pull = async () => {
    if (!active) return;
    setSyncFailed(null);
    setExtra({ path: '', rows: [] });
    try {
      const next = await syncNow(active, mailbox.id);
      update<Mailboxes>(`${active.id}:${mailboxesPath}`, (current) => ({
        max_attachment_bytes: current?.max_attachment_bytes ?? 0,
        mailboxes: (current?.mailboxes ?? [next]).map((one) => (one.id === next.id ? next : one)),
      }));
    } catch (error) {
      setSyncFailed(error);
    }
    await refreshPage();
  };

  const open = useCallback(
    (thread: ThreadLine) => {
      if (active && thread.unread) {
        update<ThreadPage>(`${active.id}:${pagePath}`, (current) =>
          current ? { ...current, threads: current.threads.map((row) => (row.id === thread.id ? { ...row, unread: 0 } : row)) } : (current as never),
        );
        setExtra((current) => ({ path: current.path, rows: current.rows.map((row) => (row.id === thread.id ? { ...row, unread: 0 } : row)) }));
      }
      split.open(thread.id);
    },
    [active, pagePath, split],
  );

  const closeSearch = () => {
    setSearching(false);
    setTyped('');
    setSearch('');
  };

  const failing = mailbox.state === 'error' || mailbox.sync.state === 'error';
  const reconnect = mailbox.kind === 'personal' && mailbox.error_code === 'email_login_failed';
  const unread = first?.counts.unread ?? mailbox.unread;
  const emptyTitle = search ? t('email.inbox.noMatch') : t(`email.inbox.empty.${filter}`);

  const writable = mailbox.role !== 'read';
  const write = () => router.push({ pathname: '/email/compose', params: { mode: 'new', mailbox: String(mailbox.id) } });
  const inbox = (
    <>
      <PushHeader
        title={t('email.title')}
        subtitle={mailbox.email}
        back={!inRail}
        fallback="/work"
        onTitlePress={all.length > 1 ? () => setPicking(true) : undefined}
        titleHint={all.length > 1 ? t('email.inbox.switchHint') : undefined}
        testID="email-inbox-header"
        actions={
          <>
            <IconButton icon="search" label={t('email.inbox.search')} onPress={() => (searching ? closeSearch() : setSearching(true))} testID="email-search" />
            {split.split && writable ? <IconButton icon="edit" label={t('email.compose.write')} onPress={write} testID="email-write" /> : null}
            <IconButton icon="settings" label={t('email.account.title')} onPress={() => router.push({ pathname: '/email/account/[id]', params: { id: String(mailbox.id) } })} testID="email-settings" />
          </>
        }
      />
      {searching ? (
        <View style={[styles.search, { backgroundColor: colors.canvas }]}>
          <SearchField label={t('email.inbox.search')} value={typed} onChangeText={setTyped} autoFocus returnKeyType="search" autoCorrect={false} testID="email-search-field" />
        </View>
      ) : null}
      {syncing ? <SyncBand mailbox={mailbox} origin={active?.origin ?? ''} /> : null}
      {failing ? (
        <View style={[styles.problem, { backgroundColor: colors.dangerBand }]} testID="email-problem">
          <Icon name="alert" size={20} color={colors.dangerInk} />
          <Text variant="footnote" tone="dangerInk" style={styles.fill} accessibilityRole="alert">
            {t(`email.problem.${mailbox.error_code ?? 'sync_failed'}`, { defaultValue: t('email.problem.sync_failed') })}
          </Text>
          {reconnect ? (
            <Button kind="danger" height={40} label={t('email.problem.reconnect')} onPress={() => router.push({ pathname: '/email/connect', params: { email: mailbox.email } })} testID="email-reconnect" />
          ) : (
            <Button kind="danger" height={40} label={t('email.problem.retry')} onPress={() => void pull()} testID="email-retry-sync" />
          )}
        </View>
      ) : null}
      {syncFailed ? (
        <Text variant="footnote" tone="dangerInk" style={styles.inline} accessibilityRole="alert" testID="email-sync-error">
          {errorText(syncFailed)}
        </Text>
      ) : null}
      {syncing ? null : (
        <ChipRow inset={space.lg} role="tablist" testID="email-filters">
          {filters.map((one) => (
            <FilterChip
              key={one}
              label={one === 'unread' && unread ? t('email.filter.unreadCount', { n: number(unread) }) : t(`email.filter.${one}`)}
              selected={filter === one}
              onPress={() => setFilter(one)}
              testID={`email-filter-${one}`}
            />
          ))}
        </ChipRow>
      )}
      <View style={[styles.fill, { backgroundColor: colors.surface }]}>
        <FlashList
          data={shown}
          keyExtractor={(row) => String(row.id)}
          renderItem={({ item }) => <ThreadRow thread={item} selected={split.split ? split.selected === item.id : undefined} onOpen={open} />}
          extraData={split.selected}
          contentContainerStyle={{ paddingBottom: bottom }}
          keyboardShouldPersistTaps="handled"
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          refreshControl={<Refresh onRefresh={pull} />}
          ListEmptyComponent={
            !first && !page.error ? (
              <Skeleton />
            ) : (
              <StateView error={first ? undefined : page.error} empty={{ title: emptyTitle, icon: 'inbox' }} onRetry={() => void page.refresh()} testID="email-list" />
            )
          }
          testID="email-list"
        />
      </View>
    </>
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="email-inbox">
      <Panes
        list={inbox}
        width={paneWidth.email}
        detail={split.selected === null ? <EmptyPane icon="mail" text={t('email.inbox.pickThread')} testID="email-pick-thread" /> : <ThreadScreen key={split.selected} id={split.selected} inline />}
      />
      {writable && !split.split ? <Fab icon="edit" label={t('email.compose.write')} onPress={write} testID="email-write" /> : null}
      {picking ? (
        <ChoiceSheet
          title={t('email.inbox.pick')}
          options={all.map((one) => ({ value: String(one.id), label: one.email }))}
          value={String(mailbox.id)}
          onPick={(value) => {
            if (active) chooseMailbox(active.id, Number(value));
            setPicking(false);
            setFilter('all');
            closeSearch();
            router.replace('/email');
          }}
          onClose={() => setPicking(false)}
          testID="email-pick"
        />
      ) : null}
    </SafeAreaView>
  );
}

function SyncBand({ mailbox, origin }: { mailbox: Mailbox; origin: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { number } = useFormatters();
  const count = mailbox.sync.imported + mailbox.sync.pending;
  const percent = mailbox.sync.percent;
  return (
    <View style={[styles.band, { backgroundColor: colors.select }]} accessibilityLiveRegion="polite" testID="email-sync">
      <View style={styles.bandRow}>
        <Icon name="sync" size={20} color={colors.selectInk} />
        <Text variant="button" style={[styles.fill, { color: colors.selectInk }]}>
          {count ? t('email.sync.counting', { n: number(count) }) : t('email.sync.starting')}
        </Text>
        {percent !== null ? (
          <Text variant="footnote" style={{ color: colors.selectInk }}>
            {t('email.sync.percent', { percent })}
          </Text>
        ) : null}
      </View>
      <View
        style={[styles.track, { backgroundColor: colors.surface2 }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percent ?? 0 }}
        accessibilityLabel={t('email.sync.label')}>
        <View style={[styles.fillBar, { width: `${percent ?? 0}%`, backgroundColor: colors.primary }]} />
      </View>
      <Text variant="footnote" style={{ color: colors.selectInk }}>
        {t('email.sync.closeable', { server: serverName(origin) })}
      </Text>
    </View>
  );
}

const ThreadRow = memo(function ThreadRow({ thread, selected, onOpen }: { thread: ThreadLine; selected?: boolean; onOpen: (thread: ThreadLine) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { listTime } = useChatFormat();
  const at = parseServerDate(thread.date);
  const when = at ? listTime(at.getTime()) : '';
  const fresh = thread.unread > 0;
  const who = senderLine(thread);
  const label = [fresh ? t('email.inbox.unread') : '', who, thread.subject, thread.snippet, when, thread.attachments ? t('email.inbox.hasAttachment') : ''].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      android_ripple={{ color: colors.select }}
      onPress={() => onOpen(thread)}
      style={({ pressed }) => [styles.row, selected && { backgroundColor: colors.select }, pressed && { backgroundColor: colors.surface2 }]}
      testID={`email-thread-${thread.id}`}>
      <Avatar name={thread.partner?.name || thread.from} seed={seedOf(thread)} partnerId={thread.partner?.id ?? null} size={40} />
      <View style={styles.lines}>
        <Text variant={fresh ? 'row' : 'bodyStrong'} numberOfLines={1}>
          {who}
        </Text>
        <Text variant={fresh ? 'button' : 'callout'} tone={fresh ? 'ink' : 'inkSoft'} numberOfLines={1}>
          {thread.subject || t('email.noSubject')}
        </Text>
        <Text variant="callout" tone="inkSoft" numberOfLines={1}>
          {thread.snippet}
        </Text>
      </View>
      <View style={styles.side}>
        <Text variant="footnote" tone={fresh ? 'ink' : 'inkFaint'}>
          {when}
        </Text>
        <View style={styles.marks}>
          {thread.attachments ? <Icon name="attach" size={16} color={colors.inkFaint} /> : null}
          {fresh ? <View style={[styles.dot, { backgroundColor: colors.primary }]} testID={`email-unread-${thread.id}`} /> : null}
        </View>
      </View>
    </Pressable>
  );
});

function Skeleton() {
  const { colors } = useTheme();
  const widths: [number, number][] = [
    [200, 150],
    [170, 210],
    [190, 130],
  ];
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden testID="email-list-loading">
      {widths.map(([top, bottomWidth], index) => (
        <View key={index} style={styles.skeletonRow}>
          <View style={[styles.skeletonTile, { backgroundColor: colors.surface2 }]} />
          <View style={styles.skeletonLines}>
            <View style={[styles.skeletonLine, { width: top, height: 14, backgroundColor: colors.surface2 }]} />
            <View style={[styles.skeletonLine, { width: bottomWidth, height: 12, backgroundColor: colors.surface2 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  search: { paddingHorizontal: space.lg, paddingTop: space.sm },
  inline: { paddingHorizontal: space.lg, paddingTop: space.sm },
  band: { gap: space.x6, paddingVertical: space.md, paddingHorizontal: space.lg },
  bandRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fillBar: { height: 4, borderRadius: 2 },
  problem: { flexDirection: 'row', alignItems: 'center', gap: space.x10, paddingVertical: space.x10, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.lg, minHeight: 64 },
  lines: { flex: 1 },
  side: { alignItems: 'flex-end', gap: space.x6 },
  marks: { flexDirection: 'row', alignItems: 'center', gap: space.x6 },
  dot: { width: 9, height: 9, borderRadius: radius.pill },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  skeletonTile: { width: 40, height: 40, borderRadius: radius.card },
  skeletonLines: { gap: space.sm },
  skeletonLine: { borderRadius: radius.sm },
});
