import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { networkOnline, onNetworkChange } from '../../api/network';
import type { Account } from '../../auth/oauth';
import { onAccountForgotten } from '../../auth/session';
import { ChatClient, errorCode, sendErrorFrom } from './api';
import { forgetChatAccount } from './cleanup';
import { forgetDrafts } from './drafts';
import { clearOpenedFiles, dropFile, sweepStaging } from './files';
import { allPendingFileUris, cachedConversations, cachedSummary, storeSummary, dropConversation, cachedMessages, forgetAccount, pendingFor, removePending, savePendings, storeConversations, storeMessages } from './db';
import { composeBody, mentionsInText } from './html';
import { bodyPreview } from './markdown';
import {
  callNoticeChanges,
  channelInfoFromStore,
  conversationFrom,
  conversationPage,
  conversationPhotos,
  listOrder,
  type ArchivedSummary,
  fullMessages,
  lastMessageOf,
  membersFromStore,
  messagePatches,
  messagesFromStore,
  type MessagePatch,
  reactionUpdates,
  seenFromStore,
  subChannelsFromStore,
  typingFromStore,
  type ChannelInfo,
} from './odoo';
import { isShownWork, workFrom, workOf, type Work } from './coworker';
import { noticeTicket } from './tickets';
import { featuresFromCache, featuresFromSession, noFeatures, urgentLeftFrom, type ChatFeatures } from './features';
import { Outbox, retryDelay, type Sent } from './outbox';
import { Realtime, type Notification, type RealtimeState } from './realtime';
import type { Conversation, Member, Message, Pending, PendingFile, Reaction } from './types';
import { setUploadProgress } from './progress';
import { bubblePendings, type BatchSend } from './batch';
import { captionsFor, cleanCaption } from './captions';
import { onPresenceChange, userInApp } from '../call/presence';
import { notePhotoList, notePhotos } from '../people/photos';
import { noteStatuses } from '../people/statuses';
import { resetFolds } from './fold';

export type Typist = { partnerId: number; name: string; until: number };

export type Thread = {
  messages: Message[];
  loading: boolean;
  loaded: boolean;
  hasOlder: boolean;
  loadingOlder: boolean;
  error: string | null;
  members: Member[];
  typing: Typist[];
  hasNewer: boolean;
  info: ChannelInfo | null;
  subChannels: Record<number, number>;
  works: Work[];
  loads: number;
};

export type Delivered = { key: string; messageId: number; pending: Pending };

export type ChatState = {
  accountId: string | null;
  partnerId: number;
  userId: number;
  origin: string;
  conversations: Conversation[];
  nextCursor: string | null;
  listLoading: boolean;
  listLoaded: boolean;
  listError: string | null;
  threads: Record<number, Thread>;
  pending: Pending[];
  delivered: Delivered[];
  sent: Record<number, string>;
  online: boolean;
  realtime: RealtimeState;
  openChannels: number[];
  invited: number[];
  archivedSummary: ArchivedSummary | null;
  archived: Conversation[] | null;
  archivedCursor: string | null;
  archivedLoading: boolean;
  features: ChatFeatures;
  starred: number;
};

const emptyThread: Thread = { messages: [], loading: false, loaded: false, hasOlder: true, loadingOlder: false, error: null, members: [], typing: [], hasNewer: false, info: null, subChannels: {}, works: [], loads: 0 };
const pageSize = 30;
const typingMs = 6000;

let state: ChatState = {
  accountId: null,
  partnerId: 0,
  userId: 0,
  origin: '',
  conversations: [],
  nextCursor: null,
  listLoading: false,
  listLoaded: false,
  listError: null,
  threads: {},
  pending: [],
  delivered: [],
  sent: {},
  online: true,
  realtime: 'closed',
  openChannels: [],
  invited: [],
  archivedSummary: null,
  archived: null,
  archivedCursor: null,
  archivedLoading: false,
  features: noFeatures,
  starred: 0,
};

const listeners = new Set<() => void>();
let client: ChatClient | null = null;
let outbox: Outbox | null = null;
let realtime: Realtime | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let readTimers = new Map<number, ReturnType<typeof setTimeout>>();
let awayFromBottom = new Set<number>();
let teardown: (() => void)[] = [];
let active = false;

type ListSummary = Pick<ChatState, 'features' | 'archivedSummary' | 'starred'>;

export function listSummaryFrom(raw: unknown): ListSummary {
  const value = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const archived = value.archivedSummary !== null && typeof value.archivedSummary === 'object' ? (value.archivedSummary as Record<string, unknown>) : null;
  return {
    features: featuresFromCache(value.features),
    archivedSummary: archived && typeof archived.count === 'number' && typeof archived.unread === 'number' ? { count: archived.count, unread: archived.unread } : null,
    starred: typeof value.starred === 'number' && value.starred >= 0 ? value.starred : 0,
  };
}

let storedSummary = '';

function set(next: Partial<ChatState>) {
  const before = state;
  state = { ...state, ...next };
  if (state.accountId && state.accountId === before.accountId && (state.features !== before.features || state.archivedSummary !== before.archivedSummary || state.starred !== before.starred)) {
    const summary: ListSummary = { features: state.features, archivedSummary: state.archivedSummary, starred: state.starred };
    const key = `${state.accountId}:${JSON.stringify(summary)}`;
    if (key !== storedSummary) {
      storedSummary = key;
      storeSummary(state.accountId, summary);
    }
  }
  listeners.forEach((listener) => listener());
}

export function subscribeChat(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useChat<T>(select: (current: ChatState) => T): T {
  return useSyncExternalStore(subscribeChat, () => select(state));
}

export function getChat(): ChatState {
  return state;
}

export function threadOf(current: ChatState, channelId: number): Thread {
  return current.threads[channelId] ?? emptyThread;
}

function patchThread(channelId: number, patch: Partial<Thread> | ((thread: Thread) => Partial<Thread>)) {
  const thread = threadOf(state, channelId);
  const next = typeof patch === 'function' ? patch(thread) : patch;
  set({ threads: { ...state.threads, [channelId]: { ...thread, ...next } } });
}

function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  if (!incoming.length) return existing;
  const byId = new Map(existing.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

function scheduleRetry() {
  if (retryTimer || !outbox) return;
  const waiting = state.pending.filter((item) => item.state === 'queued');
  if (!waiting.length) return;
  const delay = retryDelay(Math.max(1, ...waiting.map((item) => item.attempts)));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flush();
  }, delay);
}

async function flush() {
  if (!outbox) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  await outbox.flush();
  scheduleRetry();
}

function notePeople(store: unknown) {
  notePhotos(state.accountId, store);
  noteStatuses(state.accountId, store);
}

const deliveredListeners = new Set<(sent: Sent) => void>();

export function onDelivered(listener: (sent: Sent) => void): () => void {
  deliveredListeners.add(listener);
  return () => deliveredListeners.delete(listener);
}

function delivered(sent: Sent) {
  deliveredTogether([sent]);
}

function deliveredTogether(sents: Sent[]) {
  if (!sents.length) return;
  const channelId = sents[0].pending.channelId;
  const parsed = new Map<unknown, Message[]>();
  const keys = { ...state.sent };
  const found: Message[] = [];
  const waiting: Delivered[] = [];
  for (const sent of sents) {
    const { pending } = sent;
    stampSend(pending.key, 'delivered');
    deliveredListeners.forEach((listener) => listener(sent));
    pending.files.forEach((file) => dropFile(file.uri));
    keys[sent.messageId] = pending.key;
    let messages = parsed.get(sent.data);
    if (!messages) {
      notePeople(sent.data);
      const urgentLeft = urgentLeftFrom(sent.data);
      if (urgentLeft !== null) setFeatures({ urgentLeft });
      messages = messagesFromStore(sent.data, state.partnerId);
      parsed.set(sent.data, messages);
    }
    const message = messages.find((item) => item.id === sent.messageId);
    if (message) found.push(message);
    else waiting.push({ key: pending.key, messageId: sent.messageId, pending });
  }
  if (sents.some((sent) => state.sent[sent.messageId] !== sent.pending.key)) set({ sent: keys });
  if (found.length) {
    upsertMessages(channelId, found);
    touchConversation(channelId, found.reduce((last, message) => (message.id > last.id ? message : last)));
  }
  if (waiting.length) {
    const gone = new Set(waiting.map((item) => item.key));
    set({ delivered: [...state.delivered.filter((item) => !gone.has(item.key)), ...waiting] });
    void fetchNewer(channelId);
  }
}

function takeWorks(channelId: number, incoming: Work[]) {
  if (!state.threads[channelId]) return;
  patchThread(channelId, (thread) => {
    const byTurn = new Map(thread.works.map((work) => [work.turnId, work]));
    for (const work of incoming) byTurn.set(work.turnId, work);
    return { works: [...byTurn.values()].filter(isShownWork) };
  });
}

export async function loadWorks(channelId: number) {
  const result = await workOf(channelId);
  if (result.ok) takeWorks(channelId, result.value);
}

export function patchInfo(channelId: number, patch: Partial<ChannelInfo>) {
  const thread = state.threads[channelId];
  if (!thread?.info) return;
  patchThread(channelId, { info: { ...thread.info, ...patch } });
}

export function setFeatures(patch: Partial<ChatFeatures>) {
  set({ features: { ...state.features, ...patch } });
}

export function forgetConversation(channelId: number) {
  set({ conversations: state.conversations.filter((item) => item.id !== channelId) });
}

export async function reloadThread(channelId: number) {
  await loadLatest(channelId);
}

export function patchMessages(patches: Map<number, MessagePatch>) {
  if (!patches.size) return;
  let threads: Record<number, Thread> | null = null;
  for (const [key, thread] of Object.entries(state.threads)) {
    if (!thread.messages.some((message) => patches.has(message.id))) continue;
    const messages = thread.messages.map((message) => {
      const patch = patches.get(message.id);
      return patch ? { ...message, ...patch } : message;
    });
    threads = { ...(threads ?? state.threads), [Number(key)]: { ...thread, messages } };
    if (state.accountId) void storeMessages(state.accountId, Number(key), messages.filter((message) => patches.has(message.id)));
  }
  if (threads) set({ threads });
}

function upsertMessages(channelId: number, incoming: Message[]) {
  if (!incoming.length || !state.accountId) return;
  const arrived = new Set(incoming.map((message) => message.id));
  if (state.threads[channelId]) patchThread(channelId, (thread) => ({ messages: mergeMessages(thread.messages, incoming) }));
  if (state.delivered.some((item) => arrived.has(item.messageId))) set({ delivered: state.delivered.filter((item) => !arrived.has(item.messageId)) });
  void storeMessages(state.accountId, channelId, incoming);
}

function touchConversation(channelId: number, message: Message): boolean {
  const index = state.conversations.findIndex((conversation) => conversation.id === channelId);
  if (index < 0) return false;
  const current = state.conversations[index];
  if (current.last && current.last.id > message.id) return true;
  const mine = message.authorId === state.partnerId;
  const visible = readingNow(channelId);
  const updated: Conversation = {
    ...current,
    activityAt: Math.max(current.activityAt, message.date),
    last: lastMessageOf(message, bodyPreview(message.body)),
    unread: mine || visible ? current.unread : current.unread + 1,
  };
  const rest = state.conversations.filter((conversation) => conversation.id !== channelId);
  const conversations = listOrder([updated, ...rest]);
  set({ conversations });
  if (state.accountId) void storeConversations(state.accountId, [updated], false);
  return true;
}

const realtimeListeners = new Set<(notification: Notification) => void>();

export function onRealtimeNotifications(listener: (notification: Notification) => void): () => void {
  realtimeListeners.add(listener);
  return () => realtimeListeners.delete(listener);
}

const extraChannels = new Map<string, Map<string, number>>();

export function subscribeRealtimeChannel(accountId: string, channel: string): () => void {
  const held = extraChannels.get(accountId) ?? new Map<string, number>();
  extraChannels.set(accountId, held);
  held.set(channel, (held.get(channel) ?? 0) + 1);
  if (state.accountId === accountId) realtime?.listen(channel);
  return () => {
    const left = (held.get(channel) ?? 1) - 1;
    if (left > 0) {
      held.set(channel, left);
      return;
    }
    held.delete(channel);
    if (!held.size) extraChannels.delete(accountId);
    if (state.accountId === accountId) realtime?.forget(channel);
  };
}

function noteInvitations(store: unknown) {
  const channels = (store as { 'discuss.channel'?: { id?: unknown; invited_member_ids?: unknown }[] } | null)?.['discuss.channel'];
  if (!Array.isArray(channels)) return;
  let next = state.invited;
  for (const channel of channels) {
    if (typeof channel?.id !== 'number' || !('invited_member_ids' in channel)) continue;
    const commands = Array.isArray(channel.invited_member_ids) ? channel.invited_member_ids : [];
    const invited = commands.some((command: unknown) => Array.isArray(command) && command[0] === 'ADD' && Array.isArray(command[1]) && command[1].length > 0);
    next = invited ? [...new Set([...next, channel.id])] : next.filter((id) => id !== channel.id);
  }
  if (next !== state.invited) set({ invited: next });
}

export function invitedChannels(): number[] {
  return state.invited;
}

export function setStarredCount(accountId: string, next: number) {
  if (state.accountId !== accountId) return;
  const starred = Math.max(0, next);
  if (starred !== state.starred) set({ starred });
}

export function noteStarToggled(accountId: string, starred: boolean) {
  setStarredCount(accountId, state.starred + (starred ? 1 : -1));
}

function onNotifications(notifications: Notification[]) {
  for (const notification of notifications) {
    notePeople(notification.payload);
    for (const listener of realtimeListeners) listener(notification);
    noteInvitations(notification.payload);
    if (notification.type === 'discuss.channel/new_message') {
      const payload = notification.payload as { data?: unknown; id?: unknown; temporary_id?: unknown };
      const channelId = typeof payload.id === 'number' ? payload.id : 0;
      notePeople(payload.data);
      const messages = messagesFromStore(payload.data, state.partnerId).filter((message) => message.channelId === channelId);
      if (!channelId || !messages.length) continue;
      const own = ownSend(payload.temporary_id, messages);
      if (own) set({ sent: { ...state.sent, [own.messageId]: own.key } });
      upsertMessages(channelId, messages);
      if (own) void confirmSend(own.key, own.messageId);
      const known = touchConversation(channelId, messages[messages.length - 1]);
      if (!known) void refreshConversations();
      if (readingNow(channelId)) scheduleRead(channelId);
      continue;
    }
    if (notification.type === 'kaitech_chat.ticket') {
      noticeTicket(notification.payload);
      continue;
    }
    if (notification.type === 'kaitech_chat.work') {
      const payload = notification.payload as { channel_id?: unknown; works?: unknown };
      const works = Array.isArray(payload.works) ? payload.works.map(workFrom).filter((work): work is Work => work !== null) : [];
      if (typeof payload.channel_id === 'number') takeWorks(payload.channel_id, works);
      continue;
    }
    if (notification.type === 'mail.message/toggle_star') {
      const payload = notification.payload as { message_ids?: unknown; starred?: unknown };
      const ids = Array.isArray(payload.message_ids) ? payload.message_ids.filter((item): item is number => typeof item === 'number') : [];
      patchMessages(new Map(ids.map((messageId) => [messageId, { starred: payload.starred === true }])));
      continue;
    }
    if (notification.type !== 'mail.record/insert') continue;
    const data = notification.payload;
    patchMessages(messagePatches(data));
    reloadCallNotices(data);
    for (const message of fullMessages(data, state.partnerId)) {
      if (state.threads[message.channelId]?.messages.some((existing) => existing.id === message.id)) upsertMessages(message.channelId, [message]);
    }
    const reactions = reactionUpdates(data, state.partnerId, currentReactions);
    if (reactions.size) {
      const threads = { ...state.threads };
      for (const [channelId, thread] of Object.entries(threads)) {
        if (!thread.messages.some((message) => reactions.has(message.id))) continue;
        threads[Number(channelId)] = {
          ...thread,
          messages: thread.messages.map((message) => (reactions.has(message.id) ? { ...message, reactions: reactions.get(message.id) ?? [] } : message)),
        };
      }
      set({ threads });
    }
    for (const seen of seenFromStore(data)) {
      if (seen.partnerId === state.partnerId) {
        const conversation = state.conversations.find((item) => item.id === seen.channelId);
        if (conversation && conversation.last && conversation.last.id <= seen.seenMessageId && conversation.unread) {
          set({ conversations: state.conversations.map((item) => (item.id === seen.channelId ? { ...item, unread: 0 } : item)) });
        }
      }
      if (!state.threads[seen.channelId]) continue;
      patchThread(seen.channelId, (thread) => {
        const others = thread.members.filter((member) => member.partnerId !== seen.partnerId);
        const before = thread.members.find((member) => member.partnerId === seen.partnerId)?.seenMessageId ?? 0;
        return { members: [...others, { partnerId: seen.partnerId, seenMessageId: Math.max(before, seen.seenMessageId) }] };
      });
    }
    for (const typing of typingFromStore(data)) {
      if (typing.partnerId === state.partnerId || !state.threads[typing.channelId]) continue;
      patchThread(typing.channelId, (thread) => {
        const others = thread.typing.filter((typist) => typist.partnerId !== typing.partnerId);
        return { typing: typing.typing ? [...others, { partnerId: typing.partnerId, name: typing.name, until: Date.now() + typingMs }] : others };
      });
      if (typing.typing) setTimeout(() => expireTyping(typing.channelId), typingMs + 100);
    }
  }
}

function reloadCallNotices(data: unknown) {
  const { messageIds, endedHistoryIds } = callNoticeChanges(data);
  if (!messageIds.length && !endedHistoryIds.length) return;
  const started = new Set(messageIds);
  const ended = new Set(endedHistoryIds);
  for (const thread of Object.values(state.threads)) {
    for (const message of thread.messages) {
      if (started.has(message.id) || (message.callHistoryId !== undefined && ended.has(message.callHistoryId))) void reloadMessage(message.channelId, message.id);
    }
  }
}

async function reloadMessage(channelId: number, messageId: number) {
  const current = client;
  if (!current) return;
  try {
    const page = await current.messages(channelId, { around: messageId, limit: 2 });
    if (client !== current) return;
    notePeople(page.data);
    upsertMessages(channelId, messagesFromStore(page.data, state.partnerId).filter((message) => message.id === messageId));
  } catch {
    return;
  }
}

function expireTyping(channelId: number) {
  const thread = state.threads[channelId];
  if (!thread?.typing.length) return;
  const now = Date.now();
  const typing = thread.typing.filter((typist) => typist.until > now);
  if (typing.length !== thread.typing.length) patchThread(channelId, { typing });
}

const offlineGraceMs = 2000;
let reached = false;
let offlineTimer: ReturnType<typeof setTimeout> | null = null;

function connected(): boolean {
  return networkOnline() || reached || state.realtime === 'open';
}

function settleOnline(afterRefresh = false) {
  if (connected()) {
    if (offlineTimer) clearTimeout(offlineTimer);
    offlineTimer = null;
    if (state.online) return;
    set({ online: true });
    void flush();
    if (!afterRefresh) void refreshConversations();
    return;
  }
  if (!state.online || offlineTimer) return;
  offlineTimer = setTimeout(() => {
    offlineTimer = null;
    if (!connected() && state.online) set({ online: false });
  }, offlineGraceMs);
}

function noteListAnswer(error: unknown | null) {
  if (error === null) reached = true;
  else if (errorCode(error) === 'network') reached = false;
  else return;
  settleOnline(error === null);
}

function onRealtimeState(next: RealtimeState, reconnected: boolean) {
  set({ realtime: next });
  settleOnline();
  if (next === 'open' && reconnected) {
    void refreshConversations();
    for (const channelId of state.openChannels) void fetchNewer(channelId);
  }
}

function stop() {
  realtime?.stop();
  realtime = null;
  client = null;
  outbox = null;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  if (offlineTimer) clearTimeout(offlineTimer);
  offlineTimer = null;
  reached = false;
  readTimers.forEach((timer) => clearTimeout(timer));
  readTimers = new Map();
  awayFromBottom = new Set();
  teardown.forEach((undo) => undo());
  teardown = [];
}

async function loadFeatures(current: ChatClient) {
  try {
    const info = await current.sessionInfo();
    if (client === current) set({ features: featuresFromSession(info) });
  } catch {
    return;
  }
}

export function startChat(account: Account) {
  if (state.accountId === account.id && client) return;
  if (state.accountId !== account.id) resetFolds();
  stop();
  client = new ChatClient(account);
  const pending = pendingFor(account.id);
  sweepStaging(allPendingFileUris());
  state = {
    ...state,
    accountId: account.id,
    partnerId: account.partnerId,
    userId: account.userId,
    origin: account.origin,
    online: networkOnline(),
    conversations: listOrder(cachedConversations(account.id)),
    nextCursor: null,
    listLoading: false,
    listLoaded: false,
    listError: null,
    threads: {},
    pending,
    delivered: [],
    sent: {},
    openChannels: [],
    invited: [],
    archived: null,
    archivedCursor: null,
    archivedLoading: false,
    ...listSummaryFrom(cachedSummary(account.id)),
  };
  leaving = new Set();
  dropRefreshAsked();
  listeners.forEach((listener) => listener());
  const current = client;
  void loadFeatures(current);
  outbox = new Outbox(
    {
      upload: async (item: Pending, file: PendingFile) => {
        stampSend(item.key, 'upload');
        try {
          return await current.upload(item.channelId, file, (fraction) => setUploadProgress(file.key, fraction));
        } catch (error) {
          throw sendErrorFrom(error);
        } finally {
          setUploadProgress(file.key, null);
        }
      },
      post: async (item: Pending, files) => {
        const mentions = mentionsInText(item.text, item.mentions);
        try {
          return await current.post({
            key: item.key,
            channelId: item.channelId,
            body: composeBody(item.text, mentions),
            parentId: item.parentId,
            partnerIds: item.quietMentions ? [] : mentions.map((mention) => mention.id),
            mentionTokens: item.quietMentions ? {} : Object.fromEntries(mentions.filter((mention) => mention.token).map((mention) => [String(mention.id), mention.token as string])),
            files,
            captions: captionsFor(item.files, files.map((file) => file.attachmentId)),
            urgent: item.urgent === true,
            ...(item.rich ? { rich: item.rich } : {}),
          });
        } catch (error) {
          throw sendErrorFrom(error);
        }
      },
      postBatch: async (batchKey: string, bubbles: Pending[], files) => {
        const [first] = bubbles;
        try {
          const posted = await current.postBatch({
            batchKey,
            channelId: first.channelId,
            parentId: first.parentId,
            partnerIds: first.mentions.map((mention) => mention.id),
            mentionTokens: Object.fromEntries(first.mentions.filter((mention) => mention.token).map((mention) => [String(mention.id), mention.token as string])),
            files: bubbles.flatMap((bubble, index) => files[index].map((file, at) => ({ ...file, caption: cleanCaption(bubble.files[at]?.caption) }))),
          });
          return files.map((uploaded) => {
            const bubble = posted.bubbles.find((answer) => answer.attachmentIds.includes(uploaded[0]?.attachmentId)) ?? posted.bubbles[0];
            return { messageId: bubble.messageId, data: posted.data };
          });
        } catch (error) {
          throw sendErrorFrom(error);
        }
      },
    },
    { save: savePendings, remove: removePending },
    (items) => {
      if (client === current) set({ pending: items });
    },
    delivered,
    deliveredTogether,
  );
  outbox.load(pending);
  active = userInApp(AppState.currentState);
  realtime = new Realtime(current, onNotifications, onRealtimeState);
  for (const channel of extraChannels.get(account.id)?.keys() ?? []) realtime.listen(channel);
  if (active) realtime.start();
  void refreshConversations();
  void flush();
  const stopNetwork = onNetworkChange((online) => {
    if (!online) reached = false;
    realtime?.reconnectNow();
    settleOnline();
  });
  const stopPresence = onPresenceChange((next) => {
    const nowActive = userInApp(next);
    if (nowActive === active) return;
    active = nowActive;
    if (active) {
      realtime?.start();
      void refreshConversations();
      void flush();
      for (const channelId of state.openChannels) {
        void fetchNewer(channelId);
        scheduleRead(channelId);
      }
    } else {
      realtime?.stop();
    }
  });
  teardown = [stopNetwork, stopPresence];
}

export function stopChat() {
  stop();
  leaving = new Set();
  dropRefreshAsked();
  set({ accountId: null, conversations: [], threads: {}, pending: [], delivered: [], sent: {}, openChannels: [], invited: [], archivedSummary: null, archived: null, archivedCursor: null, features: noFeatures, starred: 0 });
}

onAccountForgotten((id) => {
  if (state.accountId === id) stopChat();
  clearOpenedFiles(id);
  void forgetChatAccount(id, { pendingFor, dropFile, forgetDrafts, forgetAccount });
});

let refreshAsked: { done: Promise<void>; settle: () => void } | null = null;

function askRefresh(): Promise<void> {
  if (!refreshAsked) {
    let settle!: () => void;
    const done = new Promise<void>((resolve) => (settle = resolve));
    refreshAsked = { done, settle };
  }
  return refreshAsked.done;
}

function dropRefreshAsked() {
  refreshAsked?.settle();
  refreshAsked = null;
}

function refreshIfAsked(current: ChatClient) {
  if (refreshAsked && client === current && !state.listLoading) void refreshConversations();
}

export async function refreshConversations(): Promise<void> {
  const current = client;
  const account = state.accountId;
  if (!current || !account) return;
  if (state.listLoading) return askRefresh();
  const answers = refreshAsked;
  refreshAsked = null;
  set({ listLoading: true, listError: null });
  try {
    try {
      const body = await current.conversations(null);
      if (client !== current) return;
      const page = conversationPage(body);
      notePhotoList(account, conversationPhotos(body));
      set({ conversations: listOrder(staying(page.conversations)), nextCursor: page.nextCursor, listLoaded: true, listLoading: false, archivedSummary: page.archived });
      noteListAnswer(null);
      await storeConversations(account, page.conversations, true);
    } catch (error) {
      if (client === current) {
        set({ listLoading: false, listError: errorCode(error) });
        noteListAnswer(error);
      }
    }
    refreshIfAsked(current);
  } finally {
    answers?.settle();
  }
}

export async function loadMoreConversations() {
  const current = client;
  const account = state.accountId;
  if (!current || !account || state.listLoading || !state.nextCursor) return;
  set({ listLoading: true });
  try {
    const body = await current.conversations(state.nextCursor);
    if (client !== current) return;
    const page = conversationPage(body);
    notePhotoList(account, conversationPhotos(body));
    const known = new Set(state.conversations.map((conversation) => conversation.id));
    set({ conversations: [...state.conversations, ...staying(page.conversations).filter((conversation) => !known.has(conversation.id))], nextCursor: page.nextCursor, listLoading: false });
    noteListAnswer(null);
    await storeConversations(account, page.conversations, false);
  } catch (error) {
    if (client === current) {
      set({ listLoading: false, listError: errorCode(error) });
      noteListAnswer(error);
    }
  }
  refreshIfAsked(current);
}

export function conversationById(current: ChatState, channelId: number): Conversation | null {
  return current.conversations.find((conversation) => conversation.id === channelId) ?? null;
}

const firstBatch = 20;

export function primeThread(channelId: number, everything: boolean): Thread {
  const known = state.threads[channelId];
  if (known) return everything ? known : { ...known, messages: known.messages.slice(-firstBatch) };
  if (!state.accountId) return emptyThread;
  return { ...emptyThread, messages: cachedMessages(state.accountId, channelId, everything ? Infinity : firstBatch) };
}

export function fillThreadFromCache(channelId: number) {
  const account = state.accountId;
  const thread = state.threads[channelId];
  if (!account || !thread) return;
  const cached = cachedMessages(account, channelId);
  const oldest = thread.messages[0]?.id;
  if (!cached.length || (oldest !== undefined && cached[cached.length - 1].id < oldest)) return;
  const known = new Set(thread.messages.map((message) => message.id));
  if (cached.every((message) => known.has(message.id))) return;
  patchThread(channelId, (latest) => ({ messages: mergeMessages(cached, latest.messages) }));
}

export function openThread(channelId: number, primed?: Message[], atBottom = true): () => void {
  if (!atBottom) awayFromBottom.add(channelId);
  set({ openChannels: [...state.openChannels, channelId] });
  if (!state.threads[channelId] && state.accountId) patchThread(channelId, { messages: primed ?? cachedMessages(state.accountId, channelId) });
  void loadLatest(channelId);
  scheduleRead(channelId);
  return () => {
    const index = state.openChannels.indexOf(channelId);
    if (index >= 0) set({ openChannels: state.openChannels.filter((_, position) => position !== index) });
    if (!state.openChannels.includes(channelId)) awayFromBottom.delete(channelId);
  };
}

export function setThreadAtBottom(channelId: number, atBottom: boolean) {
  if (atBottom !== awayFromBottom.has(channelId)) return;
  if (!atBottom) {
    awayFromBottom.add(channelId);
    return;
  }
  awayFromBottom.delete(channelId);
  if (state.openChannels.includes(channelId)) scheduleRead(channelId);
}

function readingNow(channelId: number): boolean {
  return active && state.openChannels.includes(channelId) && !awayFromBottom.has(channelId);
}

export async function loadLatest(channelId: number) {
  const current = client;
  if (!current || threadOf(state, channelId).loading) return;
  patchThread(channelId, { loading: true, error: null });
  try {
    const [page, info] = await Promise.all([current.messages(channelId, { limit: pageSize }), current.channel(channelId).catch(() => null)]);
    if (client !== current) return;
    notePeople(page.data);
    notePeople(info);
    const fetched = messagesFromStore(page.data, state.partnerId).filter((message) => message.channelId === channelId);
    const members = info ? (membersFromStore(info).get(channelId) ?? []) : threadOf(state, channelId).members;
    const channelInfo = info ? channelInfoFromStore(info, channelId, state.partnerId) : threadOf(state, channelId).info;
    patchThread(channelId, (thread) => {
      const oldest = fetched[0]?.id ?? Infinity;
      const newestCached = thread.messages[thread.messages.length - 1]?.id ?? 0;
      const contiguous = newestCached >= oldest || fetched.length < pageSize;
      return {
        messages: contiguous ? mergeMessages(thread.messages, fetched) : fetched,
        loading: false,
        loaded: true,
        hasOlder: fetched.length >= pageSize || (contiguous && thread.messages.some((message) => message.id < oldest)),
        members,
        info: channelInfo,
        hasNewer: false,
        loads: thread.loads + 1,
      };
    });
    if (channelInfo && channelInfo.type !== 'chat') void loadSubChannels(channelId);
    upsertMessages(channelId, fetched);
    scheduleRead(channelId);
  } catch (error) {
    if (client === current) patchThread(channelId, (thread) => ({ loading: false, error: errorCode(error), loads: thread.loads + 1 }));
  }
}

const newerPage = 100;

export async function fetchNewer(channelId: number) {
  const current = client;
  const thread = state.threads[channelId];
  if (!current || !thread) return;
  const newest = thread.messages[thread.messages.length - 1]?.id;
  if (!newest) return loadLatest(channelId);
  try {
    const page = await current.messages(channelId, { after: newest, limit: newerPage });
    if (client !== current) return;
    notePeople(page.data);
    const fetched = messagesFromStore(page.data, state.partnerId).filter((message) => message.channelId === channelId);
    upsertMessages(channelId, fetched);
    if (fetched.length < newerPage && state.threads[channelId]?.hasNewer) patchThread(channelId, { hasNewer: false });
    if (fetched.length) touchConversation(channelId, fetched[fetched.length - 1]);
  } catch {
    return;
  }
}

export async function loadAround(channelId: number, messageId: number): Promise<boolean> {
  const current = client;
  if (!current) return false;
  if (threadOf(state, channelId).messages.some((message) => message.id === messageId)) return true;
  try {
    const page = await current.messages(channelId, { around: messageId, limit: pageSize });
    if (client !== current) return false;
    notePeople(page.data);
    const fetched = messagesFromStore(page.data, state.partnerId).filter((message) => message.channelId === channelId);
    if (!fetched.some((message) => message.id === messageId)) return false;
    patchThread(channelId, (thread) => {
      const newestFetched = fetched[fetched.length - 1].id;
      const joins = thread.messages.some((message) => message.id <= newestFetched + 1 && message.id >= fetched[0].id);
      return { messages: joins ? mergeMessages(thread.messages, fetched) : fetched, hasOlder: true, hasNewer: !joins, loaded: true };
    });
    return true;
  } catch {
    return false;
  }
}

async function loadSubChannels(channelId: number) {
  const current = client;
  if (!current) return;
  try {
    const data = await current.subChannels(channelId);
    if (client !== current) return;
    const subChannels: Record<number, number> = {};
    for (const sub of subChannelsFromStore(data)) if (sub.fromMessageId) subChannels[sub.fromMessageId] = sub.id;
    patchThread(channelId, { subChannels });
  } catch {
    return;
  }
}

export async function openSubThread(channelId: number, messageId: number): Promise<number | null> {
  const known = threadOf(state, channelId).subChannels[messageId];
  if (known) return known;
  const current = client;
  if (!current) return null;
  try {
    const data = await current.openSubChannel(channelId, messageId);
    const sub = subChannelsFromStore(data).find((item) => item.fromMessageId === messageId);
    if (!sub) return null;
    patchThread(channelId, (thread) => ({ subChannels: { ...thread.subChannels, [messageId]: sub.id } }));
    return sub.id;
  } catch {
    return null;
  }
}

export async function loadOlder(channelId: number) {
  const current = client;
  const thread = threadOf(state, channelId);
  if (!current || thread.loadingOlder || !thread.hasOlder || !thread.messages.length) return;
  patchThread(channelId, { loadingOlder: true });
  try {
    const page = await current.messages(channelId, { before: thread.messages[0].id, limit: pageSize });
    if (client !== current) return;
    notePeople(page.data);
    const fetched = messagesFromStore(page.data, state.partnerId).filter((message) => message.channelId === channelId);
    patchThread(channelId, (latest) => ({ messages: mergeMessages(latest.messages, fetched), hasOlder: fetched.length >= pageSize, loadingOlder: false }));
    if (state.accountId) void storeMessages(state.accountId, channelId, fetched);
  } catch {
    if (client === current) patchThread(channelId, { loadingOlder: false });
  }
}

function scheduleRead(channelId: number) {
  if (!active || awayFromBottom.has(channelId) || readTimers.has(channelId)) return;
  readTimers.set(
    channelId,
    setTimeout(() => {
      readTimers.delete(channelId);
      void markRead(channelId);
    }, 400),
  );
}

async function markRead(channelId: number) {
  const current = client;
  const thread = state.threads[channelId];
  if (!current || !thread || !readingNow(channelId)) return;
  const newest = thread.messages[thread.messages.length - 1]?.id;
  if (!newest) return;
  const mine = thread.members.find((member) => member.partnerId === state.partnerId);
  const conversation = conversationById(state, channelId);
  if (conversation?.unread) set({ conversations: state.conversations.map((item) => (item.id === channelId ? { ...item, unread: 0 } : item)) });
  if (mine && mine.seenMessageId >= newest) return;
  try {
    await current.markAsRead(channelId, newest);
    patchThread(channelId, (latest) => ({
      members: [...latest.members.filter((member) => member.partnerId !== state.partnerId), { partnerId: state.partnerId, seenMessageId: newest }],
    }));
  } catch {
    return;
  }
}

export type Outgoing = BatchSend;

export function newKey(): string {
  return randomUUID();
}

const sendStarts = new Map<string, number>();
type SendClock = { started: number; last: string; logged: Set<string>; keys: string[] };
const sendClocks = new Map<string, SendClock>();

export function takeSendStart(key: string): number | undefined {
  const started = sendStarts.get(key);
  sendStarts.delete(key);
  return started;
}

function clockSend(keys: string[], startedAt: number | undefined) {
  if (startedAt === undefined) return;
  sendStarts.set(keys[keys.length - 1], startedAt);
  const clock = { started: startedAt, last: keys[keys.length - 1], logged: new Set<string>(), keys };
  for (const key of keys) sendClocks.set(key, clock);
}

function stampSend(key: string, stage: string): SendClock | undefined {
  const clock = sendClocks.get(key);
  if (!clock || clock.logged.has(stage)) return clock;
  clock.logged.add(stage);
  console.log(`[kaitech-perf] send_${stage}_ms=${(performance.now() - clock.started).toFixed(1)}`);
  return clock;
}

export function stampSendShown(key: string) {
  const clock = sendClocks.get(key);
  if (!clock || clock.last !== key) return;
  stampSend(key, 'shown');
  for (const each of clock.keys) sendClocks.delete(each);
}

export async function send(outgoing: Outgoing, startedAt?: number): Promise<string | null> {
  if (!outbox || !state.accountId) return null;
  if (!outgoing.rich && !outgoing.text.trim() && !outgoing.files.length) return null;
  const items = bubblePendings({ ...outgoing, mentions: mentionsInText(outgoing.text, outgoing.mentions) }, state.accountId, Date.now(), newKey);
  if (items) {
    const last = items[items.length - 1].key;
    clockSend(items.map((item) => item.key), startedAt);
    const adding = outbox.add(...items);
    void adding.then(() => {
      stampSend(last, 'queued');
      return flush();
    });
    return last;
  }
  const key = newKey();
  clockSend([key], startedAt);
  const item: Pending = {
    key,
    accountId: state.accountId,
    channelId: outgoing.channelId,
    text: outgoing.text.trim(),
    parentId: outgoing.parentId,
    mentions: mentionsInText(outgoing.text, outgoing.mentions),
    files: outgoing.files.map(({ caption, ...file }) => {
      const kept = outgoing.files.length > 1 ? cleanCaption(caption) : '';
      return { ...file, ...(kept ? { caption: kept } : {}), key: newKey(), attachmentId: null, ownershipToken: null };
    }),
    createdAt: Date.now(),
    attempts: 0,
    ...(outgoing.urgent ? { urgent: true } : {}),
    ...(outgoing.rich ? { rich: outgoing.rich, text: '', mentions: [], files: [] } : {}),
    state: 'queued',
    error: null,
  };
  const adding = outbox.add(item);
  void adding.then(() => {
    stampSend(key, 'queued');
    return flush();
  });
  return key;
}

export async function retrySend(key: string) {
  await outbox?.retry(key);
  void flush();
}

function ownSend(temporaryId: unknown, messages: Message[]): { key: string; messageId: number } | null {
  if (typeof temporaryId !== 'string' || !state.pending.some((item) => item.key === temporaryId)) return null;
  const mine = messages.filter((message) => message.authorId === state.partnerId);
  if (!mine.length) return null;
  return { key: temporaryId, messageId: Math.max(...mine.map((message) => message.id)) };
}

async function confirmSend(key: string, messageId: number) {
  const confirmed = await outbox?.confirm(key);
  confirmed?.files.forEach((file) => dropFile(file.uri));
  if (confirmed) deliveredListeners.forEach((listener) => listener({ pending: confirmed, messageId, data: null }));
}

export async function discardSend(key: string) {
  const removed = await outbox?.discard(key);
  removed?.files.forEach((file) => dropFile(file.uri));
}

function currentReactions(messageId: number): Reaction[] | undefined {
  for (const thread of Object.values(state.threads)) {
    const found = thread.messages.find((message) => message.id === messageId);
    if (found) return found.reactions;
  }
  return undefined;
}

export async function toggleReaction(message: Message, content: string): Promise<string | null> {
  const current = client;
  if (!current) return 'signedOut';
  const existing = message.reactions.find((reaction) => reaction.content === content);
  const add = !existing?.mine;
  try {
    const data = await current.react(message.id, content, add);
    const updates = reactionUpdates(data, state.partnerId, currentReactions);
    if (updates.has(message.id)) {
      patchThread(message.channelId, (thread) => ({
        messages: thread.messages.map((item) => (item.id === message.id ? { ...item, reactions: updates.get(message.id) ?? [] } : item)),
      }));
    }
    return null;
  } catch (error) {
    return errorCode(error);
  }
}

export function notifyTyping(channelId: number, typing: boolean) {
  void client?.typing(channelId, typing).catch(() => undefined);
}

export async function muteConversation(channelId: number, minutes: number): Promise<string | null> {
  const current = client;
  const account = state.accountId;
  if (!current || !account) return 'signedOut';
  try {
    const answer = await current.mute(channelId, minutes);
    if (answer.channel_id !== channelId) return 'answerMismatch';
    const mutedUntil = typeof answer.muted_until === 'string' ? answer.muted_until : null;
    if (state.accountId !== account) return null;
    const conversations = state.conversations.map((item) => (item.id === channelId ? { ...item, mutedUntil } : item));
    set({ conversations });
    const changed = conversations.find((item) => item.id === channelId);
    if (changed) void storeConversations(account, [changed], false);
    return null;
  } catch (error) {
    return errorCode(error);
  }
}

export function chatClient(): ChatClient | null {
  return client;
}

let leaving = new Set<number>();

function staying(conversations: Conversation[]): Conversation[] {
  return leaving.size ? conversations.filter((conversation) => !leaving.has(conversation.id)) : conversations;
}

function replaceConversation(updated: Conversation) {
  if (state.archived?.some((item) => item.id === updated.id)) set({ archived: state.archived.map((item) => (item.id === updated.id ? updated : item)) });
  if (!state.conversations.some((item) => item.id === updated.id)) return;
  set({ conversations: listOrder(state.conversations.map((item) => (item.id === updated.id ? updated : item))) });
  if (state.accountId) void storeConversations(state.accountId, [updated], false);
}

function knownConversation(channelId: number): Conversation | null {
  return conversationById(state, channelId) ?? state.archived?.find((item) => item.id === channelId) ?? null;
}

export async function setConversationRead(channelId: number, read: boolean): Promise<string | null> {
  const current = client;
  const conversation = knownConversation(channelId);
  const lastId = conversation?.last?.id;
  if (!current || !conversation || !lastId) return 'unavailable';
  const before = conversation.unread;
  replaceConversation({ ...conversation, unread: read ? 0 : Math.max(1, before) });
  try {
    if (read) await current.markAsRead(channelId, lastId);
    else await current.markUnread(channelId, lastId);
    return null;
  } catch (error) {
    const latest = client === current ? knownConversation(channelId) : null;
    if (latest) replaceConversation({ ...latest, unread: before });
    return errorCode(error);
  }
}

export async function setConversationPinned(channelId: number, pinned: boolean): Promise<string | null> {
  const current = client;
  const conversation = knownConversation(channelId);
  if (!current || !conversation || conversation.pinned === null) return 'unavailable';
  replaceConversation({ ...conversation, pinned });
  try {
    if ((await current.pin(channelId, pinned)) === pinned) return null;
    throw new Error('unavailable');
  } catch (error) {
    const latest = client === current ? knownConversation(channelId) : null;
    if (latest) replaceConversation({ ...latest, pinned: !pinned });
    return error instanceof Error && error.message === 'unavailable' ? 'unavailable' : errorCode(error);
  }
}

export type Removal = 'archive' | 'unarchive' | 'hide' | 'leave';

export function removalOf(channelId: number, kind: Removal): { apply: () => void; revert: () => void; commit: () => Promise<boolean> } | null {
  const current = client;
  const account = state.accountId;
  const listed = conversationById(state, channelId);
  const fromArchive = !listed;
  const conversation = listed ?? state.archived?.find((item) => item.id === channelId);
  if (!current || !account || !conversation) return null;
  const owned = () => client === current && state.accountId === account;
  const intoArchive = kind === 'archive' && !fromArchive;
  const unread = conversation.unread > 0 ? 1 : 0;
  const take = () => {
    if (fromArchive) set({ archived: (state.archived ?? []).filter((item) => item.id !== channelId) });
    else if (intoArchive) set({ conversations: state.conversations.filter((item) => item.id !== channelId), archivedSummary: { count: (state.archivedSummary?.count ?? 0) + 1, unread: (state.archivedSummary?.unread ?? 0) + unread } });
    else set({ conversations: state.conversations.filter((item) => item.id !== channelId) });
  };
  return {
    apply: () => {
      leaving.add(channelId);
      take();
    },
    revert: () => {
      leaving.delete(channelId);
      if (!owned()) return;
      if (fromArchive) set({ archived: [conversation, ...(state.archived ?? []).filter((item) => item.id !== channelId)] });
      else set({ conversations: listOrder([conversation, ...state.conversations.filter((item) => item.id !== channelId)]), ...(intoArchive && state.archivedSummary ? { archivedSummary: { count: Math.max(0, state.archivedSummary.count - 1), unread: Math.max(0, state.archivedSummary.unread - unread) } } : {}) });
    },
    commit: async () => {
      try {
        if (kind === 'archive' || kind === 'unarchive') {
          const updated = conversationFrom(await current.archive(channelId, kind === 'archive'));
          if (!updated || updated.archived !== (kind === 'archive')) return false;
        } else if (kind === 'hide') {
          await current.hide(channelId);
        } else {
          await current.leave(channelId);
        }
      } catch {
        return false;
      } finally {
        leaving.delete(channelId);
      }
      await dropConversation(account, channelId);
      if (owned() && (kind === 'unarchive' || kind === 'archive')) void refreshConversations();
      return true;
    },
  };
}

let archivedRun: Promise<void> | null = null;

export function loadArchived(more = false): Promise<void> {
  const current = client;
  if (!current) return Promise.resolve();
  if (state.archivedLoading) return archivedRun ?? Promise.resolve();
  if (more && !state.archivedCursor) return Promise.resolve();
  set({ archivedLoading: true });
  const run = fetchArchived(current, more).finally(() => {
    if (archivedRun === run) archivedRun = null;
  });
  archivedRun = run;
  return run;
}

async function fetchArchived(current: ChatClient, more: boolean) {
  try {
    const page = conversationPage(await current.conversations(more ? state.archivedCursor : null, { archived: true }));
    if (client !== current) return;
    const kept = staying(page.conversations);
    set({ archived: more ? [...(state.archived ?? []), ...kept] : kept, archivedCursor: page.nextCursor, archivedLoading: false });
  } catch {
    if (client === current) set({ archivedLoading: false, archived: state.archived ?? [] });
  }
}
