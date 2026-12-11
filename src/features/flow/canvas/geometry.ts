import { fitLines, lineGap, measure } from './textMetrics';

export type Rect = { x: number; y: number; w: number; h: number };
export type Point = [number, number];
export type Placement = { lines: string[]; fontSize: number; area: Rect; drawn: Rect };

export const padStep = { x: 13, top: 24, bottom: 22 };
export const padTerminal = { x: 13, top: 12, bottom: 12 };
const decisionArea = { width: 0.6, height: 0.5 };

export function areaOf(box: Rect, kind: string): Rect {
  if (kind === 'decision') {
    return {
      x: box.x + (box.w * (1 - decisionArea.width)) / 2,
      y: box.y + (box.h * (1 - decisionArea.height)) / 2,
      w: box.w * decisionArea.width,
      h: box.h * decisionArea.height,
    };
  }
  const pad = kind === 'start' || kind === 'end' ? padTerminal : padStep;
  return { x: box.x + pad.x, y: box.y + pad.top, w: Math.max(24, box.w - pad.x * 2), h: Math.max(12, box.h - pad.top - pad.bottom) };
}

function padOf(kind: string) {
  return kind === 'start' || kind === 'end' ? padTerminal : padStep;
}

function textHeight(lines: string[], fontSize: number): number {
  return lines.length ? lines.length * (fontSize + lineGap) - lineGap : 0;
}

export function place(box: Rect, kind: string, text: string): Placement {
  let current = box;
  for (let round = 0; round < 3; round += 1) {
    const area = areaOf(current, kind);
    const fit = fitLines(text, area.w, area.h);
    const needed = textHeight(fit.lines, fit.fontSize) + padOf(kind).top + padOf(kind).bottom;
    if (!fit.lines.length || needed <= current.h + 0.5 || round === 2) {
      return { lines: fit.lines, fontSize: fit.fontSize, area, drawn: current };
    }
    current = { x: box.x, y: box.y - (needed - box.h) / 2, w: box.w, h: needed };
  }
  return { lines: [], fontSize: 12, area: areaOf(current, kind), drawn: current };
}

export function diamondPoints(box: Rect): string {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return `M${cx} ${box.y} L${box.x + box.w} ${cy} L${cx} ${box.y + box.h} L${box.x} ${cy} Z`;
}

function clip(point: Point, next: Point, box: Rect): Point {
  const [x, y] = point;
  const dx = next[0] - x;
  const dy = next[1] - y;
  const candidates: number[] = [];
  if (dx !== 0) candidates.push((box.x - x) / dx, (box.x + box.w - x) / dx);
  if (dy !== 0) candidates.push((box.y - y) / dy, (box.y + box.h - y) / dy);
  const hit = candidates.filter((t) => t >= 0 && t <= 1).sort((a, b) => a - b)[0];
  if (hit === undefined) return point;
  return [x + dx * hit, y + dy * hit];
}

export function trim(points: Point[], from: Rect, to: Rect): Point[] {
  if (points.length < 2) return points;
  const start = clip(points[0], points[1], from);
  const end = clip(points[points.length - 1], points[points.length - 2], to);
  return [start, ...points.slice(1, -1), end];
}

export function arrowHead(tip: Point, before: Point, size = 9): string {
  const angle = Math.atan2(tip[1] - before[1], tip[0] - before[0]);
  const spread = 0.45;
  const left = [tip[0] - size * Math.cos(angle - spread), tip[1] - size * Math.sin(angle - spread)];
  const right = [tip[0] - size * Math.cos(angle + spread), tip[1] - size * Math.sin(angle + spread)];
  return `M${tip[0]} ${tip[1]} L${left[0].toFixed(1)} ${left[1].toFixed(1)} L${right[0].toFixed(1)} ${right[1].toFixed(1)} Z`;
}

export function labelAnchor(points: Point[]): Point {
  if (points.length < 2) return points[0] ?? [0, 0];
  let best: Point[] = [points[0], points[1]];
  let bestLength = -1;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const length = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    if (length > bestLength) {
      bestLength = length;
      best = [points[i], points[i + 1]];
    }
  }
  return [(best[0][0] + best[1][0]) / 2, (best[0][1] + best[1][1]) / 2];
}

export function labelBox(text: string, anchor: Point, fontSize = 11): Rect {
  const width = measure(text, fontSize) + 12;
  const height = fontSize + 8;
  return { x: anchor[0] - width / 2, y: anchor[1] - height - 6, w: width, h: height };
}

export type ServerBox = { x: number; y: number; w: number; h: number; shape: string | null; lines: string[]; lineH: number };

export function serverText(box: ServerBox, system: boolean) {
  const room = box.shape === 'rect' && system ? 18 : 0;
  const block = box.lines.length * box.lineH;
  const top = (box.h - room - block) / 2;
  const anchor: 'start' | 'middle' = box.shape === 'rect' ? 'start' : 'middle';
  return {
    no: { x: box.x + 9, y: box.y + 15 },
    line: (index: number) => ({ x: box.shape === 'rect' ? box.x + 14 : box.x + box.w / 2, y: box.y + top + index * box.lineH + box.lineH * 0.78, anchor }),
    system: { x: box.x + box.w - 10, y: box.y + box.h - 8, anchor: 'end' as const },
  };
}
