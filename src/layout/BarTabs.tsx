import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme';
import { useBottomInset } from '../ui/insets';
import { NavBar } from './NavBar';
import { NavRail } from './NavRail';
import { TabBarSpace, tabBarCover } from './tabBar';
import { useTabScenes } from './TabScenes';
import { allTabs, routes } from './tabs';
import { useClientLanding } from './useClientLanding';
import { useTabWarmup } from '../features/tabWarmup';
import { useWindowClass } from './windowClass';

export function BarTabs() {
  const { material } = useTheme();
  const bottomInset = useBottomInset(0);
  const { fontScale } = useWindowDimensions();
  const { windowClass } = useWindowClass();
  const rail = windowClass !== 'compact';
  useClientLanding();
  useTabWarmup();
  const render = useTabScenes();
  return (
    <TabBarSpace value={rail ? 0 : tabBarCover(bottomInset, fontScale)}>
      <Tabs style={[styles.fill, styles.row, { backgroundColor: material.background }]}>
        <TabList style={styles.hidden}>
          {allTabs.map((name) => (
            <TabTrigger key={name} name={routes[name].name} href={routes[name].href} />
          ))}
        </TabList>
        {rail ? <NavRail /> : null}
        <TabSlot style={styles.slot} renderFn={render} detachInactiveScreens={false} />
        {rail ? null : <NavBar />}
      </Tabs>
    </TabBarSpace>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  slot: { flex: 1, isolation: 'isolate' },
  row: { flexDirection: 'row' },
  hidden: { display: 'none' },
});
