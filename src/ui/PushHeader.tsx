import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOneLineUntilScaled } from '../layout/windowClass';
import { space, stroke, useTheme } from '../theme';
import { appBarHeight, panelHeadHeight, usePanelHead } from './AppBar';
import { BackButton } from './BackButton';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { Text } from './Text';

export function PushHeader({
  title,
  subtitle,
  back = true,
  onBack,
  fallback,
  actions,
  onTitlePress,
  titleHint,
  testID,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  fallback?: Href;
  actions?: ReactNode;
  onTitlePress?: () => void;
  titleHint?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const titleLines = useOneLineUntilScaled();
  const panel = usePanelHead();
  const titles = (
    <>
      <Text variant={panel ? 'title' : 'headline'} accessibilityRole="header" numberOfLines={titleLines} style={{ color: colors.onSpine }}>
        {title}
      </Text>
      {subtitle ? (
        <View style={styles.subtitle}>
          <Text variant="footnote" numberOfLines={1} style={[styles.subtitleText, { color: colors.spineSoft }]}>
            {subtitle}
          </Text>
          {onTitlePress ? <Icon name="chevronDown" size={16} color={colors.spineSoft} /> : null}
        </View>
      ) : null}
    </>
  );
  return (
    <SafeAreaView edges={['top']} style={[{ backgroundColor: colors.spine }, panel && { borderBottomWidth: stroke.thin, borderColor: colors.line }]} testID="push-header-top">
    <View style={[styles.header, panel && styles.panel]} testID={testID}>
      {back ? <BackButton onPress={onBack} fallback={fallback} /> : null}
      {onTitlePress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
          accessibilityHint={titleHint}
          onPress={onTitlePress}
          style={[styles.titles, styles.pressable, !back && (panel ? styles.panelInset : styles.titleInset)]}
          testID={testID ? `${testID}-title` : undefined}>
          {titles}
        </Pressable>
      ) : (
        <View style={[styles.titles, !back && (panel ? styles.panelInset : styles.titleInset)]}>{titles}</View>
      )}
      {actions}
    </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: 2, paddingRight: space.x6, minHeight: appBarHeight },
  titles: { flex: 1 },
  pressable: { minHeight: 48, justifyContent: 'center' },
  subtitle: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  subtitleText: { flexShrink: 1 },
  titleInset: { paddingLeft: space.lg - 2 },
  panel: { minHeight: panelHeadHeight, paddingRight: space.sm },
  panelInset: { paddingLeft: space.x20 - 2 },
});
