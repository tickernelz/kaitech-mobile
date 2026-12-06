import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useResource } from '../../api/resource';
import { signOut, useSession } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { appDevices } from '../../features/account/security';
import { mailboxes, mailboxesPath } from '../../features/email/api';
import { changeAppearance, themes, useChatAppearance, type Theme } from '../../features/appearance/appearance';
import { Avatar } from '../../features/chat/ui/Avatar';
import { parseServerDate } from '../../features/discovery/dates';
import { qualityBitRate, setUploadWifiOnly, useRecordingQuality, useUploadWifiOnly } from '../../features/mom/devicePrefs';
import { personCard } from '../../features/people/card';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { setLockEnabled, useLock } from '../../lock/lock';
import { useLockLabel } from '../../lock/useLockLabel';
import { SettingsPage } from '../../screens/SettingsPage';
import { radius, space, stroke, useTheme } from '../../theme';
import { Card, Chip, Segmented } from '../../ui/Blocks';
import { Icon, type IconName } from '../../ui/icons';
import { Divider, Row, Section, ToggleRow } from '../../ui/List';
import { Pressable } from '../../ui/Pressable';
import { RowIcon } from '../../ui/RowIcon';
import { Text } from '../../ui/Text';
import { confirm, notify } from '../../ui/dialog';

type Entry = { icon: IconName; title: string; href: Href; testID: string };

const tileInset = space.md + 40 + space.md;

export default function Settings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [themeFailed, setThemeFailed] = useState(false);
  const manages = useCan('users.manage');
  const team = useCan('team');
  const lock = useLock();
  const { method, label } = useLockLabel();
  const wifiOnly = useUploadWifiOnly();
  const quality = useRecordingQuality();
  const appearance = useChatAppearance(active?.id ?? null);
  const devices = useResource('account.appDevices', appDevices, 30_000);
  const email = useResource(team ? mailboxesPath : null, mailboxes, 60_000, true);
  const ownMailbox = email.data?.mailboxes[0];
  const partnerId = active?.partnerId;
  const person = useResource(partnerId ? `person.${partnerId}` : null, (account) => personCard(account, partnerId as number), 60_000);
  if (!active) return null;

  const more = <Icon name="forward" size={20} color={colors.inkSoft} />;
  const thisPhone = devices.data?.find((device) => device.current);
  const connected = parseServerDate(thisPhone?.signedInAt);
  const phoneName = thisPhone?.name || thisPhone?.platform;
  const subtitle = [person.data?.title, active.login].filter(Boolean).join(' \u00b7 ');
  const entries: Entry[] = [
    ...(manages ? [{ icon: 'people' as const, title: t('users.title'), href: '/settings/users' as const, testID: 'settings-users' }] : []),
    { icon: 'people', title: t('account.title'), href: '/settings/account', testID: 'settings-account' },
    ...(team ? [{ icon: 'bell' as const, title: t('settings.notifications'), href: '/settings/notifications' as const, testID: 'settings-notifications' }] : []),
    { icon: 'image', title: t('settings.appearance'), href: '/settings/appearance', testID: 'settings-appearance' },
    { icon: 'people', title: t('settings.accountsAndServer'), href: '/settings/accounts', testID: 'settings-accounts' },
    { icon: 'lock', title: t('settings.security'), href: '/settings/security', testID: 'settings-security' },
    { icon: 'globe', title: t('settings.language'), href: '/settings/language', testID: 'settings-language' },
    { icon: 'info', title: t('settings.about'), href: '/settings/about', testID: 'settings-about' },
  ];
  const themeLabel = (theme: Theme) => (theme === 'system' ? t('settings.themeSystem') : t(`appearance.theme.${theme}`));

  const pickTheme = (theme: Theme) => {
    setThemeFailed(false);
    void changeAppearance(active, { theme }).then((code) => setThemeFailed(code !== null));
  };

  const confirmRevoke = async () => {
    const go = await confirm({
      title: t('settings.signOutTitle', { name: active.name }),
      body: t('settings.signOutBody'),
      cancel: t('settings.cancel'),
      confirm: t('settings.revokePhone'),
      danger: true,
      icon: 'leave',
      testID: 'sign-out-dialog',
    });
    if (!go) return;
    setBusy(true);
    void signOut(active.id)
      .then((result) => {
        if (result === 'local') notify(t('settings.signOutOffline'));
      })
      .finally(() => setBusy(false));
  };

  return (
    <SettingsPage title={t('settings.title')} compact testID="settings">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[active.name, subtitle].filter(Boolean).join(', ')}
        android_ripple={{ color: colors.select }}
        onPress={() => router.push('/settings/profile')}
        testID="settings-profile"
        style={({ pressed }) => [styles.profile, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}>
        <Avatar name={active.name} seed={active.partnerId} partnerId={active.partnerId} size={48} />
        <View style={styles.profileText}>
          <Text variant="headline">{active.name}</Text>
          {subtitle ? (
            <Text variant="footnote" tone="inkSoft">
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Section>
        <Row
          leading={<RowIcon name="device" tone="neutral" />}
          title={t('settings.thisDevice', { name: phoneName || t('settings.thisDeviceFallback') })}
          detail={connected ? t('settings.connectedOn', { date: new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' }).format(connected) }) : undefined}
          trailing={<Chip label={t('settings.active')} tone="ok" />}
          testID="settings-this-phone"
        />
        {team ? (
          <>
            <Divider inset={tileInset} />
            <ToggleRow
              leading={<RowIcon name="wifi" tone="neutral" />}
              title={t('settings.uploadWifiOnly')}
              detail={t('settings.uploadWifiOnlyHint')}
              value={wifiOnly}
              onChange={setUploadWifiOnly}
              testID="settings-upload-wifi"
            />
            <Divider inset={tileInset} />
            <Row
              leading={<RowIcon name="mic" tone="neutral" />}
              title={t('settings.recordingQuality')}
              detail={t('settings.qualityFormat', { kbps: qualityBitRate[quality] / 1000 })}
              trailing={more}
              onPress={() => router.push('/settings/recording-quality')}
              testID="settings-recording-quality"
            />
            {ownMailbox ? (
              <>
                <Divider inset={tileInset} />
                <Row
                  leading={<RowIcon name="mail" tone="neutral" />}
                  title={t('settings.emailAccount')}
                  detail={ownMailbox.email}
                  trailing={more}
                  onPress={() => router.push('/settings/email')}
                  testID="settings-email"
                />
              </>
            ) : null}
          </>
        ) : null}
      </Section>
      <Card>
        <Text variant="row" accessibilityRole="header">
          {t('appearance.theme.title')}
        </Text>
        <Segmented options={themes.map((theme) => ({ value: theme, label: themeLabel(theme) }))} value={appearance.theme} onChange={pickTheme} testID="settings-theme" />
        {themeFailed ? (
          <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="settings-theme-error">
            {t('appearance.failed')}
          </Text>
        ) : null}
      </Card>
      <Section>
        {entries.map((entry, index) => (
          <View key={entry.testID}>
            {index ? <Divider inset={tileInset} /> : null}
            <Row leading={<RowIcon name={entry.icon} tone="neutral" />} title={entry.title} trailing={more} onPress={() => router.push(entry.href)} testID={entry.testID} />
          </View>
        ))}
      </Section>
      <Section>
        {method ? (
          <>
            <ToggleRow
              leading={<RowIcon name="fingerprint" tone="neutral" />}
              title={t('settings.lockWith', { method: label })}
              detail={t('settings.lockHint')}
              value={lock.enabled}
              onChange={(next) => void setLockEnabled(next, t('lock.prompt'), t('settings.cancel'))}
              testID="settings-app-lock"
            />
            <Divider inset={tileInset} />
          </>
        ) : null}
        <Row
          leading={<RowIcon name="leave" tone="danger" />}
          title={t('settings.revokePhone')}
          detail={t('settings.revokePhoneHint')}
          onPress={busy ? undefined : () => void confirmRevoke()}
          testID="settings-sign-out"
        />
      </Section>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  profileText: { flex: 1 },
});
