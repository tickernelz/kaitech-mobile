import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { StateView, useErrorText } from '../../ui/Blocks';
import { ChipChoices } from '../../ui/Chips';
import { Icon, type IconName } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { useChatFormat } from '../chat/ui/format';
import { rememberProgramme } from '../discovery/store';
import { inbox, markAllRead, markRead, targetOf, type Notice, type NoticePage } from './inbox';

export const inboxPath = 'notifications.inbox';

type Filter = 'all' | 'chat' | 'records';
const filters: Filter[] = ['all', 'chat', 'records'];

function iconOf(notice: Notice): IconName {
  if (notice.model === 'discuss.channel') return 'chat';
  if (notice.model === 'ck.engagement') return 'compass';
  if (notice.model === 'mail.activity' || notice.kind === 'user_notification') return 'task';
  return 'bell';
}

export function useInbox(enabled = true) {
  return useResource<NoticePage>(enabled ? inboxPath : null, (account) => inbox(account), 60_000, true);
}

export function NotificationsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const errorText = useErrorText();
  const { listTime } = useChatFormat();
  const bottom = useBottomInset(space.lg);
  const page = useInbox();
  const [older, setOlder] = useState<Notice[]>([]);
  const [more, setMore] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => {
    const seen = new Set<number>();
    return [...(page.data?.items ?? []), ...older].filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
  }, [page.data, older]);
  const shown = useMemo(
    () => items.filter((item) => filter === 'all' || (filter === 'chat' ? item.model === 'discuss.channel' : item.model !== 'discuss.channel')),
    [items, filter],
  );
  const counts = useMemo(() => ({ all: items.length, chat: items.filter((item) => item.model === 'discuss.channel').length, records: items.filter((item) => item.model !== 'discuss.channel').length }), [items]);
  const hasMore = more ?? page.data?.more ?? false;
  const connection = useConnection({ shown: items.length > 0, failed: page.error !== undefined && items.length > 0, refresh: () => void page.refresh() });

  const forget = useCallback(
    (ids: number[]) => {
      if (!active) return;
      update<NoticePage | undefined>(`${active.id}:${inboxPath}`, (current) => (current ? { ...current, items: current.items.filter((item) => !ids.includes(item.id)) } : current));
      setOlder((current) => current.filter((item) => !ids.includes(item.id)));
    },
    [active],
  );

  const open = async (notice: Notice) => {
    if (!active) return;
    const target = targetOf(notice);
    void markRead(active, [notice.id]).then(
      () => forget([notice.id]),
      () => undefined,
    );
    if (!target) return;
    if (target.kind === 'chat') router.navigate({ pathname: '/', params: { channel: String(target.channelId), message: String(target.messageId) } });
    else if (target.kind === 'programme') {
      rememberProgramme(active.id, target.id);
      router.navigate('/discovery');
    } else await Linking.openURL(`${active.origin}/odoo/${target.model}/${target.id}`);
  };

  const readOne = async (notice: Notice) => {
    if (!active) return;
    try {
      await markRead(active, [notice.id]);
      forget([notice.id]);
    } catch (error) {
      showNotice(errorText(error));
    }
  };

  const readAll = async () => {
    if (!active || busy) return;
    setBusy(true);
    try {
      await markAllRead(active);
      setOlder([]);
      setMore(false);
      update<NoticePage | undefined>(`${active.id}:${inboxPath}`, () => ({ items: [], more: false }));
      showNotice(t('notices.allRead'));
    } catch (error) {
      showNotice(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const loadMore = async () => {
    if (!active || !hasMore || loadingMore || !items.length) return;
    setLoadingMore(true);
    try {
      const next = await inbox(active, items[items.length - 1].id);
      setOlder((current) => [...current, ...next.items]);
      setMore(next.more);
    } catch {
      setMore(false);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="notifications">
      <PushHeader
        title={t('notices.title')}
        fallback="/home"
        actions={items.length ? <IconButton icon="checkDouble" label={t('notices.readAll')} disabled={busy} onPress={() => void readAll()} testID="notifications-read-all" /> : null}
      />
      <FlatList
        data={shown}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
        refreshControl={
          <Refresh
            onRefresh={async () => {
              setOlder([]);
              setMore(null);
              await page.refresh();
            }}
          />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.head}>
            <ConnectionBanner notice={connection.notice} onRetry={() => void page.refresh()} parentGap={space.md} testID="notifications-connection" />
            {items.length ? (
              <ChipChoices<Filter>
                role="tab"
                inset={space.lg}
                options={filters.map((key) => ({ value: key, label: t(`notices.filter.${key}`, { count: counts[key] }) }))}
                value={filter}
                onChange={setFilter}
                testID="notifications-filter"
              />
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const when = item.at ? listTime(item.at) : '';
          const first = index === 0;
          const last = index === shown.length - 1;
          return (
            <View
              style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.line }, first && styles.top, last && styles.bottom, !first && styles.joined]}
              testID={`notification-${item.id}`}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={[item.title, item.author, item.body, when].filter(Boolean).join(', ')}
                onPress={() => void open(item)}
                style={({ pressed }) => [styles.main, pressed && { backgroundColor: colors.surface2 }]}
                testID={`notification-open-${item.id}`}>
                <View style={[styles.tile, { backgroundColor: colors.select }]}>
                  <Icon name={iconOf(item)} size={24} color={colors.selectInk} />
                </View>
                <View style={styles.fill}>
                  <View style={styles.line}>
                    <Text variant="row" numberOfLines={1} style={styles.fill}>
                      {item.title || item.author}
                    </Text>
                    <Text variant="footnote" tone="inkSoft">
                      {when}
                    </Text>
                  </View>
                  <Text variant="footnote" tone="inkSoft" numberOfLines={2}>
                    {item.author && item.title ? `${item.author}: ${item.body}` : item.body}
                  </Text>
                </View>
              </Pressable>
              <IconButton icon="check" label={t('notices.markRead')} onPress={() => void readOne(item)} testID={`notification-read-${item.id}`} />
            </View>
          );
        }}
        ListFooterComponent={
          loadingMore ? (
            <Text variant="footnote" tone="inkSoft" style={styles.footer}>
              {t('notices.loadingMore')}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <StateView
            offline={!connection.online && page.data === undefined}
            loading={page.loading && page.data === undefined}
            error={page.data === undefined ? page.error : undefined}
            empty={items.length ? { title: t('notices.noneFiltered'), icon: 'bell' } : { title: t('notices.noneTitle'), body: t('notices.noneBody'), icon: 'bell' }}
            onRetry={() => void page.refresh()}
            testID="notifications"
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.md, paddingBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: space.xs, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  joined: { borderTopWidth: stroke.hairline },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  tile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  footer: { textAlign: 'center', paddingVertical: space.md },
});
