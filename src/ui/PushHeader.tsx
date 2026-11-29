import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { appBarHeight } from './AppBar';
import { IconButton } from './IconButton';
import { Text } from './Text';

export function PushHeader({
  title,
  subtitle,
  back = true,
  onBack,
  actions,
  testID,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  actions?: ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={styles.header} testID={testID}>
      {back ? (
        <IconButton icon="back" label={t('app.back')} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} testID="header-back" />
      ) : null}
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
