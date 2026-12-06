import { memo, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space, stroke, useTheme } from '../../../theme';
import { Chip } from '../../../ui/Blocks';
import { Button } from '../../../ui/Button';
import { haptic } from '../../../ui/haptic';
import { Icon } from '../../../ui/icons';
import { KaiBotAvatar } from '../../../ui/KaiBotAvatar';
import { Text } from '../../../ui/Text';
import { onRealtimeNotifications } from '../chat';
import { createCardStore, type CardStore } from '../coworker';
import { botActionNotice, botActions, decideBotAction, type BotAction, type BotActionState } from '../kaibot';
import { failureText } from './actions/failure';
import { MessageLane } from './MessageBubble';

export type BotStore = CardStore<number, BotAction | null>;

export function useBotActions(on: boolean): BotStore | null {
  const store = useMemo(
    () =>
      on
        ? createCardStore<number, BotAction | null>(async (ids) => {
            const result = await botActions(ids);
            return result.ok ? result.value : null;
          })
        : null,
    [on],
  );
  useEffect(() => {
    if (!store) return undefined;
    const off = onRealtimeNotifications((notification) => {
      if (notification.type !== 'kaitech_chat.bot_action') return;
      const notice = botActionNotice(notification.payload);
      if (notice) store.put(notice.messageId, notice.action);
    });
    return () => {
      off();
      store.dispose();
    };
  }, [store]);
  return store;
}

const tones: Record<BotActionState, 'neutral' | 'ok' | 'warn' | 'danger'> = { prepared: 'warn', done: 'ok', cancelled: 'neutral', failed: 'danger', expired: 'neutral' };

export const KaiBotCard = memo(function KaiBotCard({
  store,
  messageId,
  onOpen,
}: {
  store: BotStore;
  messageId: number;
  onOpen: (record: { model: string; id: number }) => void;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const ids = useMemo(() => [messageId], [messageId]);
  const subscribe = useCallback((listener: () => void) => store.subscribe(ids, listener), [store, ids]);
  useSyncExternalStore(subscribe, () => store.version(ids));
  const card = store.get(messageId);
  const [busy, setBusy] = useState<'confirm' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!card) return null;
  const decide = async (agree: boolean) => {
    setBusy(agree ? 'confirm' : 'cancel');
    setError(null);
    const result = await decideBotAction(card.id, agree);
    setBusy(null);
    if (result.ok) {
      if (agree && result.value.state === 'done') haptic.send();
      store.put(messageId, result.value);
    } else setError(failureText(t, result));
  };
  const open = card.state === 'prepared' && card.canDecide;
  return (
    <MessageLane mine={false} indent={false}>
      <View style={styles.column}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={`kaibot-card-${card.id}`}>
          <View style={styles.head}>
            <KaiBotAvatar size={20} />
            <Text variant="button" style={styles.flex}>
              {t('kaibot.newTask')}
            </Text>
            <Chip label={t(`kaibot.state.${card.state}`)} tone={tones[card.state]} />
          </View>
          <Text variant="row" testID={`kaibot-title-${card.id}`}>{card.title}</Text>
          {card.lines.map((line, index) => (
            <Text key={String(index)} variant="footnote" tone="inkSoft">
              {line}
            </Text>
          ))}
          {card.error || error ? (
            <Text variant="footnote" tone="dangerInk" testID={`kaibot-error-${card.id}`}>
              {error ?? card.error}
            </Text>
          ) : null}
          {open ? (
            <View style={styles.row}>
              <Button label={t('kaibot.confirm')} height={44} busy={busy === 'confirm'} disabled={busy !== null} onPress={() => void decide(true)} style={styles.flex} testID={`kaibot-confirm-${card.id}`} />
              <Button label={t('kaibot.cancel')} kind="outline" height={44} busy={busy === 'cancel'} disabled={busy !== null} onPress={() => void decide(false)} testID={`kaibot-cancel-${card.id}`} />
            </View>
          ) : null}
          {card.state === 'done' && card.record ? (
            <Button label={t('kaibot.openTask')} kind="outline" onPress={() => card.record && onOpen(card.record)} testID={`kaibot-open-${card.id}`} />
          ) : null}
        </View>
        {open ? (
          <View style={[styles.note, { backgroundColor: colors.neutralBand }]} testID={`kaibot-note-${card.id}`}>
            <Icon name="shield" size={20} color={colors.neutralInk} />
            <Text variant="footnote" style={[styles.flex, { color: colors.neutralInk }]}>
              {t('kaibot.note')}
            </Text>
          </View>
        ) : null}
      </View>
    </MessageLane>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { flex: 1, gap: space.x10 },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.md, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.x6 },
  row: { flexDirection: 'row', gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10, borderRadius: radius.card, paddingVertical: space.x10, paddingHorizontal: space.md },
});
