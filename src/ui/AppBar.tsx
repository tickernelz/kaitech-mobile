import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space, useTheme } from '../theme';
import { Text } from './Text';

export const appBarHeight = 64;

export function TopAppBar({ title, navigation, actions }: { title: string; navigation?: ReactNode; actions?: ReactNode }) {
  const { material } = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top, backgroundColor: material.background }} testID="app-bar-surface">
      <View style={styles.bar} testID="app-bar">
        {navigation}
        <Text variant="title" accessibilityRole="header" numberOfLines={1} style={[styles.title, !navigation && styles.titleInset, { color: material.onSurface }]} testID="app-bar-title">
          {title}
        </Text>
        {actions}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: appBarHeight, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs },
  title: { flex: 1 },
  titleInset: { paddingLeft: space.md },
});
