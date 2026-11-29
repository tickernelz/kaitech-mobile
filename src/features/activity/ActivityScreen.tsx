import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useWindowClass } from '../../layout/windowClass';
import { HeaderActions } from '../../screens/HeaderActions';
import { TopAppBar, useScrolledUnder } from '../../ui/AppBar';
import { FilterChip } from '../../ui/Chips';
import { Fab } from '../../ui/Fab';
import { IconButton } from '../../ui/IconButton';
import { useTheme } from '../../theme';
import { briefing } from '../discovery/api';
import { DiscoveryActivities } from './DiscoveryActivities';
import { OdooActivities } from './OdooActivities';
import { ScheduleSheet } from './ScheduleSheet';
import { useActivityOverview } from './useActivityOverview';

type Source = 'odoo' | 'discovery';

export function ActivityScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { short } = useWindowClass();
  const [source, setSource] = useState<Source>('odoo');
  const [adding, setAdding] = useState(false);
  const odoo = useActivityOverview();
  const discovery = useResource('activity.discovery', briefing, 30_000, true);
  const bar = useScrolledUnder();
  const mine = source === 'odoo';
  const sources = (
    <>
      <FilterChip
        label={t('activities.mineShort')}
        accessibilityLabel={t('activities.mine')}
        selected={mine}
        onPress={() => setSource('odoo')}
        testID="activity-source-odoo"
      />
      <FilterChip label={t('activities.discovery')} selected={!mine} onPress={() => setSource('discovery')} testID="activity-source-discovery" />
    </>
  );
  const add = () => setAdding(true);
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-activity">
      <TopAppBar
        title={t('tabs.activity')}
        scrolled={bar.scrolled}
        actions={
          <>
            {mine && short ? <IconButton icon="add" label={t('activities.addTodo')} onPress={add} testID="activities-add-todo" /> : null}
            <HeaderActions />
          </>
        }
      />
      {mine ? (
        <OdooActivities items={odoo} sources={sources} onScroll={bar.onScroll} />
      ) : (
        <DiscoveryActivities items={discovery} sources={sources} onScroll={bar.onScroll} />
      )}
      {mine && !short ? <Fab icon="add" label={t('activities.addTodo')} onPress={add} testID="activities-add-todo" /> : null}
      {adding ? (
        <ScheduleSheet
          mode={{ kind: 'todo' }}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            void odoo.refresh();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
