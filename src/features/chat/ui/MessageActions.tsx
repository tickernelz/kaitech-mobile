import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { selectedLook } from '../../../ui/pill';
import { Pressable } from '../../../ui/Pressable';
import { radius, space, useTheme } from '../../../theme';
import { Icon, type IconName } from '../../../ui/icons';
import { Sheet, SheetItem } from '../../../ui/Sheet';
import { Text } from '../../../ui/Text';
import { plainText } from '../html';
import type { Message } from '../types';
import { Avatar } from './Avatar';

const quick = ['\u{1F44D}', '\u2764\uFE0F', '\u{1F602}', '\u{1F64F}', '\u2705'];

export type MessageAction = 'reply' | 'copy' | 'sticker' | 'forward' | 'edit' | 'delete' | 'thread' | 'pin' | 'star' | 'unread' | 'link' | 'translate' | 'task' | 'activity' | 'meeting' | 'reactions' | 'readers' | 'emoji' | 'document';

export type ActionOptions = Partial<Record<MessageAction, boolean>>;

export function MessageActions({
  message,
  mine,
  readers,
  options,
  onClose,
  onReact,
  onAction,
}: {
  message: Message | null;
  mine: boolean;
  readers: number;
  options: ActionOptions;
  onClose: () => void;
  onReact: (message: Message, content: string) => void;
  onAction: (action: MessageAction, message: Message) => void;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const [more, setMore] = useState(false);
  if (!message) return null;
  const close = () => {
    setMore(false);
    onClose();
  };
  const act = (action: MessageAction) => () => {
    setMore(false);
    onAction(action, message);
  };
  const row = (action: MessageAction, icon: IconName, label: string, danger = false) =>
    options[action] ? <SheetItem key={action} icon={icon} label={label} onPress={act(action)} danger={danger} testID={`action-${action}`} /> : null;
  const tile = (action: MessageAction, icon: IconName, label: string) =>
    options[action] ? (
      <Pressable
        key={action}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={act(action)}
        testID={`action-${action}`}
        style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? colors.select : colors.surface2 }]}>
        <Icon name={icon} size={22} color={colors.ink} />
        <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    ) : null;
  const tiles = [tile('reply', 'reply', t('actions.reply')), tile('forward', 'forwardMessage', t('actions.forward')), tile('copy', 'copy', t('actions.copy'))].filter(Boolean);
  const extra = [
    row('thread', 'thread', t('actions.thread')),
    row('star', 'star', message.starred ? t('actions.unstar') : t('actions.star')),
    row('unread', 'unread', t('actions.unread')),
    row('link', 'link', t('actions.link')),
    row('translate', 'globe', message.translated ? t('actions.original') : t('actions.translate')),
    row('activity', 'clock', t('actions.activity')),
    row('meeting', 'calendar', t('actions.meeting')),
    row('reactions', 'people', t('actions.reactions')),
    row('sticker', 'favorite', t('actions.favoriteSticker')),
  ].filter(Boolean);
  const primary = [
    row('task', 'task', t('actions.task')),
    row('document', 'docAdd', t('actions.document')),
    row('pin', 'pin', message.pinnedAt ? t('actions.unpin') : t('actions.pin')),
    row('edit', 'edit', t('actions.edit')),
  ];
  const remove = row('delete', 'trash', t('actions.delete'), true);
  const said = plainText(message.body) || (message.attachments.length ? t('list.files', { count: message.attachments.length }) : '');
  return (
    <Sheet onClose={close} gap={space.x14} testID="message-actions">
      {said ? (
        <View style={styles.said} testID="message-actions-said">
          <Avatar name={message.author} seed={message.authorId ?? 0} partnerId={message.authorId} size={32} />
          <Text variant="callout" tone="inkSoft" numberOfLines={2} style={styles.flex}>
            {said}
          </Text>
        </View>
      ) : null}
      {options.emoji !== false ? (
        <View style={[styles.reactions, { backgroundColor: colors.surface2 }]}>
          {quick.map((emoji) => {
            const mineReaction = message.reactions.some((reaction) => reaction.content === emoji && reaction.mine);
            return (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={t('actions.react', { emoji })}
                accessibilityState={{ selected: mineReaction }}
                onPress={() => {
                  close();
                  onReact(message, emoji);
                }}
                style={[styles.emoji, mineReaction && selectedLook(colors)]}>
                <Text style={styles.emojiText}>{emoji}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel={t('actions.moreEmoji')} onPress={act('emoji')} style={styles.emoji} testID="action-emoji">
            <Icon name="emoji" color={colors.inkSoft} />
          </Pressable>
        </View>
      ) : null}
      {tiles.length ? <View style={styles.tiles}>{tiles}</View> : null}
      <View testID="message-actions-list">
        {primary}
        {mine ? (
          <SheetItem
            icon="eye"
            label={readers ? t('actions.readBy', { count: readers }) : t('actions.notRead')}
            onPress={options.readers ? act('readers') : undefined}
            testID="action-readers"
          />
        ) : null}
        {remove}
        {extra.length ? (
          more ? (
            extra
          ) : (
            <SheetItem icon="more" label={t('actions.more')} onPress={() => setMore(true)} testID="action-more" />
          )
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  said: { flexDirection: 'row', alignItems: 'center', gap: space.x10 },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: { flex: 1, minHeight: 60, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingVertical: space.sm },
  reactions: { flexDirection: 'row', justifyContent: 'space-around', borderRadius: radius.pill, padding: space.xs },
  emoji: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 26, lineHeight: 32 },
});
