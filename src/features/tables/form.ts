import type { Column, Input } from './api';

export type Draft = Record<string, Input | undefined>;
export type Problems = Record<string, 'required' | 'number'>;

const numeric = /^-?\d+([.,]\d+)?$/;

export function numberOf(text: string, integer: boolean): number | null {
  const said = text.trim().replace(/\s/g, '');
  if (!numeric.test(said)) return null;
  const value = Number(said.replace(',', '.'));
  if (!Number.isFinite(value) || (integer && !Number.isInteger(value))) return null;
  return value;
}

export function isEmpty(value: Input | undefined): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

export function checkDraft(form: Column[], draft: Draft, texts: Record<string, string>): { values: Record<string, Input>; problems: Problems } {
  const values: Record<string, Input> = {};
  const problems: Problems = {};
  for (const column of form) {
    if (column.type === 'integer' || column.type === 'float' || column.type === 'monetary') {
      const said = texts[column.name] ?? '';
      if (!said.trim()) {
        if (column.required) problems[column.name] = 'required';
        continue;
      }
      const value = numberOf(said, column.type === 'integer');
      if (value === null) problems[column.name] = 'number';
      else values[column.name] = value;
      continue;
    }
    const value = column.type === 'char' || column.type === 'text' || column.type === 'html' ? (texts[column.name] ?? '').trim() : draft[column.name];
    if (column.type === 'boolean') {
      values[column.name] = value === true;
      continue;
    }
    if (isEmpty(value)) {
      if (column.required) problems[column.name] = 'required';
      continue;
    }
    values[column.name] = value as Input;
  }
  return { values, problems };
}
