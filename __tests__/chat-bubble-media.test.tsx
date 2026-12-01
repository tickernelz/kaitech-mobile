import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined }, getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 }, useReducedMotion: () => false }));
jest.mock('../src/features/call/call', () => ({ callState: () => ({ phase: 'idle' }), startCall: jest.fn() }));
jest.mock('../src/features/chat/chat', () => ({
  useChat: (select: (state: { accountId: string; origin: string; partnerId: number }) => unknown) => select({ accountId: 'A', origin: 'https://lab0', partnerId: 3 }),
  chatClient: () => null,
  conversationById: () => null,
  getChat: () => null,
}));
jest.mock('../src/features/chat/media/native', () => ({ nativeMedia: () => null }));
jest.mock('../src/features/chat/media/preview', () => ({ wantPreview: () => undefined }));
jest.mock('../src/features/chat/ui/useCookie', () => ({ useCookie: () => ({ Cookie: 'session_id=a' }) }));
jest.mock('../src/features/chat/ui/MediaControls', () => ({ UploadProgress: () => null }));
jest.mock('../src/features/chat/ui/VoiceNote', () => ({ VoiceNote: () => null }));
jest.mock('../src/features/call/ui/RecordingCard', () => ({ RecordingCard: () => null }));
jest.mock('../src/features/chat/ui/coworker/Cards', () => ({ AgentSaid: () => null }));
jest.mock('../src/features/chat/ui/SwipeReply', () => ({ SwipeReply: ({ children }: { children: unknown }) => children }));
jest.mock('../src/features/chat/ui/Avatar', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return { Avatar: ({ size }: { size: number }) => createElement(View, { style: { width: size, height: size } }) };
});
require('../src/i18n');
import { measureRendered, type Box } from './fixtures/measure';
import { space, stroke } from '../src/theme';
import type { Attachment, Message, Rich } from '../src/features/chat/types';
import { MessageBubble, type AuthorFace } from '../src/features/chat/ui/MessageBubble';

const narrow = 360;
const mblu21 = 411;
const inset = space.md;

function file(id: number, name: string, mimetype: string, extra: Partial<Attachment> = {}): Attachment {
  return { id, name, mimetype, size: 49561, voice: false, accessToken: null, checksum: 'c' + id, url: null, ...extra };
}

const pdf = file(1, 'zha8448-dokumen.pdf', 'application/pdf', { media: { pages: 1, thumbnail: { token: 'tok' } } });
const captionedPdf = { ...pdf, id: 2, caption: 'zha8448 dokumen PDF dengan caption' };
const photo = file(3, 'tall.jpg', 'image/jpeg', { media: { width: 1080, height: 1350 } });
const video = file(4, 'clip.mp4', 'video/mp4', { media: { width: 1920, height: 1080 } });
const sheet = file(5, 'laporan-penerimaan-gudang-november.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
const place: Rich = {
  location: { latitude: -6.2, longitude: 106.8, accuracy: null, name: 'Gudang utama', address: 'Jl. Raya Bekasi', live: false, liveUntil: null, ended: false, endedAt: null, endReason: null, seq: 1, updatedAt: null, map: null },
};
const poll: Rich = {
  poll: { question: 'Jadwal kirim?', multiple: false, closed: false, closedAt: null, votersCount: 0, options: [{ id: 1, label: 'Pagi', votes: 0, voters: [] }, { id: 2, label: 'Sore', votes: 0, voters: [] }] },
};
const gif: Rich = { gif: { provider: 'tenor', id: 'g1', title: 'ok', gif: { url: 'https://media.tenor.test/ok.gif', width: 498, height: 280 }, mp4: null, preview: null } };

function message(id: number, attachments: Attachment[], rich?: Rich): Message {
  return { id, channelId: 7, authorId: 40, author: 'Rina Kusuma', body: rich ? 'rich' : '', date: Date.UTC(2026, 11, 1, 0, 14), type: 'comment', attachments, parentId: null, reactions: [], ...(rich ? { rich } : {}) };
}

function bubble(item: Message, mine: boolean, face: AuthorFace): ReactTestRenderer {
  let rendered: ReactTestRenderer | undefined;
  act(() => {
    rendered = create(
      <MessageBubble
        message={item}
        mine={mine}
        showAuthor={face === 'show'}
        face={face}
        readState={mine ? 'sent' : null}
        quote={null}
        origin="https://lab0"
        hasThread={false}
        onLongPress={() => undefined}
        onQuotePress={() => undefined}
        onReact={() => undefined}
        onOpenThread={() => undefined}
      />,
    );
  });
  return rendered as ReactTestRenderer;
}

function laid(item: Message, mine: boolean, face: AuthorFace, width: number): Record<string, Box> {
  return measureRendered(bubble(item, mine, face).toJSON(), width);
}

const lanes: [string, boolean, AuthorFace, number][] = [
  ['a group sender beside the avatar on Mblu 21', false, 'show', mblu21],
  ['a group sender beside the avatar on a 360 dp phone', false, 'show', narrow],
  ['my own message on a 360 dp phone', true, 'none', narrow],
];

const cases: [string, Message, string][] = [
  ['a PDF with a caption', message(11, [captionedPdf]), 'media-pdf'],
  ['a PDF without a caption', message(12, [pdf]), 'media-pdf'],
  ['a photo', message(13, [photo]), 'media-photo'],
  ['a video', message(14, [video]), 'media-video'],
  ['a document', message(15, [sheet]), 'media-file'],
  ['a location', message(16, [], place), 'location-16'],
  ['a poll', message(17, [], poll), 'poll-17'],
  ['a GIF', message(18, [], gif), 'gif-frame'],
];

describe('attachments inside a message bubble', () => {
  describe.each(lanes)('%s', (_, mine, face, width) => {
    it.each(cases)('keeps %s within the bubble padding', (_, item, testID) => {
      const box = laid(item, mine, face, width);
      const frame = box['bubble-' + item.id];
      const card = box[testID];
      expect(card.left).toBeGreaterThanOrEqual(frame.left + inset);
      expect(card.right).toBeGreaterThanOrEqual(frame.right + inset);
      expect(card.width).toBeGreaterThan(0);
      expect(card.height).toBeGreaterThan(0);
    });
  });

  it('shows the whole width of the square server thumbnail of a PDF, so its title is not cut', () => {
    const rendered = bubble(message(21, [captionedPdf]), false, 'show');
    const page = rendered.root.findAll((node) => node.props.testID === 'pdf-preview' && typeof node.props.onLoad === 'function')[0];
    act(() => page.props.onLoad({ nativeEvent: { source: { width: 256, height: 256, uri: 'x' } } }));
    const box = measureRendered(rendered.toJSON(), mblu21);
    const card = box['media-pdf'];
    expect(box['pdf-preview'].width).toBe(card.width - 2 * stroke.thin);
    expect(box['pdf-preview'].height).toBe(box['pdf-preview'].width);
    expect(box['pdf-preview'].left).toBe(card.left + stroke.thin);
  });

  it('keeps a photo at its true shape when the bubble is narrower than the tile', () => {
    const box = laid(message(22, [photo]), false, 'show', narrow);
    const tile = box['media-photo'];
    expect(tile.width).toBeLessThan(260);
    expect(Math.abs(tile.height - (tile.width * 1350) / 1080)).toBeLessThanOrEqual(1);
  });
});
