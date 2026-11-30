import { pendingFor, removePending, savePending, storeMessages } from '../src/features/chat/db';
import type { Message, Pending } from '../src/features/chat/types';

const mockSql = { committed: new Map<string, string>(), open: null as null | Map<string, string | null>, begins: 0 };

jest.mock('expo-sqlite', () => {
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  const table = (sql: string) => (/outbox/.test(sql) ? 'outbox' : 'other');
  const database = {
    execSync: () => undefined,
    getAllSync: (sql: string) => (table(sql) === 'outbox' ? [...mockSql.committed.values()].map((json) => ({ json })) : []),
    async execAsync(sql: string) {
      await tick();
      if (sql === 'BEGIN') {
        if (mockSql.open) throw new Error('cannot start a transaction within a transaction');
        mockSql.begins += 1;
        mockSql.open = new Map();
      } else if (sql === 'COMMIT') {
        if (!mockSql.open) throw new Error('cannot commit - no transaction is active');
        for (const [key, json] of mockSql.open) {
          if (json === null) mockSql.committed.delete(key);
          else mockSql.committed.set(key, json);
        }
        mockSql.open = null;
      } else if (sql === 'ROLLBACK') {
        if (!mockSql.open) throw new Error('cannot rollback - no transaction is active');
        mockSql.open = null;
      }
    },
    async runAsync(sql: string, params: unknown[]) {
      await tick();
      if (table(sql) !== 'outbox') return;
      const change: [string, string | null] = sql.startsWith('DELETE') ? [String(params[0]), null] : [String(params[0]), String(params[3])];
      if (mockSql.open) mockSql.open.set(...change);
      else if (change[1] === null) mockSql.committed.delete(change[0]);
      else mockSql.committed.set(change[0], change[1]);
    },
    async withTransactionAsync(task: () => Promise<void>) {
      try {
        await database.execAsync('BEGIN');
        await task();
        await database.execAsync('COMMIT');
      } catch (error) {
        try {
          await database.execAsync('ROLLBACK');
        } catch {}
        throw error;
      }
    },
  };
  return { openDatabaseSync: () => database };
});

function pending(key: string): Pending {
  return { key, accountId: 'a', channelId: 7, text: '', parentId: null, mentions: [], files: [], createdAt: 1, attempts: 1, state: 'sending', error: null };
}

function message(id: number): Message {
  return { id, channelId: 7, authorId: 3, author: 'Me', body: '<p>x</p>', date: 1, type: 'comment', attachments: [], reactions: [], parentId: null };
}

describe('the chat cache on the phone', () => {
  it('keeps a sent bubble out of the stored queue while the thread is being cached at the same time', async () => {
    await Promise.all(['b1', 'b2', 'b3'].map((key) => savePending(pending(key))));
    expect(pendingFor('a').map((item) => item.key).sort()).toEqual(['b1', 'b2', 'b3']);
    const writes: Promise<unknown>[] = [];
    for (const [index, key] of ['b1', 'b2', 'b3'].entries()) {
      writes.push(storeMessages('a', 7, [message(100 + index)]).catch(() => undefined));
      writes.push(removePending(key));
    }
    await Promise.all(writes);
    expect(pendingFor('a')).toEqual([]);
    expect(mockSql.open).toBeNull();
  });
});
