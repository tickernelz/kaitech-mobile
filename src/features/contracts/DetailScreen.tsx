import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, useTheme } from '../../theme';
import { Chip, StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { useBottomInset } from '../../ui/insets';
import { Icon } from '../../ui/icons';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { openPdf } from '../chat/media/viewer';
import { detailPath, fileSource, readContract, type Contract } from './api';
import { daysLeft, endingSoon, fullMoment, longDay, shortDay, shortMoment, statusView } from './format';
import { ActionBar, DataRow, Group, Note, SectionTitle, StepRow } from './parts';

export function useContract(id: number) {
  return useResource<Contract>(detailPath(id), (account) => readContract(account, id), 15_000);
}

export function openContractFile(account: Account, contract: Contract, kind: 'signed' | 'audit') {
  const path = kind === 'signed' ? contract.files.signedPdf : contract.files.auditPdf;
  if (!path) return;
  openPdf({
    accountId: account.id,
    origin: account.origin,
    attachment: {
      id: -(2_000_000_000 + contract.id * 2 + (kind === 'audit' ? 1 : 0)),
      name: `${contract.number || contract.id}${kind === 'audit' ? '-audit' : ''}.pdf`,
      mimetype: 'application/pdf',
      size: 0,
      voice: false,
      accessToken: null,
      checksum: `contract-${contract.id}-v${contract.version}-${kind}`,
      url: null,
    },
    source: fileSource(account, path),
  });
}

export function readHref(id: number) {
  return { pathname: '/contracts/[id]/read' as const, params: { id: String(id) } };
}

export function DetailScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const contract = useContract(id);
  const data = contract.data;
  const bottom = useBottomInset(space.lg);
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="contract">
      <PushHeader title={t('contracts.title')} fallback="/contracts" />
      {data ? (
        <Body contract={data} bottom={bottom} refresh={contract.refresh} />
      ) : (
        <StateView loading={contract.loading || contract.error === undefined} error={contract.error} onRetry={() => void contract.refresh()} testID="contract" />
      )}
    </SafeAreaView>
  );
}

function Body({ contract, bottom, refresh }: { contract: Contract; bottom: number; refresh: () => Promise<void> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { active } = useSession();
  const locale = intlLocale(useLanguage().language);
  const [now] = useState(() => new Date());
  const view = statusView(contract, now);
  const signed = contract.status === 'active' || contract.status === 'ended';
  const soon = endingSoon(contract, now);
  const second = contract.parties.find((party) => party.side === 'second') ?? null;
  const first = contract.parties.find((party) => party.side === 'first') ?? null;
  const reading = !signed;
  const footer = signed && active && (contract.files.signedPdf || contract.files.auditPdf) ? (
    <ActionBar testID="contract-actions">
      {contract.files.auditPdf ? <Button kind="outline" label={t('contracts.audit')} onPress={() => openContractFile(active, contract, 'audit')} style={styles.fill} testID="contract-audit" /> : null}
      {contract.files.signedPdf ? <Button kind="primary" icon="download" label={t('contracts.download')} onPress={() => openContractFile(active, contract, 'signed')} style={styles.fill} testID="contract-download" /> : null}
    </ActionBar>
  ) : reading ? (
    <ActionBar testID="contract-actions">
      {contract.may.sign ? (
        <Button kind="primary" icon="contract" label={t('contracts.readAndSign')} onPress={() => router.push(readHref(contract.id))} style={styles.fill} testID="contract-read-sign" />
      ) : (
        <Button kind="outline" label={t('contracts.read')} onPress={() => router.push(readHref(contract.id))} style={styles.fill} testID="contract-read" />
      )}
    </ActionBar>
  ) : null;
  const chip = <Chip label={t(view.chip as never)} tone={view.tone} />;
  const left = daysLeft(contract, now);
  return (
    <>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: footer ? space.lg : bottom }]} refreshControl={<Refresh onRefresh={refresh} />} showsVerticalScrollIndicator={false}>
        {signed && !soon ? (
          <View style={styles.result} testID="contract-signed">
            <ResultMark />
            <Text variant="hero" accessibilityRole="header" style={styles.center}>
              {t('contracts.signedTitle')}
            </Text>
            {chip}
          </View>
        ) : (
          <View style={styles.heading}>
            <Text variant="headline" accessibilityRole="header" testID="contract-number">
              {contract.number || contract.kindLabel}
            </Text>
            <View style={styles.chips}>
              {chip}
              {soon && left !== null ? (
                <Text variant="footnote" tone="inkSoft" testID="contract-days-left">
                  {t('contracts.daysLeft', { count: left })}
                </Text>
              ) : null}
            </View>
          </View>
        )}
        <Group testID="contract-data">
          {signed && !soon ? <DataRow first label={t('contracts.number')} value={contract.number} /> : <DataRow first label={t('contracts.employee')} value={second?.name ?? ''} />}
          {signed && !soon && second?.at ? <DataRow label={t('contracts.signedAt')} value={fullMoment(second.at, locale)} testID="contract-signed-at" /> : null}
          {contract.dateStart ? <DataRow label={t('contracts.start')} value={longDay(contract.dateStart, locale)} /> : null}
          {contract.dateEnd ? <DataRow label={t('contracts.end')} value={longDay(contract.dateEnd, locale)} /> : null}
          {reading && contract.clauses.length ? (
            <DataRow label={t('contracts.document')} value={t('contracts.clauseCount', { count: contract.clauses.length })} onPress={() => router.push(readHref(contract.id))} testID="contract-document" />
          ) : null}
        </Group>
        {contract.revision ? (
          <Note
            icon="info"
            text={[t('contracts.revisionAsked', { date: shortMoment(contract.revision.requestedAt, locale, now) }), contract.revision.reason, t('contracts.revisionLocked')].filter(Boolean).join(' ')}
            testID="contract-revision"
          />
        ) : null}
        {contract.status === 'to_sign' && !contract.may.sign ? <Note icon="info" text={t('contracts.deadlinePassed')} testID="contract-deadline" /> : null}
        {signed ? <Note icon="shield" text={t('contracts.keptOnProfile')} testID="contract-kept" /> : null}
        {reading ? (
          <>
            <SectionTitle title={t('contracts.flow')} />
            <Group testID="contract-flow">
              {first ? (
                <StepRow
                  first
                  icon="checkCircle"
                  tone="ok"
                  title={t('contracts.firstApproved', { name: first.title || first.name })}
                  meta={first.at ? t('contracts.doneOn', { date: shortMoment(first.at, locale, now) }) : ''}
                  testID="contract-step-first"
                />
              ) : null}
              <StepRow
                first={!first}
                icon={contract.status === 'cancelled' ? 'close' : contract.status === 'revision_requested' ? 'edit' : 'contract'}
                tone={contract.status === 'cancelled' ? 'neutral' : 'warn'}
                title={t(contract.status === 'revision_requested' ? 'contracts.stepRevision' : contract.status === 'cancelled' ? 'contracts.stepCancelled' : 'contracts.stepYou')}
                meta={contract.status === 'to_sign' && contract.signDeadline ? t('contracts.validUntil', { date: shortDay(contract.signDeadline, locale, now) }) : ''}
                testID="contract-step-you"
              />
            </Group>
          </>
        ) : null}
      </ScrollView>
      {footer}
    </>
  );
}

function ResultMark() {
  const { colors } = useTheme();
  return (
    <View style={[styles.mark, { backgroundColor: colors.okBand }]} importantForAccessibility="no-hide-descendants">
      <Icon name="check" size={48} color={colors.okInk} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  heading: { gap: space.sm },
  chips: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  result: { alignItems: 'center', gap: space.sm, paddingTop: space.x20, paddingBottom: space.md, paddingHorizontal: space.sm },
  mark: { width: 84, height: 84, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
