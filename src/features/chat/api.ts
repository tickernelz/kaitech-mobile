import { UploadType, type UploadProgress } from 'expo-file-system';
import { bearer, route, rpc, sessionCookie, ApiError } from '../../api/odoo';
import { AppError } from '../../auth/errors';
import type { Account } from '../../auth/oauth';
import { markExpired, tokenFor } from '../../auth/session';
import { localFile } from './files';
import { SendError, type Posted, type Uploaded } from './outbox';
import { pushFormat } from './pushAccount';
import { richPostData } from './rich';
import type { PendingFile, Rich } from './types';

const uploadTimeoutMs = 120000;

function voiceSeconds(durationMs: number | null): { duration?: string } {
  if (!durationMs || durationMs <= 0) return {};
  return { duration: String(Math.min(86400, Math.max(1, Math.round(durationMs / 1000)))) };
}

export function errorCode(error: unknown): string {
  if (error instanceof ApiError) return error.code;
  if (error instanceof AppError) return error.code;
  return 'unknown';
}

export function sendErrorFrom(error: unknown): SendError {
  if (error instanceof AppError) return new SendError(error.code, error.code === 'network' || error.code === 'sessionEnded');
  if (error instanceof ApiError) return new SendError(error.code, error.status >= 500 || error.status === 429 || error.code === 'server');
  return new SendError('network', true);
}

export class ChatClient {
  constructor(readonly account: Account) {}

  get origin(): string {
    return this.account.origin;
  }

  cookie(renew = false): Promise<string> {
    return sessionCookie(this.account, renew);
  }

  async cookieHeaders(): Promise<Record<string, string>> {
    return { Cookie: await this.cookie() };
  }

  conversations(cursor: string | null, options: { archived?: boolean } = {}) {
    return bearer<Record<string, unknown>>(this.account, '/kaitech_mobile/chat/conversations', {
      query: { limit: 30, ...(cursor ? { cursor } : {}), ...(options.archived ? { archived: 1 } : {}) },
    });
  }

  markUnread(channelId: number, messageId: number) {
    return route(this.account, '/discuss/channel/set_new_message_separator', { channel_id: channelId, message_id: messageId });
  }

  pin(channelId: number, pinned: boolean) {
    return rpc<boolean>(this.account, 'discuss.channel', 'kaitech_chat_set_pinned', [[channelId], pinned]);
  }

  hide(channelId: number) {
    return rpc<unknown>(this.account, 'discuss.channel', 'channel_pin', [[channelId]], { pinned: false });
  }

  leave(channelId: number) {
    return rpc<unknown>(this.account, 'discuss.channel', 'action_unfollow', [[channelId]]);
  }

  archive(channelId: number, archived: boolean) {
    return bearer<Record<string, unknown>>(this.account, '/kaitech_mobile/chat/archive', { method: 'POST', body: { channel_id: channelId, archived } });
  }

  mentions(channelId: number, q: string) {
    return bearer<Record<string, unknown>>(this.account, '/kaitech_mobile/chat/mentions', { query: { channel_id: channelId, q: q.slice(0, 64), limit: 8 } });
  }

  messages(channelId: number, fetchParams: { before?: number; after?: number; around?: number; limit?: number }) {
    return route<Record<string, unknown>>(this.account, '/discuss/channel/messages', { channel_id: channelId, fetch_params: { limit: 30, ...fetchParams } });
  }

  channel(channelId: number) {
    return route<Record<string, unknown>>(this.account, '/mail/data', { fetch_params: [['discuss.channel', [channelId]]] });
  }

  sessionInfo() {
    return route<Record<string, unknown>>(this.account, '/web/session/get_session_info', {});
  }

  markAsRead(channelId: number, lastMessageId: number) {
    return route(this.account, '/discuss/channel/mark_as_read', { channel_id: channelId, last_message_id: lastMessageId });
  }

  typing(channelId: number, isTyping: boolean) {
    return route(this.account, '/discuss/channel/notify_typing', { channel_id: channelId, is_typing: isTyping });
  }

  react(messageId: number, content: string, add: boolean) {
    return route<Record<string, unknown>>(this.account, '/mail/message/reaction', { action: add ? 'add' : 'remove', content, message_id: messageId });
  }

  subChannels(channelId: number) {
    return route<Record<string, unknown>>(this.account, '/discuss/channel/sub_channel/fetch', { parent_channel_id: channelId, limit: 30 });
  }

  openSubChannel(channelId: number, messageId: number) {
    return route<Record<string, unknown>>(this.account, '/discuss/channel/sub_channel/create', { parent_channel_id: channelId, from_message_id: messageId });
  }

  async post(input: { key: string; channelId: number; body: string; parentId: number | null; partnerIds: number[]; mentionTokens: Record<string, string>; files: Uploaded[]; captions?: Record<string, string> | null; urgent?: boolean; rich?: Rich }): Promise<Posted> {
    const result = await route<Record<string, unknown> | null>(this.account, '/mail/message/post', {
      thread_model: 'discuss.channel',
      thread_id: input.channelId,
      kaitech_chat_send_key: input.key,
      context: { temporary_id: input.key },
      post_data: input.rich
        ? { message_type: 'comment', subtype_xmlid: 'mail.mt_comment', ...(input.parentId ? { parent_id: input.parentId } : {}), ...richPostData(input.rich) }
        : {
            body: input.body,
            message_type: 'comment',
            subtype_xmlid: 'mail.mt_comment',
            attachment_ids: input.files.map((file) => file.attachmentId),
            attachment_tokens: input.files.map((file) => file.ownershipToken),
            ...(input.captions ? { attachment_captions: input.captions } : {}),
            partner_ids: input.partnerIds,
            partner_ids_mention_token: input.mentionTokens,
            ...(input.parentId ? { parent_id: input.parentId } : {}),
            ...(input.urgent ? { kaitech_chat_urgent: true } : {}),
          },
    });
    const messageId = result?.message_id;
    if (typeof messageId !== 'number') throw new ApiError('server', 500);
    return { messageId, data: result?.store_data ?? null };
  }

  async postBatch(input: { batchKey: string; channelId: number; parentId: number | null; partnerIds: number[]; mentionTokens: Record<string, string>; files: (Uploaded & { caption: string })[] }): Promise<{ bubbles: { messageId: number; attachmentIds: number[] }[]; data: unknown }> {
    const result = await route<Record<string, unknown> | null>(this.account, '/kaitech_chat/message/post_batch', {
      thread_id: input.channelId,
      batch_key: input.batchKey,
      files: input.files.map((file) => ({ id: file.attachmentId, access_token: file.ownershipToken, ...(file.caption ? { caption: file.caption } : {}) })),
      ...(input.parentId ? { parent_id: input.parentId } : {}),
      ...(input.partnerIds.length ? { partner_ids: input.partnerIds } : {}),
      ...(Object.keys(input.mentionTokens).length ? { partner_ids_mention_token: input.mentionTokens } : {}),
    });
    const bubbles = Array.isArray(result?.bubbles) ? result.bubbles : [];
    const read = bubbles.flatMap((bubble: unknown) => {
      const { message_id: messageId, attachment_ids: attachmentIds } = (bubble ?? {}) as Record<string, unknown>;
      return typeof messageId === 'number' && Array.isArray(attachmentIds) ? [{ messageId, attachmentIds: attachmentIds.filter((id): id is number => typeof id === 'number') }] : [];
    });
    if (!read.length) throw new ApiError('server', 500);
    return { bubbles: read, data: result?.store_data ?? null };
  }

  async upload(channelId: number, file: PendingFile, onProgress?: (fraction: number) => void): Promise<Uploaded> {
    const token = await tokenFor(this.account.id);
    if (!token) {
      markExpired(this.account.id);
      throw new AppError('sessionEnded');
    }
    const source = localFile(file.uri);
    if (!source.exists) throw new ApiError('file_missing', 400);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), uploadTimeoutMs);
    let answer: { status: number; body: string };
    try {
      answer = await source.upload(`${this.origin}/kaitech_mobile/chat/upload`, {
        httpMethod: 'POST',
        uploadType: UploadType.MULTIPART,
        fieldName: 'file',
        mimeType: file.mimetype,
        parameters: { channel_id: String(channelId), key: file.key, ...(file.voice ? { voice: 'true', ...voiceSeconds(file.durationMs), ...(file.waveform ? { waveform: file.waveform } : {}) } : {}) },
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(this.account.db ? { 'X-Odoo-Database': this.account.db } : {}) },
        signal: controller.signal,
        ...(onProgress ? { onProgress: ({ bytesSent, totalBytes }: UploadProgress) => totalBytes > 0 && onProgress(bytesSent / totalBytes) } : {}),
      });
    } catch {
      throw new AppError('network');
    } finally {
      clearTimeout(timer);
    }
    let body: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(answer.body);
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      body = null;
    }
    if (answer.status === 401) {
      markExpired(this.account.id);
      throw new AppError('sessionEnded');
    }
    if (answer.status !== 200 || typeof body?.attachment_id !== 'number' || typeof body.ownership_token !== 'string') {
      throw new ApiError(typeof body?.error_code === 'string' ? body.error_code : answer.status >= 500 ? 'server' : 'unknown', answer.status);
    }
    return { attachmentId: body.attachment_id, ownershipToken: body.ownership_token };
  }

  registerPush(fcm: string, locale: string, preview: boolean) {
    return bearer<Record<string, unknown>>(this.account, '/kaitech_mobile/push', { method: 'POST', body: { fcm, locale, preview, format: pushFormat } });
  }

  mute(channelId: number, minutes: number) {
    return bearer<Record<string, unknown>>(this.account, '/kaitech_mobile/chat/mute', { method: 'POST', body: { channel_id: channelId, minutes } });
  }

  setPushPreview(preview: boolean) {
    return bearer<Record<string, unknown>>(this.account, '/kaitech_mobile/push', { method: 'POST', body: { preview } });
  }

  websocketUrl(): string {
    return `${this.origin.replace(/^https:/, 'wss:')}/websocket`;
  }
}
