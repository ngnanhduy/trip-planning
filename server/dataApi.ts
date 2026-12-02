/**
 * JSON API used by the browser app (see src/data/apiBackend.ts).
 *
 *   GET  /api/data                                  → { ok, data: { Trips: Row[], Plans: Row[], Votes: Row[] } }
 *   POST /api/data { action: 'insert', table, row } → { ok }
 *   POST /api/data { action: 'update', table, row } → { ok }   (row.id selects the row)
 *   POST /api/data { action: 'remove', table, ids } → { ok, data: { removed } }
 *
 * Tables are created automatically on first use (in Supabase Postgres, see db.ts). Photos that are removed from a plan, or whose
 * plan/trip is deleted, are deleted from storage too.
 */
import {
  CASCADE,
  IMAGES_COLUMN,
  IMMUTABLE_COLUMNS,
  MAX_IMAGES_PER_PLAN,
  TABLES,
  TABLE_NAMES,
  parseImageList,
  serializeImageList,
  type Row,
  type TableName,
} from '../src/data/tables.js';
import { getDatabase, type Database, type Query } from './db.js';
import { HttpError, json, respond } from './http.js';
import { deleteImages } from './storage.js';

const MAX_BODY_BYTES = 100_000;
const MAX_VALUE_LENGTH = 5000;
const MAX_URL_LENGTH = 500;
const MAX_IDS = 500;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

// ── SQL naming: Trips → trips, startDate → start_date ───────────────────────

const tableSql = (t: TableName) => t.toLowerCase();
const columnSql = (c: string) => c.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
const hasImages = (t: TableName) => (TABLES[t] as readonly string[]).includes(IMAGES_COLUMN);

/** Child tables point at their parent with ON DELETE CASCADE (e.g. plans.trip_id → trips.id). */
function parentOf(table: TableName): { parent: TableName; field: string } | null {
  for (const parent of TABLE_NAMES) {
    const c = CASCADE[parent];
    if (c?.table === table) return { parent, field: c.field };
  }
  return null;
}

/** Creates missing tables/columns. Safe to run repeatedly; columns added to TABLES later appear automatically. */
function schemaQueries(): Query[] {
  const queries: Query[] = [{ text: 'select pg_advisory_xact_lock(4207150)' }]; // serialize concurrent cold starts
  for (const table of TABLE_NAMES) {
    const name = tableSql(table);
    const link = parentOf(table);
    const fk = link
      ? `, ${columnSql(link.field)} text not null references ${tableSql(link.parent)}(id) on delete cascade`
      : '';
    queries.push({ text: `create table if not exists ${name} (id text primary key${fk})` });
    const columns = TABLES[table].filter((c) => c !== 'id' && c !== link?.field);
    const actions = columns.map((c) => `add column if not exists ${columnSql(c)} text not null default ''`);
    // Row level security with no policies shuts Supabase's public Data API (REST/GraphQL) out of these
    // tables. This API connects as the tables' owner, which RLS doesn't apply to.
    actions.push('enable row level security');
    queries.push({ text: `alter table ${name} ${actions.join(', ')}` });
    if (link) {
      queries.push({
        text: `create index if not exists ${name}_${columnSql(link.field)}_idx on ${name} (${columnSql(link.field)})`,
      });
    }
  }
  return queries;
}

const schemaReady = new WeakMap<Database, Promise<void>>();

function ensureSchema(db: Database): Promise<void> {
  let ready = schemaReady.get(db);
  if (!ready) {
    ready = db.run(schemaQueries()).then(() => undefined);
    ready.catch(() => schemaReady.delete(db)); // retry on the next request
    schemaReady.set(db, ready);
  }
  return ready;
}

const imagesIn = (rows: Record<string, unknown>[]) => rows.flatMap((r) => parseImageList(String(r[IMAGES_COLUMN] ?? '')));

// ── Actions ─────────────────────────────────────────────────────────────────

async function readAll(db: Database) {
  const results = await db.run(
    TABLE_NAMES.map((t) => ({
      text: `select ${TABLES[t].map((c) => `${columnSql(c)} as "${c}"`).join(', ')} from ${tableSql(t)} order by created_at, id`,
    })),
  );
  return Object.fromEntries(TABLE_NAMES.map((t, i) => [t, results[i]]));
}

async function insert(db: Database, table: TableName, row: Row) {
  const columns = TABLES[table];
  await db.run([
    {
      text: `insert into ${tableSql(table)} (${columns.map(columnSql).join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
      params: columns.map((c) => row[c] ?? ''),
    },
  ]);
}

async function update(db: Database, table: TableName, row: Row) {
  const columns = TABLES[table].filter((c) => !IMMUTABLE_COLUMNS.includes(c) && c in row);
  if (columns.length === 0) return;
  const tracksImages = hasImages(table) && IMAGES_COLUMN in row;
  const queries: Query[] = [];
  // Read the old photo list in the same transaction, to delete photos that were removed.
  if (tracksImages) queries.push({ text: `select ${IMAGES_COLUMN} from ${tableSql(table)} where id = $1`, params: [row.id] });
  queries.push({
    text: `update ${tableSql(table)} set ${columns.map((c, i) => `${columnSql(c)} = $${i + 1}`).join(', ')} where id = $${columns.length + 1} returning id`,
    params: [...columns.map((c) => row[c]), row.id],
  });
  const results = await db.run(queries);
  if (results[results.length - 1].length === 0) {
    throw new HttpError(404, 'This item no longer exists. Someone may have deleted it.', 'item_gone');
  }
  if (tracksImages) {
    const kept = new Set(parseImageList(row[IMAGES_COLUMN]));
    await deleteImages(imagesIn(results[0]).filter((url) => !kept.has(url)));
  }
}

async function remove(db: Database, table: TableName, ids: string[]) {
  // Collect the photos of everything that is about to go (including cascaded child rows).
  const photoQueries: Query[] = [];
  if (hasImages(table)) {
    photoQueries.push({ text: `select ${IMAGES_COLUMN} from ${tableSql(table)} where id = any($1::text[])`, params: [ids] });
  }
  const child = CASCADE[table];
  if (child && hasImages(child.table)) {
    photoQueries.push({
      text: `select ${IMAGES_COLUMN} from ${tableSql(child.table)} where ${columnSql(child.field)} = any($1::text[])`,
      params: [ids],
    });
  }
  // Child rows (e.g. a trip's plans) are deleted by ON DELETE CASCADE.
  const results = await db.run([
    ...photoQueries,
    { text: `delete from ${tableSql(table)} where id = any($1::text[]) returning id`, params: [ids] },
  ]);
  await deleteImages(results.slice(0, photoQueries.length).flatMap(imagesIn));
  return { removed: results[results.length - 1].length };
}

// ── Input validation ────────────────────────────────────────────────────────

function parseTable(value: unknown): TableName {
  if (typeof value === 'string' && (TABLE_NAMES as string[]).includes(value)) return value as TableName;
  throw new HttpError(400, 'Unknown table.');
}

/** Only plain http(s) links are stored, so nothing like `javascript:` can end up in the page. */
function cleanImageList(value: string): string {
  const urls = parseImageList(value).filter((url) => url.length <= MAX_URL_LENGTH && /^https?:\/\/[^\s"'<>]+$/i.test(url));
  return serializeImageList([...new Set(urls)].slice(0, MAX_IMAGES_PER_PLAN));
}

function parseRow(table: TableName, value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Missing row.');
  const input = value as Record<string, unknown>;
  if (typeof input.id !== 'string' || !ID_PATTERN.test(input.id)) throw new HttpError(400, 'Invalid id.');
  const row: Row = {};
  for (const column of TABLES[table]) {
    if (!(column in input)) continue;
    const v = input[column] == null ? '' : String(input[column]);
    row[column] = column === IMAGES_COLUMN ? cleanImageList(v) : v.slice(0, MAX_VALUE_LENGTH);
  }
  return row;
}

function parseIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_IDS || !value.every((id) => typeof id === 'string' && ID_PATTERN.test(id))) {
    throw new HttpError(400, 'Invalid ids.');
  }
  return value as string[];
}

/** Turns Postgres constraint errors into messages people understand. */
function friendlyDbError(table: TableName, err: unknown): never {
  const code = (err as { code?: string } | null)?.code;
  if (code === '23505') throw new HttpError(409, 'An item with this id already exists.', 'duplicate_id');
  // The row's parent is gone: a plan's trip, or a vote's plan.
  if (code === '23503' && table === 'Plans') {
    throw new HttpError(409, 'This trip no longer exists. Someone may have deleted it.', 'trip_gone');
  }
  if (code === '23503') throw new HttpError(409, 'This item no longer exists. Someone may have deleted it.', 'item_gone');
  throw err;
}

// ── HTTP ────────────────────────────────────────────────────────────────────

export function handleDataRequest(request: Request): Promise<Response> {
  return respond('api/data', async () => {
    if (request.method !== 'GET' && request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
    const db = getDatabase();
    await ensureSchema(db);

    if (request.method === 'GET') return json(200, { ok: true, data: await readAll(db) });

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) throw new HttpError(413, 'Request is too large.', 'request_too_large');
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, 'Request body must be JSON.');
    }
    const action = body.action;
    if (action !== 'insert' && action !== 'update' && action !== 'remove') throw new HttpError(400, 'Unknown action.');
    const table = parseTable(body.table);

    if (action === 'remove') return json(200, { ok: true, data: await remove(db, table, parseIds(body.ids)) });
    const row = parseRow(table, body.row);
    await (action === 'insert' ? insert(db, table, row) : update(db, table, row)).catch((err) => friendlyDbError(table, err));
    return json(200, { ok: true });
  });
}
