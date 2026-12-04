import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWindowClass } from '../../layout/windowClass';
import { HeaderActions } from '../../screens/HeaderActions';
import { TopAppBar } from '../../ui/AppBar';
import { Fab } from '../../ui/Fab';
import { IconButton } from '../../ui/IconButton';
import { useTheme } from '../../theme';
import { OdooActivities } from './OdooActivities';
import { ScheduleSheet } from './ScheduleSheet';
import { useActivityOverview } from './useActivityOverview';

export function TasksScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { short } = useWindowClass();
  const [adding, setAdding] = useState(false);
  const odoo = useActivityOverview();
  const add = () => setAdding(true);
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-tasks">
      <TopAppBar
        title={t('tabs.tasks')}
        actions={
          <>
            {short ? <IconButton icon="add" label={t('activities.addTodo')} onPress={add} testID="activities-add-todo" /> : null}
            <HeaderActions />
          </>
        }
      />
      <OdooActivities items={odoo} />
      {short ? null : <Fab icon="add" label={t('activities.addTodo')} onPress={add} testID="activities-add-todo" />}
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
