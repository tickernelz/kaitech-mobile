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

const uploadLanes = 3;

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
    private readonly onSentTogether: (sent: Sent[]) => void = (sent) => sent.forEach(onSent),
  ) {}

  load(items: Pending[]) {
    for (const item of items) this.items.set(item.key, { ...item, state: item.state === 'sending' ? 'queued' : item.state });
    this.emit();
  }

  list(): Pending[] {
    return [...this.items.values()].sort((a, b) => a.createdAt - b.createdAt);
  }

  async add(...pending: Pending[]): Promise<void> {
    for (const item of pending) this.items.set(item.key, item);
    this.emit();
    for (const item of pending) await this.store.save(item);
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
    await this.updateAll(bubbles);
    const failures = new Map<string, SendError>();
    const jobs = bubbles.flatMap((bubble) => bubble.files.map((file, index) => ({ key: bubble.key, file, index })).filter(({ file }) => !file.attachmentId || !file.ownershipToken));
    let next = 0;
    const lane = async () => {
      while (next < jobs.length) {
        const { key, file, index } = jobs[next++];
        if (failures.has(key)) continue;
        try {
          const done = await this.transport.upload(this.items.get(key) ?? bubbles.find((bubble) => bubble.key === key) ?? bubbles[0], file);
          const current = this.items.get(key);
          if (!current) continue;
          const files = current.files.slice();
          files[index] = { ...files[index], attachmentId: done.attachmentId, ownershipToken: done.ownershipToken };
          await this.remember({ ...current, files });
        } catch (error) {
          failures.set(key, failureOf(error));
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(uploadLanes, jobs.length) }, lane));
    const settled = bubbles.map((bubble) => this.items.get(bubble.key)).filter((item): item is Pending => item !== undefined);
    const ready = settled.filter((item) => !failures.has(item.key));
    const parked = settled.flatMap((item) => {
      const failure = failures.get(item.key);
      if (!failure) return [];
      const alone = ready.length ? { batch: { key: item.key } } : {};
      return [{ ...item, ...alone, state: failure.retry ? ('queued' as const) : ('failed' as const), error: failure.code }];
    });
    await this.updateAll(parked);
    if (!ready.length) return [...failures.values()].some((failure) => failure.retry);
    let posted: Posted[];
    try {
      posted = await this.transport.postBatch(
        batchKey,
        ready,
        ready.map((item) => item.files.map((file) => ({ attachmentId: file.attachmentId as number, ownershipToken: file.ownershipToken as string }))),
      );
    } catch (error) {
      const failure = failureOf(error);
      await this.updateAll(ready.map((item) => ({ ...item, state: failure.retry ? ('queued' as const) : ('failed' as const), error: failure.code })));
      return failure.retry;
    }
    for (const item of ready) this.items.delete(item.key);
    this.handOver(() => this.onSentTogether(ready.map((item, index) => ({ pending: item, messageId: posted[index].messageId, data: posted[index].data }))));
    this.emit();
    for (const item of ready) await this.store.remove(item.key);
    return false;
  }

  private handOver(show: () => void) {
    try {
      show();
    } catch (error) {
      console.error('A sent message could not be shown in its thread', error);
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
      this.handOver(() => this.onSent({ pending: item, messageId: posted.messageId, data: posted.data }));
      this.emit();
      return false;
    } catch (error) {
      const failure = failureOf(error);
      await this.update({ ...(this.items.get(item.key) ?? item), state: failure.retry ? 'queued' : 'failed', error: failure.code });
      return failure.retry;
    }
  }

  private async updateAll(items: Pending[]) {
    const kept = items.filter((item) => this.items.has(item.key));
    if (!kept.length) return;
    for (const item of kept) this.items.set(item.key, item);
    this.emit();
    for (const item of kept) await this.store.save(item);
  }

  private async remember(item: Pending) {
    if (!this.items.has(item.key)) return;
    this.items.set(item.key, item);
    await this.store.save(item);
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
