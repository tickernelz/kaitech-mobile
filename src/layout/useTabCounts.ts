import { useMemo } from 'react';
import { useLateActivities } from '../features/activity/useActivityOverview';
import { useUnreadConversations } from '../features/chat/unread';
import { useWaitingTickets } from '../features/tasks/TicketsPane';
import { noCount, type TabCount, type TabName } from './tabs';

export function useTabCounts(): Record<TabName, TabCount> {
  const chat = useUnreadConversations();
  const late = useLateActivities();
  const waiting = useWaitingTickets();
  return useMemo(
    () => ({ home: noCount, chat: { count: chat, more: false }, tasks: { count: late + waiting.count, more: waiting.more }, work: noCount }),
    [chat, late, waiting.count, waiting.more],
  );
}
