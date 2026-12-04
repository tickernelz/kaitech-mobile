import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { invalidate } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { BackButton } from '../../ui/BackButton';
import { Button } from '../../ui/Button';
import { Chip, Segmented, StateView, useErrorText } from '../../ui/Blocks';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { settleEdit } from './final';
import { finalKey, useFinal } from './FinalPanel';
import type { Edit } from './api';

export function CompareScreen({ programme, meeting }: { programme: number; meeting: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const final = useFinal(programme, meeting);
  const view = final.data;
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const edits = view?.edits ?? [];
  const edit: Edit | null = edits.length ? edits[Math.min(index, edits.length - 1)] : null;

  const settle = async (apply: boolean) => {
    if (!active || !edit || busy) return;
    setBusy(true);
    setProblem('');
    try {
      await settleEdit(active, edit.id, apply);
      invalidate(`${active.id}:${finalKey(meeting)}`);
      invalidate(`${active.id}:mom.board`);
      await final.refresh();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const actions = view && edit && view.editable && edit.state === 'proposed';
  const footer =
    actions || problem ? (
      <>
        {problem ? (
          <Text variant="callout" tone="dangerInk" accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        {actions ? (
          <View style={styles.footer}>
            <Button kind="secondary" label={t('mom.compare.again')} onPress={() => void settle(false)} busy={busy} style={styles.flex} testID="compare-discard" />
            <Button label={t('mom.compare.apply')} onPress={() => void settle(true)} busy={busy} style={styles.flex} testID="compare-apply" />
          </View>
        ) : null}
      </>
    ) : undefined;

  return (
    <Screen
      scroll
      edges={['top', 'bottom', 'left', 'right']}
      testID="mom-compare"
      header={
        <TopAppBar
          title={view?.versionLabel ? t('mom.compare.titleVersion', { version: view.versionLabel }) : t('mom.compare.title')}
          navigation={<BackButton fallback={`/mom/${meeting}`} />}
        />
      }
      footer={footer}>
      {!view ? (
        <StateView loading={!final.error} error={final.error} onRetry={() => void final.refresh()} testID="compare" />
      ) : !edit ? (
        <StateView empty={{ title: t('mom.compare.none'), icon: 'compare' }} testID="compare" />
      ) : (
        <View style={styles.body}>
          <View style={styles.headRow}>
            <Text variant="title" style={styles.flex} numberOfLines={2} accessibilityRole="header">
              {view.meeting}
            </Text>
            <Chip label={edit.stateLabel} tone={edit.state === 'proposed' ? 'warn' : 'neutral'} />
          </View>
          <Text variant="footnote" tone="inkSoft">
            {[view.programme, view.paper.meetingDate].filter(Boolean).join(' · ')}
          </Text>
          {edits.length > 1 ? (
            <Segmented
              options={edits.map((one, at) => ({ value: String(at), label: t('mom.compare.change', { index: at + 1 }) }))}
              value={String(index)}
              onChange={(next) => setIndex(Number(next))}
              inset={0}
              testID="compare-edit"
            />
          ) : null}
          {edit.lines.map((line) => (
            <View key={line.id} style={styles.change}>
              <Text variant="callout" style={styles.strong}>
                {[line.sectionLabel, line.index >= 0 ? t('mom.compare.line', { index: line.index + 1 }) : ''].filter(Boolean).join(' · ')}
              </Text>
              <View style={[styles.version, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
                <Text variant="footnote" tone="inkSoft">
                  {t('mom.compare.before')}
                </Text>
                <Text variant="callout" tone="inkSoft" selectable>
                  {line.before}
                </Text>
              </View>
              <View style={[styles.version, { backgroundColor: colors.okBand, borderColor: colors.okInk }]}>
                <Text variant="footnote" tone="okInk">
                  {t('mom.compare.after')}
                </Text>
                <Text variant="callout" selectable>
                  {line.removed ? t('mom.compare.removed') : line.after}
                </Text>
              </View>
            </View>
          ))}
          {edit.comment ? (
            <View style={styles.note}>
              <Text variant="footnote" tone="inkSoft">
                {t('mom.compare.note')}
              </Text>
              <Text variant="callout" selectable>
                {edit.comment}
              </Text>
            </View>
          ) : null}
          {edit.placeholders.length ? (
            <Text variant="footnote" tone="warnInk">
              {t('mom.finalTools.placeholders', { list: edit.placeholders.join(', ') })}
            </Text>
          ) : null}
          <Text variant="footnote" tone="inkSoft">
            {[edit.modeLabel, edit.proposedBy].filter(Boolean).join(' · ')}
          </Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  change: { gap: space.sm },
  version: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.lg, gap: space.xs },
  note: { borderRadius: radius.card, backgroundColor: 'transparent', paddingVertical: space.xs, gap: space.xs },
  footer: { flexDirection: 'row', gap: space.md },
  strong: { fontWeight: '600' },
});
