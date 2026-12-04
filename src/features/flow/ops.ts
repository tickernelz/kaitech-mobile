import { flowFrom, type FlowDoc, type Lane, type Step, type StepKind, type StepLink, type StepSystem } from './model';

export type StepPatch = Partial<Pick<Step, 'text' | 'kind' | 'system' | 'systemName' | 'menuPath' | 'explanation' | 'laneId'>>;

export type Created = { text: string; kind: StepKind; system: StepSystem | null; system_name: string; menu_path: string; explanation: string };

export type Op =
  | { op: 'step.create'; after_step: number | null; lane_id: string; step: Created; step_id?: number }
  | { op: 'step.update'; step_id: number; patch: StepPatch }
  | { op: 'step.delete'; step_id: number }
  | { op: 'step.move'; step_id: number; lane_id: string; after_step?: number | null; before_step?: number | null }
  | { op: 'link.create'; from_step: number; to_step: number | null; to_flow: number | null; label: string; kind: StepLink['kind']; restores?: number }
  | { op: 'link.delete'; link_id: number }
  | { op: 'flow.update'; patch: { title?: string; code?: string; reference?: string } }
  | { op: 'lane.create'; lane: LaneSpec; after_lane: string | null; restores?: string }
  | { op: 'lane.update'; lane_id: string; patch: LaneSpec }
  | { op: 'lane.delete'; lane_id: string };

export type LaneSpec = { name?: string; role?: string; unit?: string };

const patchFields: Record<keyof StepPatch, string> = {
  text: 'text',
  kind: 'kind',
  system: 'system',
  systemName: 'system_name',
  menuPath: 'menu_path',
  explanation: 'explanation',
  laneId: 'lane_id',
};

export function wireOp(op: Op): Record<string, unknown> {
  if (op.op === 'step.update') {
    const patch: Record<string, unknown> = {};
    for (const [key, wire] of Object.entries(patchFields) as [keyof StepPatch, string][]) {
      const value = op.patch[key];
      if (value !== undefined) patch[wire] = value;
    }
    return { op: op.op, step_id: op.step_id, patch };
  }
  if (op.op === 'link.create') return { op: op.op, from_step: op.from_step, to_step: op.to_step, to_flow: op.to_flow, label: op.label, kind: op.kind };
  if (op.op === 'lane.create') return { op: op.op, lane: op.lane, after_lane: op.after_lane };
  return { ...op };
}

export function wireOps(ops: Op[]): Record<string, unknown>[] {
  return ops.map(wireOp);
}

let temporary = 0;

function temporaryId(): number {
  temporary -= 1;
  return temporary;
}

export function insertAfter(steps: Step[], afterStep: number | null, step: Step): Step[] {
  const at = afterStep === null ? steps.length : steps.findIndex((item) => item.id === afterStep) + 1;
  if (at <= 0) return [...steps, step];
  return [...steps.slice(0, at), step, ...steps.slice(at)];
}

let temporaryLane = 0;

function insertLane(lanes: Lane[], after: string | null, lane: Lane): Lane[] {
  const at = after === null ? lanes.length : lanes.findIndex((item) => item.id === after) + 1;
  if (at <= 0) return [...lanes, lane];
  return [...lanes.slice(0, at), lane, ...lanes.slice(at)];
}

export function applyLocal(doc: FlowDoc, ops: Op[]): FlowDoc {
  let steps = doc.steps;
  let flow = doc.flow;
  let lanes = doc.lanes;
  for (const op of ops) {
    if (op.op === 'step.create') {
      const created: Step = {
        id: op.step_id ?? temporaryId(),
        no: null,
        text: op.step.text,
        kind: op.step.kind,
        system: op.step.system,
        systemName: op.step.system_name,
        menuPath: op.step.menu_path,
        explanation: op.step.explanation,
        laneId: op.lane_id,
        links: [],
      };
      steps = insertAfter(steps, op.after_step, created);
    } else if (op.op === 'step.update') {
      steps = steps.map((step) => (step.id === op.step_id ? { ...step, ...op.patch } : step));
    } else if (op.op === 'step.delete') {
      steps = steps
        .filter((step) => step.id !== op.step_id)
        .map((step) => ({ ...step, links: step.links.filter((link) => link.toStep !== op.step_id) }));
    } else if (op.op === 'step.move') {
      const moved = steps.find((step) => step.id === op.step_id);
      if (moved) {
        const rest = steps.filter((step) => step.id !== op.step_id);
        const at = op.before_step !== undefined && op.before_step !== null ? rest.findIndex((step) => step.id === op.before_step) : -1;
        const next = at >= 0 ? [...rest.slice(0, at), { ...moved, laneId: op.lane_id }, ...rest.slice(at)] : insertAfter(rest, op.after_step ?? null, { ...moved, laneId: op.lane_id });
        steps = next;
      }
    } else if (op.op === 'link.create') {
      const created: StepLink = { id: temporaryId(), toStep: op.to_step, toFlow: op.to_flow, label: op.label, kind: op.kind };
      steps = steps.map((step) => (step.id === op.from_step ? { ...step, links: [...step.links, created] } : step));
    } else if (op.op === 'link.delete') {
      steps = steps.map((step) => ({ ...step, links: step.links.filter((link) => link.id !== op.link_id) }));
    } else if (op.op === 'flow.update') {
      flow = { ...flow, ...op.patch };
    } else if (op.op === 'lane.create') {
      temporaryLane -= 1;
      lanes = insertLane(lanes, op.after_lane, { id: `new${temporaryLane}`, name: op.lane.name ?? '', role: op.lane.role ?? '', unit: op.lane.unit ?? '' });
    } else if (op.op === 'lane.update') {
      lanes = lanes.map((lane) => (lane.id === op.lane_id ? { ...lane, ...op.patch } : lane));
    } else if (op.op === 'lane.delete') {
      lanes = lanes.filter((lane) => lane.id !== op.lane_id);
    }
  }
  return { ...doc, flow, steps, lanes };
}

export function isTemporary(value: { id: number }): boolean {
  return value.id < 0;
}

export type Applied = { index: number; stepId: number | null; linkId: number | null; laneId: string | null };

export function appliedFrom(value: unknown): Applied[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (item === null || typeof item !== 'object') return [];
    const raw = item as Record<string, unknown>;
    if (typeof raw.index !== 'number') return [];
    return [
      {
        index: raw.index,
        stepId: typeof raw.step_id === 'number' ? raw.step_id : null,
        linkId: typeof raw.link_id === 'number' ? raw.link_id : null,
        laneId: typeof raw.lane_id === 'string' && raw.lane_id ? raw.lane_id : null,
      },
    ];
  });
}

export type ConflictField = 'text' | 'kind' | 'system' | 'system_name' | 'menu_path' | 'explanation' | 'lane_id' | 'added' | 'deleted';
export type Conflict = { stepId: number | null; field: ConflictField | null; mine: string; theirs: string };

const conflictFields: readonly ConflictField[] = ['text', 'kind', 'system', 'system_name', 'menu_path', 'explanation', 'lane_id', 'added', 'deleted'];

export function conflictsFrom(value: unknown): Conflict[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (item === null || typeof item !== 'object') return [];
    const raw = item as Record<string, unknown>;
    return [
      {
        stepId: typeof raw.step_id === 'number' ? raw.step_id : null,
        field: conflictFields.find((field) => field === raw.field) ?? null,
        mine: typeof raw.mine === 'string' ? raw.mine : '',
        theirs: typeof raw.theirs === 'string' ? raw.theirs : '',
      },
    ];
  });
}

export type SaveAnswer = { version: number; doc: FlowDoc; conflicts: Conflict[]; applied: Applied[] };

export function answerFrom(value: unknown): SaveAnswer {
  if (value === null || typeof value !== 'object') throw new Error('flow_save_invalid');
  const raw = value as Record<string, unknown>;
  const doc = flowFrom(raw.flow);
  return {
    version: typeof raw.version === 'number' ? raw.version : doc.flow.version,
    doc,
    conflicts: conflictsFrom(raw.conflicts),
    applied: appliedFrom(raw.applied),
  };
}

export type Invertible = { ops: Op[]; inverse: Op[]; label: string };

export function stepContent(step: Step): Created {
  return {
    text: step.text,
    kind: step.kind,
    system: step.system,
    system_name: step.systemName,
    menu_path: step.menuPath,
    explanation: step.explanation,
  };
}

export function neighbors(doc: FlowDoc, stepId: number): { before: number | null; after: number | null } {
  const at = doc.steps.findIndex((step) => step.id === stepId);
  if (at < 0) return { before: null, after: null };
  return { before: at === 0 ? null : doc.steps[at - 1].id, after: at === doc.steps.length - 1 ? null : doc.steps[at + 1].id };
}

export function invert(before: FlowDoc, ops: Op[], applied: Applied[], label: string): Invertible {
  const inverse: Op[] = [];
  ops.forEach((op, index) => {
    const made = applied.find((item) => item.index === index);
    if (op.op === 'step.create') {
      const id = made?.stepId ?? op.step_id ?? null;
      if (id !== null) inverse.unshift({ op: 'step.delete', step_id: id });
    } else if (op.op === 'step.update') {
      const step = before.steps.find((item) => item.id === op.step_id);
      if (step) inverse.unshift({ op: 'step.update', step_id: op.step_id, patch: pick(step, op.patch) });
    } else if (op.op === 'step.delete') {
      const step = before.steps.find((item) => item.id === op.step_id);
      if (step) inverse.unshift({ op: 'step.create', after_step: neighbors(before, op.step_id).before, lane_id: step.laneId, step_id: op.step_id, step: stepContent(step) });
    } else if (op.op === 'step.move') {
      const step = before.steps.find((item) => item.id === op.step_id);
      if (step) inverse.unshift({ op: 'step.move', step_id: op.step_id, lane_id: step.laneId, after_step: neighbors(before, op.step_id).before });
    } else if (op.op === 'link.create') {
      const id = made?.linkId ?? null;
      if (id !== null) inverse.unshift({ op: 'link.delete', link_id: id });
    } else if (op.op === 'link.delete') {
      const owner = before.steps.find((step) => step.links.some((link) => link.id === op.link_id));
      const link = owner?.links.find((item) => item.id === op.link_id);
      if (owner && link) inverse.unshift({ op: 'link.create', from_step: owner.id, to_step: link.toStep, to_flow: link.toFlow, label: link.label, kind: link.kind, restores: op.link_id });
    } else if (op.op === 'flow.update') {
      const patch: { title?: string; code?: string; reference?: string } = {};
      if (op.patch.title !== undefined) patch.title = before.flow.title;
      if (op.patch.code !== undefined) patch.code = before.flow.code;
      if (op.patch.reference !== undefined) patch.reference = before.flow.reference;
      inverse.unshift({ op: 'flow.update', patch });
    } else if (op.op === 'lane.create') {
      const id = made?.laneId ?? null;
      if (id !== null) inverse.unshift({ op: 'lane.delete', lane_id: id });
    } else if (op.op === 'lane.update') {
      const lane = before.lanes.find((item) => item.id === op.lane_id);
      if (lane) {
        const patch: LaneSpec = {};
        for (const field of Object.keys(op.patch) as (keyof LaneSpec)[]) patch[field] = lane[field];
        inverse.unshift({ op: 'lane.update', lane_id: op.lane_id, patch });
      }
    } else if (op.op === 'lane.delete') {
      const at = before.lanes.findIndex((item) => item.id === op.lane_id);
      const lane = before.lanes[at];
      if (lane) inverse.unshift({ op: 'lane.create', lane: { name: lane.name, role: lane.role, unit: lane.unit }, after_lane: at > 0 ? before.lanes[at - 1].id : null, restores: op.lane_id });
    }
  });
  return { ops, inverse, label };
}

export function restoredLanes(sent: Op[], applied: Applied[]): [string, string][] {
  const pairs: [string, string][] = [];
  sent.forEach((op, index) => {
    if (op.op !== 'lane.create' || op.restores === undefined) return;
    const made = applied.find((item) => item.index === index)?.laneId ?? null;
    if (made !== null && made !== op.restores) pairs.push([op.restores, made]);
  });
  return pairs;
}

function relaned(op: Op, from: string, to: string): Op {
  if ((op.op === 'lane.update' || op.op === 'lane.delete') && op.lane_id === from) return { ...op, lane_id: to };
  if (op.op === 'lane.create') return { ...op, after_lane: op.after_lane === from ? to : op.after_lane, restores: op.restores === from ? to : op.restores };
  if ((op.op === 'step.create' || op.op === 'step.move') && op.lane_id === from) return { ...op, lane_id: to };
  if (op.op === 'step.update' && op.patch.laneId === from) return { ...op, patch: { ...op.patch, laneId: to } };
  return op;
}

export function remapLane(entries: Invertible[], from: string, to: string): Invertible[] {
  return entries.map((entry) => ({ ...entry, ops: entry.ops.map((op) => relaned(op, from, to)), inverse: entry.inverse.map((op) => relaned(op, from, to)) }));
}

export function restoredLinks(sent: Op[], applied: Applied[]): [number, number][] {
  const pairs: [number, number][] = [];
  sent.forEach((op, index) => {
    if (op.op !== 'link.create' || op.restores === undefined) return;
    const made = applied.find((item) => item.index === index)?.linkId ?? null;
    if (made !== null && made !== op.restores) pairs.push([op.restores, made]);
  });
  return pairs;
}

function relinked(op: Op, from: number, to: number): Op {
  if (op.op === 'link.delete' && op.link_id === from) return { ...op, link_id: to };
  if (op.op === 'link.create' && op.restores === from) return { ...op, restores: to };
  return op;
}

export function remapLink(entries: Invertible[], from: number, to: number): Invertible[] {
  return entries.map((entry) => ({ ...entry, ops: entry.ops.map((op) => relinked(op, from, to)), inverse: entry.inverse.map((op) => relinked(op, from, to)) }));
}

function pick(step: Step, patch: StepPatch): StepPatch {
  const out: StepPatch = {};
  for (const key of Object.keys(patch) as (keyof StepPatch)[]) {
    const value = step[key];
    if (value !== undefined) (out as Record<string, unknown>)[key] = value;
  }
  return out;
}
