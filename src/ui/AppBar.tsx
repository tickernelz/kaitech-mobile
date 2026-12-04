import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space, useTheme } from '../theme';
import { Text } from './Text';

export const appBarHeight = 56;

export function TopAppBar({ title, navigation, actions, switcher }: { title: string; navigation?: ReactNode; actions?: ReactNode; switcher?: ReactNode }) {
  const { material } = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top, backgroundColor: material.background }} testID="app-bar-surface">
      <View style={styles.bar} testID="app-bar">
        {navigation}
        {switcher ? (
          <View style={[styles.title, !navigation && styles.titleInset]} accessibilityLabel={title} testID="app-bar-switcher">
            {switcher}
          </View>
        ) : (
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={[styles.title, !navigation && styles.titleInset, { color: material.onSurface }]} testID="app-bar-title">
            {title}
          </Text>
        )}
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
