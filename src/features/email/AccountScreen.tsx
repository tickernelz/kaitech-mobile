import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, StateView } from '../../ui/Blocks';
import { useAlive } from '../../ui/useAlive';
import { confirm } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { Divider, Row, ToggleRow } from '../../ui/List';
import { PushHeader } from '../../ui/PushHeader';
import { RowIcon } from '../../ui/RowIcon';
import { Text } from '../../ui/Text';
import { Avatar } from '../chat/ui/Avatar';
import { useChatFormat } from '../chat/ui/format';
import { parseServerDate } from '../discovery/dates';
import { allowAutomation, disconnect, mailboxes as readMailboxes, mailboxesPath, type Mailbox, type Mailboxes } from './api';
import { serverName, useEmailErrorText } from './parts';

export function AccountScreen({ id }: { id?: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const alive = useAlive();
  const { active } = useSession();
  const errorText = useEmailErrorText();
  const { listTime } = useChatFormat();
  const list = useResource<Mailboxes>(mailboxesPath, readMailboxes, 30_000, true);
  const [busy, setBusy] = useState<'automation' | 'disconnect' | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const mailbox = list.data ? (id ? list.data.mailboxes.find((one) => one.id === id) : list.data.mailboxes[0]) : undefined;
  const key = active ? `${active.id}:${mailboxesPath}` : '';

  const replace = (next: Mailbox) =>
    update<Mailboxes>(key, (current) => ({ max_attachment_bytes: current?.max_attachment_bytes ?? 0, mailboxes: (current?.mailboxes ?? [next]).map((one) => (one.id === next.id ? next : one)) }));

  const toggle = async (allowed: boolean) => {
    if (!active || !mailbox || busy) return;
    setBusy('automation');
    setFailure(null);
    try {
      replace(await allowAutomation(active, mailbox.id, allowed));
      haptic.tick();
    } catch (error) {
      haptic.error();
      setFailure(error);
    } finally {
      setBusy(null);
    }
  };

  const unplug = async () => {
    if (!active || !mailbox || busy) return;
    const go = await confirm({
      title: t('email.account.disconnectTitle', { email: mailbox.email }),
      body: t('email.account.disconnectBody'),
      cancel: t('email.account.cancel'),
      confirm: t('email.account.disconnect'),
      danger: true,
      icon: 'unplug',
      testID: 'email-disconnect-dialog',
    });
    if (!go) return;
    setBusy('disconnect');
    setFailure(null);
    try {
      await disconnect(active, mailbox.id);
      update<Mailboxes>(key, (current) => ({ max_attachment_bytes: current?.max_attachment_bytes ?? 0, mailboxes: (current?.mailboxes ?? []).filter((one) => one.id !== mailbox.id) }));
      invalidate(`${active.id}:email.`);
      if (!alive()) return;
      if (router.canGoBack()) router.back();
      else router.replace('/email');
    } catch (error) {
      haptic.error();
      setFailure(error);
      setBusy(null);
    }
  };

  if (!mailbox) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="email-account">
        <PushHeader title={t('email.account.title')} fallback="/email" />
        <StateView
          loading={!list.data && !list.error}
          error={list.data ? undefined : list.error}
          empty={{ title: t('email.account.none'), icon: 'mail' }}
          onRetry={() => void list.refresh()}
          testID="email-account"
        />
      </SafeAreaView>
    );
  }

  const synced = parseServerDate(mailbox.last_sync);
  const connected = mailbox.state === 'connected';
  const automation = mailbox.automation;
  const detail = automation.by_company ? t('email.account.byCompany') : automation.allowed ? t('email.account.allowedOn') : t('email.account.allowedOff');

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="email-account">
      <PushHeader title={t('email.account.title')} fallback="/email" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, styles.account, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Avatar name={mailbox.name || mailbox.email} seed={mailbox.id} size={48} />
          <View style={styles.fill}>
            <Text variant="headline" numberOfLines={1}>
              {mailbox.name || mailbox.email}
            </Text>
            <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
              {mailbox.email}
            </Text>
          </View>
          <Chip label={connected ? t('email.account.connected') : t('email.account.problem')} tone={connected ? 'ok' : 'danger'} />
        </View>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Fact label={t('email.account.lastSync')} value={synced ? listTime(synced.getTime()) : t('email.account.never')} testID="email-account-last-sync" />
          <Divider inset={space.x14} />
          <Fact label={t('email.account.storedAt')} value={t('email.account.server', { host: serverName(active?.origin ?? '') })} testID="email-account-stored" />
        </View>
        <Text variant="headline" accessibilityRole="header" style={styles.section}>
          {t('email.account.automation')}
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <ToggleRow
            leading={<RowIcon name="automation" />}
            title={t('email.account.allow')}
            detail={detail}
            value={automation.allowed || automation.by_company}
            disabled={!automation.may_change || automation.by_company || busy !== null}
            onChange={(next) => void toggle(next)}
            testID="email-automation"
          />
        </View>
        {mailbox.kind === 'personal' ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Row
              leading={<RowIcon name="unplug" tone="danger" />}
              title={t('email.account.disconnect')}
              detail={t('email.account.disconnectHint')}
              onPress={busy ? undefined : () => void unplug()}
              testID="email-disconnect"
            />
          </View>
        ) : null}
        {failure ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="email-account-error">
            {errorText(failure)}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}, ${value}`} testID={testID}>
      <Text variant="callout" tone="inkSoft">
        {label}
      </Text>
      <Text variant="button" style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  section: { paddingHorizontal: 2 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.x14, minHeight: 42 },
  value: { flex: 1, textAlign: 'right' },
});
