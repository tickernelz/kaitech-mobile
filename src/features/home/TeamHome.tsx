import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { HeaderActions } from '../../screens/HeaderActions';
import { useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { DiscoveryActivities } from '../activity/DiscoveryActivities';
import { briefing } from '../discovery/api';

export function TeamHome() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const waiting = useResource('activity.discovery', briefing, 30_000, true);
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-home">
      <TopAppBar title={t('tabs.home')} actions={<HeaderActions />} />
      <DiscoveryActivities items={waiting} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
