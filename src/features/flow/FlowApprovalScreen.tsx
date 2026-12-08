import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useOnline } from '../../api/network';
import { update } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Segmented, StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { notify } from '../../ui/dialog';
import { Icon } from '../../ui/icons';
import { PushHeader } from '../../ui/PushHeader';
import { Screen } from '../../ui/Screen';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { lock } from './api';
import { FlowCanvas } from './FlowCanvas';
import { FlowSteps, levelLabels, lockNoticeKey, StepSheet, type Signer } from './FlowView';
import { answeredOn, mayLock, stepById, type FlowDoc, type Level } from './model';
import { useAwaitingFlows, useFlowDoc } from './useFlow';

function LockedBanner({ doc }: { doc: FlowDoc }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!doc.flow.locked) return null;
  return (
    <View style={[styles.banner, { backgroundColor: colors.okBand, borderColor: colors.line }]} testID="flow-approval-locked">
      <Icon name="lock" size={16} color={colors.okInk} />
      <Text variant="footnote" style={[styles.grow, { color: colors.okInk }]}>
        {t('flow.lockedBanner', { name: doc.flow.locked.by, date: doc.flow.locked.on })}
      </Text>
    </View>
  );
}

function SignSheet({ signer, working, onConfirm, onClose }: { signer: Signer; working: boolean; onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lines: [string, string][] = [
    [t('flow.signerName'), signer.name],
    [t('flow.signerRole'), signer.role],
    [t('flow.signerDate'), signer.date],
  ];
  return (
    <Sheet title={t('flow.lockTitle')} onClose={onClose} testID="flow-approval-sheet" footer={<Button label={t('flow.lockConfirm')} busy={working} onPress={onConfirm} testID="flow-approval-confirm" />}>
      <Text variant="callout" tone="inkSoft">
        {t('flow.approval.signBody')}
      </Text>
      <View style={[styles.signer, { borderColor: colors.line }]}>
        {lines
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <View key={label} style={styles.signerLine}>
              <Text variant="footnote" tone="inkSoft">
                {label}
              </Text>
              <Text variant="body">{value}</Text>
            </View>
          ))}
      </View>
    </Sheet>
  );
}

export function FlowApprovalScreen({ id }: { id: number | undefined }) {
  const { t } = useTranslation();
  const { active } = useSession();
  const router = useRouter();
  const online = useOnline();
  const flow = useFlowDoc(id ?? null);
  const awaiting = useAwaitingFlows();
  const doc = flow.data;
  const entry = awaiting.data?.find((item) => item.id === id);
  const [level, setLevel] = useState<Level>('executive');
  const [mode, setMode] = useState<'canvas' | 'list'>('canvas');
  const [picked, setPicked] = useState<number | null>(null);
  const [signer, setSigner] = useState<Signer | null>(null);
  const [working, setWorking] = useState(false);
  const [sealedHere, setSealedHere] = useState(false);
  const refreshFlow = flow.refresh;
  const refreshAwaiting = awaiting.refresh;
  const refresh = useCallback(() => Promise.all([refreshFlow(), refreshAwaiting()]).then(() => undefined), [refreshFlow, refreshAwaiting]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  const error = flow.error ?? awaiting.error;
  const ready = id === undefined || (doc !== undefined && awaiting.data !== undefined);
  const waiting = doc !== undefined && entry !== undefined && mayLock(doc);
  const shown = waiting || (sealedHere && doc?.flow.status === 'locked');
  const step = doc && shown ? stepById(doc, picked) : null;

  const ask = () => {
    if (!entry) return;
    setSigner({ name: entry.signer.name || active?.name || '', role: entry.signer.role, date: answeredOn(new Date()) });
  };

  const seal = async () => {
    if (!doc || !active || !signer) return;
    setWorking(true);
    try {
      const answer = await lock(active, doc.flow.id, doc.flow.version, signer);
      setSigner(null);
      if (answer.kind === 'ok') {
        if (flow.key) update(flow.key, () => answer.doc);
        setSealedHere(true);
        notify(t('flow.approval.done'));
        void refreshAwaiting();
        return;
      }
      notify(t(lockNoticeKey(answer.kind)));
      if (answer.kind === 'gone') {
        void refreshAwaiting();
        if (router.canGoBack()) router.back();
        else router.replace('/home');
      } else void refresh();
    } catch {
      notify(t('flow.offlineNotice'));
    } finally {
      setWorking(false);
    }
  };

  const title = doc && shown ? (doc.flow.code ? `${doc.flow.code} · ${doc.flow.title}` : doc.flow.title) : t('flow.approval.title');
  return (
    <Screen testID="flow-approval" header={<PushHeader title={title} subtitle={doc && shown ? t(`flow.status.${doc.flow.status}` as never) : undefined} fallback="/home" />}>
      {!ready ? (
        <StateView offline={!online && !error} loading={!error} error={error} onRetry={() => void refresh()} testID="flow-approval" />
      ) : !shown || !doc ? (
        <StateView
          empty={
            doc?.flow.locked
              ? { title: t('flow.approval.lockedTitle'), body: t('flow.lockedBanner', { name: doc.flow.locked.by, date: doc.flow.locked.on }), icon: 'lock' }
              : { title: t('flow.approval.notWaitingTitle'), body: t('flow.approval.notWaitingBody'), icon: 'lock' }
          }
          testID="flow-approval-closed"
        />
      ) : (
        <View style={styles.fill}>
          <LockedBanner doc={doc} />
          <View style={styles.controls}>
            <Segmented options={levelLabels.map((item) => ({ value: item, label: t(`flow.level.${item}` as never) }))} value={level} onChange={setLevel} testID="flow-level" />
            <Segmented options={[{ value: 'canvas', label: t('flow.canvas') }, { value: 'list', label: t('flow.list') }]} value={mode} onChange={setMode} testID="flow-mode" />
          </View>
          {mode === 'canvas' ? <FlowCanvas doc={doc} level={level} selectedId={picked} onSelect={(next) => setPicked(next.id)} testID="flow-canvas" /> : <FlowSteps doc={doc} onPick={setPicked} />}
          {waiting ? (
            <View style={styles.foot}>
              <Text variant="footnote" tone="inkSoft">
                {t('flow.approval.hint')}
              </Text>
              <Button label={t('flow.lock')} icon="lock" onPress={ask} testID="flow-approval-lock" />
            </View>
          ) : null}
        </View>
      )}
      {step && doc ? <StepSheet doc={doc} step={step} onClose={() => setPicked(null)} onLink={() => notify(t('flow.openFlowHint'))} /> : null}
      {signer ? <SignSheet signer={signer} working={working} onConfirm={() => void seal()} onClose={() => setSigner(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1 },
  controls: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.sm },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginBottom: space.sm, paddingHorizontal: space.md, minHeight: 44, borderRadius: radius.md, borderWidth: stroke.thin },
  foot: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
  signer: { borderWidth: stroke.thin, borderRadius: radius.card, padding: space.md, gap: space.sm },
  signerLine: { gap: 2 },
});
