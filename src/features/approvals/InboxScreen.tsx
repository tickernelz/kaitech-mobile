import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { EmptyPane } from '../../layout/EmptyPane';
import { Panes } from '../../layout/Panes';
import { useInRail } from '../../layout/railContext';
import { useSplit } from '../../layout/split';
import { paneWidth, readableWidth, useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { Chip, Segmented, StateView } from '../../ui/Blocks';
import { ChipChoices } from '../../ui/Chips';
import { Icon, type IconName } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { boxes, readPage, type ApprovalItem, type Box } from './api';
import { mergeItems, rowView, sectionsOf, whenOf, type ChipText, type When } from './format';
import { DetailScreen } from './DetailScreen';
import { useApprovalPage } from './useApprovals';

export function approvalHref(item: { source: string; id: number }) {
  return { pathname: '/approvals/[source]/[id]' as const, params: { source: item.source, id: String(item.id) } };
}

const keyOf = (item: { source: string; id: number }) => `${item.source}:${item.id}`;

function itemOf(key: string): { source: string; id: number } {
  const at = key.lastIndexOf(':');
  return { source: key.slice(0, at), id: Number(key.slice(at + 1)) };
}

const hrefOf = (key: string) => approvalHref(itemOf(key));

export function useWhenText() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  return useCallback(
    (at: string | null) => {
      const when: When | null = whenOf(at, Date.now(), locale);
      if (!when) return '';
      if (when.kind === 'today') return when.time;
      if (when.kind === 'days') return t('approvals.daysAgo', { count: when.days, time: when.time });
      return t('approvals.dateAt', { date: when.date, time: when.time });
    },
    [t, locale],
  );
}

export function useChipText() {
  const { t } = useTranslation();
  return useCallback((text: ChipText) => t(text.key as never, text.values ?? {}) as string, [t]);
}

export function InboxScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const inRail = useInRail();
  const split = useSplit(hrefOf);
  const [box, setBox] = useState<Box>('waiting');
  const [source, setSource] = useState<string | null>(null);
  const [filtering, setFiltering] = useState(false);
  const page = useApprovalPage(box, source);
  const waitingPage = useApprovalPage('waiting', null);
  const [more, setMore] = useState<{ key: string; items: ApprovalItem[]; next: number | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const listKey = `${box}:${source ?? ''}`;
  const extra = more?.key === listKey ? more : null;
  const items = useMemo(() => mergeItems(page.data?.items ?? [], extra?.items ?? []), [page.data, extra]);
  const next = extra ? extra.next : (page.data?.next ?? null);
  const sections = useMemo(() => sectionsOf(items, box), [items, box]);
  const sources = page.data?.sources ?? waitingPage.data?.sources ?? [];
  const waiting = (box === 'waiting' && source === null ? page.data?.waiting : waitingPage.data?.waiting) ?? 0;
  const listBottom = useBottomInset(space.xxl);
  const when = useWhenText();
  const chipText = useChipText();
  const connection = useConnection({ shown: items.length > 0, failed: page.error !== undefined && items.length > 0, refresh: () => void page.refresh() });

  const refresh = useCallback(async () => {
    setMore(null);
    await Promise.all([page.refresh(), box === 'waiting' && source === null ? Promise.resolve() : waitingPage.refresh()]);
  }, [page, waitingPage, box, source]);

  const loadMore = async () => {
    if (!active || next === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const answer = await readPage(active, box, source, next);
      setMore({ key: listKey, items: mergeItems(extra?.items ?? [], answer.items), next: answer.next });
    } catch {
      setMore({ key: listKey, items: extra?.items ?? [], next });
      showNotice(t('approvals.moreFailed'));
    } finally {
      setLoadingMore(false);
    }
  };

  const choose = (name: Box) => {
    setBox(name);
    setMore(null);
  };

  const filtered = source !== null;
  const empty = box === 'waiting' && !filtered ? null : { title: t(filtered ? 'approvals.emptyFiltered' : `approvals.empty.${box}`), icon: 'approval' as const };

  const chosen = split.selected === null ? null : itemOf(split.selected);
  const list = (
    <>
      <PushHeader
        title={t('approvals.title')}
        back={!inRail}
        actions={
          sources.length > 1 ? (
            <View>
              <IconButton icon="filter" label={filtered ? t('approvals.filterOn') : t('approvals.filter')} onPress={() => setFiltering(true)} testID="approvals-filter" />
              {filtered ? <View pointerEvents="none" style={[styles.dot, { backgroundColor: colors.primary }]} testID="approvals-filter-dot" /> : null}
            </View>
          ) : undefined
        }
      />
      <SectionList
        sections={sections}
        keyExtractor={keyOf}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<Refresh onRefresh={refresh} />}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        testID="approvals-list"
        ListHeaderComponent={
          <View style={styles.head}>
            <Segmented
              options={boxes.map((name) => ({ value: name, label: name === 'waiting' && waiting ? t('approvals.box.waitingCount', { count: waiting }) : t(`approvals.box.${name}`) }))}
              value={box}
              onChange={choose}
              inset={space.lg}
              testID="approvals-box"
            />
            <View style={styles.inset}>
              <ConnectionBanner notice={connection.notice} onRetry={() => void page.refresh()} parentGap={space.md} testID="approvals-connection" />
            </View>
          </View>
        }
        renderSectionHeader={({ section }) =>
          section.key === 'running' ? (
            <View style={styles.section} accessibilityRole="header" testID="approvals-section-running">
              <Text variant="headline">{t('approvals.running')}</Text>
            </View>
          ) : null
        }
        SectionSeparatorComponent={({ leadingItem, trailingSection }) => (leadingItem && trailingSection ? <View style={styles.gap} /> : null)}
        renderItem={({ item, index, section }) => {
          const view = rowView(item, box);
          return (
            <ApprovalRow
              item={item}
              first={index === 0}
              last={index === section.data.length - 1}
              icon={view.icon}
              tone={view.tone}
              chip={{ tone: view.chip.tone, label: chipText(view.chip.text) }}
              meta={view.meta.kind === 'when' ? when(view.meta.at) : chipText(view.meta.text)}
              selected={split.split ? split.selected === keyOf(item) : undefined}
              onOpen={() => split.open(keyOf(item))}
            />
          );
        }}
        ListFooterComponent={
          loadingMore ? (
            <Text variant="footnote" tone="inkSoft" style={styles.footer} testID="approvals-more">
              {t('approvals.loadingMore')}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          page.data !== undefined && !empty ? (
            <NothingWaiting />
          ) : (
            <StateView
              offline={!connection.online && page.data === undefined}
              loading={page.loading && page.data === undefined}
              error={page.data === undefined ? page.error : undefined}
              empty={empty ?? undefined}
              onRetry={() => void page.refresh()}
              testID="approvals"
            />
          )
        }
      />
    </>
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="approvals">
      <Panes
        list={list}
        width={paneWidth.approvals}
        detail={
          chosen ? (
            <DetailScreen key={split.selected} source={chosen.source} id={chosen.id} onClose={split.close} />
          ) : (
            <EmptyPane icon="approval" text={t('approvals.pick')} testID="approvals-pick" />
          )
        }
      />
      {filtering ? (
        <Sheet title={t('approvals.filter')} onClose={() => setFiltering(false)} testID="approvals-filter-sheet">
          <View style={styles.sheet}>
            <ChipChoices<string>
              role="radio"
              wrap
              options={[{ value: '', label: t('approvals.allSources') }, ...sources.map((one) => ({ value: one.key, label: one.label }))]}
              value={source ?? ''}
              onChange={(key) => {
                setSource(key || null);
                setMore(null);
                setFiltering(false);
              }}
              testID="approvals-source"
            />
          </View>
        </Sheet>
      ) : null}
    </SafeAreaView>
  );
}

function NothingWaiting() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.nothing} testID="approvals-nothing">
      <View style={[styles.badge, { backgroundColor: colors.okBand }]}>
        <Icon name="checkCircle" size={32} color={colors.okInk} />
      </View>
      <Text variant="headline" style={styles.center} accessibilityRole="header">
        {t('approvals.nothingTitle')}
      </Text>
      <Text variant="callout" tone="inkSoft" style={styles.center}>
        {t('approvals.nothingBody')}
      </Text>
    </View>
  );
}

export function ApprovalRow({
  item,
  first,
  last,
  icon,
  tone,
  chip,
  meta,
  selected,
  onOpen,
}: {
  item: ApprovalItem;
  first: boolean;
  last: boolean;
  icon: IconName;
  tone: 'warn' | 'neutral';
  chip: { tone: 'neutral' | 'ok' | 'warn' | 'danger'; label: string };
  meta: string;
  selected?: boolean;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  const band = tone === 'warn' ? colors.warnBand : colors.neutralBand;
  const ink = tone === 'warn' ? colors.warnInk : colors.neutralInk;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.title, chip.label, meta, item.summary].filter(Boolean).join(', ')}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onOpen}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surface2 : selected ? colors.select : colors.surface, borderColor: colors.line },
        first && styles.top,
        last && styles.bottom,
      ]}
      testID={`approvals-row-${item.source}-${item.id}`}>
      {first ? null : <View style={[styles.rule, { backgroundColor: colors.line }]} />}
      <View style={[styles.tile, { backgroundColor: band }]}>
        <Icon name={icon} size={22} color={ink} />
      </View>
      <View style={styles.text}>
        <Text variant="row" numberOfLines={lines}>
          {item.title}
        </Text>
        <View style={styles.meta}>
          <Chip label={chip.label} tone={chip.tone} />
          {meta ? (
            <Text variant="footnote" tone="inkSoft">
              {meta}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.md, paddingBottom: space.md },
  inset: { paddingHorizontal: space.lg },
  section: { marginHorizontal: space.lg, paddingHorizontal: 2, paddingBottom: space.md, minHeight: 24 },
  gap: { height: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginHorizontal: space.lg, padding: space.md, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, minHeight: 64 },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  rule: { position: 'absolute', top: 0, left: 64, right: 0, height: stroke.thin },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  footer: { textAlign: 'center', paddingVertical: space.md, paddingHorizontal: space.lg },
  sheet: { gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.lg },
  dot: { position: 'absolute', top: 12, right: 12, width: 8, height: 8, borderRadius: 4 },
  nothing: { alignItems: 'center', gap: space.sm, paddingTop: space.xxl, paddingBottom: space.xxl, paddingHorizontal: space.xl },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  center: { textAlign: 'center' },
});
