import { bearer, bearerFile, bearerHeaders } from '../../api/odoo';
import type { Account } from '../../auth/oauth';

export type SyncState = 'syncing' | 'done' | 'partial' | 'error';

export type Automation = { allowed: boolean; by_company: boolean; readable: boolean; may_change: boolean; changed_at: string | null; changed_by: string | null };

export type Mailbox = {
  id: number;
  email: string;
  name: string;
  kind: 'personal' | 'team';
  role: 'read' | 'reply' | 'manage';
  state: 'connected' | 'error' | 'draft';
  error_code: string | null;
  unread: number;
  last_sync: string | null;
  sync: { state: SyncState; imported: number; pending: number; percent: number | null; skipped: number };
  automation: Automation;
};

export type ThreadLine = {
  id: number;
  subject: string;
  snippet: string;
  from: string;
  partner: { id: number; name: string; company: string | null } | null;
  date: string;
  unread: number;
  count: number;
  attachments: boolean;
  starred: boolean;
};

export type EmailFile = { id: number; name: string; mimetype: string; size: number };

export type EmailMessage = {
  id: number;
  from_name: string;
  from_email: string;
  to: string[];
  cc: string[];
  date: string;
  direction: 'in' | 'out';
  read: boolean;
  body_html: string;
  body_text: string;
  attachments: EmailFile[];
};

export type EmailThread = { thread: ThreadLine; mailbox_id: number; may_reply: boolean; messages: EmailMessage[] };

export type Filter = 'all' | 'unread' | 'attachments' | 'sent';
export const filters: Filter[] = ['all', 'unread', 'attachments', 'sent'];

export type ThreadPage = { total: number; offset: number; threads: ThreadLine[]; counts: { unread: number } };

export type ComposeMode = 'new' | 'reply' | 'reply_all' | 'forward';

export type ComposeStart = { mailbox_id: number; mode: ComposeMode; message_id: number | null; to: string[]; cc: string[]; subject: string; attachments: EmailFile[] };

export type Outgoing = {
  key: string;
  mode: ComposeMode;
  message_id: number | null;
  mailbox_id: number;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  attachment_ids: number[];
};

export type Mailboxes = { mailboxes: Mailbox[]; max_attachment_bytes: number };

export const mailboxesPath = 'email.mailboxes';
export const threadPage = 30;
export const syncPollMs = 5_000;

const base = '/kaitech_mobile/email';

export function mailboxes(account: Account): Promise<Mailboxes> {
  return bearer(account, base);
}

export async function mailbox(account: Account, id: number): Promise<Mailbox> {
  return (await bearer<{ mailbox: Mailbox }>(account, `${base}/${id}`)).mailbox;
}

export async function connect(account: Account, email: string, password: string): Promise<Mailbox> {
  return (await bearer<{ mailbox: Mailbox }>(account, `${base}/connect`, { method: 'POST', body: { email: email.trim(), password } })).mailbox;
}

export async function syncNow(account: Account, id: number): Promise<Mailbox> {
  return (await bearer<{ mailbox: Mailbox }>(account, `${base}/${id}/sync`, { method: 'POST' })).mailbox;
}

export async function disconnect(account: Account, id: number): Promise<void> {
  await bearer(account, `${base}/${id}/disconnect`, { method: 'POST' });
}

export async function allowAutomation(account: Account, id: number, allowed: boolean): Promise<Mailbox> {
  return (await bearer<{ mailbox: Mailbox }>(account, `${base}/${id}/automation`, { method: 'PUT', body: { allowed } })).mailbox;
}

export function threads(account: Account, id: number, filter: Filter, q: string, offset = 0, limit = threadPage): Promise<ThreadPage> {
  return bearer(account, `${base}/${id}/threads`, { query: { filter, ...(q.trim() ? { q: q.trim() } : {}), offset, limit } });
}

export function readThread(account: Account, id: number): Promise<EmailThread> {
  return bearer(account, `${base}/threads/${id}`);
}

export async function markRead(account: Account, id: number, read: boolean): Promise<ThreadLine> {
  return (await bearer<{ thread: ThreadLine }>(account, `${base}/threads/${id}/read`, { method: 'POST', body: { read } })).thread;
}

export function composeStart(account: Account, mode: ComposeMode, target: { mailbox?: number; message?: number }): Promise<ComposeStart> {
  return bearer(account, `${base}/compose`, {
    query: { mode, ...(target.message ? { message_id: target.message } : {}), ...(target.mailbox ? { mailbox_id: target.mailbox } : {}) },
  });
}

export async function uploadAttachment(account: Account, uri: string, mimeType: string): Promise<EmailFile> {
  return (await bearerFile<{ attachment: EmailFile }>(account, `${base}/attachments`, uri, mimeType)).attachment;
}

export function send(account: Account, outgoing: Outgoing): Promise<{ thread_id: number; message_id: number; replayed: boolean }> {
  return bearer(account, `${base}/send`, { method: 'POST', body: outgoing });
}

export function attachmentPath(id: number): string {
  return `${base}/attachments/${id}`;
}

export async function attachmentHeaders(account: Account): Promise<Record<string, string>> {
  return Object.fromEntries(Object.entries(await bearerHeaders(account)).filter(([name]) => name !== 'Content-Type'));
}

export function addresses(text: string): string[] {
  return text
    .split(/[,;\s]+/)
    .map((one) => one.trim())
    .filter(Boolean);
}

const addressShape = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function badAddress(list: string[]): string | null {
  return list.find((one) => !addressShape.test(one)) ?? null;
}

export function sendKey(): string {
  const random = Math.random().toString(36).slice(2, 12);
  return `m${Date.now().toString(36)}-${random}`.padEnd(16, '0').slice(0, 64);
}
