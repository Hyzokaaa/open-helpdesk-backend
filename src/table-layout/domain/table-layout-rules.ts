import { DomainValidationError } from '../../shared/domain/errors';

export const TABLE_KEY_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
export const MAX_TABLE_KEY_LENGTH = 80;
const COLUMN_KEY_PATTERN = /^[A-Za-z0-9_.:-]{1,60}$/;
const MAX_COLUMNS = 60;
export const MIN_COLUMN_WIDTH = 48;
export const MAX_COLUMN_WIDTH = 2000;
/** More tables than the app has, with room for new ones; stops a script filling the table. */
export const MAX_LAYOUTS_PER_USER = 200;

export interface TableLayoutInput {
  order?: unknown;
  widths?: unknown;
  hidden?: unknown;
}

export interface TableLayoutValues {
  order: string[];
  widths: Record<string, number>;
  hidden: string[];
}

export function assertTableKey(tableKey: string): void {
  if (typeof tableKey !== 'string' || tableKey.length > MAX_TABLE_KEY_LENGTH || !TABLE_KEY_PATTERN.test(tableKey)) {
    throw new DomainValidationError('Unknown table');
  }
}

/** Checks what the app sends and keeps it small: known shapes only, no duplicates, widths in range. */
export function normalizeTableLayout(input: TableLayoutInput): TableLayoutValues {
  const order = columnKeys(input.order, 'order');
  const hidden = columnKeys(input.hidden, 'hidden');

  const widths: Record<string, number> = {};
  if (input.widths !== undefined && input.widths !== null) {
    if (typeof input.widths !== 'object' || Array.isArray(input.widths)) throw new DomainValidationError('widths must be an object');
    const entries = Object.entries(input.widths as Record<string, unknown>);
    if (entries.length > MAX_COLUMNS) throw new DomainValidationError(`At most ${MAX_COLUMNS} widths`);
    for (const [key, value] of entries) {
      if (!COLUMN_KEY_PATTERN.test(key)) throw new DomainValidationError('Invalid column key');
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new DomainValidationError('Widths must be numbers');
      widths[key] = Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, value)));
    }
  }
  return { order, widths, hidden };
}

function columnKeys(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new DomainValidationError(`${field} must be a list`);
  if (value.length > MAX_COLUMNS) throw new DomainValidationError(`At most ${MAX_COLUMNS} columns in ${field}`);
  for (const key of value) {
    if (typeof key !== 'string' || !COLUMN_KEY_PATTERN.test(key)) throw new DomainValidationError('Invalid column key');
  }
  return [...new Set(value as string[])];
}
