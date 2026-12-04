import { flowFrom, type FlowDoc } from '../src/features/flow/model';
import { answerFrom, applyLocal, insertAfter, invert, remapLane, remapLink, restoredLanes, restoredLinks, wireOp, type Op } from '../src/features/flow/ops';

function doc(): FlowDoc {
  return flowFrom({
    flow: { id: 12, code: 'TD-01', title: 'A', status: 'draft', version: 3, may: { edit: true, lock: true, unlock: false, explain: true, export: true } },
    lanes: [{ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' }, { id: 'L2', name: 'Finance', role: 'Manager', unit: 'Keuangan' }],
    steps: [
      { id: 7, no: 1, text: 'Terima', kind: 'step', system: 'odoo', system_name: 'Odoo', menu_path: 'Inventory > Receipts', explanation: '', lane_id: 'L1', links: [{ link_id: 3, to_step: 8, label: 'Ya', kind: 'yes' }] },
      { id: 8, no: 2, text: 'Catat', kind: 'step', system: null, system_name: '', menu_path: '', explanation: '', lane_id: 'L1', links: [] },
    ],
    layouts: {},
  });
}

describe('applyLocal', () => {
  it('inserts a created step after the given step with a temporary id', () => {
    const next = applyLocal(doc(), [{ op: 'step.create', after_step: 7, lane_id: 'L2', step: { text: 'Baru', kind: 'step', system: null, system_name: '', menu_path: '', explanation: '' } }]);
    expect(next.steps.map((step) => step.text)).toEqual(['Terima', 'Baru', 'Catat']);
    expect(next.steps[1].id).toBeLessThan(0);
  });

  it('appends when after_step is null', () => {
    expect(insertAfter(doc().steps, null, { ...doc().steps[0], id: 9 }).map((step) => step.id)).toEqual([7, 8, 9]);
  });

  it('updates, moves and deletes steps and their inbound links', () => {
    const updated = applyLocal(doc(), [{ op: 'step.update', step_id: 8, patch: { text: 'Catat ulang', laneId: 'L2' } }]);
    expect(updated.steps[1]).toMatchObject({ text: 'Catat ulang', laneId: 'L2' });
    const moved = applyLocal(doc(), [{ op: 'step.move', step_id: 7, lane_id: 'L2', after_step: 8 }]);
    expect(moved.steps.map((step) => step.id)).toEqual([8, 7]);
    expect(moved.steps[1]).toMatchObject({ id: 7, laneId: 'L2' });
    const first = applyLocal(doc(), [{ op: 'step.move', step_id: 8, lane_id: 'L1', before_step: 7 }]);
    expect(first.steps.map((step) => step.id)).toEqual([8, 7]);
    const deleted = applyLocal(doc(), [{ op: 'step.delete', step_id: 8 }]);
    expect(deleted.steps.map((step) => step.id)).toEqual([7]);
    expect(deleted.steps[0].links).toEqual([]);
  });

  it('creates and deletes links', () => {
    const linked = applyLocal(doc(), [{ op: 'link.create', from_step: 8, to_step: 7, to_flow: null, label: 'Tidak', kind: 'yes' }]);
    expect(linked.steps[1].links).toHaveLength(1);
    expect(linked.steps[1].links[0].id).toBeLessThan(0);
    const unlinked = applyLocal(doc(), [{ op: 'link.delete', link_id: 3 }]);
    expect(unlinked.steps[0].links).toEqual([]);
  });

  it('renames the flow', () => {
    expect(applyLocal(doc(), [{ op: 'flow.update', patch: { title: 'Baru' } }]).flow.title).toBe('Baru');
  });
});

describe('invert', () => {
  const create: Op = { op: 'step.create', after_step: 8, lane_id: 'L1', step: { text: 'Baru', kind: 'step', system: null, system_name: '', menu_path: '', explanation: '' } };

  it('turns a create into a delete of the id the server reported', () => {
    const entry = invert(doc(), [create], [{ index: 0, stepId: 31, linkId: null, laneId: null }], 'Tambah langkah');
    expect(entry.inverse).toEqual([{ op: 'step.delete', step_id: 31 }]);
    expect(entry.label).toBe('Tambah langkah');
  });

  it('omits the undo when the server reported no id', () => {
    expect(invert(doc(), [create], [], 'Tambah').inverse).toEqual([]);
  });

  it('restores a deleted step by the same id, as the server archives it', () => {
    const entry = invert(doc(), [{ op: 'step.delete', step_id: 8 }], [{ index: 0, stepId: null, linkId: null, laneId: null }], 'Hapus');
    expect(entry.inverse).toEqual([
      { op: 'step.create', after_step: 7, lane_id: 'L1', step_id: 8, step: { text: 'Catat', kind: 'step', system: null, system_name: '', menu_path: '', explanation: '' } },
    ]);
    expect(wireOp(entry.inverse[0])).toMatchObject({ op: 'step.create', step_id: 8 });
  });

  it('restores the previous text and lane of an update', () => {
    const entry = invert(doc(), [{ op: 'step.update', step_id: 8, patch: { text: 'Lain', laneId: 'L2' } }], [], 'Ubah');
    expect(entry.inverse).toEqual([{ op: 'step.update', step_id: 8, patch: { text: 'Catat', laneId: 'L1' } }]);
  });

  it('reverses a move to the previous neighbour and lane', () => {
    const entry = invert(doc(), [{ op: 'step.move', step_id: 8, lane_id: 'L2', after_step: null }], [], 'Pindah');
    expect(entry.inverse).toEqual([{ op: 'step.move', step_id: 8, lane_id: 'L1', after_step: 7 }]);
  });

  it('deletes a created link by its reported id', () => {
    const entry = invert(doc(), [{ op: 'link.create', from_step: 7, to_step: 8, to_flow: null, label: 'Ya', kind: 'yes' }], [{ index: 0, stepId: null, linkId: 9, laneId: null }], 'Hubungkan');
    expect(entry.inverse).toEqual([{ op: 'link.delete', link_id: 9 }]);
  });

  it('recreates a deleted link with the same endpoints', () => {
    const entry = invert(doc(), [{ op: 'link.delete', link_id: 3 }], [], 'Hapus cabang');
    expect(entry.inverse).toEqual([{ op: 'link.create', from_step: 7, to_step: 8, to_flow: null, label: 'Ya', kind: 'yes', restores: 3 }]);
    expect(wireOp(entry.inverse[0])).toEqual({ op: 'link.create', from_step: 7, to_step: 8, to_flow: null, label: 'Ya', kind: 'yes' });
  });

  it('moves every older reference to a recreated link onto the id the server gave it', () => {
    const sent: Op[] = [{ op: 'link.create', from_step: 7, to_step: 8, to_flow: null, label: 'Ya', kind: 'yes', restores: 3 }];
    const pairs = restoredLinks(sent, [{ index: 0, stepId: null, linkId: 12, laneId: null }]);
    expect(pairs).toEqual([[3, 12]]);
    const stack = remapLink([{ ops: [{ op: 'link.create', from_step: 7, to_step: 8, to_flow: null, label: 'Ya', kind: 'yes' }], inverse: [{ op: 'link.delete', link_id: 3 }], label: 'Hubungkan' }], 3, 12);
    expect(stack[0].inverse).toEqual([{ op: 'link.delete', link_id: 12 }]);
    expect(restoredLinks(sent, [{ index: 0, stepId: null, linkId: 3, laneId: null }])).toEqual([]);
  });
});

describe('lanes', () => {
  it('adds, renames and removes a lane locally in order', () => {
    const added = applyLocal(doc(), [{ op: 'lane.create', lane: { name: 'Treasury', role: 'Pusat' }, after_lane: 'L1' }]);
    expect(added.lanes.map((lane) => lane.name)).toEqual(['Gudang', 'Treasury', 'Finance']);
    const renamed = applyLocal(doc(), [{ op: 'lane.update', lane_id: 'L2', patch: { name: 'Keuangan' } }]);
    expect(renamed.lanes[1]).toMatchObject({ id: 'L2', name: 'Keuangan' });
    expect(applyLocal(doc(), [{ op: 'lane.delete', lane_id: 'L2' }]).lanes.map((lane) => lane.id)).toEqual(['L1']);
  });

  it('inverts a new lane by the id the server answered and a removed lane back into its place', () => {
    const created = invert(doc(), [{ op: 'lane.create', lane: { name: 'Treasury' }, after_lane: 'L2' }], [{ index: 0, stepId: null, linkId: null, laneId: 'L9' }], 'Tambah lajur');
    expect(created.inverse).toEqual([{ op: 'lane.delete', lane_id: 'L9' }]);
    const renamed = invert(doc(), [{ op: 'lane.update', lane_id: 'L2', patch: { name: 'Keuangan' } }], [], 'Ubah lajur');
    expect(renamed.inverse).toEqual([{ op: 'lane.update', lane_id: 'L2', patch: { name: 'Finance' } }]);
    const removed = invert(doc(), [{ op: 'lane.delete', lane_id: 'L2' }], [], 'Hapus lajur');
    expect(removed.inverse).toEqual([{ op: 'lane.create', lane: { name: 'Finance', role: 'Manager', unit: 'Keuangan' }, after_lane: 'L1', restores: 'L2' }]);
    expect(wireOp(removed.inverse[0])).toEqual({ op: 'lane.create', lane: { name: 'Finance', role: 'Manager', unit: 'Keuangan' }, after_lane: 'L1' });
  });

  it('moves older references to a recreated lane onto its new id', () => {
    const sent: Op[] = [{ op: 'lane.create', lane: { name: 'Finance' }, after_lane: 'L1', restores: 'L2' }];
    expect(restoredLanes(sent, [{ index: 0, stepId: null, linkId: null, laneId: 'L7' }])).toEqual([['L2', 'L7']]);
    const stack = remapLane([{ ops: [{ op: 'lane.create', lane: { name: 'Finance' }, after_lane: 'L1' }], inverse: [{ op: 'lane.delete', lane_id: 'L2' }], label: 'Tambah lajur' }], 'L2', 'L7');
    expect(stack[0].inverse).toEqual([{ op: 'lane.delete', lane_id: 'L7' }]);
  });
});

describe('answerFrom', () => {
  it('reads version, flow, applied ids and conflicts', () => {
    const answer = answerFrom({
      version: 4,
      applied: [{ index: 0, step_id: 31, link_id: null, lane_id: null }, { index: 1, step_id: null, link_id: 12, lane_id: 'L4' }],
      conflicts: [{ step_id: 8, field: 'text', mine: 'A', theirs: 'B' }],
      flow: { flow: { id: 12, version: 4 }, lanes: [], steps: [], layouts: {} },
    });
    expect(answer.version).toBe(4);
    expect(answer.applied).toEqual([{ index: 0, stepId: 31, linkId: null, laneId: null }, { index: 1, stepId: null, linkId: 12, laneId: 'L4' }]);
    expect(answer.conflicts).toEqual([{ stepId: 8, field: 'text', mine: 'A', theirs: 'B' }]);
  });

  it('rejects an answer without a flow', () => {
    expect(() => answerFrom({ version: 2 })).toThrow('flow_invalid');
  });
});
