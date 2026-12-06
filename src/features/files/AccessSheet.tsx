import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSession } from '../../auth/session';
import { space, useTheme } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem, SheetSection } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { moveFile, placeOf, readFolders, readTasks, samePlace, type FileItem, type Folder, type Place, type TaskPlace } from './api';
import { FileHead } from './FileHead';
import { useFileMeta } from './hooks';

const settleMs = 300;

function useSettled<T>(load: (() => Promise<T>) | null, typed: string): { data: T | null; error: unknown } {
  const [state, setState] = useState<{ data: T | null; error: unknown }>({ data: null, error: null });
  useEffect(() => {
    if (!load) return;
    let live = true;
    const timer = setTimeout(
      () => {
        load().then(
          (data) => {
            if (live) setState({ data, error: null });
          },
          (error: unknown) => {
            if (live) setState((current) => ({ data: current.data, error }));
          },
        );
      },
      typed ? settleMs : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [load, typed]);
  return state;
}

function Tasks({ project, picked, onPick }: { project: Folder; picked: Place | null; onPick: (place: Place) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const [load] = useState(() => (active ? () => readTasks(active, project.id) : null));
  const tasks = useSettled<TaskPlace[]>(load, '');
  return (
    <View style={styles.tasks} testID={`files-place-tasks-${project.id}`}>
      {tasks.error ? (
        <Text variant="footnote" tone="dangerInk">
          {errorText(tasks.error)}
        </Text>
      ) : null}
      {tasks.data === null && !tasks.error ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {tasks.data && !tasks.data.length ? (
        <Text variant="footnote" tone="inkSoft" style={styles.none}>
          {t('files.noTasks')}
        </Text>
      ) : null}
      {(tasks.data ?? []).map((task) => (
        <SheetItem key={task.id} icon="task" label={task.name} selected={picked?.place === 'task' && picked.taskId === task.id} onPress={() => onPick({ place: 'task', taskId: task.id })} testID={`files-place-task-${task.id}`} />
      ))}
    </View>
  );
}

function ProjectChoice({ project, picked, open, onOpen, onPick }: { project: Folder; picked: Place | null; open: boolean; onOpen: () => void; onPick: (place: Place) => void }) {
  const { t } = useTranslation();
  return (
    <>
      <SheetItem
        icon="folder"
        label={project.name}
        detail={t('files.projectWhole', { count: project.fileCount })}
        selected={picked?.place === 'project' && picked.projectId === project.id}
        onPress={() => {
          onPick({ place: 'project', projectId: project.id });
          onOpen();
        }}
        testID={`files-place-project-${project.id}`}
      />
      {open ? <Tasks project={project} picked={picked} onPick={onPick} /> : null}
    </>
  );
}

export function PlaceSheet({
  file,
  project,
  onClose,
  onMoved,
  onUploadTo,
}: {
  file?: FileItem;
  project?: Folder;
  onClose: () => void;
  onMoved?: (file: FileItem) => void;
  onUploadTo?: (place: Place) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const meta = useFileMeta();
  const [typed, setTyped] = useState('');
  const now = file ? placeOf(file) : null;
  const [picked, setPicked] = useState<Place | null>(project ? { place: 'project', projectId: project.id } : now);
  const [opened, setOpened] = useState<number | null>(project?.id ?? (file?.project?.id ?? null));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [load, setLoad] = useState<(() => Promise<Folder[]>) | null>(() => (active && !project ? () => readFolders(active) : null));
  const folders = useSettled<Folder[]>(load, typed);
  const mayBeMine = !!file && !!active && file.createdBy?.id === active.userId;
  const unchanged = !picked || samePlace(picked, now);

  const search = (text: string) => {
    setTyped(text);
    if (active) setLoad(() => () => readFolders(active, text.trim()));
  };

  const save = async () => {
    if (!picked) return;
    if (onUploadTo) {
      onUploadTo(picked);
      return;
    }
    if (!active || !file || unchanged) return;
    setBusy(true);
    setProblem(null);
    try {
      onMoved?.(await moveFile(active, file.id, picked));
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={file ? t('files.changeAccess') : t('files.uploadTo')}
      onClose={onClose}
      testID="files-access"
      footer={
        <>
          {problem ? (
            <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="files-access-problem">
              {problem}
            </Text>
          ) : null}
          <Button
            label={file ? t('files.saveAccess') : t('files.chooseFile')}
            disabled={file ? unchanged : !picked}
            busy={busy}
            onPress={() => void save()}
            testID="files-access-save"
          />
        </>
      }>
      {file ? <FileHead file={file} meta={meta(file)} /> : null}
      <Text variant="callout" tone="inkSoft" style={styles.note}>
        {t(file ? 'files.accessNote' : 'files.uploadNote')}
      </Text>
      {mayBeMine ? <SheetItem icon="lock" label={t('files.root.mine')} detail={t('files.onlyMe')} selected={picked?.place === 'mine'} onPress={() => setPicked({ place: 'mine' })} testID="files-access-mine" /> : null}
      {project ? (
        <ProjectChoice project={project} picked={picked} open onOpen={() => undefined} onPick={setPicked} />
      ) : (
        <>
          <SheetSection title={t('files.projects')} />
          <SearchField label={t('files.findProject')} value={typed} onChangeText={search} autoCorrect={false} testID="files-access-search" />
          {folders.error ? (
            <Text variant="footnote" tone="dangerInk" testID="files-access-error">
              {errorText(folders.error)}
            </Text>
          ) : null}
          {folders.data === null && !folders.error ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
          {folders.data && !folders.data.length ? (
            <Text variant="callout" tone="inkSoft" testID="files-access-none">
              {t('files.noFolders')}
            </Text>
          ) : null}
          {(folders.data ?? []).map((one) => (
            <ProjectChoice key={one.id} project={one} picked={picked} open={opened === one.id} onOpen={() => setOpened(one.id)} onPick={setPicked} />
          ))}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { paddingBottom: space.sm },
  loading: { paddingVertical: space.lg },
  tasks: { paddingLeft: space.xl },
  none: { paddingHorizontal: space.sm, paddingVertical: space.sm },
});
