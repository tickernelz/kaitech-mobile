import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, type as typography, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { haptic } from '../../ui/haptic';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { useChatFormat } from '../chat/ui/format';
import { parseServerDate } from '../discovery/dates';
import { useOpenTarget } from '../notifications/target';
import { messages, postNote } from '../records/api';
import { plainOfHtml } from '../records/model';
import { closedStates, dueOfTask, finish, moveTo, reopen, stages, task, type TaskDetail as Detail } from './project';
import { useTaskDueLabel } from './taskDue';

const priorityKeys = ['low', 'medium', 'high', 'critical'] as const;

export function TaskScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { active } = useSession();
  const [owner] = useState(active?.id ?? null);
  const switched = !!owner && active?.id !== owner;
  useEffect(() => {
    if (switched) router.back();
  }, [switched, router]);
  if (switched) return null;
  return <TaskDetail id={Number(params.id)} />;
}

function goneError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && (error.code === 'not_found' || error.code === 'forbidden');
}

export function TaskDetail({ id, inline = false, onClose, onChanged }: { id: number; inline?: boolean; onClose?: () => void; onChanged?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const valid = Number.isInteger(id) && id > 0;
  const detail = useResource(valid ? `tasks.detail.${id}` : null, (account) => task(account, id), 30_000);
  const inset = useBottomInset(space.lg);
  if (detail.data && !goneError(detail.error)) return <TaskView task={detail.data} inline={inline} onClose={onClose} onChanged={onChanged} refresh={detail.refresh} />;
  const close = inline && onClose ? <IconButton icon="close" label={t('sheet.close')} onPress={onClose} testID="task-close" /> : null;
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas, paddingBottom: inset }]} testID="task-screen">
      <PushHeader title={t('tasks.one')} back={!inline} fallback="/tasks" actions={close} />
      {!valid || goneError(detail.error) ? (
        <StateView empty={{ title: t('tasks.goneTitle'), body: t('tasks.goneBody'), icon: 'lock' }} testID="task-gone" />
      ) : (
        <StateView loading={detail.error === undefined} error={detail.error} onRetry={() => void detail.refresh()} testID="task-screen" />
      )}
    </SafeAreaView>
  );
}

function TaskView({ task: current, inline, onClose, onChanged, refresh }: { task: Detail; inline: boolean; onClose?: () => void; onChanged?: () => void; refresh: () => Promise<void> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const taskDue = useTaskDueLabel();
  const openTarget = useOpenTarget();
  const { clock, dayLabel } = useChatFormat();
  const inset = useBottomInset(space.md);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const comments = useResource(`tasks.comments.${current.id}`, (account) => messages(account, 'project.task', current.id), 30_000);
  const [picking, setPicking] = useState(false);
  const choices = useResource(picking ? `tasks.stages.${current.projectId ?? 'personal'}` : null, (account) => stages(account, current), 300_000);
  const [busy, setBusy] = useState<'done' | 'stage' | 'comment' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const closed = closedStates.includes(current.state);
  const state = dueOfTask(current, new Date());
  const when = taskDue(current);
  const stageId = current.projectId ? current.stageId : current.personalStageId;
  const stageName = current.projectId ? current.stageName : current.personalStageName;
  const facts: [string, string][] = [
    [t('tasks.facts.assignees'), current.userNames.join(', ')],
    [t('tasks.facts.due'), when || t('tasks.noDue')],
    [t('tasks.facts.project'), current.projectName || t('tasks.personal')],
    [t('tasks.facts.createdBy'), current.createdBy],
  ];
  const shownFacts = facts.filter(([, value]) => value);

  const act = async (kind: 'done' | 'stage' | 'comment', work: () => Promise<unknown>, notice?: string) => {
    if (!active || busy) return false;
    setBusy(kind);
    setError(null);
    try {
      await work();
      haptic.send();
      if (notice) showNotice(notice);
      await refresh();
      onChanged?.();
      return true;
    } catch (failure) {
      haptic.error();
      setError(errorText(failure));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const toggleDone = () => {
    if (!active) return;
    void act('done', () => (closed ? reopen(active, current.id) : finish(active, current.id)), closed ? t('tasks.reopened', { name: current.name }) : t('tasks.done', { name: current.name }));
  };

  const pickStage = (next: number) => {
    setPicking(false);
    if (!active || next === stageId) return;
    void act('stage', () => moveTo(active, current, next));
  };

  const comment = async () => {
    const text = note.trim();
    if (!active || !text) return;
    const sent = await act('comment', async () => {
      await postNote(active, 'project.task', current.id, text, false);
      await comments.refresh();
    });
    if (sent) {
      setNote('');
      field.current?.blur();
    }
  };

  const shown = [...(comments.data ?? [])].reverse().filter((row) => plainOfHtml(row.body || '').trim());

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID={`task-screen-${current.id}`}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding" automaticOffset>
        <PushHeader
          title={t('tasks.one')}
          back={!inline}
          fallback="/tasks"
          actions={
            <>
              <IconButton icon="external" label={t('tasks.openWeb')} onPress={() => void openTarget({ kind: 'web', model: 'project.task', id: current.id })} testID="task-open-web" />
              {inline && onClose ? <IconButton icon="close" label={t('sheet.close')} onPress={onClose} testID="task-close" /> : null}
            </>
          }
        />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.title}>
            <Text variant="headline" accessibilityRole="header" testID="task-name">
              {current.name}
            </Text>
            <View style={styles.chips}>
              {closed ? (
                <Chip label={t('tasks.closed')} tone="neutral" />
              ) : (
                <Chip label={t(`tasks.taskState.${state}`)} tone={state === 'overdue' ? 'danger' : state === 'today' ? 'warn' : 'neutral'} />
              )}
              {current.priority ? <Chip label={t(`tasks.urgency.${priorityKeys[current.priority]}`)} tone={current.priority === 3 ? 'danger' : current.priority === 2 ? 'warn' : 'neutral'} /> : null}
            </View>
          </View>
          <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="task-facts">
            {shownFacts.map(([label, value], index) => (
              <View key={label} style={[styles.fact, index > 0 && { borderTopColor: colors.line, borderTopWidth: stroke.hairline }]}>
                <Text variant="footnote" tone="inkSoft">
                  {label}
                </Text>
                <Text variant="body">{value}</Text>
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('tasks.facts.stage')}, ${stageName || t('tasks.noStage')}, ${t('tasks.changeStage')}`}
              disabled={busy !== null}
              onPress={() => setPicking(true)}
              style={({ pressed }) => [styles.fact, styles.stage, { borderTopColor: colors.line, borderTopWidth: stroke.hairline }, pressed && { opacity: 0.7 }]}
              testID="task-stage">
              <View style={styles.fill}>
                <Text variant="footnote" tone="inkSoft">
                  {t('tasks.facts.stage')}
                </Text>
                <Text variant="body">{stageName || t('tasks.noStage')}</Text>
              </View>
              <Text variant="button" tone="primary">
                {t('tasks.change')}
              </Text>
            </Pressable>
          </View>
          {current.description ? (
            <View style={styles.block} testID="task-description">
              <Text variant="row" accessibilityRole="header">
                {t('tasks.description')}
              </Text>
              <Text variant="body" selectable>
                {current.description}
              </Text>
            </View>
          ) : null}
          <View style={styles.block} testID="task-comments">
            <View style={styles.heading}>
              <Text variant="row" accessibilityRole="header">
                {t('tasks.comments')}
              </Text>
              <Text variant="button" tone="inkSoft">
                {String(shown.length)}
              </Text>
            </View>
            {comments.data === undefined ? (
              <Text variant="footnote" tone={comments.error ? 'dangerInk' : 'inkSoft'} testID="task-comments-state">
                {comments.error ? errorText(comments.error) : t('tasks.loadingComments')}
              </Text>
            ) : shown.length ? (
              shown.map((row) => {
                const at = parseServerDate(row.date)?.getTime();
                const who = row.author_id ? row.author_id[1] : '';
                return (
                  <View key={row.id} style={styles.comment} testID={`task-comment-${row.id}`}>
                    <View style={[styles.avatar, { backgroundColor: colors.surface2 }]}>
                      <Text variant="label" tone="inkSoft">
                        {initials(who)}
                      </Text>
                    </View>
                    <View style={styles.fill}>
                      <Text variant="footnote" tone="inkSoft">
                        {[who, at ? `${dayLabel(at)} ${clock(at)}` : ''].filter(Boolean).join(' · ')}
                      </Text>
                      <Text variant="body">{plainOfHtml(row.body || '').trim()}</Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text variant="footnote" tone="inkSoft" testID="task-comments-empty">
                {t('tasks.noComments')}
              </Text>
            )}
          </View>
          {error ? (
            <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="task-error">
              {error}
            </Text>
          ) : null}
        </ScrollView>
        <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: inset }]} testID="task-actions">
          <TextInput
            ref={field}
            value={note}
            onChangeText={setNote}
            placeholder={t('tasks.writeComment')}
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel={t('tasks.writeComment')}
            multiline
            maxLength={4000}
            style={[typography.body, styles.input, { backgroundColor: colors.surface2, color: colors.ink }]}
            testID="task-comment-input"
          />
          {note.trim() ? (
            <IconButton icon="send" label={t('tasks.sendComment')} filled disabled={busy !== null} onPress={() => void comment()} testID="task-comment-send" />
          ) : (
            <Button
              label={closed ? t('tasks.reopen') : t('tasks.finish')}
              kind={closed ? 'secondary' : 'primary'}
              busy={busy === 'done'}
              disabled={busy !== null && busy !== 'done'}
              onPress={toggleDone}
              testID="task-finish"
            />
          )}
        </View>
      </KeyboardAvoidingView>
      {picking ? (
        <Sheet title={t('tasks.changeStage')} onClose={() => setPicking(false)} testID="task-stages">
          {choices.data ? (
            choices.data.map((stage) => (
              <SheetItem key={stage.id} icon={stage.id === stageId ? 'check' : 'task'} label={stage.name} onPress={() => pickStage(stage.id)} testID={`task-stage-${stage.id}`} />
            ))
          ) : (
            <StateView loading={choices.error === undefined} error={choices.error} onRetry={() => void choices.refresh()} testID="task-stages" />
          )}
        </Sheet>
      ) : null}
    </SafeAreaView>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  title: { gap: space.sm },
  chips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  fact: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2, minHeight: 48, justifyContent: 'center' },
  stage: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  block: { gap: space.sm },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  comment: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, borderTopWidth: stroke.thin, paddingHorizontal: space.lg, paddingTop: space.md },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderRadius: radius.field, paddingHorizontal: space.md, paddingVertical: space.sm },
});
