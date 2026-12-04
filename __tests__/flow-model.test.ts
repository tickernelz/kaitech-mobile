import { docOf, menuTrail, flowFrom, mayEdit, mayLock, mayUnlock, nextNo, streamsFrom, statusOf } from '../src/features/flow/model';

const doc = {
  flow: { id: 12, code: 'TD-01', reference: 'BPM-FIN-PBH-02', title: 'Penerimaan barang', stream: 'Transdis', status: 'locked', version: 4, updated_at: '2026-12-03 08:00:00', locked: { on: '2026-12-03', by: 'Mas Khusnul', role: 'Manager' }, may: { edit: false, lock: false, unlock: true, explain: true, export: true } },
  lanes: [{ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' }],
  steps: [
    { id: 7, no: 1, text: 'Terima barang', kind: 'start', system: 'odoo', system_name: 'Odoo', menu_path: 'Inventory > Receipts > New', explanation: 'Barang dicatat', lane_id: 'L1', links: [{ link_id: 3, to_step: 8, label: 'Ya', kind: 'yes' }, { link_id: 4, to_flow: 21, label: 'TD-02', kind: 'flow' }] },
    { id: 8, no: null, text: '', kind: 'decision', system: null, system_name: '', menu_path: '', explanation: '', lane_id: 'L1', links: [] },
  ],
  layouts: {
    executive: { width: 100, height: 50, editable: false, lanes: [], boxes: { '7': { x: 0, y: 0, w: 10, h: 4 } }, edges: [{ from: 7, to: 8, label: 'Ya', points: [[1, 1], [2, 2]] }] },
    detail: { width: 200, height: 100, editable: true, lanes: [{ id: 'L1', y: 0, h: 40 }], boxes: {}, edges: [] },
    swimlane: { width: 300, height: 150, editable: true, lanes: [{ id: 'L1', y: 0, h: 50 }], boxes: {}, edges: [] },
  },
};

describe('flow document', () => {
  it('reads the v1 document including swimlane layout and link ids', () => {
    const parsed = flowFrom(doc);
    expect(parsed.flow.status).toBe('locked');
    expect(parsed.flow.locked).toEqual({ on: '2026-12-03', by: 'Mas Khusnul', role: 'Manager' });
    expect(parsed.lanes[0]).toEqual({ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' });
    expect(parsed.steps[0].links.map((link) => link.id)).toEqual([3, 4]);
    expect(parsed.steps[0].no).toBe(1);
    expect(parsed.steps[1].no).toBeNull();
    expect(parsed.layouts.swimlane.width).toBe(300);
    expect(parsed.layouts.detail.editable).toBe(true);
    expect(parsed.layouts.executive.edges[0].points).toEqual([[1, 1], [2, 2]]);
  });

  it('reads the server link kinds and treats an unknown one as a plain next link', () => {
    const steps = [{ ...doc.steps[1], links: [{ link_id: 5, to_step: 7, label: '', kind: 'no' }, { link_id: 6, to_step: 7, label: '', kind: 'exception' }, { link_id: 7, to_step: 7, label: '', kind: 'branch' }] }];
    const parsed = flowFrom({ ...doc, steps });
    expect(parsed.steps[0].links.map((link) => link.kind)).toEqual(['no', 'exception', 'flow']);
    expect(flowFrom(doc).steps[0].links.map((link) => link.kind)).toEqual(['yes', 'flow']);
  });

  it('rejects a payload without a flow object', () => {
    expect(() => flowFrom({ steps: [] })).toThrow('flow_invalid');
  });

  it('keeps unknown steps out instead of failing the whole flow', () => {
    const parsed = flowFrom({ ...doc, steps: [...doc.steps, { text: 'no id' }] });
    expect(parsed.steps).toHaveLength(2);
  });
});

describe('write answers', () => {
  it('reads a document returned at the root and one nested under flow', () => {
    const flat = docOf({ flow: { id: 12 }, steps: [], lanes: [] });
    expect(flat).toHaveProperty('steps');
    const wrapped = docOf({ flow: { flow: { id: 12 }, lanes: [], steps: [], layouts: {} } });
    expect(wrapped).toHaveProperty('flow');
    expect((wrapped as { steps?: unknown }).steps).toEqual([]);
  });
});

describe('streams', () => {
  it('groups flows per programme stream and reads may', () => {
    const parsed = streamsFrom({
      may: { create: true, edit: false, lock: true },
      streams: [{ id: 'programme:7', name: 'Finance', programme_id: 7, flows: [{ id: 12, code: 'TD-01', title: 'A', status: 'draft', version: 2, step_count: 9, locked_by: null, locked_on: null, updated_at: 'now' }] }],
    });
    expect(parsed.may).toEqual({ create: true, edit: false, lock: true });
    expect(parsed.streams[0].flows[0].stepCount).toBe(9);
    expect(parsed.streams[0].programmeId).toBe(7);
  });

  it('throws when the answer is not a streams payload', () => {
    expect(() => streamsFrom({})).toThrow('flow_streams_invalid');
  });
});

describe('flow rules', () => {
  const open = flowFrom({ ...doc, flow: { ...doc.flow, status: 'draft', may: { edit: true, lock: true, unlock: false, explain: true, export: true } } });

  it('allows edit and lock only on an unlocked flow with may', () => {
    expect(mayEdit(open)).toBe(true);
    expect(mayLock(open)).toBe(true);
    expect(mayUnlock(open)).toBe(false);
    expect(mayEdit(flowFrom(doc))).toBe(false);
    expect(mayUnlock(flowFrom(doc))).toBe(true);
  });

  it('normalises an unknown status to draft', () => {
    expect(statusOf('weird')).toBe('draft');
    expect(statusOf('locked')).toBe('locked');
  });

  it('splits menu paths on both separators and numbers the next step', () => {
    expect(menuTrail('Accounting › Customers › Customers › New')).toEqual(['Accounting', 'Customers', 'Customers', 'New']);
    expect(menuTrail('Inventory > Receipts')).toEqual(['Inventory', 'Receipts']);
    expect(nextNo(open)).toBe(2);
  });
});
