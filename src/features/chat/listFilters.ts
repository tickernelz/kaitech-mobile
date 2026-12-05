import type { Conversation } from './types';

export type Filter = 'all' | 'unread' | 'mention' | 'people' | 'rooms' | 'agent';
const baseFilters: Filter[] = ['all', 'unread', 'rooms', 'people'];

export function listFilters(chatFilters: boolean, agents: boolean): Filter[] {
  if (!chatFilters) return baseFilters;
  return ['all', 'unread', 'mention', 'rooms', ...(agents ? (['agent'] as const) : []), 'people'];
}

export function matches(conversation: Conversation, filter: Filter): boolean {
  if (filter === 'unread') return conversation.unread > 0;
  if (filter === 'mention') return conversation.mentioned === true;
  if (filter === 'agent') return conversation.agent === true;
  if (filter === 'people') return conversation.type === 'chat';
  if (filter === 'rooms') return conversation.type !== 'chat';
  return true;
}

export function unreadCount(conversations: Conversation[]): number {
  return conversations.filter((conversation) => matches(conversation, 'unread')).length;
}

export function mentionCount(conversations: Conversation[]): number {
  return conversations.filter((conversation) => conversation.mentioned === true && conversation.unread > 0).length;
}
