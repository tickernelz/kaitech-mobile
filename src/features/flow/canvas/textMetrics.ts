import { faces, fallbackAdvance, unitPerEm, type Face } from './metrics';

export const fontSizeMax = 16;
export const fontSizeMin = 11;
export const lineGap = 3;

export function advanceOf(text: string, face: Face = 600): number {
  const table = faces[face];
  const fallback = fallbackAdvance;
  let total = 0;
  for (const character of text) total += table[character.codePointAt(0) as number] ?? fallback;
  return total / unitPerEm;
}

export function measure(text: string, fontSize: number, face: Face = 600): number {
  return advanceOf(text, face) * fontSize;
}

export function wrap(text: string, maxWidth: number, fontSize: number, face: Face = 600): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? line + ' ' + word : word;
    if (measure(candidate, fontSize, face) <= maxWidth || !line) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function fitLines(text: string, maxWidth: number, maxHeight: number): { lines: string[]; fontSize: number } {
  for (let size = fontSizeMax; size >= fontSizeMin; size -= 1) {
    const lines = wrap(text, maxWidth, size);
    if (lines.length && lines.length * (size + lineGap) - lineGap <= maxHeight) return { lines, fontSize: size };
  }
  const lines = wrap(text, maxWidth, fontSizeMin);
  return { lines, fontSize: fontSizeMin };
}
