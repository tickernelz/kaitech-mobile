import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useConnection } from '../../api/network';
import { useResource, type Resource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { EmptyPane } from '../../layout/EmptyPane';
import { Panes } from '../../layout/Panes';
import { useTabBarSpace } from '../../layout/tabBar';
import { paneWidth, readableWidth, useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { Chip, Segmented, StateView, useErrorText } from '../../ui/Blocks';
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
import { byDue, markDone, overviewLimit, type Activity, type Overview } from '../activity/odoo';
import { ScheduleSheet, type ScheduleMode } from '../activity/ScheduleSheet';
import { useAssignedByMe, useFollowedByMe } from '../activity/useActivityOverview';
import { rememberProgramme } from '../discovery/store';
import { Suggestions } from './Suggestions';
import { suggestions } from './suggestions';

export type Whose = 'mine' | 'followed' | 'assigned';
const whose: Whose[] = ['mine', 'followed', 'assigned'];

export function TasksPane({ mine, header, kinds }: { mine: Resource<Overview>; header: ReactNode; kinds?: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const tabSpace = useTabBarSpace();
  const { short, windowClass } = useWindowClass();
  const split = windowClass === 'expanded';
  const listBottom = useCapsulePadding(tabSpace + (short || split ? space.lg : fabClearance));
  const router = useRouter();
  const { active } = useSession();
  const errorText = useErrorText();
  const due = useDueLabel();
  const [side, setSide] = useState<Whose>('mine');
  const assigned = useAssignedByMe(side === 'assigned');
  const followed = useFollowedByMe(side === 'followed');
  const proposals = useResource(side === 'mine' ? 'tasks.suggestions' : null, suggestions, 60_000, true);
  const [chosen, setChosen] = useState<{ account: string; activity: Activity } | null>(null);
  const selected = chosen && chosen.account === active?.id ? chosen.activity : null;
  const setSelected = (activity: Activity | null) => setChosen(activity && active ? { account: active.id, activity } : null);
  const [form, setForm] = useState<ScheduleMode | null>(null);
  const [finishing, setFinishing] = useState<Set<number>>(new Set());
  const others = side === 'followed' ? followed : assigned;
  const source = side === 'mine' ? mine.data?.activities : others.data;
  const activities = useMemo(() => (source ?? []).filter((activity) => !finishing.has(activity.id)), [source, finishing]);
  const sections = useMemo(() => byDue(activities), [activities]);
  const shownResource: Resource<unknown> = side === 'mine' ? mine : others;
  const connection = useConnection({ shown: activities.length > 0, failed: shownResource.error !== undefined && activities.length > 0, refresh: () => void shownResource.refresh() });

  const refreshBoth = async () => {
    await Promise.all([mine.refresh(), side === 'mine' ? proposals.refresh() : others.refresh()]);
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

  const truncated = side === 'mine' ? !!mine.data?.truncated : (others.data?.length ?? 0) >= overviewLimit;

  const detail = (inline: boolean) =>
    selected ? (
      <ActivitySheet
        key={selected.id}
        inline={inline}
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
    ) : null;

  const list = (
    <>
      {header}
      <SectionList
        sections={sections}
        keyExtractor={(activity) => String(activity.id)}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        stickySectionHeadersEnabled={false}
        refreshControl={<Refresh onRefresh={refreshBoth} />}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.head}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} testID="tasks-filters">
              {kinds ? (
                <>
                  {kinds}
                  <View style={[styles.rule, { backgroundColor: colors.line }]} />
                </>
              ) : null}
              <Segmented
                options={whose.map((value) => ({ value, label: t(`tasks.whose.${value}`) }))}
                value={side}
                onChange={setSide}
                inline
                testID="tasks-whose"
              />
            </ScrollView>
            <ConnectionBanner notice={connection.notice} onRetry={() => void shownResource.refresh()} parentGap={space.md} testID="tasks-connection" />
            {side === 'mine' ? <Suggestions items={proposals.data ?? []} onChanged={() => void refreshBoth()} /> : null}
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
            showOwner={side !== 'mine'}
            first={index === 0}
            last={index === section.data.length - 1}
            busy={finishing.has(item.id)}
            selected={split ? selected?.id === item.id : undefined}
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
              title: t(`tasks.empty.${side}`),
              body: side === 'mine' ? t('tasks.emptyBody') : undefined,
              icon: 'check',
            }}
            onRetry={() => void shownResource.refresh()}
            testID="activities"
          />
        }
      />
    </>
  );

  return (
    <>
      <Panes list={list} width={paneWidth.tasks} detail={detail(true) ?? <EmptyPane icon="tasks" text={t('tasks.pick')} testID="tasks-pick" />} />
      {split ? null : detail(false)}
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
  selected,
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
  selected?: boolean;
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
        { backgroundColor: selected ? colors.select : colors.surface, borderColor: colors.line },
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
        accessibilityState={selected === undefined ? undefined : { selected }}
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
  strip: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rule: { width: stroke.thin, height: 24 },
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
