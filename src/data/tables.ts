/**
 * Table definitions shared by the browser app and the server (`api/`, `server/`).
 * Keep this file free of browser-only imports.
 */
export const TABLES = {
  Trips: ['id', 'name', 'destination', 'startDate', 'endDate', 'description', 'members', 'deposits', 'createdBy', 'createdAt', 'updatedBy', 'updatedAt'],
  Plans: ['id', 'tripId', 'date', 'time', 'title', 'location', 'category', 'cost', 'paidBy', 'splitWith', 'notes', 'images', 'visited', 'createdBy', 'createdAt', 'updatedBy', 'updatedAt'],
  /** One row per person per idea they want to go to. A row each (not a list on the plan) so votes cast at the same time can't overwrite each other. */
  Votes: ['id', 'planId', 'voter', 'createdAt'],
} as const;

export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Deleting a row in `key` also deletes rows in `table` whose `field` matches its id. */
export const CASCADE: Partial<Record<TableName, { table: TableName; field: string }>> = {
  Trips: { table: 'Plans', field: 'tripId' },
  Plans: { table: 'Votes', field: 'planId' },
};

/** Columns that keep their original value when a row is updated. */
export const IMMUTABLE_COLUMNS: readonly string[] = ['id', 'createdBy', 'createdAt'];

/** Column holding a list of photo URLs (stored as a JSON array string). */
export const IMAGES_COLUMN = 'images';
export const MAX_IMAGES_PER_PLAN = 6;

export type Row = Record<string, string>;
export type Tables = Record<TableName, Row[]>;

export const emptyTables = (): Tables => ({ Trips: [], Plans: [], Votes: [] });

/** Reads an images cell: a JSON array, or (if edited by hand) URLs separated by spaces/new lines. */
export function parseImageList(value: string | undefined): string[] {
  const v = (value ?? '').trim();
  if (!v) return [];
  try {
    const parsed: unknown = JSON.parse(v);
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  } catch {
    /* not JSON */
  }
  return v.split(/\s+/).filter(Boolean);
}

export function serializeImageList(urls: string[]): string {
  return urls.length ? JSON.stringify(urls) : '';
}
