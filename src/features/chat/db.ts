import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { fromCache, toCache, type Cached } from './rich';
import type { Conversation, Message, Pending } from './types';

const keepPerChannel = 200;

let opened: SQLiteDatabase | null = null;

function db(): SQLiteDatabase {
  if (opened) return opened;
  opened = openDatabaseSync('chat.db');
  opened.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS conversations (account TEXT NOT NULL, id INTEGER NOT NULL, activity INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (account, id));
    CREATE TABLE IF NOT EXISTS messages (account TEXT NOT NULL, channel INTEGER NOT NULL, id INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (account, id));
    CREATE INDEX IF NOT EXISTS messages_by_channel ON messages (account, channel, id);
    CREATE TABLE IF NOT EXISTS outbox (key TEXT PRIMARY KEY NOT NULL, account TEXT NOT NULL, created INTEGER NOT NULL, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS drafts (account TEXT NOT NULL, channel INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (account, channel));
    CREATE TABLE IF NOT EXISTS tickets (account TEXT NOT NULL, id INTEGER NOT NULL, stored INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (account, id));
    CREATE TABLE IF NOT EXISTS summary (account TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL);
  `);
  return opened;
}

let writing: Promise<unknown> = Promise.resolve();

function write<T>(task: (database: SQLiteDatabase) => Promise<T>): Promise<T> {
  const run = writing.then(() => task(db()));
  writing = run.catch(() => undefined);
  return run;
}

function parse<T>(rows: { json: string }[]): T[] {
  const out: T[] = [];
  for (const row of rows) {
    try {
      out.push(JSON.parse(row.json) as T);
    } catch {
      continue;
    }
  }
  return out;
}

export function cachedConversations(account: string): Conversation[] {
  return parse<Conversation>(db().getAllSync<{ json: string }>('SELECT json FROM conversations WHERE account = ? ORDER BY activity DESC, id DESC', [account]));
}

export async function storeConversations(account: string, conversations: Conversation[], replace: boolean) {
  await write((database) =>
    database.withTransactionAsync(async () => {
      if (replace) await database.runAsync('DELETE FROM conversations WHERE account = ?', [account]);
      for (const conversation of conversations) {
        await database.runAsync('INSERT OR REPLACE INTO conversations (account, id, activity, json) VALUES (?, ?, ?, ?)', [
        account,
        conversation.id,
        conversation.activityAt,
          JSON.stringify(conversation),
        ]);
      }
    }),
  );
}

export async function dropConversation(account: string, id: number) {
  await write((database) => database.runAsync('DELETE FROM conversations WHERE account = ? AND id = ?', [account, id]));
}

export function cachedMessages(account: string, channel: number, limit = keepPerChannel): Message[] {
  return parse<Cached<Message>>(
    db().getAllSync<{ json: string }>('SELECT json FROM (SELECT id, json FROM messages WHERE account = ? AND channel = ? ORDER BY id DESC LIMIT ?) ORDER BY id', [account, channel, Math.min(limit, keepPerChannel)]),
  ).map((raw) => fromCache<Message>(raw));
}

export async function storeMessages(account: string, channel: number, messages: Message[]) {
  if (!messages.length) return;
  await write((database) =>
    database.withTransactionAsync(async () => {
      for (const message of messages) {
        await database.runAsync('INSERT OR REPLACE INTO messages (account, channel, id, json) VALUES (?, ?, ?, ?)', [account, channel, message.id, JSON.stringify(toCache(message))]);
      }
      await database.runAsync(
        'DELETE FROM messages WHERE account = ? AND channel = ? AND id < (SELECT MIN(id) FROM (SELECT id FROM messages WHERE account = ? AND channel = ? ORDER BY id DESC LIMIT ?))',
        [account, channel, account, channel, keepPerChannel],
      );
    }),
  );
}

export function pendingFor(account: string): Pending[] {
  return parse<Cached<Pending>>(db().getAllSync<{ json: string }>('SELECT json FROM outbox WHERE account = ? ORDER BY created', [account])).map((raw) => fromCache<Pending>(raw));
}

export function allPendingFileUris(): string[] {
  return parse<Pending>(db().getAllSync<{ json: string }>('SELECT json FROM outbox')).flatMap((item) => item.files.map((file) => file.uri));
}

export async function savePendings(items: Pending[]) {
  if (!items.length) return;
  const rows = items.map((item) => [item.key, item.accountId, item.createdAt, JSON.stringify(toCache(item))]);
  const insert = 'INSERT OR REPLACE INTO outbox (key, account, created, json) VALUES (?, ?, ?, ?)';
  await write(async (database) => {
    if (rows.length === 1) await database.runAsync(insert, rows[0]);
    else
      await database.withTransactionAsync(async () => {
        for (const row of rows) await database.runAsync(insert, row);
      });
  });
}

export async function removePending(key: string) {
  await write((database) => database.runAsync('DELETE FROM outbox WHERE key = ?', [key]));
}

export type Draft = { text: string; parentId: number | null; mentions: { id: number; name: string; token: string | null }[] };

export function cachedDraft(account: string, channel: number): Draft | null {
  const row = db().getFirstSync<{ json: string }>('SELECT json FROM drafts WHERE account = ? AND channel = ?', [account, channel]);
  return row ? (parse<Draft>([row])[0] ?? null) : null;
}

export function storeDraft(account: string, channel: number, draft: Draft | null) {
  if (!draft || (!draft.text.trim() && !draft.parentId)) {
    void write((database) => database.runAsync('DELETE FROM drafts WHERE account = ? AND channel = ?', [account, channel]));
    return;
  }
  void write((database) => database.runAsync('INSERT OR REPLACE INTO drafts (account, channel, json) VALUES (?, ?, ?)', [account, channel, JSON.stringify(draft)]));
}

const keepTickets = 100;

export function cachedTickets<T>(account: string): T[] {
  return parse<T>(db().getAllSync<{ json: string }>('SELECT json FROM tickets WHERE account = ? ORDER BY stored DESC', [account]));
}

export function storeTickets(account: string, tickets: { id: number }[]) {
  const now = Date.now();
  void write((database) =>
    database.withTransactionAsync(async () => {
      for (const ticket of tickets) {
        await database.runAsync('INSERT OR REPLACE INTO tickets (account, id, stored, json) VALUES (?, ?, ?, ?)', [account, ticket.id, now, JSON.stringify(ticket)]);
      }
      await database.runAsync('DELETE FROM tickets WHERE account = ? AND id NOT IN (SELECT id FROM tickets WHERE account = ? ORDER BY stored DESC LIMIT ?)', [account, account, keepTickets]);
    }),
  );
}

export function dropTicket(account: string, id: number) {
  void write((database) => database.runAsync('DELETE FROM tickets WHERE account = ? AND id = ?', [account, id]));
}

export function cachedSummary(account: string): unknown {
  return parse<unknown>(db().getAllSync<{ json: string }>('SELECT json FROM summary WHERE account = ?', [account]))[0] ?? null;
}

export function storeSummary(account: string, summary: object) {
  void write((database) => database.runAsync('INSERT OR REPLACE INTO summary (account, json) VALUES (?, ?)', [account, JSON.stringify(summary)]));
}

export async function forgetAccount(account: string) {
  await write((database) =>
    database.withTransactionAsync(async () => {
      for (const table of ['conversations', 'messages', 'outbox', 'drafts', 'tickets', 'summary']) {
        await database.runAsync(`DELETE FROM ${table} WHERE account = ?`, [account]);
      }
    }),
  );
}
