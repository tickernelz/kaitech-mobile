import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { useWindowClass } from '../../layout/windowClass';
import { SearchButton } from '../../ui/SearchButton';
import { radius, space, stroke, useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { Fab } from '../../ui/Fab';
import { IconButton } from '../../ui/IconButton';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useActivityOverview } from '../activity/useActivityOverview';
import { useChat } from '../chat/chat';
import { setTasksMode, useTasksMode, type TasksMode } from './mode';
import { NewTaskSheet } from './NewTaskSheet';
import { TasksPane } from './TasksPane';
import { useTaskPage } from './useTasks';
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
  const mineTasks = useTaskPage('mine');
  useEffect(() => {
    if (params.mode !== 'tickets' && params.mode !== 'tasks') return;
    if (active) setTasksMode(active.id, params.mode);
    router.setParams({ mode: undefined });
  }, [params.mode, active, router]);
  const pick = (next: TasksMode) => {
    if (active) setTasksMode(active.id, next);
  };
  const add = () => setAdding(true);
  const switcher = agents ? (
    <View accessibilityRole="tablist" style={[styles.capsule, { backgroundColor: colors.surface2, borderColor: colors.line }]} testID="tasks-mode">
      {modes.map((value) => {
        const on = value === mode;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => pick(value)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.part, on && { backgroundColor: colors.surface, borderColor: colors.line }]}
            testID={`tasks-mode-${value}`}>
            <Text variant="button" numberOfLines={1} maxFontSizeMultiplier={1.3} tone={on ? 'ink' : 'inkSoft'}>
              {t(`tasks.mode.${value}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  ) : undefined;
  const header = (
    <TopAppBar
      title={t('tabs.tasks')}
      switcher={switcher}
      actions={
        <>
          {(short || split) && mode === 'tasks' ? <IconButton icon="add" label={t('tasks.new')} onPress={add} testID="activities-add-todo" /> : null}
          <SearchButton />
        </>
      }
    />
  );
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-tasks">
      {mode === 'tickets' ? <TicketsPane header={header} /> : <TasksPane mine={mine} header={header} />}
      {short || split || mode !== 'tasks' ? null : <Fab icon="add" label={t('tasks.new')} onPress={add} testID="activities-add-todo" />}
      {adding ? (
        <NewTaskSheet
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            void Promise.all([mine.refresh(), mineTasks.refresh()]);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  capsule: { flexDirection: 'row', alignSelf: 'flex-start', gap: 2, padding: 2, borderRadius: radius.pill, borderWidth: stroke.thin },
  part: { minHeight: 40, minWidth: 64, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, borderWidth: stroke.thin, borderColor: 'transparent' },
});
