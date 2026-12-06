import { randomUUID } from 'expo-crypto';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../auth/session';
import { useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { useChat } from '../chat/chat';
import { shareFile, type FileItem } from './api';
import { FileHead } from './FileHead';
import { useFileMeta } from './hooks';

const shownLimit = 40;

export function ShareSheet({ file, onClose, onShared }: { file: FileItem; onClose: () => void; onShared: (name: string) => void }) {
  const { t } = useTranslation();
  const { active } = useSession();
  const errorText = useErrorText();
  const meta = useFileMeta();
  const conversations = useChat((state) => state.conversations);
  const [typed, setTyped] = useState('');
  const [target, setTarget] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const keys = useRef(new Map<number, string>());
  const shown = useMemo(() => {
    const needle = typed.trim().toLowerCase();
    const open = conversations.filter((one) => !one.archived && !one.agent && !one.bot);
    return (needle ? open.filter((one) => one.name.toLowerCase().includes(needle)) : open).slice(0, shownLimit);
  }, [conversations, typed]);

  const send = async () => {
    if (!active || target === null) return;
    let key = keys.current.get(target);
    if (!key) {
      key = randomUUID();
      keys.current.set(target, key);
    }
    setBusy(true);
    setProblem(null);
    try {
      await shareFile(active, file.id, target, key);
      onShared(conversations.find((one) => one.id === target)?.name ?? '');
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t('files.shareTo')}
      onClose={onClose}
      testID="files-share"
      footer={
        <>
          {problem ? (
            <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="files-share-problem">
              {problem}
            </Text>
          ) : null}
          <Button label={t('files.shareSend')} disabled={target === null} busy={busy} onPress={() => void send()} testID="files-share-send" />
        </>
      }>
      <FileHead file={file} meta={meta(file)} />
      <SearchField label={t('files.findChat')} value={typed} onChangeText={setTyped} autoCorrect={false} testID="files-share-search" />
      {!shown.length ? (
        <Text variant="callout" tone="inkSoft" testID="files-share-none">
          {t('files.noChat')}
        </Text>
      ) : null}
      {shown.map((one) => (
        <SheetItem key={one.id} icon={one.type === 'chat' ? 'people' : 'hash'} label={one.name} selected={target === one.id} onPress={() => setTarget(one.id)} testID={`files-share-${one.id}`} />
      ))}
    </Sheet>
  );
}
