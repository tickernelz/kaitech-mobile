import { withinBudget } from '../chat/uploadRule';
import type { ImportDocument } from './api';

export const importBytes = 25 * 1024 * 1024;
export const importTotalBytes = 25 * 1024 * 1024;
export const importCount = 10;
export const importTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const;

export type ImportPick = { uri: string; name: string; mimetype: string; size: number };

export function importType(mimetype: string): string | null {
  const clean = mimetype.split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  return importTypes.find((type) => type === clean) ?? null;
}

export function importProblem(picks: ImportPick[]): 'empty' | 'count' | 'type' | 'size' | null {
  if (picks.length === 0) return 'empty';
  if (picks.length > importCount) return 'count';
  if (picks.some((pick) => importType(pick.mimetype) === null)) return 'type';
  if (picks.some((pick) => pick.size > importBytes)) return 'size';
  return null;
}

export function importPlan<T extends ImportPick>(picks: T[]): { problem: ReturnType<typeof importProblem>; kept: T[]; refused: T[] } {
  const problem = importProblem(picks);
  if (problem) return { problem, kept: [], refused: [] };
  const { kept, refused } = withinBudget([], picks, importTotalBytes);
  return { problem: kept.length ? null : 'size', kept, refused };
}

export function importSignature(picks: ImportPick[]): string {
  return picks.map((pick) => `${pick.name}:${pick.size}`).join('|');
}

export async function documentsOf(picks: ImportPick[], read: (uri: string) => Promise<string>): Promise<ImportDocument[]> {
  const documents: ImportDocument[] = [];
  for (const pick of picks) {
    documents.push({ name: pick.name, mimetype: importType(pick.mimetype) ?? pick.mimetype, data: await read(pick.uri) });
  }
  return documents;
}
