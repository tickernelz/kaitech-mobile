import type { Message } from './types';

export const enterBottom = 80;
export const leaveBottom = 200;

const systemTypes = new Set(['notification', 'user_notification']);

export function atBottomAfter(wasAtBottom: boolean, gap: number): boolean {
  return wasAtBottom ? gap <= leaveBottom : gap <= enterBottom;
}

export type Place = { at: boolean; held: boolean };

export function placeAfterScroll(place: Place, gap: number): Place {
  if (!place.held) return { at: atBottomAfter(place.at, gap), held: false };
  return gap > leaveBottom ? { at: false, held: false } : place;
}

function countsAsUnseen(message: Message, seenUpTo: number, partnerId: number): boolean {
  return message.id > seenUpTo && message.authorId !== partnerId && !systemTypes.has(message.type);
}

export function seenSince(seenHere: number, seenAnywhere: number): number {
  return Math.max(seenHere, seenAnywhere);
}

export function unseenSince(messages: Message[], seenUpTo: number, partnerId: number): { count: number; mentioned: boolean } {
  let count = 0;
  let mentioned = false;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.id <= seenUpTo) break;
    if (!countsAsUnseen(message, seenUpTo, partnerId)) continue;
    count += 1;
    mentioned ||= message.mentionsMe === true;
  }
  return { count, mentioned };
}

export function newMessageLine(messages: Message[], seenUpTo: number, partnerId: number): number | null {
  return messages.find((message) => countsAsUnseen(message, seenUpTo, partnerId))?.id ?? null;
}
