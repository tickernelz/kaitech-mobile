import { useChat } from './chat';
import { listed, unreadCount } from './listFilters';

export function useUnreadConversations(): number {
  return useChat((state) => unreadCount(listed(state.conversations, state.features)));
}
