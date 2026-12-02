import { messages } from '../i18n';
import { blobToDataUrl } from '../lib/images';
import type { Backend } from './backend';
import { CASCADE, IMMUTABLE_COLUMNS, emptyTables, type Row, type TableName, type Tables } from './schema';

const STORAGE_KEY = 'tripPlanner.demoData.v1';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Deletes rows and, like ON DELETE CASCADE, their child rows at every level (trip → plans → votes). */
function removeRows(data: Tables, table: TableName, ids: string[]): void {
  const wanted = new Set(ids);
  data[table] = data[table].filter((r) => !wanted.has(r.id));
  const cascade = CASCADE[table];
  if (!cascade) return;
  const children = data[cascade.table].filter((r) => wanted.has(r[cascade.field])).map((r) => r.id);
  if (children.length) removeRows(data, cascade.table, children);
}

/** Demo mode: stores everything in this browser's localStorage. */
export class LocalBackend implements Backend {
  readonly mode = 'local' as const;

  async readAll(): Promise<Tables> {
    await wait(150);
    return this.load();
  }

  async insert(table: TableName, row: Row): Promise<void> {
    await wait(250);
    const data = this.load();
    if (data[table].some((r) => r.id === row.id)) throw new Error(messages().serverErrors.duplicate_id);
    data[table].push({ ...row });
    this.save(data);
  }

  async update(table: TableName, row: Row): Promise<void> {
    await wait(250);
    const data = this.load();
    const index = data[table].findIndex((r) => r.id === row.id);
    if (index < 0) throw new Error(messages().serverErrors.item_gone);
    const existing = data[table][index];
    const next = { ...existing, ...row };
    for (const col of IMMUTABLE_COLUMNS) if (existing[col]) next[col] = existing[col];
    data[table][index] = next;
    this.save(data);
  }

  async remove(table: TableName, ids: string[]): Promise<void> {
    await wait(200);
    const data = this.load();
    removeRows(data, table, ids);
    this.save(data);
  }

  /** Demo mode keeps photos inside the browser storage as data URLs. */
  async uploadImage(image: Blob): Promise<string> {
    await wait(200);
    return blobToDataUrl(image);
  }

  private load(): Tables {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...emptyTables(), ...(JSON.parse(raw) as Partial<Tables>) };
    } catch {
      /* corrupted or unavailable: start empty */
    }
    return emptyTables();
  }

  private save(data: Tables): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      throw new Error(messages().network.storageFull);
    }
  }
}
