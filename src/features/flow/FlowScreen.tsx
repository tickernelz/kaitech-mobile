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
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { notify } from '../../ui/dialog';
import { Segmented, StateView } from '../discovery/ui';
import { exportName, exportPath } from './api';
import { FlowCanvas } from './FlowCanvas';
import { laneById, menuTrail, stepById, type FlowDoc, type Level, type Step } from './model';
import { useFlowDoc, useFlowRealtime } from './useFlow';

const levelLabels: Level[] = ['executive', 'detail', 'swimlane'];

function StepSheet({ doc, step, onClose, onLink }: { doc: FlowDoc; step: Step; onClose: () => void; onLink: (flow: number) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lane = laneById(doc, step.laneId);
  const trail = menuTrail(step.menuPath);
  return (
    <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="flow-step-sheet">
      <View style={[styles.sheetGrab, { backgroundColor: colors.lineStrong }]} />
      <Text variant="headline">{step.text || t(`flow.kind.${step.kind}` as never)}</Text>
      <Text variant="footnote" tone="inkSoft">
        {[step.no === null ? null : `${step.no}`, lane?.name, step.system ? step.systemName || step.system : null].filter(Boolean).join(' · ')}
      </Text>
      {trail.length ? (
        <View style={styles.trail}>
          <Icon name="compass" size={16} color={colors.inkSoft} />
          <Text variant="callout" tone="inkSoft" style={styles.grow}>
            {trail.join(' / ')}
          </Text>
        </View>
      ) : null}
      <Text variant="callout" style={styles.explanation}>
        {step.explanation || t('flow.noExplanation')}
      </Text>
      {step.links.length ? (
        <View style={styles.links}>
          <Text variant="label" tone="inkSoft">
            {t('flow.links')}
          </Text>
          {step.links.map((link) => {
            const target = stepById(doc, link.toStep);
            return (
              <View key={link.id} style={styles.link}>
                <Text variant="footnote" tone="inkSoft">
                  {link.label || t(`flow.linkKind.${link.kind}` as never)}
                </Text>
                {link.toFlow !== null ? (
                  <Pressable accessibilityRole="button" onPress={() => onLink(link.toFlow as number)} style={styles.linkTarget}>
                    <Text variant="callout" tone="link">
                      {t('flow.openFlow', { id: link.toFlow })}
                    </Text>
                  </Pressable>
                ) : (
                  <Text variant="callout">{target ? target.text : t('flow.stepGone')}</Text>
                )}
              </View>
            );
          })}
        </View>
      ) : null}
      <Button kind="secondary" label={t('flow.close')} onPress={onClose} testID="flow-step-close" />
    </View>
  );
}

export function FlowScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const online = useOnline();
  const flow = useFlowDoc(id);
  const doc = flow.data;
  const [level, setLevel] = useState<Level>('executive');
  const [mode, setMode] = useState<'canvas' | 'list'>('canvas');
  const [picked, setPicked] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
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

  return (
    <Screen
      testID="flow-screen"
      header={
        <PushHeader
          title={doc ? (doc.flow.code ? `${doc.flow.code} · ${doc.flow.title}` : doc.flow.title) : t('flow.title')}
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
            <ScrollView contentContainerStyle={styles.listContent} testID="flow-steps">
              {doc.steps.map((item) => (
                <Pressable key={item.id} accessibilityRole="button" onPress={() => setPicked(item.id)} style={[styles.stepRow, { borderColor: colors.line }]} testID={`flow-step-${item.id}`}>
                  <Text variant="label" tone="inkSoft">
                    {item.no === null ? '' : String(item.no)}
                  </Text>
                  <View style={styles.grow}>
                    <Text variant="body">{item.text}</Text>
                    <Text variant="footnote" tone="inkSoft">
                      {[laneById(doc, item.laneId)?.name, t(`flow.kind.${item.kind}` as never), item.system ? item.systemName || item.system : null].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              ))}
              {doc.steps.length === 0 ? (
                <View style={styles.emptySteps}>
                  <Text variant="callout" tone="inkSoft">
                    {t('flow.emptySteps')}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          )}
          {doc.flow.may.edit === false && doc.flow.status !== 'locked' ? (
            <Text variant="footnote" tone="inkSoft" style={styles.note}>
              {t('flow.readOnly')}
            </Text>
          ) : null}
        </View>
      )}
      {step && doc ? <StepSheet doc={doc} step={step} onClose={() => setPicked(null)} onLink={() => notify(t('flow.openFlowHint'))} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, gap: 2 },
  controls: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.sm },
  locked: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginBottom: space.sm, paddingHorizontal: space.md, minHeight: 44, borderRadius: radius.md, borderWidth: stroke.thin },
  listContent: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.xs },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 56, paddingVertical: space.md, paddingHorizontal: space.md, borderBottomWidth: stroke.thin },
  emptySteps: { padding: space.xl, alignItems: 'center' },
  note: { paddingHorizontal: space.lg, paddingBottom: space.md },
  sheet: { position: 'absolute', left: space.md, right: space.md, bottom: space.md, borderRadius: radius.sheet, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
  sheetGrab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: space.xs },
  trail: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  explanation: { paddingTop: space.xs },
  links: { gap: space.xs, paddingTop: space.xs },
  link: { gap: 2 },
  linkTarget: { minHeight: 44, justifyContent: 'center' },
});
