import { arrowHead, diamondPoints, labelBox, labelAnchor, place, trim } from '../src/features/flow/canvas/geometry';
import { measure, wrap } from '../src/features/flow/canvas/textMetrics';

const box = { x: 100, y: 100, w: 240, h: 104 };

describe('text metrics', () => {
  it('measures with the bundled face advances', () => {
    expect(measure('A', 100)).toBeCloseTo(69.2, 5);
    expect(measure('AB', 10)).toBeCloseTo(13.84, 5);
    expect(measure(' ', 100)).toBeCloseTo(17.5, 5);
    expect(measure('\u4e00', 10)).toBeCloseTo(5.6, 5);
  });

  it('wraps on spaces only and keeps every word', () => {
    const text = 'Barang diterima lalu dicatat di Odoo oleh staff gudang';
    const lines = wrap(text, 120, 12);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(text);
    lines.forEach((line) => expect(measure(line, 12)).toBeLessThanOrEqual(120));
  });

  it('keeps a short word on one line even above the limit', () => {
    expect(wrap('Approval', 10, 12)).toEqual(['Approval']);
  });
});

describe('step placement', () => {
  it('keeps every word and shrinks the font before growing the box', () => {
    const text = 'Verifikasi dokumen pengiriman lalu unggah bukti tanda terima ke arsip digital cabang';
    const placed = place(box, 'step', text);
    expect(placed.lines.join(' ')).toBe(text);
    expect(placed.fontSize).toBeLessThanOrEqual(16);
    expect(placed.drawn.h).toBeGreaterThanOrEqual(box.h);
    placed.lines.forEach((line) => expect(measure(line, placed.fontSize)).toBeLessThanOrEqual(placed.area.w + 0.01));
  });

  it('keeps a short label at the maximum size inside the fixed box', () => {
    const placed = place(box, 'step', 'Terima barang');
    expect(placed.fontSize).toBe(16);
    expect(placed.drawn).toEqual(box);
  });

  it('grows a decision only when the text cannot fit its inner area', () => {
    const short = place(box, 'decision', 'Stok ada?');
    expect(short.drawn).toEqual(box);
    const long = place(box, 'decision', 'Apakah stok barang di gudang utama cabang kota ini masih lengkap untuk pesanan pelanggan reseller besar bulan ini atau perlu dipesan ulang ke pabrik?' );
    expect(long.drawn.h).toBeGreaterThan(box.h);
    expect(long.area.w).toBeCloseTo(long.drawn.w * 0.6, 5);
  });

  it('reserves the number and system rows for a step', () => {
    const placed = place(box, 'step', 'Terima barang');
    expect(placed.area.y).toBe(box.y + 24);
    expect(placed.area.y + placed.area.h).toBe(box.y + box.h - 22);
  });
});

describe('edges', () => {
  it('draws a four point diamond', () => {
    expect(diamondPoints({ x: 0, y: 0, w: 100, h: 50 })).toBe('M50 0 L100 25 L50 50 L0 25 Z');
  });

  it('clips the first and last point to the box border', () => {
    const points = trim([[340, 152], [420, 152], [420, 240], [340, 240]], box, { x: 300, y: 200, w: 100, h: 80 });
    expect(points[0][0]).toBeCloseTo(340, 5);
    expect(points[points.length - 1][0]).toBeCloseTo(400, 5);
    expect(points[points.length - 1][1]).toBeCloseTo(240, 5);
  });

  it('aims the head along the last segment', () => {
    const head = arrowHead([100, 100], [100, 60]);
    expect(head.startsWith('M100 100 L')).toBe(true);
    expect(head.endsWith('Z')).toBe(true);
  });

  it('places the label in the middle of the longest segment with a surface box', () => {
    const anchor = labelAnchor([[0, 0], [100, 0], [100, 10]]);
    expect(anchor).toEqual([50, 0]);
    const label = labelBox('Ya', anchor);
    expect(label.w).toBeGreaterThan(measure('Ya', 11));
    expect(label.y).toBeLessThan(anchor[1]);
  });
});
