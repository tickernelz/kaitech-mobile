import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, View } from 'react-native';
import { useConnection } from '../../api/network';
import type { Resource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { readableWidth, useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { Chip, Segmented, StateView, useErrorText } from '../../ui/Blocks';
import { ChipChoices } from '../../ui/Chips';
import { fabClearance } from '../../ui/fabSpace';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Refresh } from '../../ui/Refresh';
import { RowActions } from '../../ui/RowActions';
import { textActions } from '../../ui/textActions';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { ActivitySheet } from '../activity/ActivitySheet';
import { useDueLabel } from '../activity/due';
import { byDue, filtered, markDone, overviewLimit, tally, type Activity, type Filter, type Overview } from '../activity/odoo';
import { ScheduleSheet, type ScheduleMode } from '../activity/ScheduleSheet';
import { useAssignedByMe } from '../activity/useActivityOverview';
import { rememberProgramme } from '../discovery/store';

export type Whose = 'mine' | 'assigned';
const whose: Whose[] = ['mine', 'assigned'];
const filters: Filter[] = ['all', 'overdue', 'today', 'planned'];

export function TasksPane({ mine }: { mine: Resource<Overview> }) {
  const { t } = useTranslation();
  const tabSpace = useTabBarSpace();
  const { short } = useWindowClass();
  const listBottom = useCapsulePadding(tabSpace + (short ? space.lg : fabClearance));
  const router = useRouter();
  const { active } = useSession();
  const errorText = useErrorText();
  const due = useDueLabel();
  const [side, setSide] = useState<Whose>('mine');
  const assigned = useAssignedByMe(side === 'assigned');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Activity | null>(null);
  const [form, setForm] = useState<ScheduleMode | null>(null);
  const [finishing, setFinishing] = useState<Set<number>>(new Set());
  const source = side === 'mine' ? mine.data?.activities : assigned.data;
  const activities = useMemo(() => (source ?? []).filter((activity) => !finishing.has(activity.id)), [source, finishing]);
  const counts = useMemo(() => tally(activities), [activities]);
  const sections = useMemo(() => byDue(filtered(activities, filter)), [activities, filter]);
  const shownResource: Resource<unknown> = side === 'mine' ? mine : assigned;
  const connection = useConnection({ shown: activities.length > 0, failed: shownResource.error !== undefined && activities.length > 0, refresh: () => void shownResource.refresh() });

  const refreshBoth = async () => {
    await Promise.all([mine.refresh(), side === 'assigned' ? assigned.refresh() : Promise.resolve()]);
  };

  const changed = () => {
    setSelected(null);
    setForm(null);
    void refreshBoth();
  };

  const finish = async (activity: Activity) => {
    if (!active || finishing.has(activity.id)) return;
    setFinishing((current) => new Set(current).add(activity.id));
    try {
      await markDone(active, activity.id, '');
      haptic.send();
      showNotice(t('tasks.done', { name: activity.summary || activity.typeName }));
      await refreshBoth();
    } catch (error) {
      haptic.error();
      showNotice(errorText(error));
    } finally {
      setFinishing((current) => {
        const next = new Set(current);
        next.delete(activity.id);
        return next;
      });
    }
  };

  const openRecord = (model: string, id: number) => {
    if (!active) return;
    setSelected(null);
    if (model === 'discuss.channel') router.navigate({ pathname: '/', params: { channel: String(id) } });
    else if (model === 'ck.engagement') {
      rememberProgramme(active.id, id);
      router.navigate('/discovery');
    } else void Linking.openURL(`${active.origin}/odoo/${model}/${id}`);
  };

  const truncated = side === 'mine' ? !!mine.data?.truncated : (assigned.data?.length ?? 0) >= overviewLimit;

  return (
    <>
      <SectionList
        sections={sections}
        keyExtractor={(activity) => String(activity.id)}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        stickySectionHeadersEnabled={false}
        refreshControl={<Refresh onRefresh={refreshBoth} />}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.head}>
            <Segmented
              options={whose.map((value) => ({ value, label: t(`tasks.whose.${value}`) }))}
              value={side}
              onChange={(next) => {
                setSide(next);
                setFilter('all');
              }}
              testID="tasks-whose"
            />
            <ConnectionBanner notice={connection.notice} onRetry={() => void shownResource.refresh()} parentGap={space.md} testID="tasks-connection" />
            {source !== undefined ? (
              <ChipChoices<Filter>
                role="tab"
                inset={space.lg}
                options={filters.map((key) => ({ value: key, label: t(`activities.filter.${key}`, { count: counts[key] }) }))}
                value={filter}
                onChange={setFilter}
                testID="activities-filter"
              />
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.section} accessibilityRole="header" testID={`activities-section-${section.key}`}>
            <Text variant="headline">{t(`tasks.section.${section.key}`)}</Text>
            <Text variant="button" tone={section.key === 'overdue' ? 'dangerInk' : 'inkSoft'}>
              {String(section.data.length)}
            </Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <TaskLine
            activity={item}
            when={due(item.deadline, true)}
            showOwner={side === 'assigned'}
            first={index === 0}
            last={index === section.data.length - 1}
            busy={finishing.has(item.id)}
            onOpen={() => setSelected(item)}
            onFinish={() => void finish(item)}
            onEdit={() => setForm({ kind: 'edit', activity: item })}
            onRecord={() => openRecord(item.resModel, item.resId)}
          />
        )}
        ListFooterComponent={
          truncated ? (
            <Text variant="footnote" tone="inkSoft" style={styles.footer} testID="activities-truncated">
              {t('activities.truncated', { count: overviewLimit })}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <StateView
            offline={!connection.online && source === undefined}
            loading={shownResource.loading && source === undefined}
            error={source === undefined ? shownResource.error : undefined}
            empty={{
              title: filter === 'all' ? t(`tasks.empty.${side}`) : t('activities.noneFiltered'),
              body: filter === 'all' && side === 'mine' ? t('tasks.emptyBody') : undefined,
              icon: 'check',
            }}
            onRetry={() => void shownResource.refresh()}
            testID="activities"
          />
        }
      />
      {selected ? (
        <ActivitySheet
          activity={selected}
          onClose={() => setSelected(null)}
          onChanged={changed}
          onEdit={() => {
            setForm({ kind: 'edit', activity: selected });
            setSelected(null);
          }}
          onNext={(next) => {
            setSelected(null);
            void refreshBoth();
            setForm({ kind: 'record', resModel: next.resModel, resId: next.resId, resName: selected.resName, previousTypeId: next.previousTypeId });
          }}
          onOpenRecord={() => openRecord(selected.resModel, selected.resId)}
        />
      ) : null}
      {form ? <ScheduleSheet mode={form} onClose={() => setForm(null)} onSaved={changed} /> : null}
    </>
  );
}

function TaskLine({
  activity,
  when,
  showOwner,
  first,
  last,
  busy,
  onOpen,
  onFinish,
  onEdit,
  onRecord,
}: {
  activity: Activity;
  when: string;
  showOwner: boolean;
  first: boolean;
  last: boolean;
  busy: boolean;
  onOpen: () => void;
  onFinish: () => void;
  onEdit: () => void;
  onRecord: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const titleLines = useOneLineUntilScaled();
  const title = activity.summary || activity.typeName;
  const late = activity.state === 'overdue';
  const detail = [showOwner ? activity.userName : '', activity.resName].filter(Boolean).join(' · ');
  return (
    <RowActions
      title={title}
      subtitle={[when, detail].filter(Boolean).join(' · ')}
      actions={[
        { key: 'open', icon: 'forward', label: t('row.open'), onPress: onOpen },
        ...(activity.canWrite ? [{ key: 'edit', icon: 'sign' as const, label: t('activities.edit'), onPress: onEdit }] : []),
        ...(activity.resId ? [{ key: 'record', icon: 'external' as const, label: t('activities.openRecord'), onPress: onRecord }] : []),
        ...textActions(t, activity.resName ? title + '\n' + activity.resName : title),
      ]}
      start={activity.canWrite ? ['edit'] : ['open']}
      end={activity.resId ? ['record', 'more'] : ['copy', 'more']}
      testID={'activity-odoo-' + activity.id}>
      {(bind) => (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.line },
        first && styles.top,
        last && styles.bottom,
      ]}
      testID={'activity-row-' + activity.id}>
      {first ? null : <View style={[styles.divider, { backgroundColor: colors.line }]} />}
      {activity.canWrite && !showOwner ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t('tasks.markDone', { name: title })}
          accessibilityState={{ checked: false, busy }}
          disabled={busy}
          onPress={onFinish}
          hitSlop={space.xs}
          style={styles.check}
          testID={`activity-done-${activity.id}`}>
          <View style={[styles.ring, { borderColor: colors.inkFaint }]} />
        </Pressable>
      ) : (
        <View style={[styles.tile, { backgroundColor: late ? colors.dangerBand : colors.surface2 }]}>
          <Icon name={late ? 'flag' : 'task'} size={22} color={late ? colors.dangerInk : colors.inkSoft} />
        </View>
      )}
      <Pressable
        {...bind}
        accessibilityRole="button"
        accessibilityLabel={[title, t(`tasks.state.${activity.state}`), when, detail].filter(Boolean).join(', ')}
        onPress={onOpen}
        style={({ pressed }) => [styles.text, pressed && { opacity: 0.7 }]}
        testID={`activity-open-${activity.id}`}>
        <Text variant="row" numberOfLines={titleLines}>
          {title}
        </Text>
        <View style={styles.meta}>
          <Chip label={t(`tasks.state.${activity.state}`)} tone={late ? 'danger' : activity.state === 'today' ? 'warn' : 'neutral'} />
          <Text variant="footnote" tone="inkSoft">
            {when}
          </Text>
        </View>
        {detail ? (
          <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </Pressable>
    </View>
      )}
    </RowActions>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.x10 },
  footer: { paddingTop: space.md, textAlign: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.x10, paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.xs - stroke.thin, paddingRight: space.md - stroke.thin, paddingVertical: space.sm, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, minHeight: 64 },
  divider: { position: 'absolute', top: 0, left: space.xxxl + space.sm, right: 0, height: stroke.thin },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  check: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs, paddingVertical: space.xs, minHeight: 48, justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
});
