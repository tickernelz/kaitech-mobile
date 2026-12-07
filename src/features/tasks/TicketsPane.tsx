import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useConnection } from '../../api/network';
import { update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { EmptyPane } from '../../layout/EmptyPane';
import { Panes } from '../../layout/Panes';
import { useSplit } from '../../layout/split';
import { useTabBarSpace } from '../../layout/tabBar';
import { paneWidth, readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { Segmented, StateView } from '../../ui/Blocks';
import { ChipChoices } from '../../ui/Chips';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Refresh } from '../../ui/Refresh';
import { SearchField } from '../../ui/SearchField';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { useChat } from '../chat/chat';
import { utc } from '../chat/odoo';
import { onTicketNotice, readTicket, rowOf, ticketPage, type Scope, type TicketPage, type TicketRow } from '../chat/tickets';
import { StateChip, ticketHref } from '../chat/ui/coworker/Tickets';
import { useChatFormat } from '../chat/ui/format';
import { TicketDetail } from '../chat/TicketScreen';
import { choicesOf, dropRow, mergeRows, noFilter, patchRow, sectionOrder, ticketSections, type StateFilter, type TicketFilter } from './ticketRows';

export type Segment = Exclude<Scope, 'all'>;
const segments: Segment[] = ['waiting', 'mine', 'threads'];

export function ticketsPath(scope: Segment) {
  return `tickets.list.${scope}`;
}

export function useTicketPage(scope: Segment, enabled = true) {
  return useResource<TicketPage>(enabled ? ticketsPath(scope) : null, (account) => ticketPage(account, scope), 30_000, true);
}

export function useWaitingTickets(): { count: number; more: boolean } {
  const team = useCan('team');
  const agents = useChat((state) => state.features.on.includes('agents'));
  const page = useTicketPage('waiting', team && agents);
  return { count: page.data?.rows.length ?? 0, more: (page.data?.next ?? null) !== null };
}

export function keepInScope(scope: Segment, rows: TicketRow[], row: TicketRow): TicketRow[] {
  return scope === 'waiting' && row.state !== 'blocked' ? dropRow(rows, row.id) : patchRow(rows, row);
}

export function TicketsPane({ header, kinds }: { header: ReactNode; kinds?: ReactNode }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const split = useSplit(ticketHref);
  const { active } = useSession();
  const accountId = useChat((state) => state.accountId);
  const tabSpace = useTabBarSpace();
  const listBottom = useCapsulePadding(space.lg + tabSpace);
  const { listTime } = useChatFormat();
  const waiting = useTicketPage('waiting');
  const [chosen, setChosen] = useState<Segment | null>(null);
  const scope: Segment = chosen ?? (waiting.data && waiting.data.rows.length === 0 ? 'mine' : 'waiting');
  const page = useTicketPage(scope);
  const [more, setMore] = useState<{ scope: Segment; rows: TicketRow[]; next: number | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TicketFilter>(noFilter);
  const [filtering, setFiltering] = useState(false);
  const extra = more?.scope === scope ? more : null;
  const rows = useMemo(() => mergeRows(page.data?.rows ?? [], extra?.rows ?? []), [page.data, extra]);
  const next = extra ? extra.next : (page.data?.next ?? null);
  const sections = useMemo(() => ticketSections(rows, query, filter), [rows, query, filter]);
  const shownRows = useRef(rows);
  useEffect(() => {
    shownRows.current = rows;
  }, [rows]);
  const connection = useConnection({ shown: rows.length > 0, failed: page.error !== undefined && rows.length > 0, refresh: () => void page.refresh() });

  const choose = (name: Segment) => {
    setChosen(name);
    setMore(null);
  };

  const refresh = useCallback(async () => {
    setMore(null);
    await page.refresh();
  }, [page]);

  const loadMore = async () => {
    if (!active || next === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const answer = await ticketPage(active, scope, next);
      setMore({ scope, rows: mergeRows(extra?.rows ?? [], answer.rows), next: answer.next });
    } catch {
      setMore(extra ? { ...extra } : { scope, rows: [], next });
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(
    () =>
      onTicketNotice((notice) => {
        if (!active) return;
        void readTicket(accountId, notice.ticketId).then((reading) => {
          if (!reading) return;
          const paths = segments.map((name) => `${active.id}:${ticketsPath(name)}`);
          if ('gone' in reading) {
            const dropped = shownRows.current.find((row) => row.id === notice.ticketId);
            for (const path of paths) update<TicketPage | undefined>(path, (current) => (current ? { ...current, rows: dropRow(current.rows, notice.ticketId) } : current));
            setMore((current) => (current ? { ...current, rows: dropRow(current.rows, notice.ticketId) } : current));
            if (dropped) showNotice(t('tickets.goneRow', { number: dropped.number }));
            return;
          }
          const row = rowOf(reading.ticket);
          segments.forEach((name, index) =>
            update<TicketPage | undefined>(paths[index], (current) => (current ? { ...current, rows: keepInScope(name, current.rows, row) } : current)),
          );
          setMore((current) => (current ? { ...current, rows: keepInScope(current.scope, current.rows, row) } : current));
        });
      }),
    [active, accountId, t],
  );

  const filtered = filter.state !== 'all' || !!filter.thread || !!filter.agent;
  const threads = useMemo(() => choicesOf(rows, 'thread'), [rows]);
  const agents = useMemo(() => choicesOf(rows, 'agent'), [rows]);

  const list = (
    <>
      {header}
      <SectionList
        sections={sections}
        keyExtractor={(row) => String(row.id)}
        testID="tickets-list"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<Refresh onRefresh={refresh} />}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={styles.head}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} testID="tickets-filters">
              {kinds ? (
                <>
                  {kinds}
                  <View style={[styles.rule, { backgroundColor: colors.line }]} />
                </>
              ) : null}
              <Segmented
                options={segments.map((name) => ({ value: name, label: t(`tickets.scope.${name}`) }))}
                value={scope}
                onChange={choose}
                inline
                testID="tickets-scope"
              />
            </ScrollView>
            <ConnectionBanner notice={connection.notice} onRetry={() => void page.refresh()} parentGap={space.md} testID="tickets-connection" />
            {rows.length ? (
              <View style={styles.tools}>
                <SearchField label={t('tickets.search')} value={query} onChangeText={setQuery} autoCorrect={false} style={styles.fill} testID="tickets-search" />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={filtered ? t('tickets.filterOn') : t('tickets.filter')}
                  accessibilityState={{ selected: filtered }}
                  onPress={() => setFiltering(true)}
                  style={[styles.filter, { backgroundColor: filtered ? colors.select : colors.surface, borderColor: filtered ? colors.select : colors.line }]}
                  testID="tickets-filter">
                  <Icon name="filter" color={filtered ? colors.selectInk : colors.ink} />
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.section} accessibilityRole="header" testID={`tickets-section-${section.key}`}>
            <Text variant="row">{t(`tickets.section.${section.key}`)}</Text>
            <Text variant="footnote" tone={section.key === 'blocked' ? 'warnInk' : 'inkSoft'}>
              {String(section.data.length)}
            </Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <TicketLine
            row={item}
            first={index === 0}
            last={index === section.data.length - 1}
            when={listTime(utc(item.updatedAt))}
            selected={split.split ? split.selected === item.id : undefined}
            onOpen={() => split.open(item.id)}
          />
        )}
        ListFooterComponent={
          loadingMore ? (
            <Text variant="footnote" tone="inkSoft" style={styles.footer} testID="tickets-more">
              {t('tickets.loadingMore')}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <StateView
            offline={!connection.online && page.data === undefined}
            loading={page.loading && page.data === undefined}
            error={page.data === undefined ? page.error : undefined}
            empty={
              rows.length
                ? { title: t('tickets.noMatch'), icon: 'search' }
                : { title: t(`tickets.empty.${scope}`), body: t('tickets.emptyBody'), icon: 'ticket' }
            }
            onRetry={() => void page.refresh()}
            testID="tickets"
          />
        }
      />
    </>
  );

  return (
    <>
      <Panes
        list={list}
        width={paneWidth.tasks}
        detail={split.selected === null ? <EmptyPane icon="ticket" text={t('tickets.pick')} testID="tickets-pick" /> : <TicketDetail key={split.selected} id={split.selected} inline />}
      />
      {filtering ? (
        <Sheet title={t('tickets.filter')} onClose={() => setFiltering(false)} testID="tickets-filter-sheet">
          <View style={styles.sheet}>
            <Text variant="row">{t('tickets.filterState')}</Text>
            <ChipChoices<StateFilter>
              role="radio"
              wrap
              options={[{ value: 'all', label: t('tickets.all') }, ...sectionOrder.map((key) => ({ value: key, label: t(`tickets.section.${key}`) }))]}
              value={filter.state}
              onChange={(state) => setFilter((current) => ({ ...current, state }))}
              testID="tickets-filter-state"
            />
            {threads.length > 1 ? (
              <>
                <Text variant="row">{t('tickets.filterThread')}</Text>
                <ChipChoices<string>
                  role="radio"
                  wrap
                  options={[{ value: '', label: t('tickets.all') }, ...threads.map((name) => ({ value: name, label: name }))]}
                  value={filter.thread}
                  onChange={(thread) => setFilter((current) => ({ ...current, thread }))}
                  testID="tickets-filter-thread"
                />
              </>
            ) : null}
            {agents.length > 1 ? (
              <>
                <Text variant="row">{t('tickets.filterAgent')}</Text>
                <ChipChoices<string>
                  role="radio"
                  wrap
                  options={[{ value: '', label: t('tickets.all') }, ...agents.map((name) => ({ value: name, label: name }))]}
                  value={filter.agent}
                  onChange={(agent) => setFilter((current) => ({ ...current, agent }))}
                  testID="tickets-filter-agent"
                />
              </>
            ) : null}
            {filtered ? (
              <Pressable accessibilityRole="button" onPress={() => setFilter(noFilter)} style={styles.clear} testID="tickets-filter-clear">
                <Text variant="button" tone="primary">
                  {t('tickets.clearFilter')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

function TicketLine({ row, first, last, when, selected, onOpen }: { row: TicketRow; first: boolean; last: boolean; when: string; selected?: boolean; onOpen: () => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const who = [row.requester, row.thread].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[row.number, row.name, t(`tickets.state.${row.state}`), who, row.last, when].filter(Boolean).join(', ')}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onOpen}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surface2 : selected ? colors.select : colors.surface, borderColor: colors.line },
        first && styles.top,
        last && styles.bottom,
        !first && styles.joined,
      ]}
      testID={`tickets-row-${row.id}`}>
      <View style={[styles.tile, { backgroundColor: row.state === 'blocked' ? colors.warnBand : colors.surface2 }]}>
        <Icon name="ticket" size={24} color={row.state === 'blocked' ? colors.warnInk : colors.inkSoft} />
      </View>
      <View style={styles.fill}>
        <View style={styles.line}>
          <Text variant="footnote" tone="inkSoft">
            {row.number}
          </Text>
          <Text variant="footnote" tone="inkSoft" style={styles.when}>
            {when}
          </Text>
        </View>
        <Text variant="row" numberOfLines={2}>
          {row.name}
        </Text>
        <StateChip state={row.state} />
        {who ? (
          <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
            {who}
          </Text>
        ) : null}
        {row.last ? (
          <Text variant="footnote" numberOfLines={1}>
            {row.last}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.md, paddingBottom: space.sm },
  strip: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rule: { width: stroke.thin, height: 24 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  filter: { width: 48, height: 48, borderRadius: radius.field, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.lg, paddingBottom: space.sm, paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.md, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, minHeight: 64 },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  joined: { borderTopWidth: stroke.hairline },
  tile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', gap: space.sm },
  when: { marginLeft: 'auto' },
  footer: { textAlign: 'center', paddingVertical: space.md },
  sheet: { gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.lg },
  clear: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
});
