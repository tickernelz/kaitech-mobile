import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useResource } from '../../../../api/resource';
import { useSession } from '../../../../auth/session';
import { space, useTheme } from '../../../../theme';
import { useErrorText } from '../../../../ui/Blocks';
import { Sheet, SheetItem } from '../../../../ui/Sheet';
import { Text } from '../../../../ui/Text';
import { readProgrammes } from '../../../discovery/programmes';
import { saveAsDocument } from '../../../reader/documents';
import { plainText } from '../../html';
import type { Message } from '../../types';

export function DocumentSheet({ message, onClose, onDone }: { message: Message; onClose: () => void; onDone: (text: string) => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const list = useResource('discovery.programmes', readProgrammes, 60_000);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const programmes = list.data ?? [];

  const save = async (programme: { id: number; name: string }) => {
    if (!active || saving !== null) return;
    setSaving(programme.id);
    setError(null);
    try {
      await saveAsDocument(active, programme.id, { author: message.author, text: plainText(message.body), at: message.date });
      onDone(t('document.done', { programme: programme.name }));
    } catch (failed) {
      setError(errorText(failed));
      setSaving(null);
    }
  };

  return (
    <Sheet title={t('document.title')} onClose={onClose} testID="document-sheet">
      {error ? (
        <Text variant="footnote" tone="danger" testID="document-error">
          {error}
        </Text>
      ) : null}
      {list.data === undefined && !list.error ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {list.data === undefined && list.error ? (
        <Text variant="callout" tone="inkSoft" testID="document-load-error">
          {errorText(list.error)}
        </Text>
      ) : null}
      {list.data && !programmes.length ? (
        <Text variant="callout" tone="inkSoft" testID="document-none">
          {t('document.none')}
        </Text>
      ) : null}
      {programmes.map((programme) => (
        <SheetItem
          key={programme.id}
          icon="docAdd"
          label={programme.name}
          disabled={saving !== null}
          onPress={() => void save(programme)}
          testID={`document-programme-${programme.id}`}
        />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space.lg },
});
