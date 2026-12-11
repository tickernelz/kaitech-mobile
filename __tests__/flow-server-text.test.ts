import { place, serverText } from '../src/features/flow/canvas/geometry';

const lineH = 18;
const box = { x: 100, y: 40, w: 300, h: 120, shape: 'rect', lines: ['Buyer raises a purchase request', 'and attaches the approved', 'budget sheet'], lineH };

describe('server text placement', () => {
  it('starts step lines at 14 and centers the block above the system room', () => {
    const served = serverText(box, true);
    expect(served.no).toEqual({ x: 109, y: 55 });
    expect(served.line(0)).toEqual({ x: 114, y: 40 + (120 - 18 - 3 * lineH) / 2 + lineH * 0.78, anchor: 'start' });
    expect(served.line(2).y - served.line(1).y).toBeCloseTo(lineH, 5);
    expect(served.system).toEqual({ x: 390, y: 152, anchor: 'end' });
  });

  it('reserves no system room once the box has no tag', () => {
    const served = serverText(box, false);
    expect(served.line(0).y).toBeCloseTo(40 + (120 - 3 * lineH) / 2 + lineH * 0.78, 5);
  });

  it('centers a pill or diamond and never indents it', () => {
    const pill = serverText({ ...box, shape: 'pill', h: 34 }, false);
    expect(pill.line(0).x).toBe(250);
    expect(pill.line(0).anchor).toBe('middle');
    expect(pill.line(0).y).toBeCloseTo(40 + (34 - 3 * lineH) / 2 + lineH * 0.78, 5);
  });

  it('keeps the legacy measured placement for data without a shape', () => {
    const placed = place({ x: 100, y: 40, w: 240, h: 104 }, 'step', 'Terima barang');
    expect(placed.fontSize).toBe(16);
    expect(placed.lines).toEqual(['Terima barang']);
  });
});
