import type { Pending, PendingFile } from './types';

export type Uploaded = { attachmentId: number; ownershipToken: string };

export type Posted = { messageId: number; data: unknown };

export type Transport = {
  upload(pending: Pending, file: PendingFile): Promise<Uploaded>;
  post(pending: Pending, files: Uploaded[]): Promise<Posted>;
  postBatch(batchKey: string, bubbles: Pending[], files: Uploaded[][]): Promise<Posted[]>;
};

export type OutboxStore = {
  save(pending: Pending): Promise<void>;
  remove(key: string): Promise<void>;
};

export class SendError extends Error {
  constructor(
    readonly code: string,
    readonly retry: boolean,
  ) {
    super(code);
    this.name = 'SendError';
  }
}

function failureOf(error: unknown): SendError {
  return error instanceof SendError ? error : new SendError('network', true);
}

export function retryDelay(attempts: number): number {
  return Math.min(30000, 1000 * 2 ** Math.max(0, attempts - 1));
}

export type Sent = { pending: Pending; messageId: number; data: unknown };

export class Outbox {
  private items = new Map<string, Pending>();
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly transport: Transport,
    private readonly store: OutboxStore,
    private readonly onChange: (items: Pending[]) => void,
    private readonly onSent: (sent: Sent) => void,
  ) {}

  load(items: Pending[]) {
    for (const item of items) this.items.set(item.key, { ...item, state: item.state === 'sending' ? 'queued' : item.state });
    this.emit();
  }

  list(): Pending[] {
    return [...this.items.values()].sort((a, b) => a.createdAt - b.createdAt);
  }

  async add(pending: Pending): Promise<void> {
    this.items.set(pending.key, pending);
    this.emit();
    await this.store.save(pending);
  }

  async retry(key: string): Promise<void> {
    const item = this.items.get(key);
    if (!item || item.state !== 'failed') return;
    const batch = item.batch?.key;
    const again = batch ? this.list().filter((other) => other.batch?.key === batch && other.state === 'failed') : [item];
    for (const other of again) await this.update({ ...other, state: 'queued', error: null });
  }

  async confirm(key: string): Promise<Pending | null> {
    const item = this.items.get(key);
    if (!item) return null;
    this.items.delete(key);
    this.emit();
    await this.store.remove(key);
    return item;
  }

  async discard(key: string): Promise<Pending | null> {
    const item = this.items.get(key);
    if (!item || item.state === 'sending') return null;
    this.items.delete(key);
    this.emit();
    await this.store.remove(key);
    return item;
  }

  flush(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async drain(): Promise<void> {
    do {
      this.again = false;
      for (const listed of this.list()) {
        const item = this.items.get(listed.key);
        if (item?.state !== 'queued') continue;
        const stop = item.batch ? await this.sendBatch(item.batch.key) : await this.send(item);
        if (stop) return;
      }
    } while (this.again);
  }

  private async uploadFiles(start: Pending): Promise<{ item: Pending; uploaded: Uploaded[] }> {
    let item = start;
    const uploaded: Uploaded[] = [];
    for (const [index, file] of item.files.entries()) {
      if (file.attachmentId && file.ownershipToken) {
        uploaded.push({ attachmentId: file.attachmentId, ownershipToken: file.ownershipToken });
        continue;
      }
      const done = await this.transport.upload(item, file);
      const files = item.files.slice();
      files[index] = { ...file, attachmentId: done.attachmentId, ownershipToken: done.ownershipToken };
      item = { ...item, files };
      await this.update(item);
      uploaded.push(done);
    }
    return { item, uploaded };
  }

  private async sendBatch(batchKey: string): Promise<boolean> {
    const bubbles = this.list()
      .filter((item) => item.batch?.key === batchKey && item.state === 'queued')
      .map((item): Pending => ({ ...item, state: 'sending', attempts: item.attempts + 1 }));
    for (const bubble of bubbles) await this.update(bubble);
    const outcomes = await Promise.all(
      bubbles.map(async (bubble) => {
        try {
          return { ...(await this.uploadFiles(bubble)), failure: null };
        } catch (error) {
          return { item: this.items.get(bubble.key) ?? bubble, uploaded: [], failure: failureOf(error) };
        }
      }),
    );
    const ready = outcomes.filter((outcome) => !outcome.failure);
    for (const { item, failure } of outcomes) {
      if (!failure) continue;
      const alone = ready.length ? { batch: { key: item.key } } : {};
      await this.update({ ...item, ...alone, state: failure.retry ? 'queued' : 'failed', error: failure.code });
    }
    if (!ready.length) return outcomes.some(({ failure }) => failure?.retry);
    try {
      const posted = await this.transport.postBatch(
        batchKey,
        ready.map(({ item }) => item),
        ready.map(({ uploaded }) => uploaded),
      );
      for (const [index, { item }] of ready.entries()) {
        await this.store.remove(item.key);
        this.items.delete(item.key);
        this.onSent({ pending: item, messageId: posted[index].messageId, data: posted[index].data });
      }
      this.emit();
      return false;
    } catch (error) {
      const failure = failureOf(error);
      for (const { item } of ready) await this.update({ ...item, state: failure.retry ? 'queued' : 'failed', error: failure.code });
      return failure.retry;
    }
  }

  private async send(start: Pending): Promise<boolean> {
    let item: Pending = { ...start, state: 'sending', attempts: start.attempts + 1 };
    await this.update(item);
    try {
      const done = await this.uploadFiles(item);
      item = done.item;
      const posted = await this.transport.post(item, done.uploaded);
      await this.store.remove(item.key);
      this.items.delete(item.key);
      this.onSent({ pending: item, messageId: posted.messageId, data: posted.data });
      this.emit();
      return false;
    } catch (error) {
      const failure = failureOf(error);
      await this.update({ ...(this.items.get(item.key) ?? item), state: failure.retry ? 'queued' : 'failed', error: failure.code });
      return failure.retry;
    }
  }

  private async update(item: Pending) {
    if (!this.items.has(item.key)) return;
    this.items.set(item.key, item);
    this.emit();
    await this.store.save(item);
  }

  private emit() {
    this.onChange(this.list());
  }
}
