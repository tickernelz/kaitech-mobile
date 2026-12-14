import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, View } from 'react-native';
import { useConnection } from '../../api/network';
import { useResource, type Resource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { EmptyPane } from '../../layout/EmptyPane';
import { Panes } from '../../layout/Panes';
import { useTabBarSpace } from '../../layout/tabBar';
import { paneWidth, readableWidth, useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, touch, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { Button } from '../../ui/Button';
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
import { markDone, needingAction, overviewLimit, type Activity, type Overview } from '../activity/odoo';
import { ScheduleSheet, type ScheduleMode } from '../activity/ScheduleSheet';
import { recordTarget, useOpenTarget } from '../notifications/target';
import { Suggestions } from './Suggestions';
import { suggestions } from './suggestions';
import { byTaskDue, dueOfTask, finish, type ProjectTask, type TaskDue, type TaskWhose } from './project';
import { useTaskDueLabel } from './taskDue';
import { TaskDetail } from './TaskDetail';
import { useTaskList } from './useTasks';

export type Whose = TaskWhose;
const whose: Whose[] = ['mine', 'followed', 'assigned'];

type Row = { kind: 'task'; task: ProjectTask } | { kind: 'activity'; activity: Activity };
type SectionKey = 'action' | TaskDue;
type Section = { key: SectionKey; data: Row[] };

function keyOf(row: Row): string {
  return row.kind === 'task' ? `task-${row.task.id}` : `activity-${row.activity.id}`;
}

export function TasksPane({ mine, header }: { mine: Resource<Overview>; header: ReactNode }) {
  const { t } = useTranslation();
  const tabSpace = useTabBarSpace();
  const { short, windowClass } = useWindowClass();
  const split = windowClass === 'expanded';
  const listBottom = useCapsulePadding(tabSpace + (short || split ? space.lg : fabClearance));
  const router = useRouter();
  const { active } = useSession();
  const errorText = useErrorText();
  const due = useDueLabel();
  const taskDue = useTaskDueLabel();
  const openTarget = useOpenTarget();
  const [side, setSide] = useState<Whose>('mine');
  const list = useTaskList(side);
  const proposals = useResource(side === 'mine' ? 'tasks.suggestions' : null, suggestions, 60_000, true);
  const [chosen, setChosen] = useState<{ account: string; row: Row } | null>(null);
  const selected = chosen && chosen.account === active?.id ? chosen.row : null;
  const setSelected = (row: Row | null) => setChosen(row && active ? { account: active.id, row } : null);
  const [form, setForm] = useState<ScheduleMode | null>(null);
  const [finishing, setFinishing] = useState<Set<string>>(new Set());
  const actions = useMemo(() => (side === 'mine' ? needingAction(mine.data).filter((activity) => !finishing.has(`activity-${activity.id}`)) : []), [side, mine.data, finishing]);
  const tasks = useMemo(() => (list.rows ?? []).filter((task) => !finishing.has(`task-${task.id}`)), [list.rows, finishing]);
  const sections = useMemo<Section[]>(() => {
    const head: Section[] = actions.length ? [{ key: 'action', data: actions.map((activity): Row => ({ kind: 'activity', activity })) }] : [];
    return [...head, ...byTaskDue(tasks, new Date()).map((section) => ({ key: section.key, data: section.data.map((task): Row => ({ kind: 'task', task })) }))];
  }, [actions, tasks]);
  const shown = actions.length + tasks.length;
  const loaded = list.rows !== undefined && (side !== 'mine' || mine.data !== undefined);
  const failure = list.first.error ?? (side === 'mine' ? mine.error : undefined);
  const loading = list.first.loading || (side === 'mine' && mine.loading);
  const connection = useConnection({ shown: shown > 0, failed: failure !== undefined && shown > 0, refresh: () => void refreshAll() });

  async function refreshAll() {
    await Promise.all([list.first.refresh(), side === 'mine' ? mine.refresh() : undefined, side === 'mine' ? proposals.refresh() : undefined]);
  }

  const changed = () => {
    setSelected(null);
    setForm(null);
    void refreshAll();
  };

  const settle = async (key: string, work: () => Promise<unknown>, name: string) => {
    if (finishing.has(key)) return;
    setFinishing((current) => new Set(current).add(key));
    try {
      await work();
      haptic.send();
      showNotice(t('tasks.done', { name }));
      await refreshAll();
    } catch (error) {
      haptic.error();
      showNotice(errorText(error));
    } finally {
      setFinishing((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  };

  const finishTask = (task: ProjectTask) => {
    if (active) void settle(`task-${task.id}`, () => finish(active, task.id), task.name);
  };
  const finishActivity = (activity: Activity) => {
    if (active) void settle(`activity-${activity.id}`, () => markDone(active, activity.id, ''), activity.summary || activity.typeName);
  };

  const openRecord = (model: string, id: number) => {
    setSelected(null);
    void openTarget(recordTarget(model, id));
  };

  const openRow = (row: Row) => {
    if (row.kind === 'task' && !split) {
      router.push({ pathname: '/task/[id]', params: { id: String(row.task.id) } });
      return;
    }
    setSelected(row);
  };

  const detail = (inline: boolean) => {
    if (!selected) return null;
    if (selected.kind === 'task') {
      return inline ? <TaskDetail key={`task-${selected.task.id}`} id={selected.task.id} inline onClose={() => setSelected(null)} onChanged={() => void refreshAll()} /> : null;
    }
    const activity = selected.activity;
    return (
      <ActivitySheet
        key={activity.id}
        inline={inline}
        activity={activity}
        onClose={() => setSelected(null)}
        onChanged={changed}
        onEdit={() => {
          setForm({ kind: 'edit', activity });
          setSelected(null);
        }}
        onNext={(next) => {
          setSelected(null);
          void refreshAll();
          setForm({ kind: 'record', resModel: next.resModel, resId: next.resId, resName: activity.resName, previousTypeId: next.previousTypeId });
        }}
        onOpenRecord={() => openRecord(activity.resModel, activity.resId)}
      />
    );
  };

  const truncated = side === 'mine' && !!mine.data?.truncated;
  const footer = list.failedMore ? (
    <View style={styles.footer}>
      <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="tasks-more-error">
        {errorText(list.failedMore)}
      </Text>
      <Button kind="plain" label={t('tasks.loadMore')} onPress={() => void list.loadMore()} testID="tasks-more-retry" />
    </View>
  ) : list.loadingMore ? (
    <Text variant="footnote" tone="inkSoft" style={styles.footerText} testID="tasks-more-loading">
      {t('tasks.loadingMore')}
    </Text>
  ) : truncated ? (
    <Text variant="footnote" tone="inkSoft" style={styles.footerText} testID="activities-truncated">
      {t('activities.truncated', { count: overviewLimit })}
    </Text>
  ) : undefined;

  const content = (
    <>
      {header}
      <SectionList
        sections={sections}
        keyExtractor={keyOf}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        stickySectionHeadersEnabled={false}
        refreshControl={<Refresh onRefresh={refreshAll} />}
        showsVerticalScrollIndicator={false}
        onEndReached={list.more && !list.failedMore ? () => void list.loadMore() : undefined}
        onEndReachedThreshold={0.5}
        testID="tasks-list"
        ListHeaderComponent={
          <View style={styles.head}>
            <Segmented options={whose.map((value) => ({ value, label: t(`tasks.whose.${value}`) }))} value={side} onChange={setSide} inset={0} testID="tasks-whose" />
            <ConnectionBanner notice={connection.notice} onRetry={() => void refreshAll()} parentGap={space.md} testID="tasks-connection" />
            {side === 'mine' ? <Suggestions items={proposals.data ?? []} onChanged={() => void refreshAll()} /> : null}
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
        renderItem={({ item, index, section }) =>
          item.kind === 'task' ? (
            <TaskLine
              task={item.task}
              when={taskDue(item.task)}
              showOwner={side !== 'mine'}
              canFinish={side === 'mine'}
              first={index === 0}
              last={index === section.data.length - 1}
              busy={finishing.has(`task-${item.task.id}`)}
              selected={split ? selected?.kind === 'task' && selected.task.id === item.task.id : undefined}
              onOpen={() => openRow(item)}
              onFinish={() => finishTask(item.task)}
            />
          ) : (
            <ActivityLine
              activity={item.activity}
              when={due(item.activity.deadline, true)}
              first={index === 0}
              last={index === section.data.length - 1}
              busy={finishing.has(`activity-${item.activity.id}`)}
              selected={split ? selected?.kind === 'activity' && selected.activity.id === item.activity.id : undefined}
              onOpen={() => openRow(item)}
              onFinish={() => finishActivity(item.activity)}
              onEdit={() => setForm({ kind: 'edit', activity: item.activity })}
              onRecord={() => openRecord(item.activity.resModel, item.activity.resId)}
            />
          )
        }
        ListFooterComponent={footer}
        ListEmptyComponent={
          <StateView
            offline={!connection.online && !loaded}
            loading={loading && !loaded}
            error={!loaded ? failure : undefined}
            empty={{ title: t(`tasks.empty.${side}`), body: side === 'mine' ? t('tasks.emptyBody') : undefined, icon: 'check' }}
            onRetry={() => void refreshAll()}
            testID="activities"
          />
        }
      />
    </>
  );

  return (
    <>
      <Panes list={content} width={paneWidth.tasks} detail={detail(true) ?? <EmptyPane icon="tasks" text={t('tasks.pick')} testID="tasks-pick" />} />
      {split ? null : detail(false)}
      {form ? <ScheduleSheet mode={form} onClose={() => setForm(null)} onSaved={changed} /> : null}
    </>
  );
}

function Shell({ first, last, selected, children, testID }: { first: boolean; last: boolean; selected?: boolean; children: ReactNode; testID: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: selected ? colors.select : colors.surface, borderColor: colors.line }, first && styles.top, last && styles.bottom]} testID={testID}>
      {first ? null : <View style={[styles.divider, { backgroundColor: colors.line }]} />}
      {children}
    </View>
  );
}

function Check({ label, busy, onPress, testID }: { label: string; busy: boolean; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: false, busy }} disabled={busy} onPress={onPress} style={styles.check} testID={testID}>
      <View style={[styles.ring, { borderColor: colors.inkFaint }]} />
    </Pressable>
  );
}

function DueTile({ late }: { late: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: late ? colors.dangerBand : colors.surface2 }]}>
      <Icon name={late ? 'flag' : 'task'} size={22} color={late ? colors.dangerInk : colors.inkSoft} />
    </View>
  );
}

const priorityKeys = ['low', 'medium', 'high', 'critical'] as const;

function TaskLine({
  task,
  when,
  showOwner,
  canFinish,
  first,
  last,
  busy,
  selected,
  onOpen,
  onFinish,
}: {
  task: ProjectTask;
  when: string;
  showOwner: boolean;
  canFinish: boolean;
  first: boolean;
  last: boolean;
  busy: boolean;
  selected?: boolean;
  onOpen: () => void;
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  const titleLines = useOneLineUntilScaled();
  const state = dueOfTask(task, new Date());
  const late = state === 'overdue';
  const stateLabel = t(`tasks.taskState.${state}`);
  const where = task.projectName ? [task.projectName, task.stageName].filter(Boolean).join(' · ') : t('tasks.personal');
  const detail = [showOwner ? task.userNames.join(', ') : '', where].filter(Boolean).join(' · ');
  const urgent = task.priority >= 2 ? t(`tasks.urgency.${priorityKeys[task.priority]}`) : '';
  return (
    <RowActions
      title={task.name}
      subtitle={[when, detail].filter(Boolean).join(' · ')}
      actions={[
        { key: 'open', icon: 'forward', label: t('row.open'), onPress: onOpen },
        ...(canFinish ? [{ key: 'done', icon: 'check' as const, label: t('tasks.finish'), onPress: onFinish }] : []),
        ...textActions(t, task.name),
      ]}
      start={canFinish ? ['done'] : ['open']}
      end={['copy', 'more']}
      testID={'task-odoo-' + task.id}>
      {(bind) => (
        <Shell first={first} last={last} selected={selected} testID={'task-row-' + task.id}>
          {canFinish ? <Check label={t('tasks.markDone', { name: task.name })} busy={busy} onPress={onFinish} testID={`task-done-${task.id}`} /> : <DueTile late={late} />}
          <Pressable
            {...bind}
            accessibilityRole="button"
            accessibilityLabel={[task.name, stateLabel, urgent, when, detail].filter(Boolean).join(', ')}
            accessibilityState={selected === undefined ? undefined : { selected }}
            onPress={onOpen}
            style={({ pressed }) => [styles.text, pressed && { opacity: 0.7 }]}
            testID={`task-open-${task.id}`}>
            <Text variant="row" numberOfLines={titleLines}>
              {task.name}
            </Text>
            <View style={styles.meta}>
              <Chip label={stateLabel} tone={late ? 'danger' : state === 'today' ? 'warn' : 'neutral'} />
              {urgent ? <Chip label={urgent} tone={task.priority === 3 ? 'danger' : 'warn'} /> : null}
              {when ? (
                <Text variant="footnote" tone="inkSoft">
                  {when}
                </Text>
              ) : null}
            </View>
            {detail ? (
              <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
                {detail}
              </Text>
            ) : null}
          </Pressable>
        </Shell>
      )}
    </RowActions>
  );
}

function ActivityLine({
  activity,
  when,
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
  const titleLines = useOneLineUntilScaled();
  const title = activity.summary || activity.typeName;
  const late = activity.state === 'overdue';
  const detail = [activity.modelName, activity.resName].filter(Boolean).join(' · ');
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
        <Shell first={first} last={last} selected={selected} testID={'activity-row-' + activity.id}>
          {activity.canWrite ? <Check label={t('tasks.markDone', { name: title })} busy={busy} onPress={onFinish} testID={`activity-done-${activity.id}`} /> : <DueTile late={late} />}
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
        </Shell>
      )}
    </RowActions>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.x10 },
  footer: { paddingTop: space.md, alignItems: 'center', gap: space.xs },
  footerText: { paddingTop: space.md, textAlign: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.x10, paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.xs - stroke.thin, paddingRight: space.md - stroke.thin, paddingVertical: space.sm, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, minHeight: 64 },
  divider: { position: 'absolute', top: 0, left: space.xxxl + space.sm, right: 0, height: stroke.thin },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  check: { width: touch.min, height: touch.min, margin: -space.xs, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs, paddingVertical: space.xs, minHeight: 48, justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
});
