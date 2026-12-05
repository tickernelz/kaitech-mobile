import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useSession } from '../../auth/session';
import { space, useTheme } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem, SheetSection } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { moveFile, readFolders, type FileItem, type Folder, type Move } from './api';
import { FileHead } from './FileHead';
import { useFileMeta } from './hooks';

const settleMs = 300;

function sameMove(a: Move | null, b: Move | null): boolean {
  if (!a || !b) return a === b;
  if (a.place !== b.place) return false;
  return a.place === 'mine' || (b.place === 'project' && a.projectId === b.projectId);
}

export function currentMove(file: FileItem): Move | null {
  if (file.place.kind === 'mine') return { place: 'mine' };
  if (file.place.kind === 'project' && file.place.id) return { place: 'project', projectId: file.place.id };
  return null;
}

export function AccessSheet({ file, onClose, onMoved }: { file: FileItem; onClose: () => void; onMoved: (file: FileItem) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const meta = useFileMeta();
  const [typed, setTyped] = useState('');
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [loadFailed, setLoadFailed] = useState<unknown>(null);
  const now = currentMove(file);
  const [picked, setPicked] = useState<Move | null>(now);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const mayBeMine = !!active && file.createdBy?.id === active.userId;

  useEffect(() => {
    if (!active) return;
    let live = true;
    const timer = setTimeout(() => {
      readFolders(active, typed.trim()).then(
        (found) => {
          if (!live) return;
          setFolders(found);
          setLoadFailed(null);
        },
        (error: unknown) => live && setLoadFailed(error),
      );
    }, typed ? settleMs : 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, typed]);

  const save = async () => {
    if (!active || !picked || sameMove(picked, now)) return;
    setBusy(true);
    setProblem(null);
    try {
      onMoved(await moveFile(active, file.id, picked));
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t('files.changeAccess')}
      onClose={onClose}
      testID="files-access"
      footer={
        <>
          {problem ? (
            <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="files-access-problem">
              {problem}
            </Text>
          ) : null}
          <Button label={t('files.saveAccess')} disabled={!picked || sameMove(picked, now)} busy={busy} onPress={() => void save()} testID="files-access-save" />
        </>
      }>
      <FileHead file={file} meta={meta(file)} />
      <Text variant="callout" tone="inkSoft" style={styles.note}>
        {t('files.accessNote')}
      </Text>
      {mayBeMine ? (
        <SheetItem icon="lock" label={t('files.root.mine')} detail={t('files.onlyMe')} selected={picked?.place === 'mine'} onPress={() => setPicked({ place: 'mine' })} testID="files-access-mine" />
      ) : null}
      <SheetSection title={t('files.projects')} />
      <SearchField label={t('files.findProject')} value={typed} onChangeText={setTyped} autoCorrect={false} testID="files-access-search" />
      {loadFailed ? (
        <Text variant="footnote" tone="dangerInk" testID="files-access-error">
          {errorText(loadFailed)}
        </Text>
      ) : null}
      {folders === null && !loadFailed ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {folders && !folders.length ? (
        <Text variant="callout" tone="inkSoft" testID="files-access-none">
          {t('files.noFolders')}
        </Text>
      ) : null}
      {(folders ?? []).map((one) => (
        <SheetItem
          key={one.id}
          icon="folder"
          label={one.name}
          detail={t('files.count', { count: one.fileCount })}
          selected={picked?.place === 'project' && picked.projectId === one.id}
          onPress={() => setPicked({ place: 'project', projectId: one.id })}
          testID={`files-access-project-${one.id}`}
        />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { paddingBottom: space.sm },
  loading: { paddingVertical: space.lg },
});
