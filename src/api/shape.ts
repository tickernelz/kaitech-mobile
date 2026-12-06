export type Raw = Record<string, unknown>;

export function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

export function whole(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export type Named = { id: number; name: string };

export function namedFrom(value: unknown): Named | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  return id === null ? null : { id, name: str(value.name) };
}

export function present<T>(value: T | null): value is T {
  return value !== null;
}
