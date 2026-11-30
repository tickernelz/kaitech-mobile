import { bubblePendings } from '../src/features/chat/batch';
import { bubbles, captionsFor, fileBubbles } from '../src/features/chat/captions';
import { Outbox, SendError, type Transport } from '../src/features/chat/outbox';
import type { Pending } from '../src/features/chat/types';

function pending(key: string, extra: Partial<Pending> = {}): Pending {
  return {
    key,
    accountId: 'a',
    channelId: 1,
    text: key,
    parentId: null,
    mentions: [],
    files: [],
    createdAt: Number(key.replace(/\D/g, '')) || 0,
    attempts: 0,
    state: 'queued',
    error: null,
    ...extra,
  };
}

async function noBatch(): Promise<never> {
  throw new Error('this test sends no batch');
}

function memoryStore() {
  const saved = new Map<string, Pending>();
  return {
    saved,
    store: {
      save: async (items: Pending[]) => {
        for (const item of items) saved.set(item.key, item);
      },
      remove: async (key: string) => {
        saved.delete(key);
      },
    },
  };
}

class FlakyServer implements Transport {
  messages: string[] = [];
  byKey = new Map<string, number>();
  uploads = new Map<string, number>();
  calls = 0;
  constructor(private readonly fate: (call: number) => 'ok' | 'drop-request' | 'drop-answer') {}

  async upload(_item: Pending, file: Pending['files'][number]) {
    const fate = this.fate(++this.calls);
    if (fate === 'drop-request') throw new SendError('network', true);
    const attachmentId = this.uploads.get(file.key) ?? this.uploads.size + 1;
    this.uploads.set(file.key, attachmentId);
    if (fate === 'drop-answer') throw new SendError('network', true);
    return { attachmentId, ownershipToken: `t${attachmentId}` };
  }

  async post(item: Pending) {
    const fate = this.fate(++this.calls);
    if (fate === 'drop-request') throw new SendError('network', true);
    let id = this.byKey.get(item.key);
    if (id === undefined) {
      this.messages.push(item.text);
      id = this.messages.length;
      this.byKey.set(item.key, id);
    }
    if (fate === 'drop-answer') throw new SendError('network', true);
    return { messageId: id, data: null };
  }

  async postBatch() {
    return noBatch();
  }
}

function photo(key: string, caption?: string): Pending['files'][number] {
  return { key, uri: `file:///${key}.jpg`, name: `${key}.jpg`, mimetype: 'image/jpeg', size: 3, voice: false, durationMs: null, attachmentId: null, ownershipToken: null, ...(caption ? { caption } : {}) };
}

class BatchServer implements Transport {
  messages: { batch: string; bubbles: string[] }[] = [];
  answered = new Map<string, number[]>();
  uploads = new Map<string, number>();
  failUpload = new Map<string, SendError>();
  offline = false;
  dropAnswers = 0;

  async upload(_item: Pending, file: Pending['files'][number]) {
    if (this.offline) throw new SendError('network', true);
    const failure = this.failUpload.get(file.key);
    if (failure) throw failure;
    const attachmentId = this.uploads.get(file.key) ?? this.uploads.size + 1;
    this.uploads.set(file.key, attachmentId);
    return { attachmentId, ownershipToken: `t${attachmentId}` };
  }

  async post(): Promise<never> {
    throw new Error('bubbles go through the batch');
  }

  async postBatch(batchKey: string, items: Pending[]) {
    if (this.offline) throw new SendError('network', true);
    let ids = this.answered.get(batchKey);
    if (!ids) {
      this.messages.push({ batch: batchKey, bubbles: items.map((item) => item.key) });
      ids = items.map((_item, index) => this.messages.length * 100 + index);
      this.answered.set(batchKey, ids);
    }
    if (this.dropAnswers > 0) {
      this.dropAnswers -= 1;
      throw new SendError('network', true);
    }
    return ids.map((messageId) => ({ messageId, data: null }));
  }
}

function bubble(key: string, batch: string, files: Pending['files']) {
  return pending(key, { text: '', files, batch: { key: batch } });
}

async function drain(outbox: Outbox, rounds = 200) {
  for (let i = 0; i < rounds && outbox.list().length; i++) await outbox.flush();
}

describe('Outbox', () => {
  it('delivers 50 messages exactly once, in order, while the network drops requests and answers', async () => {
    const fates = ['ok', 'drop-answer', 'ok', 'drop-request', 'drop-answer', 'ok', 'ok'] as const;
    const server = new FlakyServer((call) => fates[call % fates.length]);
    const { store, saved } = memoryStore();
    const sent: number[] = [];
    const outbox = new Outbox(server, store, () => undefined, (item) => sent.push(item.messageId));
    for (let i = 1; i <= 50; i++) await outbox.add(pending(`m${String(i).padStart(2, '0')}`));
    await drain(outbox);
    expect(server.messages).toEqual(Array.from({ length: 50 }, (_, i) => `m${String(i + 1).padStart(2, '0')}`));
    expect(new Set(sent).size).toBe(50);
    expect(outbox.list()).toEqual([]);
    expect(saved.size).toBe(0);
  });

  it('uploads each file once and keeps its attachment when the post fails', async () => {
    let posts = 0;
    const upload = jest.fn(async () => ({ attachmentId: 9, ownershipToken: 'tok' }));
    const post = jest.fn(async () => {
      posts += 1;
      if (posts === 1) throw new SendError('network', true);
      return { messageId: 77, data: null };
    });
    const { store, saved } = memoryStore();
    const outbox = new Outbox({ upload, post, postBatch: noBatch }, store, () => undefined, () => undefined);
    const file = { key: 'f1', uri: 'file:///a.m4a', name: 'a.m4a', mimetype: 'audio/mp4', size: 3, voice: true, durationMs: 1000, attachmentId: null, ownershipToken: null };
    await outbox.add(pending('m1', { files: [file] }));
    await outbox.flush();
    expect(saved.get('m1')?.files[0]).toMatchObject({ attachmentId: 9, ownershipToken: 'tok' });
    await outbox.flush();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ key: 'm1' }), [{ attachmentId: 9, ownershipToken: 'tok' }]);
    expect(outbox.list()).toEqual([]);
  });

  it('keeps each file caption across a failed post and sends it with the attachment it belongs to', async () => {
    let uploads = 0;
    const upload = jest.fn(async () => {
      uploads += 1;
      return { attachmentId: 40 + uploads, ownershipToken: `t${uploads}` };
    });
    const sent: (Record<string, string> | null)[] = [];
    const post = jest.fn(async (item: Pending, files: { attachmentId: number }[]) => {
      if (post.mock.calls.length === 1) throw new SendError('network', true);
      sent.push(captionsFor(item.files, files.map((file) => file.attachmentId)));
      return { messageId: 78, data: null };
    });
    const { store, saved } = memoryStore();
    const outbox = new Outbox({ upload, post, postBatch: noBatch }, store, () => undefined, () => undefined);
    const file = (key: string, caption?: string) => ({ key, uri: `file:///${key}.jpg`, name: `${key}.jpg`, mimetype: 'image/jpeg', size: 3, voice: false, durationMs: null, attachmentId: null, ownershipToken: null, ...(caption ? { caption } : {}) });
    await outbox.add(pending('m2', { files: [file('a', 'Depan'), file('b'), file('c', 'Belakang')] }));
    await outbox.flush();
    expect(saved.get('m2')?.files.map((item) => item.caption)).toEqual(['Depan', undefined, 'Belakang']);
    const reloaded = new Outbox({ upload, post, postBatch: noBatch }, store, () => undefined, () => undefined);
    reloaded.load([JSON.parse(JSON.stringify(saved.get('m2')))]);
    await reloaded.flush();
    expect(upload).toHaveBeenCalledTimes(3);
    expect(sent).toEqual([{ '41': 'Depan', '43': 'Belakang' }]);
  });

  it('stops at a retryable failure so later messages never overtake earlier ones', async () => {
    const order: string[] = [];
    let down = true;
    const transport: Transport = {
      postBatch: noBatch,
      upload: async () => ({ attachmentId: 1, ownershipToken: 't' }),
      post: async (item) => {
        if (down) throw new SendError('network', true);
        order.push(item.key);
        return { messageId: order.length, data: null };
      },
    };
    const outbox = new Outbox(transport, memoryStore().store, () => undefined, () => undefined);
    await outbox.add(pending('m1'));
    await outbox.add(pending('m2'));
    await outbox.flush();
    expect(outbox.list().map((item) => [item.key, item.state, item.attempts])).toEqual([
      ['m1', 'queued', 1],
      ['m2', 'queued', 0],
    ]);
    down = false;
    await outbox.flush();
    expect(order).toEqual(['m1', 'm2']);
  });

  it('parks a refused message as failed, lets the rest go, and retries it on request', async () => {
    const refused = new Set(['m1']);
    const transport: Transport = {
      postBatch: noBatch,
      upload: async () => ({ attachmentId: 1, ownershipToken: 't' }),
      post: async (item) => {
        if (refused.has(item.key)) throw new SendError('forbidden', false);
        return { messageId: 5, data: null };
      },
    };
    const outbox = new Outbox(transport, memoryStore().store, () => undefined, () => undefined);
    await outbox.add(pending('m1'));
    await outbox.add(pending('m2'));
    await outbox.flush();
    expect(outbox.list().map((item) => [item.key, item.state, item.error])).toEqual([['m1', 'failed', 'forbidden']]);
    refused.clear();
    await outbox.retry('m1');
    await outbox.flush();
    expect(outbox.list()).toEqual([]);
  });

  it('hands the sent message over before it drops the queued row, so the thread never shows neither', async () => {
    const events: string[] = [];
    const transport: Transport = { postBatch: noBatch, upload: async () => ({ attachmentId: 1, ownershipToken: 't' }), post: async () => ({ messageId: 9, data: null }) };
    const outbox = new Outbox(
      transport,
      memoryStore().store,
      (items) => events.push(items.some((item) => item.key === 'm1') ? 'queued' : 'gone'),
      () => events.push('sent'),
    );
    await outbox.add(pending('m1'));
    await outbox.flush();
    expect(events.indexOf('sent')).toBeGreaterThan(-1);
    expect(events.indexOf('sent')).toBeLessThan(events.indexOf('gone'));
  });

  it('stops retrying a message the server already announced, even when the post answer is lost', async () => {
    const { store, saved } = memoryStore();
    let posts = 0;
    let answer: (() => void) | null = null;
    const transport: Transport = {
      postBatch: noBatch,
      upload: async () => ({ attachmentId: 1, ownershipToken: 't' }),
      post: async () => {
        posts += 1;
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        throw new SendError('network', true);
      },
    };
    const outbox = new Outbox(transport, store, () => undefined, () => undefined);
    await outbox.add(pending('m1'));
    const sending = outbox.flush();
    await new Promise((resolve) => setImmediate(resolve));
    expect((await outbox.confirm('m1'))?.key).toBe('m1');
    (answer as unknown as () => void)();
    await sending;
    await outbox.flush();
    expect(posts).toBe(1);
    expect(outbox.list()).toEqual([]);
    expect(saved.size).toBe(0);
  });

  it('turns a message left sending by a killed app back into queued', () => {
    const outbox = new Outbox(new FlakyServer(() => 'ok'), memoryStore().store, () => undefined, () => undefined);
    outbox.load([pending('m1', { state: 'sending', attempts: 1 })]);
    expect(outbox.list()[0].state).toBe('queued');
  });
});

describe('Files sent together', () => {
  it('split like the server: a captioned file alone, plain neighbours as one gallery, one gallery when every caption is the same', () => {
    expect(bubbles([['a', 'x'], ['b', ''], ['c', ''], ['d', 'y']])).toEqual([[['a'], 'x'], [['b', 'c'], ''], [['d'], 'y']]);
    expect(bubbles([['a', ''], ['b', '']])).toEqual([[['a', 'b'], '']]);
    expect(bubbles([['a', 'x'], ['b', 'x']])).toEqual([[['a', 'b'], 'x']]);
    expect(bubbles([['a', 'x'], ['b', ''], ['c', 'x']])).toEqual([[['a'], 'x'], [['b'], ''], [['c'], 'x']]);
    expect(fileBubbles([photo('a', ' Nota '), photo('b'), photo('c', 'Surat')]).map((group) => group.map((file) => file.key))).toEqual([['a'], ['b'], ['c']]);
  });

  it('posts every bubble of one send in one call, in strip order, and a lost answer never doubles them', async () => {
    const server = new BatchServer();
    server.dropAnswers = 1;
    const sent: [string, number][] = [];
    const outbox = new Outbox(server, memoryStore().store, () => undefined, ({ pending: item, messageId }) => sent.push([item.key, messageId]));
    await outbox.add(bubble('b1', 'batch-1', [photo('a', 'Nota')]));
    await outbox.add(bubble('b2', 'batch-1', [photo('b'), photo('c')]));
    await outbox.add(bubble('b3', 'batch-1', [photo('d', 'Surat')]));
    await outbox.flush();
    expect(outbox.list().map((item) => item.state)).toEqual(['queued', 'queued', 'queued']);
    await outbox.flush();
    expect(server.messages).toEqual([{ batch: 'batch-1', bubbles: ['b1', 'b2', 'b3'] }]);
    expect(server.uploads.size).toBe(4);
    expect(sent).toEqual([['b1', 100], ['b2', 101], ['b3', 102]]);
    expect(outbox.list()).toEqual([]);
  });

  it('sends the bubbles that uploaded, parks the one that did not, and its retry goes alone under its own key', async () => {
    const server = new BatchServer();
    server.failUpload.set('b', new SendError('file_missing', false));
    const outbox = new Outbox(server, memoryStore().store, () => undefined, () => undefined);
    await outbox.add(bubble('b1', 'batch-2', [photo('a', 'Nota')]));
    await outbox.add(bubble('b2', 'batch-2', [photo('b', 'Rusak')]));
    await outbox.add(bubble('b3', 'batch-2', [photo('c', 'Surat')]));
    await outbox.flush();
    expect(server.messages).toEqual([{ batch: 'batch-2', bubbles: ['b1', 'b3'] }]);
    expect(outbox.list().map((item) => [item.key, item.state, item.error, item.batch?.key])).toEqual([['b2', 'failed', 'file_missing', 'b2']]);
    server.failUpload.clear();
    await outbox.retry('b2');
    await outbox.flush();
    await outbox.retry('b2');
    await outbox.flush();
    expect(server.messages).toEqual([
      { batch: 'batch-2', bubbles: ['b1', 'b3'] },
      { batch: 'b2', bubbles: ['b2'] },
    ]);
    expect(outbox.list()).toEqual([]);
  });

  it('keeps an offline send together and sends it as one batch once the phone is back online', async () => {
    const server = new BatchServer();
    server.offline = true;
    const { store, saved } = memoryStore();
    const outbox = new Outbox(server, store, () => undefined, () => undefined);
    await outbox.add(bubble('b1', 'batch-3', [photo('a', 'Nota')]));
    await outbox.add(bubble('b2', 'batch-3', [photo('b')]));
    await outbox.flush();
    expect(outbox.list().map((item) => [item.state, item.batch?.key])).toEqual([['queued', 'batch-3'], ['queued', 'batch-3']]);
    const reloaded = new Outbox(server, store, () => undefined, () => undefined);
    reloaded.load([...saved.values()].map((item) => JSON.parse(JSON.stringify(item))));
    server.offline = false;
    await reloaded.flush();
    expect(server.messages).toEqual([{ batch: 'batch-3', bubbles: ['b1', 'b2'] }]);
    expect(saved.size).toBe(0);
  });

  it('uploads at most three files at a time and shows the send to the screen once before the uploads', async () => {
    let running = 0;
    let peak = 0;
    const transport: Transport = {
      upload: async (_item, file) => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setImmediate(resolve));
        running -= 1;
        return { attachmentId: file.key.charCodeAt(0), ownershipToken: 't' };
      },
      post: noBatch,
      postBatch: async (_key, items) => items.map((_item, index) => ({ messageId: index + 1, data: null })),
    };
    let renders = 0;
    const outbox = new Outbox(transport, memoryStore().store, () => (renders += 1), () => undefined);
    const items = 'abcdefghij'.split('').map((name, index) => bubble(`b${index}`, 'batch-5', [photo(name, `c${index}`)]));
    await outbox.add(...items);
    expect(renders).toBe(1);
    await outbox.flush();
    expect(peak).toBe(3);
    expect(renders).toBe(3);
    expect(outbox.list()).toEqual([]);
  });

  it('hands every bubble of an answered send to the thread at once, before it clears the stored queue', async () => {
    const events: string[] = [];
    const transport: Transport = {
      upload: async (_item, file) => ({ attachmentId: file.key.charCodeAt(0), ownershipToken: 't' }),
      post: noBatch,
      postBatch: async (_key, items) => items.map((_item, index) => ({ messageId: index + 1, data: null })),
    };
    const store = {
      save: async () => undefined,
      remove: async (key: string) => {
        events.push(`removed ${key}`);
      },
    };
    const outbox = new Outbox(transport, store, () => undefined, noBatch, (sent) => events.push(`sent ${sent.map(({ pending: item }) => item.key).join(' ')}`));
    await outbox.add(bubble('b1', 'batch-6', [photo('a', 'Nota')]), bubble('b2', 'batch-6', [photo('b', 'Surat')]));
    await outbox.flush();
    expect(events).toEqual(['sent b1 b2', 'removed b1', 'removed b2']);
  });

  it('sends the next message when showing an answered send in the thread fails, and never sends that send again', async () => {
    const calls: string[][] = [];
    const posted: string[] = [];
    const transport: Transport = {
      upload: async (_item, file) => ({ attachmentId: file.key.charCodeAt(0), ownershipToken: 't' }),
      post: async (item) => {
        posted.push(item.key);
        return { messageId: 9, data: null };
      },
      postBatch: async (_key, items) => {
        calls.push(items.map((item) => item.key));
        return items.map((_item, index) => ({ messageId: index + 1, data: null }));
      },
    };
    const { store, saved } = memoryStore();
    const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fail = () => {
      throw new Error('the thread could not take the answer');
    };
    const outbox = new Outbox(transport, store, () => undefined, fail, fail);
    await outbox.add(bubble('b1', 'batch-7', [photo('a', 'Nota')]), bubble('b2', 'batch-7', [photo('b', 'Surat')]), pending('m9'));
    await outbox.flush();
    await outbox.flush();
    expect(calls).toEqual([['b1', 'b2']]);
    expect(posted).toEqual(['m9']);
    expect(outbox.list()).toEqual([]);
    expect(saved.size).toBe(0);
    expect(logged).toHaveBeenCalledTimes(2);
    logged.mockRestore();
  });

  it('a refused batch marks every bubble failed and one Try again sends them all once', async () => {
    let refuse = true;
    const calls: string[][] = [];
    const transport: Transport = {
      upload: async (_item, file) => ({ attachmentId: file.key.charCodeAt(0), ownershipToken: 't' }),
      post: noBatch,
      postBatch: async (_key, items) => {
        calls.push(items.map((item) => item.key));
        if (refuse) throw new SendError('forbidden', false);
        return items.map((_item, index) => ({ messageId: index + 1, data: null }));
      },
    };
    const outbox = new Outbox(transport, memoryStore().store, () => undefined, () => undefined);
    await outbox.add(bubble('b1', 'batch-4', [photo('a', 'Nota')]));
    await outbox.add(bubble('b2', 'batch-4', [photo('b')]));
    await outbox.flush();
    expect(outbox.list().map((item) => item.state)).toEqual(['failed', 'failed']);
    refuse = false;
    await outbox.retry('b2');
    await outbox.flush();
    expect(calls).toEqual([['b1', 'b2'], ['b1', 'b2']]);
    expect(outbox.list()).toEqual([]);
  });
});

describe('One tap on Send with several files', () => {
  const staged = (name: string, caption?: string) => ({ uri: `file:///${name}`, name, mimetype: 'image/jpeg', size: 3, voice: false, durationMs: null, ...(caption ? { caption } : {}) });
  const ana = { id: 42, name: 'Ana', token: 'tk' };
  let counter = 0;
  const key = () => `k${++counter}`;

  beforeEach(() => {
    counter = 0;
  });

  it('becomes bubbles in strip order, the reply and the mention on the first, and the typed words after the files', () => {
    const items = bubblePendings(
      { channelId: 7, text: ' Untuk audit @Ana ', parentId: 900, mentions: [ana], files: [staged('a.jpg', 'Nota'), staged('b.jpg'), staged('c.jpg'), staged('d.jpg', 'Surat')] },
      'acc',
      1000,
      key,
    );
    expect(items?.map((item) => [item.files.map((file) => [file.name, file.caption]), item.parentId, item.mentions.map((m) => m.id), item.text, item.quietMentions ?? false])).toEqual([
      [[['a.jpg', 'Nota']], 900, [42], '', false],
      [[['b.jpg', undefined], ['c.jpg', undefined]], null, [], '', false],
      [[['d.jpg', 'Surat']], null, [], '', false],
      [[], null, [42], 'Untuk audit @Ana', true],
    ]);
    const batches = new Set(items?.slice(0, 3).map((item) => item.batch?.key));
    expect(batches.size).toBe(1);
    expect(items?.[3].batch).toBeUndefined();
    expect(items?.map((item) => item.createdAt)).toEqual([1000, 1001, 1002, 1003]);
  });

  it('stays one message when no file has a caption of its own, every caption is the same, it is urgent, or there are more than 30 files', () => {
    const send = (files: ReturnType<typeof staged>[], extra = {}) => bubblePendings({ channelId: 7, text: 'Halo', parentId: null, mentions: [], files, ...extra }, 'acc', 1, key);
    expect(send([staged('a.jpg'), staged('b.jpg')])).toBeNull();
    expect(send([staged('a.jpg', 'Sama'), staged('b.jpg', 'Sama')])).toBeNull();
    expect(send([staged('a.jpg', 'Satu'), staged('b.jpg', 'Dua')], { urgent: true })).toBeNull();
    expect(send(Array.from({ length: 31 }, (_, i) => staged(`f${i}.jpg`, `c${i}`)))).toBeNull();
    expect(send([staged('a.jpg')])).toBeNull();
    expect(send(Array.from({ length: 30 }, (_, i) => staged(`f${i}.jpg`, `c${i}`)))).toHaveLength(31);
  });
});
