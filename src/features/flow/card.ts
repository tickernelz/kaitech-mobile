export type CardKind = 'flow' | 'change' | 'create' | 'import' | 'lock' | 'export';
export type CardAct = 'apply' | 'undo' | 'dismiss' | 'lock';
export type StepMark = '' | 'added' | 'changed' | 'moved';

export type CardLink = { no: number | null; end: boolean; flow: string; label: string; kind: string };
export type CardStep = {
  id: number;
  no: number | null;
  text: string;
  kind: string;
  system: string;
  systemName: string;
  explanation: string;
  explained: boolean;
  next: CardLink[];
  mark: StepMark;
};
export type CardLane = { id: string; name: string; role: string; unit: string; steps: CardStep[] };
export type Counts = { lanes: number; steps: number; decisions: number; unexplained: number };
export type Preview = { status: string; lanes: CardLane[]; counts: Counts };
export type Change = { what: string; no: number | null; text: string; lane: string; before: string; after: string; to: string; label: string; linkKind: string };
export type FlowHead = { id: number; code: string; title: string; status: string; version: number; locked: { by: string; role: string; on: string } | null };
export type Problem = { code: string; since: number | null; now: number | null; message: string; refused: string };
export type May = { apply: boolean; rebase: boolean; undo: boolean; dismiss: boolean; lock: boolean; open: boolean };
export type Found = { id: number; code: string; title: string; lanes: number; steps: number; decisions: number; version: number };
export type ImportPart = { sources: { id: number; name: string }[]; pages: number[]; read: { name: string; pages: number[] }[]; warnings: string[]; flows: Found[] };
export type LockPart = { approvers: { name: string; role: string }[]; youMay: boolean; youUnlock: boolean };
export type ExportFile = { id: number; name: string; size: number; pages: number };
export type ExportPart = { paper: string; version: number; file: ExportFile | null };

export type FlowCard = {
  id: number;
  kind: CardKind;
  state: string;
  summary: string;
  programmeId: number;
  flow: FlowHead | null;
  baseVersion: number;
  appliedVersion: number;
  shownVersion: number | null;
  decidedBy: string;
  problem: Problem | null;
  may: May;
  proposal: { code: string; title: string; changes: Change[]; preview: Preview | null } | null;
  preview: Preview | null;
  import: ImportPart | null;
  lock: LockPart | null;
  export: ExportPart | null;
};

export type FlowRef = { card: number } | { flow: number; version: number | null };

export type Press = { act: CardAct; latest: boolean; label: 'apply' | 'import' | 'rebase' | 'lock' | 'undo' | 'unlock' | 'dismiss'; version: number | null; main: boolean };

type Raw = Record<string, unknown>;

const KINDS: readonly CardKind[] = ['flow', 'change', 'create', 'import', 'lock', 'export'];
const MARKS: readonly StepMark[] = ['added', 'changed', 'moved'];

function objectOf(value: unknown): Raw | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function countOf(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function listOf<T>(value: unknown, read: (item: Raw) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = objectOf(item);
    const parsed = row ? read(row) : null;
    return parsed === null ? [] : [parsed];
  });
}

function textsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function pagesOf(value: unknown): number[] {
  return Array.isArray(value) ? value.filter(positive) : [];
}

export function flowRef(data: Raw): FlowRef | null {
  const { card, flow, version } = data;
  if (card !== undefined && flow !== undefined) return null;
  if (card !== undefined) return positive(card) && version === undefined ? { card } : null;
  if (!positive(flow)) return null;
  if (version !== undefined && version !== null && !positive(version)) return null;
  return { flow, version: positive(version) ? version : null };
}

export function flowKey(ref: FlowRef): string {
  return 'card' in ref ? `card,${ref.card}` : `flow,${ref.flow},${ref.version ?? 0}`;
}

function linkOf(row: Raw): CardLink {
  return { no: numberOrNull(row.no), end: row.end === true, flow: textOf(row.flow), label: textOf(row.label), kind: textOf(row.kind) || 'flow' };
}

function stepOf(row: Raw): CardStep | null {
  if (typeof row.id !== 'number') return null;
  const explanation = textOf(row.explanation);
  const mark = MARKS.find((one) => one === row.mark) ?? '';
  return {
    id: row.id,
    no: numberOrNull(row.no),
    text: textOf(row.text),
    kind: textOf(row.kind) || 'step',
    system: textOf(row.system) || 'odoo',
    systemName: textOf(row.system_name),
    explanation,
    explained: row.explained === true || explanation.trim().length > 0,
    next: listOf(row.next, linkOf),
    mark,
  };
}

function laneOf(row: Raw): CardLane {
  return { id: textOf(row.id), name: textOf(row.name), role: textOf(row.role), unit: textOf(row.unit), steps: listOf(row.steps, stepOf) };
}

export function previewFrom(value: unknown): Preview | null {
  const row = objectOf(value);
  if (!row) return null;
  const counts = objectOf(row.counts) ?? {};
  return {
    status: textOf(row.status),
    lanes: listOf(row.lanes, laneOf),
    counts: { lanes: countOf(counts.lanes), steps: countOf(counts.steps), decisions: countOf(counts.decisions), unexplained: countOf(counts.unexplained) },
  };
}

function changeOf(row: Raw): Change | null {
  const what = textOf(row.what);
  if (!what) return null;
  return {
    what,
    no: numberOrNull(row.no),
    text: textOf(row.text),
    lane: textOf(row.lane),
    before: typeof row.before === 'string' ? row.before : '',
    after: textOf(row.after),
    to: row.to === undefined || row.to === null ? textOf(row.to_flow) : String(row.to),
    label: textOf(row.label),
    linkKind: textOf(row.link_kind),
  };
}

function headOf(value: unknown): FlowHead | null {
  const row = objectOf(value);
  if (!row || typeof row.id !== 'number') return null;
  const locked = objectOf(row.locked);
  return {
    id: row.id,
    code: textOf(row.code),
    title: textOf(row.title),
    status: textOf(row.status),
    version: countOf(row.version),
    locked: locked ? { by: textOf(locked.by), role: textOf(locked.role), on: textOf(locked.on) } : null,
  };
}

function problemOf(value: unknown): Problem | null {
  const row = objectOf(value);
  if (!row || typeof row.code !== 'string' || !row.code) return null;
  return { code: row.code, since: numberOrNull(row.since), now: numberOrNull(row.now), message: textOf(row.message), refused: textOf(row.refused) };
}

function mayOf(value: unknown): May {
  const row = objectOf(value) ?? {};
  return {
    apply: row.apply === true,
    rebase: row.rebase === true,
    undo: row.undo === true,
    dismiss: row.dismiss === true,
    lock: row.lock === true,
    open: row.open === true,
  };
}

function foundOf(row: Raw): Found | null {
  if (typeof row.id !== 'number') return null;
  return {
    id: row.id,
    code: textOf(row.code),
    title: textOf(row.title),
    lanes: countOf(row.lanes),
    steps: countOf(row.steps),
    decisions: countOf(row.decisions),
    version: countOf(row.version),
  };
}

function importOf(value: unknown): ImportPart | null {
  const row = objectOf(value);
  if (!row) return null;
  return {
    sources: listOf(row.sources, (source) => (typeof source.id === 'number' ? { id: source.id, name: textOf(source.name) } : null)),
    pages: pagesOf(row.pages),
    read: listOf(row.read, (one) => ({ name: textOf(one.name), pages: pagesOf(one.pages) })),
    warnings: textsOf(row.warnings),
    flows: listOf(row.flows, foundOf),
  };
}

function lockOf(value: unknown): LockPart | null {
  const row = objectOf(value);
  if (!row) return null;
  return {
    approvers: listOf(row.approvers, (one) => (textOf(one.name) ? { name: textOf(one.name), role: textOf(one.role) } : null)),
    youMay: row.you_may === true,
    youUnlock: row.you_unlock === true,
  };
}

function exportOf(value: unknown): ExportPart | null {
  const row = objectOf(value);
  if (!row) return null;
  const file = objectOf(row.file);
  return {
    paper: textOf(row.paper) || 'A3',
    version: countOf(row.version),
    file: file && typeof file.id === 'number' ? { id: file.id, name: textOf(file.name) || 'flow.pdf', size: countOf(file.size), pages: countOf(file.pages) } : null,
  };
}

export function cardFrom(value: unknown): FlowCard | null {
  const row = objectOf(value);
  if (!row || typeof row.id !== 'number') return null;
  const kind = KINDS.find((one) => one === row.kind);
  if (!kind) return null;
  const proposal = objectOf(row.proposal);
  return {
    id: row.id,
    kind,
    state: textOf(row.state),
    summary: textOf(row.summary),
    programmeId: countOf(row.programme_id),
    flow: headOf(row.flow),
    baseVersion: countOf(row.base_version),
    appliedVersion: countOf(row.applied_version),
    shownVersion: numberOrNull(row.shown_version),
    decidedBy: textOf(row.decided_by),
    problem: problemOf(row.problem),
    may: mayOf(row.may),
    proposal: proposal
      ? { code: textOf(proposal.code), title: textOf(proposal.title), changes: listOf(proposal.changes, changeOf), preview: previewFrom(proposal.preview) }
      : null,
    preview: previewFrom(row.preview),
    import: kind === 'import' ? importOf(row.import) : null,
    lock: kind === 'lock' ? lockOf(row.lock) : null,
    export: kind === 'export' ? exportOf(row.export) : null,
  };
}

export function cardPreview(card: FlowCard): Preview | null {
  return card.proposal?.preview ?? card.preview;
}

export function isEmptyFlow(card: FlowCard): boolean {
  const preview = cardPreview(card);
  return preview !== null && preview.counts.steps === 0;
}

export function shownStatus(card: FlowCard): string {
  const proposed = card.proposal && card.state === 'waiting' ? card.proposal.preview : null;
  return proposed?.status || card.flow?.status || '';
}

export function shownVersion(card: FlowCard): number | null {
  if (!card.flow) return null;
  return card.shownVersion ?? card.flow.version;
}

export function flowName(card: FlowCard): string {
  if (card.flow) return [card.flow.code, card.flow.title].filter(Boolean).join(' · ');
  return card.proposal ? [card.proposal.code, card.proposal.title].filter(Boolean).join(' · ') : '';
}

export function pressesOf(card: FlowCard): Press[] {
  const may = card.may;
  const presses: Press[] = [];
  if (may.apply) presses.push({ act: 'apply', latest: false, label: card.kind === 'import' ? 'import' : 'apply', version: null, main: true });
  if (may.rebase && card.kind === 'change') presses.push({ act: 'apply', latest: true, label: 'rebase', version: null, main: true });
  if (may.lock) {
    const latest = may.rebase;
    presses.push({ act: 'lock', latest, label: 'lock', version: latest ? (card.flow?.version ?? card.baseVersion) : card.baseVersion, main: true });
  }
  if (may.undo) presses.push({ act: 'undo', latest: false, label: card.kind === 'lock' ? 'unlock' : 'undo', version: null, main: false });
  if (may.dismiss) presses.push({ act: 'dismiss', latest: false, label: 'dismiss', version: null, main: false });
  return presses;
}

export function mayAskChange(card: FlowCard): boolean {
  return card.state === 'waiting' && (card.kind === 'change' || card.kind === 'create');
}

export function stepNext(step: CardStep, words: { end: string; yes: string; no: string; exception: string }): string {
  return step.next
    .map((link) => {
      const target = link.flow || (link.no !== null ? String(link.no) : link.end ? words.end : '');
      const word = link.kind === 'yes' ? words.yes : link.kind === 'no' ? words.no : link.kind === 'exception' ? words.exception : link.label;
      return word ? `${target} ${word}`.trim() : target;
    })
    .filter(Boolean)
    .join(', ');
}
