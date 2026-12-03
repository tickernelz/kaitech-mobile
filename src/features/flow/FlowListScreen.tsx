import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useOnline } from '../../api/network';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Row, Section } from '../../ui/List';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { prompt, notify } from '../../ui/dialog';
import { Chip, StateView, useErrorText } from '../discovery/ui';
import { ApiError } from '../../api/odoo';
import { create, streams } from './api';
import type { FlowRow, FlowStatus, Stream } from './model';

const statusTone: Record<FlowStatus, 'neutral' | 'info' | 'ok'> = { draft: 'neutral', explained: 'info', locked: 'ok' };

function lockedDetail(row: FlowRow, t: TFunction): string {
  const parts = [t(`flow.status.${row.status}` as never), `${row.stepCount} ${t('flow.steps')}`];
  if (row.lockedBy) parts.push(t('flow.lockedBy', { name: row.lockedBy, date: row.lockedOn ?? '' }));
  return parts.join(' · ');
}

export function FlowListScreen({ programme }: { programme: number | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { active } = useSession();
  const online = useOnline();
  const errorText = useErrorText();
  const list = useResource(programme === null ? 'flow.streams.all' : `flow.streams.${programme}`, (account) => streams(account));
  const data = list.data;
  const shown: Stream[] = (data?.streams ?? []).filter((stream) => programme === null || stream.programmeId === programme);
  const open = (row: FlowRow) => router.push({ pathname: '/program/[id]/flow/[flow]', params: { id: String(programme ?? 0), flow: String(row.id) } });
  const add = async () => {
    if (!active || !data?.may.create) return;
    const code = await prompt({ title: t('flow.newTitle'), input: { label: t('flow.newCode'), placeholder: 'TD-17' }, confirm: t('flow.newConfirm'), cancel: t('flow.cancel') });
    if (!code) return;
    const title = await prompt({ title: t('flow.newTitle'), input: { label: t('flow.newName'), placeholder: t('flow.newNameHint') }, confirm: t('flow.newConfirm'), cancel: t('flow.cancel') });
    if (!title) return;
    try {
      const doc = await create(active, programme ?? 0, code, title);
      router.replace({ pathname: '/program/[id]/flow/[flow]', params: { id: String(programme ?? 0), flow: String(doc.flow.id) } });
    } catch (error) {
      notify(error instanceof ApiError && error.detail ? error.detail : errorText(error));
    }
  };
  return (
    <Screen testID="flow-list" header={<PushHeader title={t('flow.title')} subtitle={programme === null ? undefined : t('flow.subtitle')} />}>
      {!data ? (
        <StateView offline={!online && !list.error} loading={list.loading || !list.error} error={list.error} onRetry={() => void list.refresh()} testID="flow-list" />
      ) : shown.length === 0 ? (
        <StateView empty={{ title: t('flow.emptyTitle'), body: t('flow.emptyBody'), icon: 'steps' }} testID="flow-list" />
      ) : (
        <ScrollView contentContainerStyle={styles.content} refreshControl={<Refresh onRefresh={list.refresh} />}>
          {shown.map((stream) => (
            <View key={stream.id} style={styles.stream}>
              <View style={styles.streamHead}>
                <Text variant="headline">{stream.name}</Text>
                <Text variant="footnote" tone="inkSoft">
                  {`${stream.flows.length} ${t('flow.flows')}`}
                </Text>
              </View>
              <Section>
                {stream.flows.map((row) => (
                  <Row
                    key={row.id}
                    title={`${row.code ? row.code + ' · ' : ''}${row.title || t('flow.untitled')}`}
                    detail={lockedDetail(row, t)}
                    trailing={<Chip label={t(`flow.status.${row.status}` as never)} tone={statusTone[row.status]} />}
                    onPress={() => open(row)}
                    testID={`flow-row-${row.id}`}
                  />
                ))}
              </Section>
            </View>
          ))}
        </ScrollView>
      )}
      {data?.may.create ? (
        <View style={[styles.action, { borderTopColor: colors.line }]}>
          <Button label={t('flow.newAction')} onPress={() => void add()} testID="flow-new" />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xxl, gap: space.lg },
  stream: { gap: space.sm },
  streamHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm },
  action: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, borderTopWidth: stroke.hairline },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
});
