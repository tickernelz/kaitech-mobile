import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOneLineUntilScaled } from '../layout/windowClass';
import { space, useTheme } from '../theme';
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
  const { colors } = useTheme();
  const titleLines = useOneLineUntilScaled();
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.spine }} testID="push-header-top">
    <View style={styles.header} testID={testID}>
      {back ? <BackButton onPress={onBack} fallback={fallback} /> : null}
      <View style={[styles.titles, !back && styles.titleInset]}>
        <Text variant="headline" accessibilityRole="header" numberOfLines={titleLines} style={{ color: colors.onSpine }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" numberOfLines={1} style={{ color: colors.spineSoft }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions}
    </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: 2, paddingRight: space.x6, minHeight: appBarHeight },
  titles: { flex: 1 },
  titleInset: { paddingLeft: space.lg - 2 },
});
