import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useFormatters } from '../../i18n';
import { useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { StateView } from '../../ui/Blocks';
import { PushHeader } from '../../ui/PushHeader';
import { parseServerDate } from '../discovery/dates';
import { DocumentReader } from './DocumentReader';
import { initialsOf, readDocument } from './documents';

export function DocumentScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const { date } = useFormatters();
  const shown = useResource(`reader.document.${id}`, (account) => readDocument(account, id));
  const data = shown.data;
  const at = data ? parseServerDate(data.changedAt) : null;
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="document-screen">
      <PushHeader title={data?.name ?? t('reader.document')} subtitle={data?.programmeName || undefined} />
      {!data ? (
        <StateView loading={!shown.error} error={shown.error} onRetry={() => void shown.refresh()} testID="document" />
      ) : (
        <DocumentReader
          title={data.name}
          byline={data.changedBy ? { initials: initialsOf(data.changedBy), seed: data.changedById, text: [data.changedBy, at ? t('reader.changed', { when: date(at) }) : ''].filter(Boolean).join(' · ') } : undefined}
          body={data.body || t('reader.emptyBody')}
          note={data.state === 'draft' ? { tone: 'warn', text: t('reader.draftNote') } : undefined}
          footer={
            active ? (
              <Button
                kind="secondary"
                label={t('reader.editOnWeb')}
                onPress={() => void Linking.openURL(`${active.origin}/odoo/ck.source.text/${id}`)}
                style={styles.fill}
                testID="document-web"
              />
            ) : undefined
          }
          testID="document-reader"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
