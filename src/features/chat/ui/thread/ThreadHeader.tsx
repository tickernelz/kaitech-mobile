import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, space, useTheme } from '../../../../theme';
import { appBarHeight } from '../../../../ui/AppBar';
import { IconButton } from '../../../../ui/IconButton';
import { Pressable } from '../../../../ui/Pressable';
import { Text } from '../../../../ui/Text';
import { touchTarget } from '../../../../ui/touch';
import { CallButton } from '../../../call/ui/CallButton';

export type ThreadHeaderProps = {
  channelId: number;
  name: string;
  subtitle: string;
  typing: boolean;
  largeText?: boolean;
  status: string | null;
  call: boolean;
  onBack?: () => void;
  onInfo?: () => void;
  onMore: () => void;
};

export function ThreadHeader({ channelId, name, subtitle, typing, largeText = false, status, call, onBack, onInfo, onMore }: ThreadHeaderProps) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top, backgroundColor: colors.spine }} testID="thread-header">
      <View style={[styles.bar, !onBack && styles.barNoBack]} testID="thread-bar">
        {onBack ? <IconButton icon="back" label={t('thread.back')} onPress={onBack} testID="thread-back" /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('thread.openInfo', { name })}
          accessibilityHint={status ? t('thread.status', { status }) : subtitle}
          disabled={!onInfo}
          onPress={onInfo}
          style={({ pressed }) => [styles.heading, pressed && { backgroundColor: colors.surface2 }]}
          testID="thread-person">
          <Text variant="headline" numberOfLines={largeText ? 2 : 1} style={{ color: colors.onSpine }} testID="thread-title">
            {name}
          </Text>
          <Text variant="footnote" tone={typing ? 'link' : undefined} numberOfLines={1} accessibilityLiveRegion="polite" style={typing ? undefined : { color: colors.spineSoft }} testID="thread-subtitle">
            {subtitle}
          </Text>
        </Pressable>
        {call ? <CallButton channelId={channelId} channelName={name} /> : null}
        <IconButton icon="more" label={t('threadActions.more')} onPress={onMore} testID="thread-more" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: appBarHeight, paddingLeft: 2, paddingRight: space.x6 },
  barNoBack: { paddingLeft: space.lg - space.xs },
  heading: { flex: 1, minHeight: touchTarget, justifyContent: 'center', borderRadius: radius.md, paddingLeft: space.xs },
});
