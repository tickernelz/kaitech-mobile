import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { useWindowClass } from '../../layout/windowClass';
import { SearchButton } from '../../ui/SearchButton';
import { useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { Fab } from '../../ui/Fab';
import { IconButton } from '../../ui/IconButton';
import { Segmented } from '../../ui/Blocks';
import { ScheduleSheet } from '../activity/ScheduleSheet';
import { useActivityOverview } from '../activity/useActivityOverview';
import { useChat } from '../chat/chat';
import { setTasksMode, useTasksMode, type TasksMode } from './mode';
import { TasksPane } from './TasksPane';
import { TicketsPane } from './TicketsPane';

const modes: TasksMode[] = ['tasks', 'tickets'];

export function TasksScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { short, windowClass } = useWindowClass();
  const split = windowClass === 'expanded';
  const { active } = useSession();
  const params = useLocalSearchParams<{ mode?: string }>();
  const agents = useChat((state) => state.features.on.includes('agents'));
  const remembered = useTasksMode(active?.id ?? null);
  const mode: TasksMode = agents ? remembered : 'tasks';
  const [adding, setAdding] = useState(false);
  const mine = useActivityOverview();
  useEffect(() => {
    if (params.mode !== 'tickets' && params.mode !== 'tasks') return;
    if (active) setTasksMode(active.id, params.mode);
    router.setParams({ mode: undefined });
  }, [params.mode, active, router]);
  const pick = (next: TasksMode) => {
    if (active) setTasksMode(active.id, next);
  };
  const add = () => setAdding(true);
  const kinds = agents ? <Segmented options={modes.map((value) => ({ value, label: t(`tasks.mode.${value}`) }))} value={mode} onChange={pick} inline testID="tasks-mode" /> : undefined;
  const header = (
    <TopAppBar
      title={t('tabs.tasks')}
      actions={
        <>
          {(short || split) && mode === 'tasks' ? <IconButton icon="add" label={t('activities.addTodo')} onPress={add} testID="activities-add-todo" /> : null}
          <SearchButton />
        </>
      }
    />
  );
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-tasks">
      {mode === 'tickets' ? <TicketsPane header={header} kinds={kinds} /> : <TasksPane mine={mine} header={header} kinds={kinds} />}
      {short || split || mode !== 'tasks' ? null : <Fab icon="add" label={t('tasks.new')} onPress={add} testID="activities-add-todo" />}
      {adding ? (
        <ScheduleSheet
          mode={{ kind: 'todo' }}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            void mine.refresh();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
