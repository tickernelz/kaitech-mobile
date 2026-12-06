import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { NavRail } from './NavRail';
import { InRail } from './railContext';
import type { TabName } from './tabs';
import { useWindowClass } from './windowClass';

export function RailFrame({ tab, children }: { tab: TabName; children: ReactNode }) {
  const { windowClass } = useWindowClass();
  const rail = windowClass !== 'compact';
  return (
    <InRail.Provider value={rail}>
      <View style={styles.row}>
        {rail ? <NavRail tab={tab} /> : null}
        <View style={styles.fill}>{children}</View>
      </View>
    </InRail.Provider>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  fill: { flex: 1 },
});
