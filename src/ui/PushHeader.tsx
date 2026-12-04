import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { appBarHeight } from './AppBar';
import { BackButton } from './BackButton';
import { Text } from './Text';

export function PushHeader({
  title,
  subtitle,
  back = true,
  onBack,
  fallback,
  actions,
  testID,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  fallback?: Href;
  actions?: ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.header} testID={testID}>
      {back ? <BackButton onPress={onBack} fallback={fallback} /> : null}
      <View style={[styles.titles, !back && styles.titleInset]}>
        <Text variant="title" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingVertical: space.xs, minHeight: appBarHeight },
  titles: { flex: 1 },
  titleInset: { paddingLeft: space.md },
});
