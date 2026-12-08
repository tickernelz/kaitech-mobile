import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ApiError, bearerHeaders } from '../../api/odoo';
import { useOnline } from '../../api/network';
import { useSession } from '../../auth/session';
import { downloadForOpening } from '../chat/files';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/icons';
import { PushHeader } from '../../ui/PushHeader';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { notify } from '../../ui/dialog';
import { Segmented, StateView } from '../../ui/Blocks';
import { exportName, exportPath, lock, unlock, versions } from './api';
import { FlowCanvas } from './FlowCanvas';
import { answeredOn, flowName, mayLock, mayUnlock, stepById, type Level, type Version } from './model';
import { flowSheet, FlowSteps, levelLabels, LockSheet, lockNoticeKey, StepSheet } from './FlowView';
import { askHref } from './ask';
import { update } from '../../api/resource';
import { useFlowDoc, useFlowRealtime } from './useFlow';

export function FlowScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const programme = Number(params.id) > 0 ? Number(params.id) : null;
  const online = useOnline();
  const flow = useFlowDoc(id);
  const doc = flow.data;
  const [level, setLevel] = useState<Level>('executive');
  const [mode, setMode] = useState<'canvas' | 'list'>('canvas');
  const [picked, setPicked] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const [sheet, setSheet] = useState<'lock' | 'versions' | null>(null);
  const [signer, setSigner] = useState({ name: '', role: '', date: answeredOn(new Date()) });
  const [sealed, setSealed] = useState<Version[] | null>(null);
  const [working, setWorking] = useState(false);
  useFlowRealtime(id, flow.refresh, doc?.flow.version ?? 0);
  const step = doc ? stepById(doc, picked) : null;

  const share = async () => {
    if (!active || !doc) return;
    setSharing(true);
    try {
      const headers = await bearerHeaders(active);
      const local = await downloadForOpening({ accountId: active.id, attachmentId: -doc.flow.id, checksum: String(doc.flow.version) }, `${active.origin}${exportPath(doc.flow.id)}`, exportName(doc), headers, true);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(local.uri, { mimeType: 'application/pdf', dialogTitle: exportName(doc) });
      else notify(t('flow.shareUnavailable'));
    } catch (error) {
      notify(error instanceof ApiError && error.detail ? error.detail : t('flow.exportFailed'));
    } finally {
      setSharing(false);
    }
  };

  const seal = async () => {
    if (!doc || !active) return;
    setWorking(true);
    try {
      const answer = await lock(active, doc.flow.id, doc.flow.version, signer);
      if (answer.kind === 'ok') {
        if (flow.key) update(flow.key, () => answer.doc);
        setSheet(null);
        return;
      }
      notify(t(lockNoticeKey(answer.kind)));
      if (answer.kind !== 'not_approver') void flow.refresh();
    } catch {
      notify(t('flow.offlineNotice'));
    } finally {
      setWorking(false);
    }
  };

  const open = async () => {
    if (!doc || !active) return;
    setWorking(true);
    try {
      const answer = await unlock(active, doc.flow.id, doc.flow.version);
      if (answer.kind === 'ok') {
        if (flow.key) update(flow.key, () => answer.doc);
        return;
      }
      notify(t(lockNoticeKey(answer.kind)));
    } catch {
      notify(t('flow.offlineNotice'));
    } finally {
      setWorking(false);
    }
  };

  const showVersions = async () => {
    if (!doc || !active) return;
    setSheet('versions');
    try {
      setSealed(await versions(active, doc.flow.id));
    } catch {
      notify(t('flow.offlineNotice'));
    }
  };

  return (
    <Screen
      testID="flow-screen"
      header={
        <PushHeader
          title={doc ? flowName(doc.flow) : t('flow.title')}
          subtitle={doc ? [t(`flow.status.${doc.flow.status}` as never), doc.flow.reference].filter(Boolean).join(' · ') : undefined}
          actions={
            doc ? (
              <View style={styles.headerActions}>
                {doc.flow.may.edit && doc.flow.status !== 'locked' ? (
                  <Button
                    kind="plain"
                    label={t('flow.edit')}
                    onPress={() => router.push({ pathname: '/program/[id]/flow/[flow]/edit', params: { id: params.id ?? '0', flow: String(doc.flow.id) } })}
                    testID="flow-edit"
                  />
                ) : null}
                <Button kind="plain" label={t('flow.share')} busy={sharing} onPress={() => void share()} testID="flow-share" />
              </View>
            ) : undefined
          }
        />
      }>
      {!doc ? (
        <StateView offline={!online && !flow.error} loading={flow.loading || !flow.error} error={flow.error} onRetry={() => void flow.refresh()} testID="flow" />
      ) : (
        <View style={styles.fill}>
          {doc.flow.locked ? (
            <View style={[styles.locked, { backgroundColor: colors.okBand, borderColor: colors.line }]} testID="flow-locked">
              <Icon name="lock" size={16} color={colors.okInk} />
              <Text variant="footnote" style={{ color: colors.okInk }}>
                {t('flow.lockedBanner', { name: doc.flow.locked.by, date: doc.flow.locked.on })}
              </Text>
            </View>
          ) : null}
          <View style={styles.controls}>
            <Segmented options={levelLabels.map((item) => ({ value: item, label: t(`flow.level.${item}` as never) }))} value={level} onChange={setLevel} testID="flow-level" />
            <Segmented options={[{ value: 'canvas', label: t('flow.canvas') }, { value: 'list', label: t('flow.list') }]} value={mode} onChange={setMode} testID="flow-mode" />
          </View>
          {mode === 'canvas' ? (
            <FlowCanvas doc={doc} level={level} selectedId={picked} onSelect={(next) => setPicked(next.id)} testID="flow-canvas" />
          ) : (
            <FlowSteps doc={doc} onPick={setPicked} />
          )}
          <View style={styles.footActions}>
            {programme !== null ? (
              <Button kind="secondary" icon="bot" label={t('flow.askKaiBot')} onPress={() => router.push(askHref(programme, doc.flow, t))} testID="flow-ask" />
            ) : null}
            {mayLock(doc) ? (
              <Button kind="secondary" label={t('flow.lock')} onPress={() => setSheet('lock')} testID="flow-lock" />
            ) : null}
            {mayUnlock(doc) ? (
              <Button kind="danger" label={t('flow.unlock')} busy={working} onPress={() => void open()} testID="flow-unlock" />
            ) : null}
            <Button kind="plain" label={t('flow.versions')} onPress={() => void showVersions()} testID="flow-versions" />
          </View>
          {doc.flow.may.edit === false && doc.flow.status !== 'locked' ? (
            <Text variant="footnote" tone="inkSoft" style={styles.note}>
              {t('flow.readOnly')}
            </Text>
          ) : null}
        </View>
      )}
      {step && doc ? <StepSheet doc={doc} step={step} onClose={() => setPicked(null)} onLink={() => notify(t('flow.openFlowHint'))} /> : null}
      {sheet === 'lock' && doc ? (
        <LockSheet signer={signer} onSigner={setSigner} working={working} onConfirm={() => void seal()} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'versions' ? (
        <View style={[flowSheet.sheet, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="flow-versions-sheet">
          <Text variant="headline">{t('flow.versions')}</Text>
          <ScrollView style={styles.fields}>
            {(sealed ?? []).map((entry) => (
              <View key={entry.version} style={[styles.versionRow, { borderColor: colors.line }]} testID={`flow-version-${entry.version}`}>
                <Text variant="callout">{t('flow.versionLine', { version: entry.version, state: t(`flow.status.${entry.state}` as never) })}</Text>
                <Text variant="footnote" tone="inkSoft">
                  {[entry.by, entry.at, entry.summary].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ))}
            {sealed && sealed.length === 0 ? (
              <Text variant="callout" tone="inkSoft">
                {t('flow.noVersions')}
              </Text>
            ) : null}
          </ScrollView>
          <Button kind="secondary" label={t('flow.close')} onPress={() => setSheet(null)} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  controls: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.sm },
  locked: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginBottom: space.sm, paddingHorizontal: space.md, minHeight: 44, borderRadius: radius.md, borderWidth: stroke.thin },
  note: { paddingHorizontal: space.lg, paddingBottom: space.md },
  footActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  fields: { flexGrow: 0, maxHeight: 320 },
  versionRow: { gap: 2, paddingVertical: space.sm, borderBottomWidth: stroke.thin },
});
