import { atBottomAfter, burstMs, enterBottom, glidesTo, leaveBottom, lineKnown, newMessageLine, opensAtLine, placeAfterScroll, seenSince, unseenSince } from '../src/features/chat/bottom';
import type { Message } from '../src/features/chat/types';

const me = 3;
const message = (id: number, authorId: number, extra: Partial<Message> = {}): Message => ({ id, channelId: 12, authorId, author: '', body: '', date: 0, type: 'comment', attachments: [], parentId: null, reactions: [], ...extra });

describe('being at the bottom of a thread', () => {
  it('enters near the bottom and leaves only well above it, so the state does not flicker', () => {
    expect(atBottomAfter(false, enterBottom)).toBe(true);
    expect(atBottomAfter(false, enterBottom + 1)).toBe(false);
    expect(atBottomAfter(true, leaveBottom)).toBe(true);
    expect(atBottomAfter(true, leaveBottom + 1)).toBe(false);
  });

  it('stays away while a jump to the new-message line is on its way, even if a scroll from the old bottom arrives first', () => {
    const jumping = { at: false, held: true };
    expect(placeAfterScroll(jumping, 0)).toEqual(jumping);
    expect(placeAfterScroll(jumping, leaveBottom + 1)).toEqual({ at: false, held: false });
    expect(placeAfterScroll({ at: false, held: false }, 0)).toEqual({ at: true, held: false });
  });
});

describe('following new messages at the bottom', () => {
  it('glides to a single new message and jumps without animation when the next one arrives within the burst window', () => {
    expect(glidesTo(null, 5000)).toBe(true);
    expect(glidesTo(5000, 5000 + burstMs)).toBe(true);
    expect(glidesTo(5000, 5000 + burstMs - 1)).toBe(false);
    expect(glidesTo(5000, 5100)).toBe(false);
  });
});

describe('opening a chat at its new-message line', () => {
  it('waits for a window that reaches back to what was seen, or for the newest page from the server', () => {
    expect(lineKnown(64619, 64613, false)).toBe(false);
    expect(lineKnown(64400, 64613, false)).toBe(true);
    expect(lineKnown(64619, 64613, true)).toBe(true);
    expect(lineKnown(undefined, 64613, false)).toBe(false);
  });

  it('goes to the line when it is above, below or not yet drawn in the first screen, and stays when it is on it', () => {
    expect(opensAtLine(1, { first: 20, last: 20 })).toBe(true);
    expect(opensAtLine(-1, { first: 0, last: 12 })).toBe(true);
    expect(opensAtLine(30, { first: 0, last: 12 })).toBe(true);
    expect(opensAtLine(5, { first: 0, last: 12 })).toBe(false);
    expect(opensAtLine(null, { first: 0, last: 12 })).toBe(false);
  });
});

describe('counting new messages for the way back', () => {
  const messages = [message(10, 4), message(11, me), message(12, 4, { type: 'notification' }), message(13, 5), message(14, 4, { mentionsMe: true }), message(15, me)];

  it('counts messages from others after what was seen, never mine or system notices', () => {
    expect(unseenSince(messages, 10, me)).toEqual({ count: 2, mentioned: true });
    expect(unseenSince(messages, 13, me)).toEqual({ count: 1, mentioned: true });
    expect(unseenSince(messages, 14, me)).toEqual({ count: 0, mentioned: false });
  });

  it('marks a mention only when a counted message mentions me', () => {
    expect(unseenSince([message(20, 4), message(21, me, { mentionsMe: true })], 19, me)).toEqual({ count: 1, mentioned: false });
  });

  it('drops the count when another device reads the chat while this one is scrolled up', () => {
    const seenHereWhenLeaving = 10;
    expect(unseenSince(messages, seenSince(seenHereWhenLeaving, 10), me).count).toBe(2);
    expect(unseenSince(messages, seenSince(seenHereWhenLeaving, 15), me).count).toBe(0);
  });

  it('puts the new-message line on the first counted message after what was seen', () => {
    expect(newMessageLine(messages, 10, me)).toBe(13);
    expect(newMessageLine(messages, 15, me)).toBeNull();
  });
});
