import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { stroke, useTheme } from '../theme';
import { hideWhen, useCovered } from '../ui/cover';
import { listPaneWidth, useWindowClass } from './windowClass';

export function Panes({ list, detail, width = listPaneWidth }: { list: ReactNode; detail: ReactNode; width?: number }) {
  const { windowClass } = useWindowClass();
  const { colors } = useTheme();
  const covered = useCovered();
  const split = windowClass === 'expanded';
  return (
    <View style={[styles.fill, styles.row]}>
      <View style={split ? [styles.list, { width, borderColor: colors.line }] : styles.fill} importantForAccessibility={split ? hideWhen(covered) : 'auto'} testID="pane-list">
        {list}
      </View>
      {split ? (
        <SafeAreaView edges={['top']} style={styles.fill} testID="pane-detail">
          {detail}
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  list: { borderRightWidth: stroke.thin },
});
