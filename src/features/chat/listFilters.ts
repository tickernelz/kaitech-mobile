import { hasFeature, type ChatFeatures } from './features';
import type { Conversation } from './types';

export type Filter = 'all' | 'unread' | 'mention' | 'rooms' | 'agent';
const baseFilters: Filter[] = ['all', 'unread', 'rooms'];

export function listFilters(chatFilters: boolean, agents: boolean): Filter[] {
  if (!chatFilters) return baseFilters;
  return ['all', 'unread', 'mention', 'rooms', ...(agents ? (['agent'] as const) : [])];
}

export function matches(conversation: Conversation, filter: Filter): boolean {
  if (filter === 'unread') return conversation.unread > 0;
  if (filter === 'mention') return conversation.mentioned === true;
  if (filter === 'agent') return conversation.agent === true;
  if (filter === 'rooms') return conversation.type !== 'chat';
  return true;
}

export function listed(conversations: Conversation[], features: ChatFeatures): Conversation[] {
  const house = features.coworkerPartnerId;
  const kaibot = hasFeature(features, 'kaibot') ? features.kaibotPartnerId : null;
  if (house === null || kaibot === null || house === kaibot) return conversations;
  return conversations.filter((conversation) => !(conversation.type === 'chat' && conversation.partnerId === house));
}

export function unreadCount(conversations: Conversation[]): number {
  return conversations.filter((conversation) => matches(conversation, 'unread')).length;
}

export function mentionCount(conversations: Conversation[]): number {
  return conversations.filter((conversation) => conversation.mentioned === true && conversation.unread > 0).length;
}
