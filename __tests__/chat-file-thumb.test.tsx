import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { View } from 'react-native';

const mockFrames = new Map<string, Promise<string | null>>();

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

jest.mock('../src/features/chat/files', () => ({
  localFile: (uri: string) => ({ uri: /^[a-z]+:/.test(uri) ? uri : `file:///data/documents/${uri}` }),
  stagedFrame: (uri: string) => mockFrames.get(uri) ?? Promise.resolve(null),
}));

require('../src/i18n');
const { LocalThumb } = require('../src/features/chat/ui/media/FileThumb') as typeof import('../src/features/chat/ui/media/FileThumb');

function thumb(uri: string, name: string, mimetype: string) {
  return render(createElement(View, { style: { width: 72, height: 72 } }, createElement(LocalThumb, { uri, name, mimetype, size: 'tile' })));
}

beforeEach(() => mockFrames.clear());

describe('a staged file in the composer', () => {
  it('draws a picked photo from its staged path inside the app documents, with a spinner until it decodes', async () => {
    await thumb('chat-outbox/k1/nota.jpg', 'nota.jpg', 'image/jpeg');
    expect(screen.getByTestId('local-thumb-image').props.source).toEqual([{ uri: 'file:///data/documents/chat-outbox/k1/nota.jpg' }]);
    expect(screen.getByTestId('thumb-loading')).toBeTruthy();
    await fireEvent(screen.getByTestId('local-thumb-image'), 'load', { nativeEvent: { source: { width: 900, height: 1200 } } });
    expect(screen.queryByTestId('thumb-loading')).toBeNull();
    expect(screen.queryByTestId('format-mark')).toBeNull();
  });

  it('falls back to the file kind, extension and name when the photo cannot be decoded', async () => {
    await thumb('chat-outbox/k2/IMG_0042.HEIC', 'IMG_0042.HEIC', 'image/heic');
    await fireEvent(screen.getByTestId('local-thumb-image'), 'error', { nativeEvent: { error: 'unsupported' } });
    expect(screen.queryByTestId('local-thumb-image')).toBeNull();
    expect(screen.getByTestId('format-extension')).toHaveTextContent('HEIC');
    expect(screen.getByTestId('format-name')).toHaveTextContent('IMG_0042.HEIC');
    expect(screen.getByTestId('icon-image', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows a video by its first frame once the phone has grabbed it, and a spinner before', async () => {
    let grabbed: (uri: string | null) => void = () => undefined;
    mockFrames.set('chat-outbox/k3/clip.mp4', new Promise((resolve) => (grabbed = resolve)));
    await thumb('chat-outbox/k3/clip.mp4', 'clip.mp4', 'video/mp4');
    expect(screen.getByTestId('thumb-loading')).toBeTruthy();
    expect(screen.queryByTestId('local-thumb-image')).toBeNull();
    await act(async () => grabbed('file:///data/documents/chat-outbox/k3/.frame.jpg'));
    expect(screen.getByTestId('local-thumb-image').props.source).toEqual([{ uri: 'file:///data/documents/chat-outbox/k3/.frame.jpg' }]);
    expect(screen.getByTestId('icon-play', { includeHiddenElements: true })).toBeTruthy();
  });

  it('marks a video whose frame cannot be grabbed as MP4 with its name, never an empty tile', async () => {
    mockFrames.set('chat-outbox/k4/rusak.mp4', Promise.resolve(null));
    await thumb('chat-outbox/k4/rusak.mp4', 'rusak.mp4', 'video/mp4');
    await act(async () => undefined);
    expect(screen.queryByTestId('thumb-loading')).toBeNull();
    expect(screen.getByTestId('format-extension')).toHaveTextContent('MP4');
    expect(screen.getByTestId('format-name')).toHaveTextContent('rusak.mp4');
  });

  it.each([
    ['laporan.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'DOCX', 'icon-doc'],
    ['tabel.xlsx', 'application/octet-stream', 'XLSX', 'icon-table'],
    ['arsip.zip', 'application/zip', 'ZIP', 'icon-zip'],
    ['data.xyz', 'chemical/x-xyz', 'XYZ', 'icon-file'],
  ])('marks %s by its kind and extension without trying to draw it', async (name, mimetype, extension, icon) => {
    await thumb(`chat-outbox/k5/${name}`, name, mimetype);
    expect(screen.queryByTestId('local-thumb-image')).toBeNull();
    expect(screen.getByTestId('format-extension')).toHaveTextContent(extension);
    expect(screen.getByTestId('format-name')).toHaveTextContent(name);
    expect(screen.getByTestId(icon, { includeHiddenElements: true })).toBeTruthy();
  });

  it('keeps the name for a file without an extension', async () => {
    await thumb('chat-outbox/k6/README', 'README', '');
    expect(screen.queryByTestId('format-extension')).toBeNull();
    expect(screen.getByTestId('format-name')).toHaveTextContent('README');
  });
});
