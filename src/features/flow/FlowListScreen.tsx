import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useOnline } from '../../api/network';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { useAlive } from '../../ui/useAlive';
import { Row, Section } from '../../ui/List';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { choose, prompt, notify } from '../../ui/dialog';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { ApiError } from '../../api/odoo';
import { create, importFrom, streams } from './api';
import { useFlowListRealtime } from './useFlow';
import { documentsOf, importBytes, importPlan, importSignature, type ImportPick } from './import';
import { dropFile, localFile } from '../chat/files';
import { AppError } from '../../auth/errors';
import { pickAttachments, type AttachSource } from '../chat/ui/attach';
import type { FlowRow, FlowStatus, Stream } from './model';

const statusTone: Record<FlowStatus, 'neutral' | 'info' | 'ok'> = { draft: 'neutral', explained: 'info', locked: 'ok' };

function lockedDetail(row: FlowRow, t: TFunction): string {
  const parts = [t(`flow.status.${row.status}` as never), `${row.stepCount} ${t('flow.steps')}`];
  if (row.status === 'locked' && row.lockedBy) parts.push(row.lockedOn ? t('flow.lockedBy', { name: row.lockedBy, date: row.lockedOn }) : t('flow.lockedByUndated', { name: row.lockedBy }));
  return parts.join(' · ');
}

export function FlowListScreen({ programme }: { programme: number | null }) {
  const { t } = useTranslation();
  const { t: chat } = useTranslation('chat');
  const [importing, setImporting] = useState(false);
  const pending = useRef<{ signature: string; key: string } | null>(null);
  const router = useRouter();
  const alive = useAlive();
  const { colors } = useTheme();
  const { active } = useSession();
  const online = useOnline();
  const errorText = useErrorText();
  const list = useResource(programme === null ? 'flow.streams.all' : `flow.streams.${programme}`, (account) => streams(account));
  useFlowListRealtime(programme, list.refresh);
  const data = list.data;
  const shown: Stream[] = (data?.streams ?? []).filter((stream) => programme === null || stream.programmeId === programme);
  const open = (row: FlowRow, owner: number | null) => router.push({ pathname: '/program/[id]/flow/[flow]', params: { id: String(owner ?? 0), flow: String(row.id) } });
  const importFlow = async () => {
    if (!active || !data?.may.create || programme === null) return;
    const source = await choose({
      title: t('flow.importTitle'),
      body: t('flow.importBody'),
      choices: [
        { key: 'files', label: t('flow.importFiles') },
        { key: 'photos', label: t('flow.importPhotos') },
        { key: 'camera', label: t('flow.importCamera') },
      ],
      cancel: t('flow.cancel'),
      icon: 'cloudUpload',
      testID: 'flow-import-source',
    });
    if (!source) return;
    const picks = await pickAttachments(source as AttachSource, chat, importBytes, (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`);
    try {
      const plan = importPlan(picks as ImportPick[]);
      if (plan.problem) {
        notify(t(`flow.importProblem.${plan.problem}` as never));
        return;
      }
      if (plan.refused.length) notify(t('flow.importLeftOut', { names: plan.refused.map((pick) => pick.name).join(', ') }));
      const signature = `${programme}#${importSignature(plan.kept)}`;
      if (pending.current?.signature !== signature) pending.current = { signature, key: randomUUID() };
      setImporting(true);
      const documents = await documentsOf(plan.kept, async (uri) => localFile(uri).base64());
      const answer = await importFrom(active, programme, documents, pending.current.key);
      pending.current = null;
      const first = answer.flows[0];
      if (first && alive()) router.push({ pathname: '/program/[id]/flow/[flow]', params: { id: String(programme), flow: String(first.id) } });
      else notify(t('flow.importNothing'));
      if (answer.warnings.length) notify(answer.warnings.slice(0, 2).join(' · '));
    } catch (error) {
      if (!(error instanceof AppError && error.code === 'network')) pending.current = null;
      notify(error instanceof ApiError && error.detail ? error.detail : errorText(error));
    } finally {
      picks.forEach((pick) => dropFile(pick.uri));
      setImporting(false);
    }
  };

  const add = async () => {
    if (!active || !data?.may.create || programme === null) return;
    const code = await prompt({ title: t('flow.newTitle'), input: { label: t('flow.newCode'), placeholder: 'TD-17' }, confirm: t('flow.newConfirm'), cancel: t('flow.cancel') });
    if (!code) return;
    const title = await prompt({ title: t('flow.newTitle'), input: { label: t('flow.newName'), placeholder: t('flow.newNameHint') }, confirm: t('flow.newConfirm'), cancel: t('flow.cancel') });
    if (!title) return;
    try {
      const doc = await create(active, programme, code, title);
      if (!alive()) return;
      router.replace({ pathname: '/program/[id]/flow/[flow]', params: { id: String(programme), flow: String(doc.flow.id) } });
    } catch (error) {
      notify(error instanceof ApiError && error.detail ? error.detail : errorText(error));
    }
  };
  return (
    <Screen testID="flow-list" header={<PushHeader title={t('flow.title')} subtitle={programme === null ? t('flow.subtitleAll') : t('flow.subtitle')} />}>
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
                    onPress={() => open(row, stream.programmeId ?? programme)}
                    testID={`flow-row-${row.id}`}
                  />
                ))}
              </Section>
            </View>
          ))}
        </ScrollView>
      )}
      {data?.may.create && programme !== null ? (
        <View style={[styles.action, { borderTopColor: colors.line }]}>
          <Button kind="secondary" label={t('flow.importAction')} busy={importing} onPress={() => void importFlow()} testID="flow-import" />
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
  action: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, borderTopWidth: stroke.hairline },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
});
