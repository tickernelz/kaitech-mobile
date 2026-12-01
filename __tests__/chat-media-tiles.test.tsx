import { fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import type { Attachment } from '../src/features/chat/types';
import type { FileStatus } from '../src/features/chat/media/download';
import { measureRendered } from './fixtures/measure';

const mockStatus = new Map<number, FileStatus>();
const mockFetch = jest.fn(async () => ({ uri: 'file:///cache/x' }));
const mockCancel = jest.fn();
const mockPush = jest.fn();
const mockPreview = jest.fn();
const mockMeasured = new Map<number, { width?: number; height?: number; durationMs?: number }>();
let mockReduced = false;

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => mockReduced }));
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 }, useReducedMotion: () => mockReduced }));

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('../src/features/chat/media/native', () => ({ nativeMedia: () => ({}) }));
jest.mock('../src/features/chat/chat', () => ({
  useChat: (select: (state: { accountId: string }) => unknown) => select({ accountId: 'A' }),
  chatClient: () => ({ account: { id: 'A' }, origin: 'https://lab0', cookieHeaders: async () => ({ Cookie: 'session_id=a' }) }),
}));
jest.mock('../src/features/chat/ui/useCookie', () => ({ useCookie: () => ({ Cookie: 'session_id=a' }) }));
jest.mock('../src/features/chat/media/preview', () => ({ wantPreview: (...args: unknown[]) => mockPreview(...args) }));
jest.mock('../src/features/chat/media/meta', () => {
  const actual = jest.requireActual('../src/features/chat/media/meta');
  return { ...actual, useMediaMeta: (_: string, attachment: Attachment) => actual.resolveMeta(attachment, mockMeasured.get(attachment.id)), rememberMeta: jest.fn() };
});
jest.mock('../src/features/chat/media/download', () => ({
  ...jest.requireActual('../src/features/chat/media/download'),
  useFileStatus: (key: { attachmentId: number } | null) => (key && mockStatus.get(key.attachmentId)) ?? { state: 'idle' },
  fetchFile: (...args: unknown[]) => mockFetch(...(args as [])),
  cancelFile: (...args: unknown[]) => mockCancel(...args),
}));

require('../src/i18n');
const { MediaAttachment } = require('../src/features/chat/ui/media/Tiles') as typeof import('../src/features/chat/ui/media/Tiles');
const { GalleryContext } = require('../src/features/chat/ui/media/gallery') as typeof import('../src/features/chat/ui/media/gallery');
const { viewerSession, pdfSession } = require('../src/features/chat/media/viewer') as typeof import('../src/features/chat/media/viewer');
const { rememberMeta } = require('../src/features/chat/media/meta') as typeof import('../src/features/chat/media/meta');

function attachment(id: number, name: string, mimetype: string, extra: Partial<Attachment> = {}): Attachment {
  return { id, name, mimetype, size: 2048, voice: false, accessToken: null, checksum: `c${id}`, url: null, ...extra };
}

function photoTile() {
  const { width, height } = measureRendered(screen.toJSON(), 260)['media-photo'];
  return { width, height };
}

function show(item: Attachment, gallery: Attachment[] = []) {
  return render(
    createElement(GalleryContext.Provider, { value: () => gallery }, createElement(MediaAttachment, { attachment: item, origin: 'https://lab0', mine: false, siblings: [item], width: 260 })),
  );
}

beforeEach(() => {
  mockStatus.clear();
  mockFetch.mockClear();
  mockCancel.mockClear();
  mockPush.mockClear();
  mockPreview.mockClear();
});

describe('a photo in the chat', () => {
  it('takes its true shape from the server before loading and opens the viewer among the conversation media', async () => {
    const before = attachment(1, 'a.jpg', 'image/jpeg');
    const photo = attachment(2, 'portrait.jpg', 'image/jpeg', { media: { width: 1080, height: 1920 } });
    await show(photo, [before, photo]);
    expect(photoTile()).toEqual({ width: 192, height: 320 });
    await fireEvent.press(screen.getByTestId('media-photo'));
    expect(mockPush).toHaveBeenCalledWith('/media');
    expect(viewerSession()).toMatchObject({ accountId: 'A', index: 1, items: [before, photo] });
  });

  it('draws the server placeholder in the true shape until the picture fades in', async () => {
    await show(attachment(7, 'wide.jpg', 'image/jpeg', { media: { width: 1920, height: 1080, thumbhash: '1QcSHQRnh493V4dIh4eXh1h4kJUI' } }));
    expect(photoTile()).toEqual({ width: 260, height: 146 });
    expect(JSON.stringify(screen.getByTestId('media-photo-image').props.placeholder)).toContain('thumbhash:/1QcSHQRnh493V4dIh4eXh1h4kJUI');
    expect(JSON.stringify(screen.getByTestId('media-photo-image').props.transition)).toContain('120');
  });

  it('keeps the same tile without a placeholder from an older server, and does not fade under Reduce Motion', async () => {
    mockReduced = true;
    await show(attachment(8, 'old.jpg', 'image/jpeg', { media: { width: 1920, height: 1080 } }));
    expect(photoTile()).toEqual({ width: 260, height: 146 });
    expect(JSON.stringify(screen.getByTestId('media-photo-image').props.placeholder ?? null)).not.toContain('thumbhash');
    expect(screen.getByTestId('media-photo-image').props.transition ?? null).toBeNull();
    mockReduced = false;
  });

  it('marks the picture by kind, extension and name and asks to try again when it cannot load, instead of opening an empty viewer', async () => {
    await show(attachment(3, 'a.jpg', 'image/jpeg'));
    await fireEvent(screen.getByTestId('media-photo-image'), 'error', { nativeEvent: { error: 'offline' } });
    expect(screen.getByTestId('media-photo-failed')).toBeTruthy();
    expect(screen.getByTestId('format-extension')).toHaveTextContent('JPG');
    expect(screen.getByTestId('format-name')).toHaveTextContent('a.jpg');
    expect(screen.getByText('Picture didn’t load. Tap to try again.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('media-photo'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.queryByTestId('media-photo-failed')).toBeNull();
    expect(screen.getByTestId('media-photo-loading')).toBeTruthy();
  });

  it('spins while a picture without a server placeholder loads, and stops once it is drawn', async () => {
    await show(attachment(9, 'b.png', 'image/png', { media: { width: 800, height: 600 } }));
    expect(screen.getByTestId('media-photo-loading')).toBeTruthy();
    await fireEvent(screen.getByTestId('media-photo-image'), 'load', { nativeEvent: { source: { width: 800, height: 600 } } });
    expect(screen.queryByTestId('media-photo-loading')).toBeNull();
  });

  it('draws no spinner over a server placeholder', async () => {
    await show(attachment(10, 'c.jpg', 'image/jpeg', { media: { width: 800, height: 600, thumbhash: '1QcSHQRnh493V4dIh4eXh1h4kJUI' } }));
    expect(screen.queryByTestId('media-photo-loading')).toBeNull();
  });
});

describe('a video in the chat', () => {
  const still = (id: number) => `https://lab0/web/image/ir.attachment/${id}/thumbnail?access_token=tok&unique=c${id}`;
  const video = (id: number, name: string) => attachment(id, name, 'video/mp4', { media: { thumbnail: { token: 'tok' } } });

  it('shows the still the server drew with a play button, never reads the video, and plays in the viewer on tap', async () => {
    const clip = video(4, 'clip.mp4');
    mockMeasured.set(4, { durationMs: 61000 });
    await show(clip, [clip]);
    expect(screen.getByTestId('video-frame').props.source).toEqual([{ uri: still(4), headers: { Cookie: 'session_id=a' } }]);
    expect(screen.getByTestId('video-frame-loading')).toBeTruthy();
    expect(screen.getByTestId('format-extension')).toHaveTextContent('MP4');
    await fireEvent(screen.getByTestId('video-frame'), 'load', { nativeEvent: { source: { width: 480, height: 270 } } });
    expect(screen.queryByTestId('video-frame-loading')).toBeNull();
    expect(screen.queryByTestId('format-mark')).toBeNull();
    expect(rememberMeta).toHaveBeenCalledWith('A', clip, { width: 480, height: 270 });
    expect(screen.getByTestId('video-duration')).toHaveTextContent('1:01');
    expect(mockPreview).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('media-video'));
    expect(viewerSession()).toMatchObject({ items: [clip], index: 0 });
  });

  it('marks the video as MP4 with its name and size, without a spinner, when the server has no still', async () => {
    await show(attachment(12, 'rapat.mp4', 'video/mp4', { size: 20 * 1024 * 1024 }));
    expect(screen.queryByTestId('video-frame')).toBeNull();
    expect(screen.queryByTestId('video-frame-loading')).toBeNull();
    expect(screen.getByTestId('format-extension')).toHaveTextContent('MP4');
    expect(screen.getByTestId('format-name')).toHaveTextContent('rapat.mp4');
    expect(screen.getByTestId('video-duration')).toHaveTextContent(/20 MB/);
    expect(mockPreview).not.toHaveBeenCalled();
  });

  it('marks the video as MP4 again when its still fails to load', async () => {
    await show(video(13, 'rusak.mp4'));
    await fireEvent(screen.getByTestId('video-frame'), 'error', { nativeEvent: { error: '404' } });
    expect(screen.queryByTestId('video-frame')).toBeNull();
    expect(screen.queryByTestId('video-frame-loading')).toBeNull();
    expect(screen.getByTestId('format-extension')).toHaveTextContent('MP4');
    expect(screen.getByTestId('format-name')).toHaveTextContent('rusak.mp4');
  });

  it('waits again with the format mark when a recycled tile gets another video', async () => {
    const first = video(14, 'a.mp4');
    const view = await show(first);
    await fireEvent(screen.getByTestId('video-frame'), 'load', { nativeEvent: { source: { width: 480, height: 270 } } });
    expect(screen.queryByTestId('format-mark')).toBeNull();
    const second = video(15, 'b.mp4');
    await view.rerender(
      createElement(GalleryContext.Provider, { value: () => [] }, createElement(MediaAttachment, { attachment: second, origin: 'https://lab0', mine: false, siblings: [second], width: 260 })),
    );
    expect(screen.getByTestId('video-frame').props.source).toEqual([expect.objectContaining({ uri: still(15) })]);
    expect(screen.getByTestId('video-frame-loading')).toBeTruthy();
    expect(screen.getByTestId('format-name')).toHaveTextContent('b.mp4');
  });
});

describe('a PDF in the chat', () => {
  it('shows the first page the server drew, the page count, and opens the in-app reader', async () => {
    const pdf = attachment(5, 'Laporan.pdf', 'application/pdf', { media: { pages: 4, thumbnail: { token: 'tok' } } });
    await show(pdf);
    expect(screen.getByText(/4 pages/)).toBeTruthy();
    expect(screen.getByTestId('pdf-preview').props.source.uri).toBe('https://lab0/web/image/ir.attachment/5/thumbnail?access_token=tok&unique=c5');
    await fireEvent.press(screen.getByTestId('media-pdf'));
    expect(mockPush).toHaveBeenCalledWith('/pdf');
    expect(pdfSession()).toMatchObject({ accountId: 'A', attachment: pdf });
  });

  it('drops an unreadable first page and keeps the card with its kind and name, never an empty page', async () => {
    await show(attachment(11, 'Rusak.pdf', 'application/pdf', { media: { pages: 1, thumbnail: { token: 'tok' } } }));
    await fireEvent(screen.getByTestId('pdf-preview'), 'error', { nativeEvent: { error: '404' } });
    expect(screen.queryByTestId('pdf-preview')).toBeNull();
    expect(screen.getByText(/Rusak/)).toBeTruthy();
  });
});

describe('any other file in the chat', () => {
  const deck = attachment(6, 'Lembur Gudang Q3.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', { size: 600 * 1024 * 1024 });

  it('waits for a tap before downloading, even a large file, and shows its kind and size', async () => {
    await show(deck);
    expect(screen.getByText(/PPTX · 600 MB/)).toBeTruthy();
    expect(screen.getByTestId('icon-slides', { includeHiddenElements: true })).toBeTruthy();
    expect(mockFetch).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('file-download'));
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('shows progress and lets the person cancel while it downloads', async () => {
    mockStatus.set(6, { state: 'downloading', received: 300 * 1024 * 1024, total: 600 * 1024 * 1024 });
    await show(deck);
    expect(screen.getByText(/300 MB of 600 MB/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('file-cancel'));
    expect(mockCancel).toHaveBeenCalledWith({ accountId: 'A', attachmentId: 6, checksum: 'c6' }, 'Lembur Gudang Q3.pptx');
  });

  it('says the download failed and tries again on tap', async () => {
    mockStatus.set(6, { state: 'failed' });
    await show(deck);
    expect(screen.getByTestId('file-failed')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('file-retry'));
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('offers sharing once the file is on the phone', async () => {
    mockStatus.set(6, { state: 'done' });
    await show(deck);
    expect(screen.getByTestId('attachment-share')).toBeTruthy();
    expect(screen.queryByTestId('file-download')).toBeNull();
  });
});
