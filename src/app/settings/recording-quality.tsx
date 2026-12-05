import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { qualityBitRate, recordingQualities, setRecordingQuality, useRecordingQuality } from '../../features/mom/devicePrefs';
import { useFormatters } from '../../i18n';
import { SettingsPage } from '../../screens/SettingsPage';
import { Check, Divider, Row, Section } from '../../ui/List';
import { Text } from '../../ui/Text';
import { teamOnly } from '../../screens/Gate';

const secondsPerHour = 3600;
const bytesPerMegabyte = 1024 * 1024;

export default teamOnly(RecordingQualitySettings);

function RecordingQualitySettings() {
  const { t } = useTranslation();
  const { number } = useFormatters();
  const chosen = useRecordingQuality();
  return (
    <SettingsPage title={t('settings.recordingQuality')} compact testID="settings-recording-quality-screen">
      <Section>
        {recordingQualities.map((quality, index) => {
          const bitRate = qualityBitRate[quality];
          return (
            <View key={quality}>
              {index ? <Divider /> : null}
              <Row
                title={t(`settings.quality.${quality}`)}
                detail={t('settings.qualityPerHour', { format: t('settings.qualityFormat', { kbps: bitRate / 1000 }), size: `${number(Math.round((secondsPerHour * bitRate) / 8 / bytesPerMegabyte))} MB` })}
                trailing={<Check visible={chosen === quality} />}
                selected={chosen === quality}
                onPress={() => setRecordingQuality(quality)}
                testID={`recording-quality-${quality}`}
              />
            </View>
          );
        })}
      </Section>
      <Text variant="footnote" tone="inkSoft">
        {t('settings.qualityHint')}
      </Text>
    </SettingsPage>
  );
}
