import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform } from 'react-native';
import { update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { discussSettings, readMe, setChannelNotifications, writeMe, type ChannelNotifications } from '../../features/account/odoo';
import { offersDaily } from '../../features/activity/rules';
import { pictureInPictureSupported } from '../../features/call/call';
import { briefing, setDailyBriefing, type Briefing } from '../../features/discovery/api';
import { setPictureInPictureAllowed, usePictureInPictureAllowed } from '../../features/call/pipSetting';
import { Card, Segmented, useErrorText } from '../../ui/Blocks';
import { teamOnly } from '../../screens/Gate';
import { SettingsPage } from '../../screens/SettingsPage';
import { RowIcon } from '../../ui/RowIcon';
import { Divider, Row, Section, ToggleRow } from '../../ui/List';
import { space, useTheme } from '../../theme';
import { Icon } from '../../ui/icons';
import { Text } from '../../ui/Text';

const channelChoices: ChannelNotifications[] = ['all', 'mentions', 'no_notif'];
const deliveryChoices = ['inbox', 'email'] as const;

export default teamOnly(NotificationSettings);

function NotificationSettings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const pipAllowed = usePictureInPictureAllowed();
  const pipShown = Platform.OS === 'ios' || pictureInPictureSupported();
  const me = useResource('account.me', readMe, 60_000);
  const discuss = useResource('account.discuss', discussSettings, 60_000);
  const discovery = useResource('activity.discovery', briefing, 30_000, true);
  const daily = discovery.data ? offersDaily(discovery.data.daily) : null;
  const channel = discovery.data?.daily.channel;
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>, after: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await work();
      await after();
    } catch (error) {
      setFailed(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const delivery = me.data?.notificationType;
  const channels = discuss.data?.channelNotifications;
  return (
    <SettingsPage title={t('settings.notifications')} compact testID="settings-notifications-screen">
      <Section>
        <Row
          leading={<RowIcon name="bell" tone="neutral" />}
          title={t('notifications.thisPhone')}
          detail={t('notifications.thisPhoneHint')}
          trailing={<Icon name="forward" size={20} color={colors.inkSoft} />}
          onPress={() => void Linking.openSettings()}
          testID="settings-system-notifications"
        />
        {pipShown ? (
          <>
            <Divider inset={tileInset} />
            <ToggleRow
              leading={<RowIcon name="pip" tone="neutral" />}
              title={t('settings.pictureInPicture')}
              detail={t('settings.pictureInPictureHint')}
              value={pipAllowed}
              onChange={setPictureInPictureAllowed}
              testID="settings-picture-in-picture"
            />
          </>
        ) : null}
      </Section>
      {active && me.data ? (
        <Card>
          <Text variant="row" accessibilityRole="header">
            {t('notifications.delivery')}
          </Text>
          <Text variant="footnote" tone="inkSoft">
            {t('notifications.deliveryHint')}
          </Text>
          <Segmented
            options={deliveryChoices.map((value) => ({ value, label: t(`notifications.deliveryShort.${value}`) }))}
            value={delivery as (typeof deliveryChoices)[number]}
            onChange={(value) => void run(() => writeMe(active, { notification_type: value }), me.refresh)}
            testID="notifications-delivery"
          />
        </Card>
      ) : null}
      {active && discuss.data ? (
        <Card>
          <Text variant="row" accessibilityRole="header">
            {t('notifications.channels')}
          </Text>
          <Text variant="footnote" tone="inkSoft">
            {t('notifications.channelsHint')}
          </Text>
          <Segmented
            options={channelChoices.map((value) => ({ value, label: t(`notifications.channelShort.${value}`) }))}
            value={channels as ChannelNotifications}
            onChange={(value) => {
              const settings = discuss.data;
              if (settings) void run(() => setChannelNotifications(active, settings.id, value), discuss.refresh);
            }}
            testID="notifications-channels"
          />
        </Card>
      ) : null}
      {active && daily ? (
        <Section>
          {daily === 'toggle' ? (
            <ToggleRow
              leading={<RowIcon name="clock" tone="neutral" />}
              title={t('activity.dailyTitle')}
              detail={t('activity.daily', { channel })}
              value={!!discovery.data?.daily.on}
              onChange={(on) =>
                void run(
                  async () => {
                    const next = await setDailyBriefing(active, on);
                    if (discovery.key) update<Briefing | undefined>(discovery.key, (current) => (current ? { ...current, daily: next } : current));
                  },
                  async () => undefined,
                )
              }
              disabled={busy}
              testID="activity-daily-toggle"
            />
          ) : (
            <Row leading={<RowIcon name="chat" tone="neutral" />} title={t('activity.dailyTitle')} detail={t('activity.dailyNeedsLink', { channel })} testID="activity-daily-hint" />
          )}
        </Section>
      ) : null}
      {failed ? (
        <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="notifications-error">
          {failed}
        </Text>
      ) : null}
    </SettingsPage>
  );
}

const tileInset = space.md + 40 + space.md;
