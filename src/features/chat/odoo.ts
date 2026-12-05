import { photoFrom, type Photo } from '../people/photo';
import { cleanCaption } from './captions';
import { richOf, richPreview } from './rich';
import type { Attachment, CallRecord, Conversation, ConversationType, LastMessage, Member, Message, Reaction, ServerMedia } from './types';

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function records(data: unknown, model: string): Raw[] {
  if (!isRecord(data)) return [];
  const value = data[model];
  if (Array.isArray(value)) return value.filter(isRecord);
  return isRecord(value) ? [value] : [];
}

function id(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (isRecord(value)) return id(value.id);
  return null;
}

function ids(value: unknown): number[] {
  return Array.isArray(value) ? value.map(id).filter((item): item is number => item !== null) : [];
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value[0] === 'markup' && typeof value[1] === 'string') return value[1];
  return '';
}

export function utc(value: unknown): number {
  const match = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(text(value));
  if (!match) return 0;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  return Date.UTC(y, mo - 1, d, h, mi, s);
}

const conversationTypes: ConversationType[] = ['chat', 'group', 'channel'];

function lastMessage(value: unknown): LastMessage | null {
  if (!isRecord(value)) return null;
  const messageId = id(value.id);
  if (!messageId) return null;
  return {
    id: messageId,
    authorId: id(value.author_id),
    author: text(value.author),
    text: text(value.text),
    attachments: typeof value.attachments === 'number' ? value.attachments : 0,
    voice: value.voice === true,
    call: text(value.type) === 'notification' && !text(value.text),
    type: text(value.type),
    date: utc(value.date),
  };
}

export function conversationFrom(value: unknown): Conversation | null {
  if (!isRecord(value)) return null;
  const conversationId = id(value.id);
  const type = conversationTypes.find((candidate) => candidate === value.type);
  if (!conversationId || !type) return null;
  return {
    id: conversationId,
    type,
    name: text(value.name),
    partnerId: id(value.partner_id),
    photo: type === 'chat' ? null : (photoFrom(value.photo) ?? null),
    unread: typeof value.unread === 'number' ? value.unread : 0,
    mutedUntil: typeof value.muted_until === 'string' ? value.muted_until : null,
    activityAt: utc(value.activity_at),
    last: lastMessage(value.last_message),
    pinned: typeof value.pinned === 'boolean' ? value.pinned : null,
    archived: typeof value.archived === 'boolean' ? value.archived : null,
    mentioned: value.mentioned === true,
    agent: value.agent === true,
    bot: value.bot === 'kaibot' ? 'kaibot' : null,
  };
}

export type ArchivedSummary = { count: number; unread: number };

export function conversationPage(body: unknown): { conversations: Conversation[]; nextCursor: string | null; archived: ArchivedSummary | null } {
  if (!isRecord(body) || !Array.isArray(body.conversations)) return { conversations: [], nextCursor: null, archived: null };
  return {
    conversations: body.conversations.map(conversationFrom).filter((item): item is Conversation => item !== null),
    nextCursor: typeof body.next_cursor === 'string' ? body.next_cursor : null,
    archived: typeof body.archived_count === 'number' ? { count: body.archived_count, unread: typeof body.archived_unread === 'number' ? body.archived_unread : 0 } : null,
  };
}

export function listOrder(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.activityAt - a.activityAt || b.id - a.id);
}

export function conversationPhotos(body: unknown): [number, Photo | null][] {
  if (!isRecord(body) || !Array.isArray(body.conversations)) return [];
  const out: [number, Photo | null][] = [];
  for (const raw of body.conversations) {
    if (!isRecord(raw)) continue;
    const partnerId = raw.type === 'chat' ? id(raw.partner_id) : null;
    const photo = photoFrom(raw.photo);
    if (partnerId && photo !== undefined) out.push([partnerId, photo]);
    const last = isRecord(raw.last_message) ? raw.last_message : null;
    const authorId = last ? id(last.author_id) : null;
    const authorPhoto = last ? photoFrom(last.author_photo) : undefined;
    if (authorId && authorPhoto !== undefined) out.push([authorId, authorPhoto]);
  }
  return out;
}

function positive(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;
}

function serverMedia(value: Raw): ServerMedia | undefined {
  const media: ServerMedia = {
    width: positive(value.kaitech_mobile_width),
    height: positive(value.kaitech_mobile_height),
    pages: positive(value.kaitech_mobile_pages),
    thumbnail: value.has_thumbnail === true ? { token: text(value.thumbnail_access_token) || null } : undefined,
    thumbhash: text(value.kaitech_mobile_thumbhash) || undefined,
  };
  const known = Object.fromEntries(Object.entries(media).filter(([, field]) => field !== undefined)) as ServerMedia;
  return Object.keys(known).length ? known : undefined;
}

function attachmentFrom(value: Raw): Attachment | null {
  const attachmentId = id(value.id);
  if (!attachmentId) return null;
  const media = serverMedia(value);
  const caption = cleanCaption(value.caption);
  return {
    id: attachmentId,
    name: text(value.name),
    mimetype: text(value.mimetype),
    size: typeof value.file_size === 'number' ? value.file_size : 0,
    voice: Array.isArray(value.voice_ids) && value.voice_ids.length > 0,
    accessToken: text(value.raw_access_token) || null,
    checksum: text(value.checksum) || null,
    url: value.type === 'url' ? text(value.url) || null : null,
    ...(media ? { media } : {}),
    ...(caption ? { caption } : {}),
  };
}

export function attachmentFromStore(data: unknown): Attachment[] {
  return records(data, 'ir.attachment')
    .map(attachmentFrom)
    .filter((item): item is Attachment => item !== null)
    .sort((a, b) => b.id - a.id);
}

function reactionsFromStore(data: unknown, myPartnerId: number): Map<number, Reaction[]> {
  const byMessage = new Map<number, Reaction[]>();
  const partners = new Map(records(data, 'res.partner').map((partner) => [id(partner.id), text(partner.name)]));
  const guests = new Map(records(data, 'mail.guest').map((guest) => [id(guest.id), text(guest.name)]));
  for (const raw of records(data, 'MessageReactions')) {
    const messageId = id(raw.message);
    const content = text(raw.content);
    if (!messageId || !content) continue;
    const list = byMessage.get(messageId) ?? [];
    list.push({
      content,
      count: typeof raw.count === 'number' ? raw.count : ids(raw.partners).length + ids(raw.guests).length,
      mine: ids(raw.partners).includes(myPartnerId),
      people: [...ids(raw.partners).map((partnerId) => partners.get(partnerId)), ...ids(raw.guests).map((guestId) => guests.get(guestId))].filter((name): name is string => !!name),
    });
    byMessage.set(messageId, list);
  }
  return byMessage;
}

function callOf(historyIds: number[], calls: Map<number, CallRecord>): Pick<Message, 'call' | 'callHistoryId'> {
  const found = historyIds.map((historyId) => calls.get(historyId)).find((record) => record !== undefined);
  return { ...(found ? { call: found } : {}), ...(historyIds.length ? { callHistoryId: historyIds[0] } : {}) };
}

export function callNoticeChanges(data: unknown): { messageIds: number[]; endedHistoryIds: number[] } {
  const present = (value: number | null): value is number => value !== null;
  return {
    messageIds: records(data, 'mail.message')
      .filter((raw) => 'call_history_ids' in raw)
      .map((raw) => id(raw.id))
      .filter(present),
    endedHistoryIds: records(data, 'discuss.call.history')
      .filter((raw) => Boolean(text(raw.end_dt)))
      .map((raw) => id(raw.id))
      .filter(present),
  };
}

export function messagesFromStore(data: unknown, myPartnerId: number): Message[] {
  const partners = new Map(records(data, 'res.partner').map((partner) => [id(partner.id), text(partner.name)]));
  const guests = new Map(records(data, 'mail.guest').map((guest) => [id(guest.id), text(guest.name)]));
  const attachments = new Map<number, Attachment>();
  for (const raw of records(data, 'ir.attachment')) {
    const attachment = attachmentFrom(raw);
    if (attachment) attachments.set(attachment.id, attachment);
  }
  const reactions = reactionsFromStore(data, myPartnerId);
  const calls = new Map<number, CallRecord>();
  for (const raw of records(data, 'discuss.call.history')) {
    const historyId = id(raw.id);
    if (!historyId || typeof raw.duration_hour !== 'number') continue;
    const answered = 'kaitech_answered_dt' in raw ? { answered: Boolean(raw.kaitech_answered_dt) } : {};
    const talked = text(raw.kaitech_answered_dt) && text(raw.end_dt) ? (utc(raw.end_dt) - utc(raw.kaitech_answered_dt)) / 60000 : raw.duration_hour * 60;
    calls.set(historyId, { minutes: Math.round(talked), ongoing: !raw.end_dt, ...answered });
  }
  const messages: Message[] = [];
  for (const raw of records(data, 'mail.message')) {
    const messageId = id(raw.id);
    if (!messageId || raw.model !== 'discuss.channel') continue;
    const channelId = id(raw.res_id);
    if (!channelId) continue;
    const authorId = id(raw.author_id);
    const guestId = id(raw.author_guest_id);
    messages.push({
      id: messageId,
      channelId,
      authorId,
      author: (authorId ? partners.get(authorId) : guestId ? guests.get(guestId) : undefined) ?? text(raw.email_from),
      date: utc(raw.date),
      type: text(raw.message_type),
      attachments: ids(raw.attachment_ids)
        .map((attachmentId) => attachments.get(attachmentId))
        .filter((item): item is Attachment => item !== undefined),
      parentId: id(raw.parent_id),
      reactions: reactions.get(messageId) ?? [],
      ...callOf(ids(raw.call_history_ids), calls),
      ...editedBody(text(raw.body)),
      starred: raw.starred === true,
      urgent: Array.isArray(raw.kaitech_chat_urgent_partner_ids) && raw.kaitech_chat_urgent_partner_ids.length > 0,
      ...(ids(raw.partner_ids).includes(myPartnerId) ? { mentionsMe: true } : {}),
      pinnedAt: text(raw.pinned_at) || null,
      ...richField(raw, partners),
    });
  }
  return messages.sort((a, b) => a.id - b.id);
}

function richField(raw: Raw, partners: Map<number | null, string>): Pick<Message, 'rich'> {
  const rich = richOf(raw, partners as Map<number, string>);
  return rich ? { rich } : {};
}

const editedMark = /<span class=["']o-mail-Message-edited["']\s*(?:\/>|><\/span>)/g;

export function editedBody(html: string): { body: string; edited: boolean } {
  if (!html.includes('o-mail-Message-edited')) return { body: html, edited: false };
  const body = html.replace(editedMark, '');
  return { body, edited: body.length !== html.length };
}

export type MessagePatch = Partial<Pick<Message, 'body' | 'edited' | 'attachments' | 'pinnedAt' | 'starred' | 'translation' | 'translated'>> & { rich?: Message['rich'] };

export function messagePatches(data: unknown): Map<number, MessagePatch> {
  const partners = new Map(records(data, 'res.partner').map((partner) => [id(partner.id), text(partner.name)]));
  const attachments = new Map<number, Attachment>();
  for (const raw of records(data, 'ir.attachment')) {
    const attachment = attachmentFrom(raw);
    if (attachment) attachments.set(attachment.id, attachment);
  }
  const patches = new Map<number, MessagePatch>();
  for (const raw of records(data, 'mail.message')) {
    const messageId = id(raw.id);
    if (!messageId) continue;
    const patch: MessagePatch = {};
    if ('body' in raw) Object.assign(patch, editedBody(text(raw.body)), { translation: null, translated: false });
    if ('attachment_ids' in raw) patch.attachments = ids(raw.attachment_ids).map((attachmentId) => attachments.get(attachmentId)).filter((item): item is Attachment => item !== undefined);
    if ('pinned_at' in raw) patch.pinnedAt = text(raw.pinned_at) || null;
    if ('starred' in raw) patch.starred = raw.starred === true;
    if ('kaitech_chat_kind' in raw || 'kaitech_chat_poll' in raw || 'kaitech_chat_location' in raw) {
      const rich = richOf(raw, partners as Map<number, string>);
      if (rich || raw.kaitech_chat_kind === false) patch.rich = rich ?? undefined;
    }
    if (Object.keys(patch).length) patches.set(messageId, patch);
  }
  return patches;
}

const removedMax = 64;

export function isRemoved(message: Pick<Message, 'type' | 'body' | 'attachments'>): boolean {
  if (message.type !== 'comment' || message.attachments.length) return false;
  if (message.body.length > removedMax) return false;
  return !message.body.replace(/<[^>]*>|&nbsp;|\s/g, '');
}

export function membersFromStore(data: unknown): Map<number, Member[]> {
  const byChannel = new Map<number, Member[]>();
  for (const raw of records(data, 'discuss.channel.member')) {
    const channelId = id(raw.channel_id);
    const partnerId = id(raw.partner_id);
    if (!channelId || !partnerId) continue;
    const list = byChannel.get(channelId) ?? [];
    list.push({ partnerId, seenMessageId: id(raw.seen_message_id) ?? 0 });
    byChannel.set(channelId, list);
  }
  return byChannel;
}

export type ReadState = 'sent' | 'read';

export function readState(message: Message, members: Member[], myPartnerId: number): ReadState {
  return members.some((member) => member.partnerId !== myPartnerId && member.seenMessageId >= message.id) ? 'read' : 'sent';
}

export function readersOf(message: Message, members: Member[], myPartnerId: number): number {
  return members.filter((member) => member.partnerId !== myPartnerId && member.seenMessageId >= message.id).length;
}

export function attachmentUrl(origin: string, attachment: Attachment, options: { download?: boolean; token?: boolean } = {}): string {
  const { download = false, token = true } = options;
  const image = attachment.mimetype.startsWith('image/');
  const params = new URLSearchParams();
  if (token && attachment.accessToken) params.set('access_token', attachment.accessToken);
  if (attachment.name) params.set('filename', attachment.name);
  if (attachment.checksum) params.set('unique', attachment.checksum);
  if (download) params.set('download', 'true');
  const query = params.toString();
  return `${origin}/web/${image ? 'image' : 'content'}/${attachment.id}${query ? `?${query}` : ''}`;
}

export type Typing = { channelId: number; partnerId: number; name: string; typing: boolean };

export function typingFromStore(data: unknown): Typing[] {
  const partners = new Map(records(data, 'res.partner').map((partner) => [id(partner.id), text(partner.name)]));
  const out: Typing[] = [];
  for (const raw of records(data, 'discuss.channel.member')) {
    if (typeof raw.isTyping !== 'boolean') continue;
    const channelId = id(raw.channel_id);
    const partnerId = id(raw.partner_id);
    if (!channelId || !partnerId) continue;
    out.push({ channelId, partnerId, name: partners.get(partnerId) ?? '', typing: raw.isTyping });
  }
  return out;
}

export function seenFromStore(data: unknown): { channelId: number; partnerId: number; seenMessageId: number }[] {
  const out: { channelId: number; partnerId: number; seenMessageId: number }[] = [];
  for (const raw of records(data, 'discuss.channel.member')) {
    const channelId = id(raw.channel_id);
    const partnerId = id(raw.partner_id);
    const seenMessageId = id(raw.seen_message_id);
    if (channelId && partnerId && seenMessageId) out.push({ channelId, partnerId, seenMessageId });
  }
  return out;
}

function reactionContent(value: unknown): string {
  return isRecord(value) ? text(value.content) : '';
}

export function reactionUpdates(data: unknown, myPartnerId: number, current: (messageId: number) => Reaction[] | undefined): Map<number, Reaction[]> {
  const byMessage = reactionsFromStore(data, myPartnerId);
  const updates = new Map<number, Reaction[]>();
  for (const raw of records(data, 'mail.message')) {
    const messageId = id(raw.id);
    if (!messageId || !('reactions' in raw) || 'body' in raw) continue;
    const fresh = byMessage.get(messageId) ?? [];
    const value = raw.reactions;
    const commands = Array.isArray(value) && value.every((item) => Array.isArray(item) && typeof item[0] === 'string');
    if (!commands) {
      updates.set(messageId, fresh);
      continue;
    }
    let list = [...(current(messageId) ?? [])];
    for (const [op, payload] of value as [string, unknown][]) {
      const items = Array.isArray(payload) ? payload : [payload];
      for (const item of items) {
        const content = reactionContent(item);
        if (!content) continue;
        const at = list.findIndex((reaction) => reaction.content === content);
        const found = op === 'DELETE' ? undefined : fresh.find((reaction) => reaction.content === content);
        if (!found) list = list.filter((reaction) => reaction.content !== content);
        else if (at >= 0) list[at] = found;
        else list.push(found);
      }
    }
    updates.set(messageId, list);
  }
  return updates;
}

export function fullMessages(data: unknown, myPartnerId: number): Message[] {
  const complete = new Set(
    records(data, 'mail.message')
      .filter((raw) => 'body' in raw && 'res_id' in raw)
      .map((raw) => id(raw.id)),
  );
  return messagesFromStore(data, myPartnerId).filter((message) => complete.has(message.id));
}

export function isCallNotice(message: Pick<Message, 'type' | 'body'>): boolean {
  return message.type === 'notification' && message.body.includes('data-oe-type="call"');
}

export function callNoticeKey(call: CallRecord | undefined, mine: boolean): 'thread.call' | 'thread.callOngoing' | 'thread.callMissed' | 'thread.callUnanswered' {
  if (call?.ongoing) return 'thread.callOngoing';
  if (call?.answered === false) return mine ? 'thread.callUnanswered' : 'thread.callMissed';
  return 'thread.call';
}

export function lastMessageOf(message: Message, plain: string): LastMessage {
  return {
    id: message.id,
    authorId: message.authorId,
    author: message.author,
    text: plain.slice(0, 160),
    attachments: message.attachments.length,
    voice: message.attachments.some((attachment) => attachment.voice),
    call: isCallNotice(message),
    type: message.type,
    date: message.date,
    ...(message.rich ? { rich: richPreview(message.rich) } : {}),
  };
}

export function subChannelsFromStore(data: unknown): { id: number; name: string; fromMessageId: number | null }[] {
  const store = isRecord(data) && isRecord(data.store_data) ? data.store_data : data;
  return records(store, 'discuss.channel')
    .filter((raw) => id(raw.id) !== null && id(raw.parent_channel_id) !== null)
    .map((raw) => ({ id: id(raw.id) ?? 0, name: text(raw.name), fromMessageId: id(raw.from_message_id) }));
}

export type Notifications = 'all' | 'mentions' | 'no_notif' | null;

export type ChannelInfo = {
  name: string;
  type: string;
  memberCount: number;
  parentId: number | null;
  description: string;
  createdBy: number | null;
  editable: boolean;
  announcement: boolean;
  pinned: boolean;
  notifications: Notifications;
  role: string;
  link: { model: string; id: number; name: string } | null;
  coworkerName: string | null;
};

const notificationValues = ['all', 'mentions', 'no_notif'] as const;

export function channelInfoFromStore(data: unknown, channelId: number, myPartnerId = 0): ChannelInfo | null {
  const raw = records(data, 'discuss.channel').find((item) => id(item.id) === channelId);
  if (!raw) return null;
  const self = records(data, 'discuss.channel.member').find((member) => id(member.channel_id) === channelId && id(member.partner_id) === myPartnerId);
  return {
    name: text(raw.name),
    type: text(raw.channel_type),
    memberCount: typeof raw.member_count === 'number' ? raw.member_count : 0,
    parentId: id(raw.parent_channel_id),
    description: text(raw.description),
    createdBy: id(raw.create_uid),
    editable: raw.is_editable === true,
    announcement: raw.kaitech_chat_announcement === true,
    pinned: raw.kaitech_chat_pinned === true,
    notifications: notificationValues.find((value) => value === self?.custom_notifications) ?? null,
    role: text(self?.kaitech_chat_role) || 'member',
    link: isRecord(raw.kaitech_link) && typeof raw.kaitech_link.model === 'string' && id(raw.kaitech_link.id) ? { model: raw.kaitech_link.model, id: id(raw.kaitech_link.id) ?? 0, name: text(raw.kaitech_link.name) } : null,
    coworkerName: isRecord(raw.kaitech_chat_coworker) ? text(raw.kaitech_chat_coworker.name) || null : null,
  };
}

