import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import type { LockFailure } from './api';
import { laneById, menuTrail, stepById, type FlowDoc, type Level, type Step } from './model';

export const levelLabels: Level[] = ['executive', 'detail', 'swimlane'];

const lockNotices = { not_approver: 'flow.notApprover', stale: 'flow.staleNotice', locked: 'flow.alreadyLocked', gone: 'flow.gone' } as const;

export function lockNoticeKey(kind: LockFailure) {
  return lockNotices[kind];
}

export type Signer = { name: string; role: string; date: string };

export function StepSheet({ doc, step, onClose, onLink }: { doc: FlowDoc; step: Step; onClose: () => void; onLink: (flow: number) => void }) {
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

export function FlowSteps({ doc, onPick }: { doc: FlowDoc; onPick: (id: number) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.listContent} testID="flow-steps">
      {doc.steps.map((item) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => onPick(item.id)} style={[styles.stepRow, { borderColor: colors.line }]} testID={`flow-step-${item.id}`}>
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
  );
}

export function LockSheet({ signer, onSigner, working, onConfirm, onClose }: { signer: Signer; onSigner: (next: Signer) => void; working: boolean; onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet
      title={t('flow.lockTitle')}
      onClose={onClose}
      testID="flow-lock-sheet"
      footer={<Button label={t('flow.lockConfirm')} busy={working} disabled={!signer.name.trim()} onPress={onConfirm} testID="flow-lock-confirm" />}>
      <Text variant="callout" tone="inkSoft">
        {t('flow.lockBody')}
      </Text>
      <View style={styles.signerFields}>
        <TextField label={t('flow.signerName')} value={signer.name} onChangeText={(name) => onSigner({ ...signer, name })} autoCapitalize="words" testID="flow-signer-name" />
        <TextField label={t('flow.signerRole')} value={signer.role} onChangeText={(role) => onSigner({ ...signer, role })} testID="flow-signer-role" />
        <TextField label={t('flow.signerDate')} value={signer.date} onChangeText={(date) => onSigner({ ...signer, date })} testID="flow-signer-date" />
      </View>
    </Sheet>
  );
}

export const flowSheet = StyleSheet.create({
  sheet: { position: 'absolute', left: space.md, right: space.md, bottom: space.md, borderRadius: radius.sheet, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
});

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  listContent: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.xs },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 56, paddingVertical: space.md, paddingHorizontal: space.md, borderBottomWidth: stroke.thin },
  emptySteps: { padding: space.xl, alignItems: 'center' },
  signerFields: { gap: space.md },
  sheet: flowSheet.sheet,
  sheetGrab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: space.xs },
  trail: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  explanation: { paddingTop: space.xs },
  links: { gap: space.xs, paddingTop: space.xs },
  link: { gap: 2 },
  linkTarget: { minHeight: 44, justifyContent: 'center' },
});
