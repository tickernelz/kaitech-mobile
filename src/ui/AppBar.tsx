import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWindowClass } from '../layout/windowClass';
import { space, stroke, useTheme } from '../theme';
import { KMark } from './KMark';
import { Text } from './Text';

export const appBarHeight = 56;
export const panelHeadHeight = 64;

export function usePanelHead(): boolean {
  return useWindowClass().windowClass !== 'compact';
}
const markSize = 30;

export function TopAppBar({ title, subtitle, navigation, actions, switcher }: { title: string; subtitle?: string; navigation?: ReactNode; actions?: ReactNode; switcher?: ReactNode }) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const pushed = !!navigation;
  const panel = usePanelHead();
  return (
    <View style={[{ paddingTop: top, backgroundColor: colors.spine }, panel && { borderBottomWidth: stroke.thin, borderColor: colors.line }]} testID="app-bar-surface">
      <View style={[styles.bar, pushed ? styles.pushed : styles.root, panel && styles.panel]} testID="app-bar">
        {pushed ? navigation : panel ? null : <KMark size={markSize} />}
        {switcher ? (
          <View style={styles.title} accessibilityLabel={title} testID="app-bar-switcher">
            {switcher}
          </View>
        ) : (
          <View style={styles.title}>
            <Text variant={pushed ? 'headline' : 'title'} accessibilityRole="header" numberOfLines={1} style={{ color: colors.onSpine }} testID="app-bar-title">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="footnote" numberOfLines={1} style={{ color: colors.spineSoft }} testID="app-bar-subtitle">
                {subtitle}
              </Text>
            ) : null}
          </View>
        )}
        {actions}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: appBarHeight, flexDirection: 'row', alignItems: 'center', paddingRight: space.x6 },
  root: { paddingLeft: space.lg, gap: space.x10 },
  pushed: { paddingLeft: 2, gap: space.xs },
  title: { flex: 1, justifyContent: 'center' },
  panel: { height: panelHeadHeight, paddingLeft: space.x20, paddingRight: space.sm },
});
