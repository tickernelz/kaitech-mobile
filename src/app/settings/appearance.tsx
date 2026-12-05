import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { setTapToRecord, useTapToRecord } from '../../features/chat/voice/tapSetting';
import { SettingsPage } from '../../screens/SettingsPage';
import { useTheme } from '../../theme';
import { Icon } from '../../ui/icons';
import { Row, Section, ToggleRow } from '../../ui/List';
import { RowIcon } from '../../ui/RowIcon';

export default function AppearanceSettings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const tap = useTapToRecord();
  return (
    <SettingsPage title={t('settings.appearance')} testID="settings-appearance-screen">
      <Section>
        <Row
          leading={<RowIcon name="image" />}
          title={t('appearance.background')}
          trailing={<Icon name="forward" size={20} color={colors.inkFaint} />}
          onPress={() => router.push('/settings/background')}
          testID="settings-background"
        />
      </Section>
      <Section title={t('appearance.chat')}>
        <ToggleRow title={t('appearance.tapToRecord')} detail={t('appearance.tapToRecordHint')} value={tap} onChange={setTapToRecord} testID="settings-tap-to-record" />
      </Section>
    </SettingsPage>
  );
}
