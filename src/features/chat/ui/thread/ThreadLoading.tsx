import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { radius, space, useTheme } from '../../../../theme';
import { duration, easing, useMotion } from '../../../../theme/motion';
import { Text } from '../../../../ui/Text';

export function ThreadLoading({ inset }: { inset: number }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const entering = useMotion(FadeIn.duration(duration.base).easing(easing.standard));
  const exiting = useMotion(FadeOut.duration(duration.quick).easing(easing.standard));
  return (
    <Animated.View entering={entering} exiting={exiting} pointerEvents="none" style={[styles.fill, { paddingBottom: space.lg + inset }]} testID="thread-loading">
      <View style={[styles.pill, { backgroundColor: colors.surface2 }]} accessible accessibilityRole="progressbar" accessibilityLabel={t('thread.loading')}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text variant="footnote" tone="inkSoft">
          {t('thread.loading')}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill },
});
