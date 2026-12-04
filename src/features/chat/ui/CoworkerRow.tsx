import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../../theme';
import { KMark } from '../../../ui/KMark';
import { Pressable } from '../../../ui/Pressable';
import { Text } from '../../../ui/Text';
import type { Programme } from '../../discovery/api';
import { parseServerDate } from '../../discovery/dates';
import { chatRow, rowAvatar } from './chatRow';
import { useChatFormat } from './format';

export const CoworkerRow = memo(function CoworkerRow({ programme, onPress }: { programme: Programme; onPress: () => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { listTime } = useChatFormat();
  const name = t('list.coworkerRow', { name: programme.name });
  const preview = programme.waiting > 0 ? t('list.coworkerWaiting', { count: programme.waiting }) : t('list.coworkerAsk');
  const time = listTime(parseServerDate(programme.last_activity_at)?.getTime() ?? 0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, preview, time].filter(Boolean).join(', ')}
      onPress={onPress}
      testID="chat-coworker-open"
      style={({ pressed }) => [chatRow.row, { backgroundColor: pressed ? colors.surface2 : colors.canvas }]}>
      <KMark size={rowAvatar} />
      <View style={chatRow.body}>
        <View style={chatRow.top}>
          <Text variant="headline" numberOfLines={1} style={styles.flex}>
            {name}
          </Text>
          <Text variant="footnote" tone="inkFaint">
            {time}
          </Text>
        </View>
        <View style={chatRow.top}>
          <Text variant="callout" tone="inkSoft" numberOfLines={1} style={styles.flex}>
            {preview}
          </Text>
          {programme.waiting > 0 ? (
            <View style={[chatRow.badge, { backgroundColor: colors.primary }]} testID="chat-coworker-waiting">
              <Text variant="label" maxFontSizeMultiplier={1.4} style={{ color: colors.onPrimary }}>
                {programme.waiting > 99 ? '99+' : programme.waiting}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
