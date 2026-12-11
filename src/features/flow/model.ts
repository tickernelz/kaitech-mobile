export type FlowStatus = 'draft' | 'explained' | 'locked';
export type StepKind = 'start' | 'step' | 'decision' | 'end';
export type StepSystem = 'odoo' | 'external';
export type Level = 'executive' | 'detail' | 'swimlane';

export type FlowMay = { edit: boolean; lock: boolean; unlock: boolean; explain: boolean; export: boolean };
export type FlowLock = { on: string; by: string; role: string };
export type FlowMeta = {
  id: number;
  code: string;
  reference: string;
  title: string;
  stream: string;
  status: FlowStatus;
  version: number;
  updatedAt: string;
  locked: FlowLock | null;
  may: FlowMay;
};

export function flowName(flow: Pick<FlowMeta, 'code' | 'title'>): string {
  return flow.code ? `${flow.code} · ${flow.title}` : flow.title;
}

export type Lane = { id: string; name: string; role: string; unit: string };

export type StepLink = { id: number; toStep: number | null; toFlow: number | null; label: string; kind: 'flow' | 'yes' | 'no' | 'exception' };

export type Step = {
  id: number;
  no: number | null;
  text: string;
  kind: StepKind;
  system: StepSystem | null;
  systemName: string;
  menuPath: string;
  explanation: string;
  laneId: string;
  links: StepLink[];
};

export type BoxShape = 'pill' | 'diamond' | 'rect';
export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  shape: BoxShape | null;
  lines: string[];
  no: string;
  system: string;
  font: number;
  lineH: number;
  small: number;
  count: number | null;
};
export type LaneBand = { id: string; y: number; h: number };
export type LayoutEdge = { from: number | null; to: number | null; label: string; points: [number, number][]; labelAt: [number, number] | null; labelW: number; labelH: number; back: boolean };
export type Layout = { schema?: number | null; width: number; height: number; headerW?: number; editable: boolean; lanes: LaneBand[]; boxes: Record<string, Box>; edges: LayoutEdge[] };

export type FlowDoc = { flow: FlowMeta; lanes: Lane[]; steps: Step[]; layouts: Record<Level, Layout> };

export type FlowRow = {
  id: number;
  code: string;
  title: string;
  status: FlowStatus;
  version: number;
  stepCount: number;
  lockedBy: string | null;
  lockedOn: string | null;
  updatedAt: string;
};

export type Stream = { id: string; name: string; programmeId: number | null; flows: FlowRow[] };
export type Streams = { may: { create: boolean; edit: boolean; lock: boolean }; streams: Stream[] };

export type Version = { version: number; state: FlowStatus; at: string; by: string; summary: string };

export type AwaitingFlow = { id: number; code: string; title: string; programmeId: number; programme: string; version: number; signer: { name: string; role: string } };

type Raw = Record<string, unknown>;

const statuses: readonly FlowStatus[] = ['draft', 'explained', 'locked'];
const kinds: readonly StepKind[] = ['start', 'step', 'decision', 'end'];
const systems: readonly StepSystem[] = ['odoo', 'external'];
const linkKinds: readonly StepLink['kind'][] = ['flow', 'yes', 'no', 'exception'];
export const levels: readonly Level[] = ['executive', 'detail', 'swimlane'];

export const emptyLayout: Layout = { schema: null, width: 0, height: 0, headerW: 0, editable: false, lanes: [], boxes: {}, edges: [] };

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function statusOf(value: unknown): FlowStatus {
  return statuses.find((status) => status === value) ?? 'draft';
}

function mayFrom(value: unknown): FlowMay {
  const may = isRecord(value) ? value : {};
  return { edit: may.edit === true, lock: may.lock === true, unlock: may.unlock === true, explain: may.explain === true, export: may.export === true };
}

export function flowRowFrom(value: unknown): FlowRow | null {
  if (!isRecord(value) || typeof value.id !== 'number') return null;
  return {
    id: value.id,
    code: text(value.code),
    title: text(value.title),
    status: statusOf(value.status),
    version: numberOr(value.version, 0),
    stepCount: numberOr(value.step_count, 0),
    lockedBy: text(value.locked_by) || null,
    lockedOn: text(value.locked_on) || null,
    updatedAt: text(value.updated_at),
  };
}

export function streamsFrom(value: unknown): Streams {
  if (!isRecord(value) || !Array.isArray(value.streams)) throw new Error('flow_streams_invalid');
  const may = isRecord(value.may) ? value.may : {};
  return {
    may: { create: may.create === true, edit: may.edit === true, lock: may.lock === true },
    streams: value.streams.flatMap((item) => {
      if (!isRecord(item) || typeof item.id !== 'string') return [];
      return [
        {
          id: item.id,
          name: text(item.name),
          programmeId: typeof item.programme_id === 'number' ? item.programme_id : null,
          flows: Array.isArray(item.flows) ? item.flows.map(flowRowFrom).filter((row): row is FlowRow => row !== null) : [],
        },
      ];
    }),
  };
}

function linkFrom(value: unknown): StepLink | null {
  if (!isRecord(value) || typeof value.link_id !== 'number') return null;
  return {
    id: value.link_id,
    toStep: typeof value.to_step === 'number' ? value.to_step : null,
    toFlow: typeof value.to_flow === 'number' ? value.to_flow : null,
    label: text(value.label),
    kind: linkKinds.find((kind) => kind === value.kind) ?? 'flow',
  };
}

export function stepFrom(value: unknown): Step | null {
  if (!isRecord(value) || typeof value.id !== 'number') return null;
  const kind = kinds.find((item) => item === value.kind) ?? 'step';
  return {
    id: value.id,
    no: typeof value.no === 'number' ? value.no : null,
    text: text(value.text),
    kind,
    system: systems.find((item) => item === value.system) ?? null,
    systemName: text(value.system_name),
    menuPath: text(value.menu_path),
    explanation: text(value.explanation),
    laneId: text(value.lane_id),
    links: Array.isArray(value.links) ? value.links.map(linkFrom).filter((link): link is StepLink => link !== null) : [],
  };
}

function boxFrom(value: unknown): Box | null {
  if (!isRecord(value)) return null;
  const x = value.x;
  const y = value.y;
  const w = value.w;
  const h = value.h;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof w !== 'number' || typeof h !== 'number') return null;
  const shape = value.shape;
  const lines = Array.isArray(value.lines) ? value.lines.filter((line): line is string => typeof line === 'string') : [];
  return {
    x,
    y,
    w,
    h,
    shape: shape === 'pill' || shape === 'diamond' || shape === 'rect' ? shape : null,
    lines,
    no: text(value.no),
    system: text(value.system),
    font: numberOr(value.font, 13),
    lineH: numberOr(value.line_h, 18),
    small: numberOr(value.small, 10),
    count: typeof value.count === 'number' ? value.count : null,
  };
}

function pointsFrom(value: unknown): [number, number][] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((point) => {
    if (!Array.isArray(point) || typeof point[0] !== 'number' || typeof point[1] !== 'number') return [];
    return [[point[0], point[1]] as [number, number]];
  });
}

export function layoutFrom(value: unknown): Layout {
  if (!isRecord(value)) return emptyLayout;
  const boxes: Record<string, Box> = {};
  if (isRecord(value.boxes)) {
    for (const [id, raw] of Object.entries(value.boxes)) {
      const box = boxFrom(raw);
      if (box) boxes[id] = box;
    }
  }
  return {
    schema: typeof value.schema === 'number' ? value.schema : null,
    width: numberOr(value.width, 0),
    height: numberOr(value.height, 0),
    headerW: numberOr(value.header_w, 0),
    editable: value.editable === true,
    lanes: Array.isArray(value.lanes)
      ? value.lanes.flatMap((lane) => (isRecord(lane) && typeof lane.id === 'string' ? [{ id: lane.id, y: numberOr(lane.y, 0), h: numberOr(lane.h, 0) }] : []))
      : [],
    boxes,
    edges: Array.isArray(value.edges)
      ? value.edges.flatMap((edge) => {
          if (!isRecord(edge)) return [];
          const at = edge.label_at;
          const labelAt = Array.isArray(at) && typeof at[0] === 'number' && typeof at[1] === 'number' ? ([at[0], at[1]] as [number, number]) : null;
          return [
            {
              from: typeof edge.from === 'number' ? edge.from : null,
              to: typeof edge.to === 'number' ? edge.to : null,
              label: text(edge.label),
              points: pointsFrom(edge.points),
              labelAt,
              labelW: numberOr(edge.label_w, 0),
              labelH: numberOr(edge.label_h, 0),
              back: edge.back === true,
            },
          ];
        })
      : [],
  };
}

export function docOf(body: Record<string, unknown>): unknown {
  if ('steps' in body || 'lanes' in body || 'layouts' in body) return body;
  const nested = body.flow;
  if (nested !== null && typeof nested === 'object' && 'flow' in nested) return nested;
  return nested;
}

export function flowFrom(value: unknown): FlowDoc {
  if (!isRecord(value)) throw new Error('flow_invalid');
  const flow = value.flow;
  if (!isRecord(flow) || typeof flow.id !== 'number') throw new Error('flow_invalid');
  const layouts = isRecord(value.layouts) ? value.layouts : {};
  return {
    flow: {
      id: flow.id,
      code: text(flow.code),
      reference: text(flow.reference),
      title: text(flow.title),
      stream: text(flow.stream),
      status: statusOf(flow.status),
      version: numberOr(flow.version, 0),
      updatedAt: text(flow.updated_at),
      locked: isRecord(flow.locked) ? { on: text(flow.locked.on), by: text(flow.locked.by), role: text(flow.locked.role) } : null,
      may: mayFrom(flow.may),
    },
    lanes: Array.isArray(value.lanes)
      ? value.lanes.flatMap((lane) =>
          isRecord(lane) && typeof lane.id === 'string' ? [{ id: lane.id, name: text(lane.name), role: text(lane.role), unit: text(lane.unit) }] : [],
        )
      : [],
    steps: Array.isArray(value.steps) ? value.steps.map(stepFrom).filter((step): step is Step => step !== null) : [],
    layouts: { executive: layoutFrom(layouts.executive), detail: layoutFrom(layouts.detail), swimlane: layoutFrom(layouts.swimlane) },
  };
}

export function versionsFrom(value: unknown): Version[] {
  if (!Array.isArray(value)) throw new Error('flow_versions_invalid');
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.version !== 'number') return [];
    return [{ version: item.version, state: statusOf(item.state), at: text(item.at), by: text(item.by), summary: text(item.summary) }];
  });
}

export function awaitingFrom(value: unknown): AwaitingFlow[] {
  if (!isRecord(value) || !Array.isArray(value.flows)) throw new Error('flow_awaiting_invalid');
  return value.flows.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== 'number') return [];
    const signer = isRecord(item.signer) ? item.signer : {};
    return [
      {
        id: item.id,
        code: text(item.code),
        title: text(item.title),
        programmeId: numberOr(item.programme_id, 0),
        programme: text(item.programme),
        version: numberOr(item.version, 0),
        signer: { name: text(signer.name), role: text(signer.role) },
      },
    ];
  });
}

export function stepById(doc: FlowDoc, id: number | null): Step | null {
  if (id === null) return null;
  return doc.steps.find((step) => step.id === id) ?? null;
}

export function laneById(doc: FlowDoc, id: string): Lane | null {
  return doc.lanes.find((lane) => lane.id === id) ?? null;
}

export function menuTrail(path: string): string[] {
  return path
    .split(/\s*(?:\u203A|>)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function nextNo(doc: FlowDoc): number {
  const used = doc.steps.map((step) => step.no).filter((no): no is number => no !== null);
  return (used.length ? Math.max(...used) : 0) + 1;
}

export function mayLock(doc: FlowDoc): boolean {
  return doc.flow.status !== 'locked' && doc.flow.may.lock;
}

export function mayUnlock(doc: FlowDoc): boolean {
  return doc.flow.status === 'locked' && doc.flow.may.unlock;
}

export function mayEdit(doc: FlowDoc): boolean {
  return doc.flow.may.edit && doc.flow.status !== 'locked';
}

export function answeredOn(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
