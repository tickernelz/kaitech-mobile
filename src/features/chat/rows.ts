import { recordingIdOf } from '../call/recordingLink';
import { isCallNotice } from './odoo';
import { blocksShape, bodyShape, sourceBlocks } from './markdown';
import type { Delivered } from './chat';
import type { Attachment, Message, Pending } from './types';

export type Row =
  | { kind: 'day'; key: string; date: number }
  | { kind: 'message'; key: string; message: Message; showAuthor: boolean; endsGroup: boolean; follows: Message | null }
  | { kind: 'pending'; key: string; pending: Pending };

const groupGapMs = 5 * 60 * 1000;

export function buildRows(
  messages: Message[],
  pending: Pending[],
  delivered: Delivered[],
  sameDay: (a: number, b: number) => boolean,
  sent: Record<number, string> = {},
): Row[] {
  const rows: Row[] = [];
  const shown = new Set<string>();
  let lastDate: number | null = null;
  let previous: Message | null = null;
  for (const message of messages) {
    if (previous && isCallNotice(previous) && isCallNotice(message) && sameDay(previous.date, message.date)) {
      const shown = rows[rows.length - 1];
      if (shown.kind === 'message') rows[rows.length - 1] = { ...shown, key: `m-${message.id}`, message };
      previous = message;
      lastDate = message.date;
      continue;
    }
    const sendKey = sent[message.id];
    const key = sendKey ? `p-${sendKey}` : `m-${message.id}`;
    if (sendKey) shown.add(sendKey);
    if (lastDate === null || !sameDay(lastDate, message.date)) rows.push({ kind: 'day', key: `day-${key}`, date: message.date });
    const continues = !!previous && previous.authorId === message.authorId && message.date - previous.date < groupGapMs && sameDay(previous.date, message.date) && previous.type !== 'notification' && message.type !== 'notification';
    const last = rows[rows.length - 1];
    if (continues && last.kind === 'message') rows[rows.length - 1] = { ...last, endsGroup: false };
    rows.push({ kind: 'message', key, message, showAuthor: !continues, endsGroup: true, follows: continues ? previous : null });
    previous = message;
    lastDate = message.date;
  }
  const answered = new Set(messages.map((message) => message.id));
  const once = delivered.filter((item) => !answered.has(item.messageId) && (answered.add(item.messageId), true));
  const waiting = [...once.map((item) => ({ ...item.pending, state: 'sending' as const })), ...pending];
  for (const item of waiting) {
    if (shown.has(item.key)) continue;
    shown.add(item.key);
    const key = `p-${item.key}`;
    if (lastDate === null || !sameDay(lastDate, item.createdAt)) rows.push({ kind: 'day', key: `day-${key}`, date: item.createdAt });
    rows.push({ kind: 'pending', key, pending: item });
    lastDate = item.createdAt;
  }
  return rows;
}

function attachmentKind(attachment: Attachment): string {
  if (recordingIdOf(attachment.url) !== null) return 'recording';
  if (attachment.voice || attachment.mimetype.startsWith('audio/')) return 'voice';
  if (attachment.mimetype.startsWith('image/')) return 'image';
  return 'file';
}

export function rowType(row: Row): string {
  if (row.kind === 'message') {
    const { message } = row;
    if (message.type === 'notification') return isCallNotice(message) ? 'call-notice' : 'notice';
    if (message.attachments.length) return `media-${attachmentKind(message.attachments[0])}`;
    return `message-${bodyShape(message.body)}`;
  }
  if (row.kind === 'pending') return row.pending.files.length ? 'pending-media' : `message-${blocksShape(sourceBlocks(row.pending.text, false))}`;
  return row.kind;
}
