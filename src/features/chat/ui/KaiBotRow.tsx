import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { useTheme } from '../../../theme';
import { useOneLineUntilScaled } from '../../../layout/windowClass';
import { KaiBotAvatar } from '../../../ui/KaiBotAvatar';
import { Pressable } from '../../../ui/Pressable';
import { Text } from '../../../ui/Text';
import type { Programme } from '../../discovery/api';
import { parseServerDate } from '../../discovery/dates';
import { chatRow, rowAvatar } from './chatRow';
import { useChatFormat } from './format';

export const KaiBotProgrammeRow = memo(function KaiBotProgrammeRow({ programme, onPress }: { programme: Programme; onPress: () => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { listTime } = useChatFormat();
  const name = t('kaibot.name');
  const preview = programme.waiting > 0 ? t('list.kaibotWaiting', { count: programme.waiting }) : t('list.kaibotAsk', { name: programme.name });
  const time = listTime(parseServerDate(programme.last_activity_at)?.getTime() ?? 0);
  const lines = useOneLineUntilScaled();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, preview, time].filter(Boolean).join(', ')}
      onPress={onPress}
      testID="chat-coworker-open"
      style={({ pressed }) => [chatRow.row, { backgroundColor: pressed ? colors.surface2 : colors.surface }]}>
      <KaiBotAvatar size={rowAvatar} />
      <View style={chatRow.body}>
        <Text variant="row" numberOfLines={lines}>
          {name}
        </Text>
        <Text variant="callout" tone="inkSoft" numberOfLines={lines}>
          {preview}
        </Text>
      </View>
      <View style={chatRow.side}>
        <Text variant="footnote" tone="inkFaint">
          {time}
        </Text>
        {programme.waiting > 0 ? (
          <View style={[chatRow.badge, { backgroundColor: colors.primary }]} testID="chat-coworker-waiting">
            <Text variant="label" maxFontSizeMultiplier={1.4} style={{ color: colors.onPrimary }}>
              {programme.waiting > 99 ? '99+' : programme.waiting}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

export const KaiBotRow = memo(function KaiBotRow({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const name = t('kaibot.name');
  const preview = t('kaibot.start');
  const lines = useOneLineUntilScaled();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${preview}`}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      testID="chat-kaibot-open"
      style={({ pressed }) => [chatRow.row, { backgroundColor: pressed ? colors.surface2 : colors.surface }]}>
      <KaiBotAvatar size={rowAvatar} />
      <View style={chatRow.body}>
        <Text variant="row" numberOfLines={lines}>
          {name}
        </Text>
        <Text variant="callout" tone="inkSoft" numberOfLines={lines}>
          {preview}
        </Text>
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : null}
    </Pressable>
  );
});

