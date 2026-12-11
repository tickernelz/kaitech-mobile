import { layoutFrom } from '../src/features/flow/model';

const server = {
  schema: 2,
  level: 'swimlane',
  width: 2151.31,
  height: 501,
  header_w: 208,
  editable: true,
  lanes: [{ id: 'L1', y: 0, h: 185 }],
  boxes: {
    '17': { x: 456, y: 26, w: 300, h: 133, shape: 'rect', lines: ['Buyer raises a purchase request', 'and attaches the approved', 'budget sheet'], no: '2', system: 'P-MAN', font: 13, line_h: 18, small: 10 },
    '18': { x: 100, y: 40, w: 108, h: 34, shape: 'pill', lines: ['Start'], no: '1', system: '', font: 13, line_h: 18, small: 10, count: 4 },
  },
  edges: [{ from: 17, to: 18, label: 'No', points: [[778, 323], [778, 340]], label_at: [698.61, 337], label_w: 16, label_h: 17, back: true }],
};

describe('layout schema 2', () => {
  it('keeps the served geometry, lines and metrics verbatim', () => {
    const layout = layoutFrom(server);
    expect(layout.schema).toBe(2);
    expect(layout.headerW).toBe(208);
    const box = layout.boxes['17'];
    expect(box.shape).toBe('rect');
    expect(box.lines).toEqual(['Buyer raises a purchase request', 'and attaches the approved', 'budget sheet']);
    expect(box.no).toBe('2');
    expect(box.system).toBe('P-MAN');
    expect(box.font).toBe(13);
    expect(box.lineH).toBe(18);
    expect(box.small).toBe(10);
    expect(layout.boxes['18'].shape).toBe('pill');
    expect(layout.boxes['18'].count).toBe(4);
  });

  it('keeps the served edge label box and back flag', () => {
    const edge = layoutFrom(server).edges[0];
    expect(edge.labelAt).toEqual([698.61, 337]);
    expect(edge.labelW).toBe(16);
    expect(edge.labelH).toBe(17);
    expect(edge.back).toBe(true);
  });

  it('falls back to the old geometry when schema is absent', () => {
    const layout = layoutFrom({ width: 800, height: 600, boxes: { '1': { x: 0, y: 0, w: 240, h: 104 } }, edges: [{ from: 1, to: 1, label: 'Ya', points: [[10, 10], [20, 10]] }], lanes: [{ id: 'L1', y: 0, h: 100 }] });
    expect(layout.schema).toBeNull();
    expect(layout.headerW).toBe(0);
    const box = layout.boxes['1'];
    expect(box.shape).toBeNull();
    expect(box.lines).toEqual([]);
    expect(box.no).toBe('');
    expect(box.font).toBe(13);
    expect(box.lineH).toBe(18);
    expect(box.small).toBe(10);
    expect(box.count).toBeNull();
    expect(layout.edges[0].labelAt).toBeNull();
    expect(layout.edges[0].back).toBe(false);
  });

  it('ignores an unknown shape instead of guessing', () => {
    const layout = layoutFrom({ schema: 2, boxes: { '1': { x: 0, y: 0, w: 10, h: 10, shape: 'hexagon' } } });
    expect(layout.boxes['1'].shape).toBeNull();
  });
});
