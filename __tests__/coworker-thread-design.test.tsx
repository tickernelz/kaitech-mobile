import { StyleSheet } from 'react-native';
import { render, screen, waitFor } from '@testing-library/react-native';
import '../src/i18n';
import type { Card, TranscriptItem } from '../src/features/discovery/api';
import { colorsFor } from '../src/theme/tokens';

const mockAccount = { id: 'u2_cw', origin: 'https://odoo.test', db: 'lab0', userId: 2, partnerId: 3, deviceId: 4, name: 'T', login: 't', signedInAt: 0 };
const mockTranscript = jest.fn();

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => {
      const { useRef } = jest.requireActual('react');
      const ref = useRef(null);
      if (!ref.current) {
        let current = value;
        ref.current = { get: () => current, set: (next: unknown) => (current = next) };
      }
      return ref.current;
    },
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-keyboard-controller', () => {
  const { View } = jest.requireActual('react-native');
  return { KeyboardAvoidingView: View, useKeyboardState: (select: (state: { isVisible: boolean; height: number }) => unknown) => select({ isVisible: false, height: 0 }) };
});
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }, getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount }), onAccountForgotten: () => () => undefined }));
jest.mock('../src/api/resource', () => ({ useResource: () => ({ data: null, loading: false, error: null, refresh: jest.fn() }), update: jest.fn() }));
jest.mock('../src/features/discovery/api', () => ({ ask: jest.fn(), answer: jest.fn(), cards: jest.fn(), panel: jest.fn(), transcript: (...args: unknown[]) => mockTranscript(...args) }));
jest.mock('../src/features/discovery/store', () => ({
  flushDrafts: () => undefined,
  openConversation: jest.fn(),
  readDraft: () => '',
  useOpenConversation: () => 7,
  writeDraft: jest.fn(),
}));
jest.mock('../src/features/discovery/viewing', () => ({ viewConversation: () => undefined }));
jest.mock('../src/features/chat/files', () => ({ localFile: jest.fn(), dropFile: jest.fn() }));
jest.mock('../src/features/chat/limits', () => ({ useUploadLimit: () => null }));
jest.mock('../src/features/chat/ui/useVoiceHold', () => ({ useVoiceHold: () => ({ recording: null }) }));
jest.mock('../src/features/chat/ui/MessageBubble', () => ({ Attachments: () => null }));
jest.mock('../src/features/discovery/Markdown', () => ({ Markdown: () => null }));
jest.mock('../src/features/chat/ui/MediaControls', () => ({ MicButton: () => null, RecordingStrip: () => null, StagedFile: () => null, UploadProgress: () => null }));

const { CoworkerThread } = require('../src/features/discovery/CoworkerThread') as typeof import('../src/features/discovery/CoworkerThread');
const { DecisionCard } = require('../src/features/discovery/DecisionCard') as typeof import('../src/features/discovery/DecisionCard');

const colors = colorsFor('light');
const item = (extra: Partial<TranscriptItem>): TranscriptItem => ({ turnId: 1, seq: 1, kind: 'message', author: 'coworker', name: '', body: '', occurredAt: '2026-12-05 02:12:00', ...extra });

describe('Coworker thread as the Coworker frame draws it', () => {
  it('puts the K mark and time above the turn, a hugging tool-trace pill, and the answer as a full-width card', async () => {
    mockTranscript.mockResolvedValue({
      conversation_id: 7,
      title: '',
      items: [
        item({ seq: 1, kind: 'request', author: 'me', body: 'Ringkas pain point' }),
        item({ seq: 2, kind: 'tool_call', name: 'read_evidence', intention: 'Membaca 8 Evidence' }),
        item({ seq: 3, kind: 'tool_result', name: 'read_evidence' }),
        item({ seq: 4, kind: 'message', body: '3 pain point' }),
      ],
      cursor: { turn_id: 1, seq: 4, open: {} },
      state: 'done',
      running: false,
      following: false,
      working: false,
      pending_question: '',
    });
    await render(<CoworkerThread programme={40} />);
    await waitFor(() => expect(screen.getByTestId('coworker-steps')).toBeTruthy());
    expect(screen.getAllByTestId('coworker-speaker')).toHaveLength(1);
    expect(StyleSheet.flatten(screen.getByTestId('k-mark', { includeHiddenElements: true }).props.style)).toMatchObject({ width: 22, height: 22, borderRadius: 4 });
    expect(StyleSheet.flatten(screen.getByTestId('coworker-steps').props.style)).toMatchObject({ borderRadius: 999, borderColor: colors.line, paddingVertical: 3, paddingHorizontal: 8, gap: 6 });
    expect(screen.getByTestId('coworker-steps').props.hitSlop).toEqual({ top: 11, bottom: 11 });
    expect(screen.getByText('Membaca 8 Evidence · 1 step')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('coworker-reply').props.style)).toMatchObject({ alignSelf: 'stretch', borderRadius: 10, padding: 12, backgroundColor: colors.surface, borderColor: colors.line });
    expect(StyleSheet.flatten(screen.getByTestId('coworker-request').props.style)).toMatchObject({ alignSelf: 'flex-end', maxWidth: 280, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.select });
  });
});

describe('Decision card as the waiting row', () => {
  it('waits on warnBand with a clock line and two 40 dp outline answers', async () => {
    const card = { id: 3, title: 'Approval PO: Fit atau perlu Config?', why: '', stage: '', kind: 'decision', state: 'open', settled: false, decided_by: '', decided_by_you: false, withdrawn: false, item_count: 0, doubtful_count: 0, items: [], instruction: { state: 'awaiting', yours: true } } as unknown as Card;
    await render(<DecisionCard card={card} />);
    expect(StyleSheet.flatten(screen.getByTestId('card-3').props.style)).toMatchObject({ backgroundColor: colors.warnBand, borderRadius: 10, padding: 12, gap: 10 });
    expect(screen.getByText('Confirm what the Coworker understood. Approval PO: Fit atau perlu Config?')).toBeTruthy();
    for (const id of ['card-3-agree', 'card-3-contradict']) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({ minHeight: 38 });
      expect(screen.getByTestId(id).props.hitSlop).toEqual({ top: 4, bottom: 4 });
    }
  });
});
