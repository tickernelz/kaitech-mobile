import { useMemo } from 'react';
import { useLateActivities } from '../features/activity/useActivityOverview';
import { useUnreadConversations } from '../features/chat/unread';
import { useWaitingTickets } from '../features/tasks/TicketsPane';
import type { TabName } from './tabs';

export function useTabCounts(): Record<TabName, number> {
  const chat = useUnreadConversations();
  const late = useLateActivities();
  const waiting = useWaitingTickets();
  return useMemo(() => ({ home: 0, chat, tasks: late + waiting, work: 0 }), [chat, late, waiting]);
}
