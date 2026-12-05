import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useSession } from '../../../../auth/session';
import { space, useTheme } from '../../../../theme';
import { useErrorText } from '../../../../ui/Blocks';
import { SearchField } from '../../../../ui/SearchField';
import { Sheet, SheetItem } from '../../../../ui/Sheet';
import { Text } from '../../../../ui/Text';
import { findDocuments, type FoundDocument } from '../../../reader/documents';

const settleMs = 300;

export function DocumentPicker({ onClose, onPick }: { onClose: () => void; onPick: (document: FoundDocument) => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<FoundDocument[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    const timer = setTimeout(() => {
      findDocuments(active, typed).then(
        (rows) => {
          if (!live) return;
          setFound(rows);
          setError(null);
        },
        (failed: unknown) => live && setError(failed),
      );
    }, typed ? settleMs : 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, typed]);

  return (
    <Sheet title={t('slash.docTitle')} onClose={onClose} testID="doc-picker">
      <SearchField label={t('slash.docSearch')} value={typed} onChangeText={setTyped} autoCorrect={false} testID="doc-picker-search" />
      {error ? (
        <Text variant="footnote" tone="danger" testID="doc-picker-error">
          {errorText(error)}
        </Text>
      ) : null}
      {found === null && !error ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {found && !found.length ? (
        <Text variant="callout" tone="inkSoft" testID="doc-picker-none">
          {t('slash.docNone')}
        </Text>
      ) : null}
      {(found ?? []).map((document) => (
        <SheetItem key={document.id} icon="doc" label={document.name} detail={document.programme} onPress={() => onPick(document)} testID={`doc-picker-${document.id}`} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space.lg },
});
