import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedProps: (props: () => object) => props(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
const mockAccount = { id: 'u1_a', name: 'Nadia Putri', partnerId: 3, userId: 9, origin: 'https://a.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }) }));
const mockBearer = jest.fn();
jest.mock('../src/api/odoo', () => ({ ...jest.requireActual('../src/api/odoo'), bearer: (...args: unknown[]) => mockBearer(...args), bearerHeaders: async () => ({ Authorization: 'Bearer t' }) }));
const mockData: Record<string, unknown> = {};
const mockUpdate = jest.fn();
const mockInvalidate = jest.fn();
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => ({ data: path ? mockData[path] : undefined, loading: false, error: undefined, refresh: async () => undefined, key: path }),
  update: (...args: unknown[]) => mockUpdate(...args),
  invalidate: (...args: unknown[]) => mockInvalidate(...args),
}));
const mockInform = jest.fn(async () => undefined);
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), inform: (...args: unknown[]) => mockInform(...(args as [])) }));
const mockNotice = jest.fn();
let mockWindow: 'expanded' | null = null;
jest.mock('../src/layout/windowClass', () => {
  const actual = jest.requireActual('../src/layout/windowClass');
  return { ...actual, useWindowClass: () => (mockWindow ? { windowClass: mockWindow, width: 1192, height: 772, landscape: true, short: false } : actual.useWindowClass()) };
});
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));
const mockOpenPdf = jest.fn();
jest.mock('../src/features/chat/media/viewer', () => ({ openPdf: (...args: unknown[]) => mockOpenPdf(...args) }));
let mockPicture: string | null = 'iVBORw0KGgo=';
jest.mock('../src/features/contracts/SignaturePad', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    SignaturePad: forwardRef(function FakePad({ onStroke, testID }: { onStroke: (points: number[]) => void; testID: string }, ref: unknown) {
      useImperativeHandle(ref, () => ({ picture: async () => mockPicture }));
      return (
        <Pressable testID={testID} onPress={() => onStroke([0, 0, 30, 0, 60, 10])}>
          <Text>pad</Text>
        </Pressable>
      );
    }),
  };
});

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/contracts/api') as typeof import('../src/features/contracts/api');
const format = require('../src/features/contracts/format') as typeof import('../src/features/contracts/format');
const { ListScreen } = require('../src/features/contracts/ListScreen') as typeof import('../src/features/contracts/ListScreen');
const { DetailScreen } = require('../src/features/contracts/DetailScreen') as typeof import('../src/features/contracts/DetailScreen');
const { ReadScreen } = require('../src/features/contracts/ReadScreen') as typeof import('../src/features/contracts/ReadScreen');
const { SignScreen, base64Bytes } = require('../src/features/contracts/SignScreen') as typeof import('../src/features/contracts/SignScreen');
const { CodeScreen } = require('../src/features/contracts/CodeScreen') as typeof import('../src/features/contracts/CodeScreen');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

const rawSummary = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  number: `PKWT ${String(id).padStart(3, '0')}/PKWT-KT/XI/2026`,
  kind: 'pkwt',
  kind_label: 'PKWT',
  status: 'to_sign',
  status_label: 'Waiting for signature',
  version: 2,
  sign_deadline: '2026-11-13',
  status_date: null,
  date_start: '2026-12-01',
  date_end: '2027-11-30',
  ...over,
});
const rawDetail = (over: Record<string, unknown> = {}) => ({
  contract: {
    ...rawSummary(12),
    title: 'Fixed-term employment agreement',
    clauses: [
      { id: 30, number: 1, title: 'Scope', body: 'The employee works as a consultant.' },
      { id: 31, number: 2, title: 'Dispute resolution', body: 'Disputes are settled by deliberation.' },
    ],
    parties: [
      { side: 'first', label: 'First party', name: 'Budi Hartono', title: 'Director', state: 'approved', at: '2026-11-04T03:12:00Z' },
      { side: 'second', label: 'Second party', name: 'Nadia Putri', title: 'Finance staff', state: 'pending', at: null },
    ],
    revision: null,
    may: { sign: true, request_revision: true },
    consent_text: 'I have read every clause and agree to this contract electronically.',
    email_masked: 'na***@kaitech.example',
    files: { signed_pdf: null, audit_pdf: null },
    ...over,
  },
});
const contract = (over: Record<string, unknown> = {}) => api.contractFrom(rawDetail(over));
const challenge = (over: Record<string, unknown> = {}) => ({ id: 88, emailMasked: 'na***@kaitech.example', expiresAt: new Date(Date.now() + 300_000).toISOString(), resendAfter: new Date(Date.now() + 48_000).toISOString(), length: 6, ...over });

beforeEach(() => {
  for (const mock of [mockRouter.push, mockRouter.back, mockRouter.replace, mockRouter.dismissTo, mockBearer, mockUpdate, mockInvalidate, mockInform, mockNotice, mockOpenPdf]) mock.mockReset();
  for (const key of Object.keys(mockData)) delete mockData[key];
  mockPicture = 'iVBORw0KGgo=';
  mockWindow = null;
});

describe('contracts api', () => {
  test('the list keeps well-formed rows in both boxes and drops what it cannot read', () => {
    const read = api.listFrom({ needs_action: [rawSummary(1), { id: 'x' }, rawSummary(2, { status: 'draft' })], history: [rawSummary(3, { status: 'active', status_date: '2026-11-04' })], visibility_note: 'Only you, HR and the approver.' });
    expect(read.needsAction.map((row) => row.id)).toEqual([1]);
    expect(read.history[0]).toMatchObject({ id: 3, status: 'active', statusDate: '2026-11-04', kind: 'pkwt' });
    expect(read.visibilityNote).toBe('Only you, HR and the approver.');
    expect(api.listFrom(null)).toEqual({ needsAction: [], history: [], visibilityNote: '' });
  });

  test('a detail carries clauses, parties, what the reader may do and the files, and a broken answer is an error', () => {
    const read = contract({ files: { signed_pdf: '/kaitech_mobile/contracts/12/signed.pdf', audit_pdf: null } });
    expect(read.clauses.map((clause) => clause.number)).toEqual([1, 2]);
    expect(read.parties.map((party) => [party.side, party.state])).toEqual([['first', 'approved'], ['second', 'pending']]);
    expect(read.may).toEqual({ sign: true, requestRevision: true });
    expect(read.files).toEqual({ signedPdf: '/kaitech_mobile/contracts/12/signed.pdf', auditPdf: null });
    expect(() => api.contractFrom({ contract: { id: 1 } })).toThrow('contract_invalid');
    expect(() => api.challengeFrom({})).toThrow('challenge_invalid');
  });

  test('each step calls its route with the body the server expects', async () => {
    mockBearer.mockResolvedValueOnce({ needs_action: [], history: [], visibility_note: '' });
    await api.readList(mockAccount as never);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts');
    mockBearer.mockResolvedValueOnce(rawDetail());
    await api.requestRevision(mockAccount as never, 12, 'Clause 4: start date');
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/revision', { method: 'POST', body: { reason: 'Clause 4: start date' } });
    mockBearer.mockResolvedValueOnce({ challenge: { id: 88, email_masked: 'na***@k.id', expires_at: null, resend_after: null, length: 6 } });
    expect((await api.startSigning(mockAccount as never, 12, 'AAAA')).id).toBe(88);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign', { method: 'POST', body: { consent: true, signature: 'AAAA' } });
    mockBearer.mockResolvedValueOnce({ challenge: { id: 89, email_masked: 'na***@k.id', expires_at: null, resend_after: null, length: 6 } });
    await api.resendCode(mockAccount as never, 12, 88);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign/resend', { method: 'POST', body: { challenge_id: 88 } });
    mockBearer.mockResolvedValueOnce(rawDetail({ status: 'active' }));
    await api.confirmCode(mockAccount as never, 12, 89, '729104');
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign/confirm', { method: 'POST', body: { challenge_id: 89, code: '729104' } });
  });
});

describe('contracts format', () => {
  const now = new Date(2026, 10, 6, 9, 0);

  test('an active contract within 30 days of its end reads as ending soon, with the days left', () => {
    expect(format.statusView({ status: 'active', dateEnd: '2026-12-06' }, now)).toMatchObject({ chip: 'contracts.status.ending', tone: 'warn' });
    expect(format.daysLeft({ dateEnd: '2026-12-06' }, now)).toBe(30);
    expect(format.statusView({ status: 'active', dateEnd: '2026-12-07' }, now)).toMatchObject({ chip: 'contracts.status.active', tone: 'ok' });
    expect(format.statusView({ status: 'active', dateEnd: null }, now).chip).toBe('contracts.status.active');
    expect(format.statusView({ status: 'to_sign', dateEnd: '2026-11-20' }, now)).toMatchObject({ tile: 'warn', icon: 'contract' });
    expect(format.statusView({ status: 'ended', dateEnd: '2026-01-01' }, now)).toMatchObject({ tone: 'neutral', tile: 'neutral' });
  });

  test('a stroke is a smooth path through the midpoints, and a tap is a dot', () => {
    expect(format.strokePath([])).toBe('');
    expect(format.strokePath([5, 6])).toBe('M5.0 6.0l0.1 0');
    expect(format.strokePath([0, 0, 10, 0, 20, 10])).toBe('M0.0 0.0Q10.0 0.0 15.0 5.0L20.0 10.0');
    expect(format.inkLength([[0, 0, 3, 4], [0, 0]])).toBe(5);
  });

  test('the resend clock, the code digits, the revision reason and clause search', () => {
    expect(format.clock(48, 'id')).toBe('00.48');
    expect(format.clock(65, 'en')).toBe('1:05');
    expect(format.digitsOf('7 2-9a104 5', 6)).toBe('729104');
    const clause = { id: 1, number: 4, title: 'Start date', body: '' };
    expect(format.revisionReason(clause, '  2 December  ')).toBe('4. Start date: 2 December');
    expect(format.revisionReason(null, ' Wrong name ')).toBe('Wrong name');
    const clauses = contract().clauses;
    expect(format.clauseMatches(clauses, 'DELIBERATION')).toEqual([1]);
    expect(format.clauseMatches(clauses, '  ')).toEqual([]);
    expect(base64Bytes('iVBORw0KGgo=')).toBe(8);
  });
});

describe('contract list', () => {
  test('shows what needs action with its count, then history, then the visibility note, and opens a contract', async () => {
    mockData['contracts.list'] = api.listFrom({
      needs_action: [rawSummary(1)],
      history: [rawSummary(2, { number: 'NDA 009/NDA-KT/XI/2026', kind: 'nda', status: 'active', status_date: '2026-11-04', date_end: '2030-01-01' }), rawSummary(3, { status: 'cancelled', status_date: null })],
      visibility_note: 'Contracts are visible only to you, HR and the approver.',
    });
    await render(framed(<ListScreen />));
    expect(screen.getByTestId('contracts-section-needs')).toHaveTextContent('Needs action1');
    expect(screen.getByTestId('contracts-row-1').props.accessibilityLabel).toMatch(/^PKWT 001\/PKWT-KT\/XI\/2026, Waiting for signature, Until (13 Nov|Nov 13)/);
    expect(screen.getByTestId('contracts-row-2').props.accessibilityLabel).toMatch(/NDA 009\/NDA-KT\/XI\/2026, Active, (4 Nov|Nov 4)/);
    expect(screen.getByTestId('contracts-row-3').props.accessibilityLabel).toBe('PKWT 003/PKWT-KT/XI/2026, Cancelled');
    expect(screen.getByTestId('contracts-note')).toHaveTextContent('Contracts are visible only to you, HR and the approver.');
    await act(async () => fireEvent.press(screen.getByTestId('contracts-row-1')));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/contracts/[id]', params: { id: '1' } });
  });

  test('an account without contracts sees an empty state, not empty sections', async () => {
    mockData['contracts.list'] = api.listFrom({ needs_action: [], history: [], visibility_note: 'Only you, HR and the approver.' });
    await render(framed(<ListScreen />));
    expect(screen.getByText('No contracts yet')).toBeTruthy();
    expect(screen.getByText('Contracts are visible only to you, the HR team, and the approver.')).toBeTruthy();
    expect(screen.queryByText('Only you, HR and the approver.')).toBeNull();
    expect(screen.queryByTestId('contracts-section-needs')).toBeNull();
    expect(screen.queryByTestId('contracts-note')).toBeNull();
  });
});

describe('contract detail', () => {
  test('a contract waiting for the reader shows the approval, the deadline and Read and sign', async () => {
    mockData['contracts.detail.12'] = contract();
    await render(framed(<DetailScreen id={12} />));
    expect(screen.getByTestId('contract-step-first').props.accessibilityLabel).toMatch(/^Director approved, Done (4 Nov|Nov 4)/);
    expect(screen.getByTestId('contract-step-you').props.accessibilityLabel).toMatch(/^Your signature, Valid until (13 Nov|Nov 13)/);
    expect(screen.getByTestId('contract-document')).toHaveTextContent('2 clauses', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('contract-read-sign')));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/contracts/[id]/read', params: { id: '12' } });
    expect(screen.queryByTestId('contract-download')).toBeNull();
  });

  test('a contract under revision says why, stays locked and can only be read', async () => {
    mockData['contracts.detail.12'] = contract({ status: 'revision_requested', revision: { reason: 'Start date is wrong', requested_at: '2026-11-05T02:00:00Z' }, may: { sign: false, request_revision: false } });
    await render(framed(<DetailScreen id={12} />));
    expect(screen.getByTestId('contract-revision')).toHaveTextContent('Start date is wrong', { exact: false });
    expect(screen.getByTestId('contract-revision')).toHaveTextContent("can't be signed", { exact: false });
    expect(screen.queryByTestId('contract-read-sign')).toBeNull();
    expect(screen.getByTestId('contract-read')).toBeTruthy();
  });

  test('a signed contract shows the result and opens the signed copy and the audit sheet with the bearer token', async () => {
    mockData['contracts.detail.12'] = contract({
      status: 'active',
      date_end: '2099-01-01',
      may: { sign: false, request_revision: false },
      parties: [{ side: 'second', label: 'Second party', name: 'Nadia Putri', title: null, state: 'signed', at: '2026-11-06T02:46:00Z' }],
      files: { signed_pdf: '/kaitech_mobile/contracts/12/signed.pdf', audit_pdf: '/kaitech_mobile/contracts/12/audit.pdf' },
    });
    await render(framed(<DetailScreen id={12} />));
    expect(screen.getByTestId('contract-signed')).toHaveTextContent('Contract signed', { exact: false });
    expect(screen.getByTestId('contract-kept')).toBeTruthy();
    expect(screen.queryByTestId('contract-flow')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('contract-download')));
    const session = mockOpenPdf.mock.calls[0][0];
    expect(session.source.url).toBe('https://a.test/kaitech_mobile/contracts/12/signed.pdf');
    expect(await session.source.headers()).toEqual({ Authorization: 'Bearer t' });
    await act(async () => fireEvent.press(screen.getByTestId('contract-audit')));
    expect(mockOpenPdf.mock.calls[1][0].source.url).toBe('https://a.test/kaitech_mobile/contracts/12/audit.pdf');
    expect(mockOpenPdf.mock.calls[1][0].attachment.checksum).not.toBe(session.attachment.checksum);
  });

  test('a signed contract without files yet shows no file buttons', async () => {
    mockData['contracts.detail.12'] = contract({ status: 'ended', may: { sign: false, request_revision: false } });
    await render(framed(<DetailScreen id={12} />));
    expect(screen.queryByTestId('contract-actions')).toBeNull();
  });
});

describe('reading and asking for a revision', () => {
  test('lists every clause, finds a word, and offers both actions', async () => {
    mockData['contracts.detail.12'] = contract();
    await render(framed(<ReadScreen id={12} />));
    expect(screen.getByTestId('contract-clause-1')).toHaveTextContent('Clause 1. Scope', { exact: false });
    expect(screen.getByTestId('contract-parties')).toHaveTextContent('Not yet', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('contract-search-toggle')));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-search'), 'deliberation'));
    expect(screen.getByTestId('contract-search-count')).toHaveTextContent('1 of 1');
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-search'), 'salary'));
    expect(screen.getByTestId('contract-search-count')).toHaveTextContent('Not found');
    expect(screen.getByTestId('contract-ask-revision')).toBeTruthy();
    expect(screen.getByTestId('contract-sign')).toBeTruthy();
  });

  test('a note under 5 characters is refused on the phone, a good one is sent with the chosen clause and locks the contract', async () => {
    mockData['contracts.detail.12'] = contract();
    const locked = contract({ status: 'revision_requested', may: { sign: false, request_revision: false } });
    mockBearer.mockResolvedValueOnce(rawDetail({ status: 'revision_requested', may: { sign: false, request_revision: false } }));
    await render(framed(<ReadScreen id={12} />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-ask-revision')));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-revision-note'), 'abc'));
    await act(async () => fireEvent.press(screen.getByTestId('contract-revision-send')));
    expect(mockBearer).not.toHaveBeenCalled();
    expect(screen.getByText('Write at least 5 characters.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('contract-revision-part')));
    await act(async () => fireEvent.press(screen.getByText('2. Dispute resolution')));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-revision-note'), 'Add mediation'));
    await act(async () => fireEvent.press(screen.getByTestId('contract-revision-send')));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/revision', { method: 'POST', body: { reason: '2. Dispute resolution: Add mediation' } });
    expect(mockUpdate.mock.calls[0][0]).toBe('u1_a:contracts.detail.12');
    expect(mockUpdate.mock.calls[0][1]()).toEqual(locked);
    expect(mockInvalidate).toHaveBeenCalledWith('u1_a:contracts.list');
    expect(mockNotice).toHaveBeenCalledWith('Revision request sent to HR');
    expect(screen.queryByTestId('contract-revision-sheet')).toBeNull();
  });

  test('a reason the server would refuse as over 500 characters, clause included, is stopped on the phone', async () => {
    mockData['contracts.detail.12'] = contract();
    await render(framed(<ReadScreen id={12} />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-ask-revision')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-revision-part')));
    await act(async () => fireEvent.press(screen.getByText('2. Dispute resolution')));
    expect(screen.getByTestId('contract-revision-note').props.maxLength).toBe(500 - '2. Dispute resolution: '.length);
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-revision-note'), 'a'.repeat(501 - '2. Dispute resolution: '.length)));
    await act(async () => fireEvent.press(screen.getByTestId('contract-revision-send')));
    expect(mockBearer).not.toHaveBeenCalled();
    expect(screen.getByText('Keep it under 500 characters.')).toBeTruthy();
  });

  test('a refused revision keeps the sheet open with the reason', async () => {
    mockData['contracts.detail.12'] = contract();
    mockBearer.mockRejectedValueOnce(new ApiError('contract_locked', 409));
    await render(framed(<ReadScreen id={12} />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-ask-revision')));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-revision-note'), 'Name has a typo'));
    await act(async () => fireEvent.press(screen.getByTestId('contract-revision-send')));
    expect(screen.getByText('A revision is running. Wait for HR to send the new version.')).toBeTruthy();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test('signing needs the consent box ticked and a work email, then opens the signature pad', async () => {
    mockData['contracts.detail.12'] = contract();
    await render(framed(<ReadScreen id={12} />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-sign')));
    expect(screen.getByTestId('contract-consent-check').props.accessibilityLabel).toBe('I have read every clause and agree to this contract electronically.');
    expect(screen.getByTestId('contract-consent-email')).toHaveTextContent('na***@kaitech.example', { exact: false });
    expect(screen.getByTestId('contract-consent-next').props.accessibilityState.disabled).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('contract-consent-check')));
    expect(screen.getByTestId('contract-consent-check').props.accessibilityState.checked).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('contract-consent-next')));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/contracts/[id]/sign', params: { id: '12', consent: '1' } });
  });

  test('without a work email the code cannot be asked for', async () => {
    mockData['contracts.detail.12'] = contract({ email_masked: null });
    await render(framed(<ReadScreen id={12} />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-sign')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-consent-check')));
    expect(screen.getByTestId('contract-consent-next').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('contract-consent-no-email')).toBeTruthy();
  });
});

describe('signing', () => {
  test('without consent the pad is not offered', async () => {
    mockData['contracts.detail.12'] = contract();
    await render(framed(<SignScreen id={12} consented={false} />));
    expect(screen.queryByTestId('contract-pad')).toBeNull();
    expect(screen.getByText('Agree to the statement on the contract first')).toBeTruthy();
  });

  test('Send code waits for ink, sends the drawing, and moves to the code with the challenge', async () => {
    mockData['contracts.detail.12'] = contract();
    mockBearer.mockResolvedValueOnce({ challenge: { id: 88, email_masked: 'na***@kaitech.example', expires_at: '2026-11-06T02:50:00Z', resend_after: '2026-11-06T02:46:00Z', length: 6 } });
    await render(framed(<SignScreen id={12} consented />));
    expect(screen.getByTestId('contract-send-code').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('contract-pad-redo').props.accessibilityState.disabled).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-send-code')));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign', { method: 'POST', body: { consent: true, signature: 'iVBORw0KGgo=' } });
    expect(mockRouter.replace).toHaveBeenLastCalledWith({
      pathname: '/contracts/[id]/code',
      params: { id: '12', challenge: '88', email: 'na***@kaitech.example', expires: '2026-11-06T02:50:00Z', resend: '2026-11-06T02:46:00Z' },
    });
  });

  test('Redo clears the drawing, and a failed email is shown without leaving the pad', async () => {
    mockData['contracts.detail.12'] = contract();
    mockBearer.mockRejectedValueOnce(new ApiError('email_failed', 502));
    await render(framed(<SignScreen id={12} consented />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad-redo')));
    expect(screen.getByTestId('contract-send-code').props.accessibilityState.disabled).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-send-code')));
    expect(screen.getByTestId('contract-sign-error')).toHaveTextContent("The code email couldn't be sent", { exact: false });
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  test('too many codes says when to try again; an unreadable drawing is never sent', async () => {
    mockData['contracts.detail.12'] = contract();
    mockBearer.mockRejectedValueOnce(new ApiError('otp_too_many', 429, null, null, { error_code: 'otp_too_many', retry_after: 610 }));
    await render(framed(<SignScreen id={12} consented />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-send-code')));
    expect(screen.getByTestId('contract-sign-error')).toHaveTextContent('Try again in 11 min.', { exact: false });
    mockPicture = null;
    mockBearer.mockClear();
    await act(async () => fireEvent.press(screen.getByTestId('contract-send-code')));
    expect(mockBearer).not.toHaveBeenCalled();
    expect(screen.getByTestId('contract-sign-error')).toHaveTextContent("The signature couldn't be read", { exact: false });
  });

  test('a contract that was signed or locked meanwhile returns to its detail', async () => {
    mockData['contracts.detail.12'] = contract();
    mockBearer.mockRejectedValueOnce(new ApiError('already_signed', 409));
    await render(framed(<SignScreen id={12} consented />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-send-code')));
    expect(mockInform).toHaveBeenCalled();
    expect(mockInvalidate).toHaveBeenCalledWith('u1_a:contracts.detail.12');
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({ pathname: '/contracts/[id]', params: { id: '12' } });
  });
});

describe('signing on a landscape tablet (figcraft Tablet · Tanda tangan kontrak)', () => {
  test('the clauses stay readable beside a 380 dp signing pane that names the signer and the code email', async () => {
    mockWindow = 'expanded';
    mockData['contracts.detail.12'] = contract();
    mockBearer.mockResolvedValueOnce({ challenge: { id: 88, email_masked: 'na***@kaitech.example', expires_at: null, resend_after: null, length: 6 } });
    await render(framed(<SignScreen id={12} consented />));
    expect(screen.getByTestId('contract-sign-clause-2')).toHaveTextContent('Disputes are settled by deliberation.', { exact: false });
    const pane = screen.getByTestId('contract-sign-pane');
    expect(StyleSheet.flatten(pane.props.style).width).toBe(380);
    expect(screen.getByTestId('contract-sign-facts')).toHaveTextContent('Nadia Putri', { exact: false });
    expect(screen.getByTestId('contract-sign-facts')).toHaveTextContent('na***@kaitech.example', { exact: false });
    expect(screen.getByTestId('contract-sign-consent')).toHaveTextContent('I have read every clause', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('contract-pad')));
    await act(async () => fireEvent.press(screen.getByTestId('contract-send-code')));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign', { method: 'POST', body: { consent: true, signature: 'iVBORw0KGgo=' } });
    expect(mockRouter.replace).toHaveBeenCalled();
  });
});

describe('the emailed code', () => {
  test('Sign waits for six digits, then signs and lands on the signed contract', async () => {
    mockBearer.mockResolvedValueOnce(rawDetail({ status: 'active' }));
    await render(framed(<CodeScreen id={12} start={challenge()} />));
    expect(screen.getByTestId('contract-code-sent')).toHaveTextContent('A 6-digit code was sent to na***@kaitech.example', { exact: false });
    expect(screen.getByTestId('contract-code-wait')).toHaveTextContent(/Resend in 0:4\d/);
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-code-input'), '72910'));
    expect(screen.getByTestId('contract-code-confirm').props.accessibilityState.disabled).toBe(true);
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-code-input'), '729104'));
    await act(async () => fireEvent.press(screen.getByTestId('contract-code-confirm')));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign/confirm', { method: 'POST', body: { challenge_id: 88, code: '729104' } });
    expect(mockUpdate.mock.calls[0][0]).toBe('u1_a:contracts.detail.12');
    expect(mockUpdate.mock.calls[0][1]().status).toBe('active');
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({ pathname: '/contracts/[id]', params: { id: '12' } });
  });

  test('a wrong code shows the tries left and clears once the reader types again', async () => {
    mockBearer.mockRejectedValueOnce(new ApiError('code_wrong', 400, null, null, { error_code: 'code_wrong', attempts_left: 2 }));
    await render(framed(<CodeScreen id={12} start={challenge()} />));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-code-input'), '111111'));
    await act(async () => fireEvent.press(screen.getByTestId('contract-code-confirm')));
    expect(screen.getByTestId('contract-code-wrong')).toHaveTextContent('Wrong or expired code. 2 tries left.');
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-code-input'), '1'));
    expect(screen.queryByTestId('contract-code-wrong')).toBeNull();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  test('once the wait is over a new code can be sent, and a closed code starts signing again', async () => {
    mockBearer.mockResolvedValueOnce({ challenge: { id: 90, email_masked: 'na***@kaitech.example', expires_at: new Date(Date.now() + 300_000).toISOString(), resend_after: new Date(Date.now() + 60_000).toISOString(), length: 6 } });
    await render(framed(<CodeScreen id={12} start={challenge({ resendAfter: new Date(Date.now() - 1000).toISOString() })} />));
    await act(async () => fireEvent.press(screen.getByTestId('contract-code-resend')));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign/resend', { method: 'POST', body: { challenge_id: 88 } });
    expect(mockRouter.setParams).toHaveBeenLastCalledWith(expect.objectContaining({ challenge: '90' }));
    expect(screen.getByTestId('contract-code-wait')).toBeTruthy();
    mockBearer.mockRejectedValueOnce(new ApiError('challenge_closed', 409));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-code-input'), '123456'));
    await act(async () => fireEvent.press(screen.getByTestId('contract-code-confirm')));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/contracts/12/sign/confirm', { method: 'POST', body: { challenge_id: 90, code: '123456' } });
    expect(mockInform).toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/contracts/[id]/sign', params: { id: '12', consent: '1' } });
  });

  test('an expired code cannot be confirmed', async () => {
    await render(framed(<CodeScreen id={12} start={challenge({ expiresAt: new Date(Date.now() - 1000).toISOString(), resendAfter: null })} />));
    await act(async () => fireEvent.changeText(screen.getByTestId('contract-code-input'), '729104'));
    expect(screen.getByTestId('contract-code-expired')).toBeTruthy();
    expect(screen.getByTestId('contract-code-confirm').props.accessibilityState.disabled).toBe(true);
  });
});
