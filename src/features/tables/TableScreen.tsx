import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { ChipRow, FilterChip } from '../../ui/Chips';
import { Fab } from '../../ui/Fab';
import { useFabClearance } from '../../ui/fabSpace';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { addDays, deviceZone, todayIn, weekOf } from '../calendar/time';
import { WeekStrip } from '../calendar/WeekStrip';
import { StatusPill, TableReader } from '../reader/TableReader';
import { imageKey, imageUrl, infoPath, readGroups, readTable, type Row, type RowQuery, type TableInfo, type View as TableView } from './api';
import { listShape, rowsByDay, statusTone } from './format';
import { useBearerHeaders, useCellText, useRowPages } from './hooks';
import { RowSheet } from './RowSheet';

const settleMs = 300;

export function TableScreen({ id, focusRow }: { id: number; focusRow?: number | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const info = useResource(infoPath(id), (account) => readTable(account, id), 60_000);
  const table = info.data;
  const [view, setView] = useState<TableView>('list');
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [filtering, setFiltering] = useState(false);
  const [open, setOpen] = useState<Row | null>(null);
  const wide = useWindowClass().windowClass !== 'compact';
  const addRow = () => router.push({ pathname: '/tables/[id]/new', params: { id: String(id) } });

  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), settleMs);
    return () => clearTimeout(timer);
  }, [typed]);

  const views = table?.views ?? ['list'];
  const shownView = views.includes(view) ? view : 'list';
  const canFilter = !!table?.kanban && shownView !== 'kanban';

  const header = table ? (
    <View style={styles.head}>
      {views.length > 1 || (wide && table.canCreate) ? (
        <View style={styles.viewRow}>
          <View style={styles.flex}>
            {views.length > 1 ? (
              <ChipRow role="tablist" testID="table-views">
                {views.map((one) => (
                  <FilterChip key={one} label={t(`tables.view.${one}`)} selected={one === shownView} onPress={() => setView(one)} testID={`table-view-${one}`} />
                ))}
              </ChipRow>
          ) : null}
        </View>
        {wide && table.canCreate ? <Button icon="add" height={40} label={t('tables.newRow')} onPress={addRow} testID="table-new" /> : null}
      </View>
      ) : null}
      {searching ? <SearchField label={t('tables.search')} value={typed} onChangeText={setTyped} returnKeyType="search" autoCorrect={false} autoFocus testID="table-search" /> : null}
    </View>
  ) : null;

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="table">
      <PushHeader
        title={table?.name ?? t('tables.title')}
        subtitle={table ? t('tables.subtitle', { count: table.rowCount }) : undefined}
        actions={
          table ? (
            <>
              <IconButton
                icon={searching ? 'close' : 'search'}
                label={searching ? t('tables.closeSearch') : t('tables.search')}
                onPress={() => {
                  if (searching) setTyped('');
                  setSearching(!searching);
                }}
                testID="table-search-toggle"
              />
              {canFilter ? (
                <View>
                  <IconButton icon="filter" label={group ? t('tables.filterOn') : t('tables.filter')} onPress={() => setFiltering(true)} testID="table-filter" />
                  {group ? <View pointerEvents="none" style={[styles.dot, { backgroundColor: colors.primary }]} testID="table-filter-dot" /> : null}
                </View>
              ) : null}
            </>
          ) : undefined
        }
      />
      {!table ? (
        <StateView loading={info.loading} error={info.error} onRetry={() => void info.refresh()} testID="table" />
      ) : shownView === 'kanban' ? (
        <KanbanView table={table} q={q} header={header} onOpen={setOpen} />
      ) : shownView === 'calendar' ? (
        <CalendarView table={table} q={q} group={group} header={header} onOpen={setOpen} />
      ) : shownView === 'gallery' ? (
        <GalleryView table={table} q={q} group={group} header={header} onOpen={setOpen} />
      ) : (
        <ListView table={table} q={q} group={group} header={header} onOpen={setOpen} focusRow={focusRow ?? null} />
      )}
      {table?.canCreate && !wide ? <Fab icon="add" label={t('tables.newRow')} onPress={addRow} testID="table-new" /> : null}
      {open && table ? <RowSheet table={table} row={open} onClose={() => setOpen(null)} /> : null}
      {filtering && table ? <GroupSheet table={table} value={group} onPick={(next) => { setGroup(next); setFiltering(false); }} onClose={() => setFiltering(false)} /> : null}
    </SafeAreaView>
  );
}

function Note() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: colors.neutralBand }]} testID="table-note">
      <Icon name="info" size={20} color={colors.neutralInk} />
      <Text variant="footnote" style={[styles.flex, { color: colors.neutralInk }]}>
        {t('tables.webNote')}
      </Text>
    </View>
  );
}

function More({ shown, busy, onPress, testID }: { shown: boolean; busy: boolean; onPress: () => void; testID: string }) {
  const { t } = useTranslation();
  if (!shown) return null;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={busy} style={styles.more} testID={testID}>
      <Text variant="button" tone="link">
        {busy ? t('tables.loadingMore') : t('tables.more')}
      </Text>
    </Pressable>
  );
}

type ViewProps = { table: TableInfo; q: string; group?: string | null; header: ReactElement | null; onOpen: (row: Row) => void };

function ListView({ table, q, group, header, onOpen, focusRow }: ViewProps & { focusRow: number | null }) {
  const { t } = useTranslation();
  const query = useMemo<RowQuery>(() => ({ q: q || undefined, group: group ?? undefined }), [q, group]);
  const pages = useRowPages(table.id, query);
  const text = useCellText();
  const shape = listShape(table);
  const fabClearance = useFabClearance();
  const bottom = useBottomInset(table.canCreate ? fabClearance : space.xxl);
  const focused = useRef(false);
  useEffect(() => {
    if (focused.current || !focusRow) return;
    const found = pages.rows.find((row) => row.id === focusRow);
    if (!found) return;
    focused.current = true;
    onOpen(found);
  }, [focusRow, pages.rows, onOpen]);
  const columns = (shape.shown.length ? shape.shown : []).map((column) => ({ key: column.name, label: column.label }));
  return (
    <View style={styles.fill}>
      <TableReader
        columns={columns.length ? columns : [{ key: 'display_name', label: t('tables.name') }]}
        items={pages.rows}
        keyOf={(row) => String(row.id)}
        cellsOf={(row) => {
          const cells = shape.shown.length ? shape.shown.map((column) => text(column, row.values[column.name])) : [row.displayName];
          const label = shape.status ? text(shape.status, row.values[shape.status.name]) : '';
          return { cells: [cells[0] || row.displayName, ...cells.slice(1)], status: label ? { label, tone: statusTone(label) } : undefined };
        }}
        statusLabel={shape.status?.label}
        onOpen={onOpen}
        onEndReached={() => void pages.loadMore()}
        header={header ?? undefined}
        footer={
          <View style={[styles.footer, { paddingBottom: bottom }]}>
            {pages.loadingMore ? (
              <Text variant="footnote" tone="inkSoft" style={styles.center}>
                {t('tables.loadingMore')}
              </Text>
            ) : null}
            {pages.rows.length ? <Note /> : null}
          </View>
        }
        empty={
          <StateView
            loading={pages.page.loading && !pages.page.data}
            error={pages.page.data ? undefined : pages.page.error}
            empty={{ title: q || group ? t('tables.noMatch') : t('tables.empty'), body: t('tables.webNote'), icon: 'table' }}
            onRetry={() => void pages.refresh()}
            testID="table-rows"
          />
        }
        refreshControl={<Refresh onRefresh={pages.refresh} />}
        rowTestID="table-row"
        testID="table-list"
      />
    </View>
  );
}

function Card({ table, row, onOpen, wide }: { table: TableInfo; row: Row; onOpen: (row: Row) => void; wide?: boolean }) {
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  const text = useCellText();
  const shape = listShape(table);
  const status = shape.status ? text(shape.status, row.values[shape.status.name]) : '';
  const details = shape.shown.filter((column) => column.name !== 'display_name').map((column) => text(column, row.values[column.name])).filter((value) => value && value !== row.displayName);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[row.displayName, ...details, status].filter(Boolean).join(', ')}
      onPress={() => onOpen(row)}
      style={({ pressed }) => [styles.card, wide && styles.wide, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}
      testID={`table-card-${row.id}`}>
      <Text variant="row" numberOfLines={lines + 1}>
        {row.displayName}
      </Text>
      {details.slice(0, 2).map((value, index) => (
        <Text key={index} variant="footnote" tone="inkSoft" numberOfLines={lines}>
          {value}
        </Text>
      ))}
      {status ? (
        <View style={styles.pill}>
          <StatusPill label={status} tone={statusTone(status)} />
        </View>
      ) : null}
    </Pressable>
  );
}

function KanbanView({ table, q, header, onOpen }: ViewProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const groups = useResource(table.kanban ? `tables.groups.${table.id}` : null, (account) => readGroups(account, table.id), 30_000);
  const lanes = table.kanban ? (groups.data ?? []) : [{ key: '', label: t('tables.allRows'), count: table.rowCount }];
  const laneWidth = Math.min(320, Math.round(width * 0.82));
  const fabClearance = useFabClearance();
  const bottom = useBottomInset(table.canCreate ? fabClearance : space.xxl);
  return (
    <View style={styles.fill}>
      <View style={styles.pad}>{header}</View>
      {table.kanban && !groups.data ? (
        <StateView loading={groups.loading} error={groups.error} onRetry={() => void groups.refresh()} testID="table-groups" />
      ) : !lanes.length ? (
        <StateView empty={{ title: t('tables.empty'), body: t('tables.webNote'), icon: 'kanban' }} testID="table-groups" />
      ) : (
        <FlatList
          horizontal
          data={lanes}
          keyExtractor={(lane) => lane.key || 'all'}
          showsHorizontalScrollIndicator={false}
          snapToInterval={laneWidth + space.md}
          decelerationRate="fast"
          contentContainerStyle={[styles.lanes, { paddingBottom: bottom }]}
          testID="table-kanban"
          renderItem={({ item }) => (
            <Lane
              table={table}
              q={q}
              group={item.key || null}
              title={item.label ?? t('tables.noGroup')}
              count={item.count}
              width={laneWidth}
              onOpen={onOpen}
            />
          )}
        />
      )}
    </View>
  );
}

function Lane({ table, q, group, title, count, width, onOpen }: { table: TableInfo; q: string; group: string | null; title: string; count: number; width: number; onOpen: (row: Row) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const query = useMemo<RowQuery>(() => ({ q: q || undefined, group: group ?? undefined, limit: 20 }), [q, group]);
  const pages = useRowPages(table.id, query);
  return (
    <View style={[styles.lane, { width, backgroundColor: colors.surface2 }]} testID={`table-lane-${group ?? 'all'}`}>
      <View style={styles.laneHead}>
        <Text variant="headline" numberOfLines={1} style={styles.flex} accessibilityRole="header">
          {title}
        </Text>
        <Text variant="footnote" tone="inkSoft">
          {q ? pages.total : count}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.laneCards} nestedScrollEnabled showsVerticalScrollIndicator={false}>
        {pages.rows.map((row) => (
          <Card key={row.id} table={table} row={row} onOpen={onOpen} wide />
        ))}
        {!pages.page.data ? <StateView loading={pages.page.loading} error={pages.page.error} onRetry={() => void pages.refresh()} /> : null}
        {pages.page.data && !pages.rows.length ? (
          <Text variant="footnote" tone="inkSoft" style={styles.center}>
            {t('tables.laneEmpty')}
          </Text>
        ) : null}
        <More shown={pages.hasMore} busy={pages.loadingMore} onPress={() => void pages.loadMore()} testID={`table-lane-more-${group ?? 'all'}`} />
      </ScrollView>
    </View>
  );
}

function CalendarView({ table, q, group, header, onOpen }: ViewProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = todayIn(deviceZone());
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const week = weekOf(day);
  const first = week[0];
  const last = week[6];
  const query = useMemo<RowQuery>(() => ({ q: q || undefined, group: group ?? undefined, start: first, end: last, limit: 100 }), [q, group, first, last]);
  const pages = useRowPages(table.id, query);
  const byDay = useMemo(() => rowsByDay(pages.rows, table, deviceZone()), [pages.rows, table]);
  const rows = byDay.get(day) ?? [];
  const fabClearance = useFabClearance();
  const bottom = useBottomInset(table.canCreate ? fabClearance : space.xxl);
  return (
    <View style={styles.fill}>
      <View style={styles.pad}>{header}</View>
      <View style={[styles.weekBar, { backgroundColor: colors.spine }]}>
        <IconButton icon="chevronLeft" label={t('calendar.previousWeek')} onPress={() => setPicked(addDays(day, -7))} testID="table-week-previous" />
        <View style={styles.flex}>
          <WeekStrip day={day} today={today} onPick={setPicked} testID="table-day" />
        </View>
        <IconButton icon="forward" label={t('calendar.nextWeek')} onPress={() => setPicked(addDays(day, 7))} testID="table-week-next" />
      </View>
      <FlashList
        data={rows}
        keyExtractor={(row) => String(row.id)}
        contentContainerStyle={{ ...styles.listPad, paddingBottom: bottom }}
        refreshControl={<Refresh onRefresh={pages.refresh} />}
        ItemSeparatorComponent={Gap}
        testID="table-calendar"
        renderItem={({ item }) => <Card table={table} row={item} onOpen={onOpen} wide />}
        ListFooterComponent={<More shown={pages.hasMore} busy={pages.loadingMore} onPress={() => void pages.loadMore()} testID="table-calendar-more" />}
        ListEmptyComponent={
          <StateView
            loading={pages.page.loading && !pages.page.data}
            error={pages.page.data ? undefined : pages.page.error}
            empty={{ title: t('tables.dayEmpty'), icon: 'calendar' }}
            onRetry={() => void pages.refresh()}
            testID="table-calendar"
          />
        }
      />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

function GalleryView({ table, q, group, header, onOpen }: ViewProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const headers = useBearerHeaders();
  const lines = useOneLineUntilScaled();
  const query = useMemo<RowQuery>(() => ({ q: q || undefined, group: group ?? undefined }), [q, group]);
  const pages = useRowPages(table.id, query);
  const fabClearance = useFabClearance();
  const bottom = useBottomInset(table.canCreate ? fabClearance : space.xxl);
  return (
    <FlashList
      data={pages.rows}
      numColumns={2}
      keyExtractor={(row) => String(row.id)}
      contentContainerStyle={{ ...styles.listPad, paddingBottom: bottom }}
      refreshControl={<Refresh onRefresh={pages.refresh} />}
      onEndReached={() => void pages.loadMore()}
      onEndReachedThreshold={0.5}
      testID="table-gallery"
      ListHeaderComponent={header}
      renderItem={({ item, index }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.displayName}
          onPress={() => onOpen(item)}
          style={({ pressed }) => [styles.tile, index % 2 ? styles.tileRight : styles.tileLeft, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}
          testID={`table-tile-${item.id}`}>
          <View style={[styles.picture, { backgroundColor: colors.neutralBand }]}>
            {item.hasImage && active && headers ? (
              <Image
                source={{ uri: imageUrl(active, table.id, item.id), headers, cacheKey: imageKey(active.id, table.id, item.id) }}
                style={styles.image}
                contentFit="cover"
                cachePolicy="memory"
                recyclingKey={imageKey(active.id, table.id, item.id)}
                accessibilityIgnoresInvertColors
                testID={`table-image-${item.id}`}
              />
            ) : (
              <Icon name="gallery" size={32} color={colors.neutralInk} />
            )}
          </View>
          <Text variant="row" numberOfLines={lines + 1} style={styles.tileText}>
            {item.displayName}
          </Text>
        </Pressable>
      )}
      ListFooterComponent={
        pages.loadingMore ? (
          <Text variant="footnote" tone="inkSoft" style={[styles.center, styles.footerText]}>
            {t('tables.loadingMore')}
          </Text>
        ) : undefined
      }
      ListEmptyComponent={
        <StateView
          loading={pages.page.loading && !pages.page.data}
          error={pages.page.data ? undefined : pages.page.error}
          empty={{ title: q || group ? t('tables.noMatch') : t('tables.empty'), icon: 'gallery' }}
          onRetry={() => void pages.refresh()}
          testID="table-gallery"
        />
      }
    />
  );
}

function GroupSheet({ table, value, onPick, onClose }: { table: TableInfo; value: string | null; onPick: (group: string | null) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const groups = useResource(`tables.groups.${table.id}`, (account) => readGroups(account, table.id), 30_000);
  return (
    <Sheet title={table.kanban?.label ?? t('tables.filter')} onClose={onClose} testID="table-groups-sheet">
      <SheetItem label={t('tables.allRows')} selected={value === null} onPress={() => onPick(null)} testID="table-group-all" />
      {!groups.data ? <StateView loading={groups.loading} error={groups.error} onRetry={() => void groups.refresh()} /> : null}
      {(groups.data ?? []).map((one) => (
        <SheetItem key={one.key} label={one.label ?? t('tables.noGroup')} detail={t('tables.rows', { count: one.count })} selected={value === one.key} onPress={() => onPick(one.key)} testID={`table-group-${one.key}`} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  center: { textAlign: 'center' },
  head: { gap: space.md, paddingTop: space.lg, paddingBottom: space.md },
  pad: { paddingHorizontal: space.lg },
  dot: { position: 'absolute', top: 12, right: 12, width: 8, height: 8, borderRadius: 4 },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.x10, borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: space.x10 },
  footer: { gap: space.md, paddingTop: space.md },
  footerText: { paddingVertical: space.md },
  more: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: space.lg },
  lanes: { paddingHorizontal: space.lg, gap: space.md },
  lane: { borderRadius: radius.card, padding: space.sm, gap: space.sm, alignSelf: 'flex-start', maxHeight: '100%' },
  laneHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, minHeight: 32 },
  laneCards: { gap: space.sm },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.md, gap: space.xs, minHeight: 48 },
  wide: { width: '100%' },
  pill: { alignSelf: 'flex-start' },
  weekBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs },
  listPad: { paddingHorizontal: space.lg, paddingTop: space.md },
  gap: { height: space.sm },
  tile: { flex: 1, borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden', marginBottom: space.md },
  tileLeft: { marginRight: space.x6 },
  tileRight: { marginLeft: space.x6 },
  picture: { aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  tileText: { padding: space.md },
});
