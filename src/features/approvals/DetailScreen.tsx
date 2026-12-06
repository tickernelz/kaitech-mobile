import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { initials } from '../../screens/initials';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { inform, prompt } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { Avatar } from '../chat/ui/Avatar';
import { decide, detailPath, readDetail, reasonLimit, type ApprovalDetail, type Step, type Verdict } from './api';
import { rowView, stepChip } from './format';
import { useChipText, useWhenText } from './InboxScreen';
import { settle } from './useApprovals';

const reasonCodes = new Set(['reason_missing', 'reason_too_long']);

export function DetailScreen({ source, id, onClose }: { source: string; id: number; onClose?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const router = useRouter();
  const detail = useResource<ApprovalDetail>(detailPath(source, id), (account) => readDetail(account, source, id), 15_000);
  const [busy, setBusy] = useState<Verdict | null>(null);
  const errorText = useErrorText();
  const bottom = useBottomInset(space.x10);
  const approval = detail.data;
  const acting = approval && (approval.actions.approve || approval.actions.reject);
  const title = t(`approvals.detailTitle.${source}`, { defaultValue: t('approvals.detailTitle.other') });

  const run = async (verdict: Verdict) => {
    if (!active || !approval || busy) return;
    let reason: string | undefined;
    if (verdict === 'reject') {
      const written = await prompt({
        title: t('approvals.rejectTitle'),
        body: t('approvals.rejectBody', { name: approval.requester.name || approval.title }),
        input: { label: t('approvals.reason'), multiline: true, required: true, maxLength: reasonLimit },
        confirm: t('approvals.reject'),
        cancel: t('approvals.cancel'),
        danger: true,
        testID: 'approvals-reject-dialog',
      });
      if (!written?.trim()) return;
      reason = written.trim();
    }
    setBusy(verdict);
    try {
      const decided = await decide(active, source, id, verdict, reason);
      settle(active, decided.approval);
      if (decided.already) {
        haptic.error();
        const by = decided.approval.decision?.by;
        await inform({ title: t('approvals.alreadyTitle'), body: by ? t('approvals.alreadyBy', { name: by }) : t('approvals.alreadyBody'), testID: 'approvals-already' });
        return;
      }
      if (verdict === 'approve') haptic.send();
      else haptic.reject();
      showNotice(t(verdict === 'approve' ? 'approvals.approvedNotice' : 'approvals.rejectedNotice', { title: approval.title }));
      if (onClose) onClose();
      else if (router.canGoBack()) router.back();
    } catch (error) {
      haptic.error();
      await inform({ title: t('approvals.failedTitle'), body: errorText(error), testID: 'approvals-failed' });
      if (error instanceof ApiError && !reasonCodes.has(error.code)) void detail.refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="approval-detail">
      <PushHeader title={title} back={!onClose} fallback="/approvals" />
      {approval ? (
        <>
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: acting ? space.lg : bottom + space.lg }]} refreshControl={<Refresh onRefresh={detail.refresh} />} showsVerticalScrollIndicator={false}>
            <Body approval={approval} />
          </ScrollView>
          {acting ? (
            <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: bottom }]} testID="approval-actions">
              {approval.actions.reject ? (
                <Button kind="outline" label={t('approvals.reject')} onPress={() => void run('reject')} busy={busy === 'reject'} disabled={busy !== null} style={styles.fill} testID="approval-reject" />
              ) : null}
              {approval.actions.approve ? (
                <Button kind="primary" icon="check" label={t('approvals.approve')} onPress={() => void run('approve')} busy={busy === 'approve'} disabled={busy !== null} style={styles.fill} testID="approval-approve" />
              ) : null}
            </View>
          ) : null}
        </>
      ) : (
        <StateView loading={detail.loading || detail.error === undefined} error={detail.error} onRetry={() => void detail.refresh()} testID="approval" />
      )}
    </SafeAreaView>
  );
}

function Body({ approval }: { approval: ApprovalDetail }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const chipText = useChipText();
  const when = useWhenText();
  const view = rowView(approval, 'mine');
  const who = [approval.requester.jobTitle, approval.requester.team].filter(Boolean).join(' · ');
  const name = approval.requester.name || approval.title;
  return (
    <>
      <View style={styles.person} testID="approval-requester">
        {approval.requester.photo ? (
          <Avatar name={name} seed={approval.requester.partnerId ?? 0} photo={approval.requester.photo} size={48} />
        ) : (
          <Initials name={name} size={48} tone={view.tone} />
        )}
        <View style={styles.fill}>
          <Text variant="headline">{name}</Text>
          {who ? (
            <Text variant="footnote" tone="inkSoft">
              {who}
            </Text>
          ) : null}
        </View>
        <Chip label={chipText(view.chip.text)} tone={view.chip.tone} />
      </View>
      {approval.fields.length ? (
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="approval-fields">
          {approval.fields.map((field, index) => (
            <View key={`${field.label}-${index}`} style={styles.field} accessible accessibilityLabel={`${field.label}, ${field.value}`}>
              {index ? <View style={[styles.fieldRule, { backgroundColor: colors.line }]} /> : null}
              <Text variant="callout" tone="inkSoft">
                {field.label}
              </Text>
              <Text variant="button" style={styles.value}>
                {field.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {approval.lines.length ? (
        <>
          <Text variant="headline" accessibilityRole="header" style={styles.head}>
            {t('approvals.lines')}
          </Text>
          <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="approval-lines">
            {approval.lines.map((line, index) => (
              <View key={`${line.label}-${index}`} style={styles.field} accessible accessibilityLabel={[line.label, line.detail, line.value].filter(Boolean).join(', ')}>
                {index ? <View style={[styles.fieldRule, { backgroundColor: colors.line }]} /> : null}
                <View style={styles.fill}>
                  <Text variant="button">{line.label}</Text>
                  {line.detail ? (
                    <Text variant="footnote" tone="inkSoft">
                      {line.detail}
                    </Text>
                  ) : null}
                </View>
                <Text variant="button" style={styles.value}>
                  {line.value}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {approval.reason ? <Note label={t('approvals.reasonLabel')} text={approval.reason} testID="approval-reason" /> : null}
      {approval.decision ? (
        <Note
          label={[t(approval.decision.verdict === 'approved' ? 'approvals.approvedBy' : 'approvals.rejectedBy', { name: approval.decision.by }), when(approval.decision.decidedAt)].filter(Boolean).join(' · ')}
          text={approval.decision.reason}
          testID="approval-decision"
        />
      ) : null}
      {approval.flow.length ? (
        <>
          <Text variant="headline" accessibilityRole="header" style={styles.head}>
            {t('approvals.flowTitle')}
          </Text>
          <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="approval-flow">
            {approval.flow.map((step, index) => (
              <FlowStep key={`${step.name}-${index}`} step={step} first={index === 0} />
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

function Note({ label, text, testID }: { label: string; text: string | null; testID: string }) {
  return (
    <View style={styles.note} testID={testID}>
      <Text variant="label" tone="inkSoft">
        {label}
      </Text>
      {text ? <Text variant="body">{text}</Text> : null}
    </View>
  );
}

function Initials({ name, size, tone }: { name: string; size: number; tone: 'warn' | 'neutral' | 'select' }) {
  const { colors } = useTheme();
  const fill = { warn: colors.warnBand, neutral: colors.neutralBand, select: colors.select }[tone];
  const ink = { warn: colors.warnInk, neutral: colors.neutralInk, select: colors.selectInk }[tone];
  return (
    <View style={[styles.initials, { width: size, height: size, borderRadius: size / 2, backgroundColor: fill }]} importantForAccessibility="no-hide-descendants">
      <Text variant={size >= 48 ? 'button' : 'label'} maxFontSizeMultiplier={1.2} style={{ color: ink }}>
        {initials(name)}
      </Text>
    </View>
  );
}

function FlowStep({ step, first }: { step: Step; first: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const chip = stepChip[step.state];
  const label = t((step.state === 'current' && step.isMe ? 'approvals.flow.yourTurn' : chip.key) as never) as string;
  return (
    <View style={styles.step} accessible accessibilityLabel={[step.name, step.role, label].filter(Boolean).join(', ')} testID={`approval-step-${step.state}`}>
      {first ? null : <View style={[styles.stepRule, { backgroundColor: colors.line }]} />}
      <Initials name={step.name} size={32} tone={step.state === 'current' ? 'select' : 'neutral'} />
      <View style={styles.fill}>
        <Text variant="row">{step.name}</Text>
        {step.role ? (
          <Text variant="footnote" tone="inkSoft">
            {step.role}
          </Text>
        ) : null}
      </View>
      <Chip label={label} tone={chip.tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.x14, minHeight: 42 },
  fieldRule: { position: 'absolute', top: 0, left: space.x14, right: 0, height: stroke.thin },
  value: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
  head: { paddingHorizontal: 2 },
  note: { gap: 2, paddingHorizontal: 2 },
  initials: { alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.x10, paddingVertical: space.x10, paddingHorizontal: space.md, minHeight: 56 },
  stepRule: { position: 'absolute', top: 0, left: 54, right: 0, height: stroke.thin },
  bar: { flexDirection: 'row', gap: space.x10, paddingTop: space.x10, paddingHorizontal: space.lg, borderTopWidth: stroke.thin },
});
