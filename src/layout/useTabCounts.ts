import { useMemo } from 'react';
import { usePendingActivities } from '../features/activity/useActivityOverview';
import { useUnreadConversations } from '../features/chat/unread';
import type { TabName } from './tabs';

export function useTabCounts(): Record<TabName, number> {
  const chat = useUnreadConversations();
  const tasks = usePendingActivities();
  return useMemo(() => ({ home: 0, chat, tasks, work: 0 }), [chat, tasks]);
}
