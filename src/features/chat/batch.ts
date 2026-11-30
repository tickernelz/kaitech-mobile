import { batchFiles, cleanCaption, fileBubbles } from './captions';
import type { Mention, Pending, PendingFile, Rich } from './types';

export type BatchSend = {
  channelId: number;
  text: string;
  parentId: number | null;
  mentions: Mention[];
  files: Omit<PendingFile, 'key' | 'attachmentId' | 'ownershipToken'>[];
  urgent?: boolean;
  rich?: Rich;
};

export function bubblePendings(outgoing: BatchSend, accountId: string, createdAt: number, newKey: () => string): Pending[] | null {
  if (outgoing.rich || outgoing.urgent || outgoing.files.length < 2 || outgoing.files.length > batchFiles) return null;
  const files = outgoing.files.map(({ caption, ...file }): PendingFile => {
    const kept = cleanCaption(caption);
    return { ...file, ...(kept ? { caption: kept } : {}), key: newKey(), attachmentId: null, ownershipToken: null };
  });
  const bubbles = fileBubbles(files);
  if (bubbles.length < 2) return null;
  const batch = { key: newKey() };
  const items: Pending[] = bubbles.map((group, index) => ({
    key: newKey(),
    accountId,
    channelId: outgoing.channelId,
    text: '',
    parentId: index ? null : outgoing.parentId,
    mentions: index ? [] : outgoing.mentions,
    files: group,
    createdAt: createdAt + index,
    attempts: 0,
    batch,
    state: 'queued',
    error: null,
  }));
  const text = outgoing.text.trim();
  if (text) {
    items.push({
      key: newKey(),
      accountId,
      channelId: outgoing.channelId,
      text,
      parentId: null,
      mentions: outgoing.mentions,
      quietMentions: true,
      files: [],
      createdAt: createdAt + items.length,
      attempts: 0,
      state: 'queued',
      error: null,
    });
  }
  return items;
}
