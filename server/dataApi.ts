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
 *
 * Speed: every round trip to the database costs the network delay between the function and the
 * database, so each request makes as few as possible (one per action, plus one check per cold start).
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
import { HttpError, json, jsonText, respond } from './http.js';
import { deleteImages } from './storage.js';

const MAX_BODY_BYTES = 100_000;
const MAX_VALUE_LENGTH = 5000;
const MAX_URL_LENGTH = 500;
const MAX_IDS = 500;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

// ── SQL naming: Trips → trips, startDate → start_date ───────────────────────

/**
 * DATABASE_SCHEMA: the Postgres schema that holds this deployment's tables. Two deployments can share
 * one database and keep their data apart by setting different schemas; the schema and its tables are
 * created on first use. Unset: the tables are unqualified, in the connection's current schema (`public`
 * on Supabase), as before this setting existed.
 */
const SCHEMA = (process.env.DATABASE_SCHEMA ?? '').trim().toLowerCase() || null;
const schemaValid = SCHEMA === null || (/^[a-z_][a-z0-9_]{0,62}$/.test(SCHEMA) && !SCHEMA.startsWith('pg_'));

/** The table's name inside its schema. Index names and the schema check use this one. */
const baseName = (t: TableName) => t.toLowerCase();
const tableSql = (t: TableName) => (SCHEMA ? `${SCHEMA}.${baseName(t)}` : baseName(t));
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

/** Not schema-qualified: Postgres puts an index in its table's schema. */
const indexSql = (table: TableName, field: string) => `${baseName(table)}_${columnSql(field)}_idx`;

/** Creates missing tables/columns. Safe to run repeatedly; columns added to TABLES later appear automatically. */
function schemaQueries(): Query[] {
  const queries: Query[] = [{ text: 'select pg_advisory_xact_lock(4207150)' }]; // serialize concurrent cold starts
  if (SCHEMA) queries.push({ text: `create schema if not exists ${SCHEMA}` });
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
      queries.push({ text: `create index if not exists ${indexSql(table, link.field)} on ${name} (${columnSql(link.field)})` });
    }
  }
  return queries;
}

/**
 * Checks, in one query, that everything schemaQueries() makes is there: every column, row level
 * security on every table, every index. Each count must equal the length of its list.
 */
function schemaCheck(): { query: Query; expected: Record<string, number> } {
  const tables = TABLE_NAMES.map(baseName);
  const columns = TABLE_NAMES.flatMap((t) => TABLES[t].map((c) => `${baseName(t)}.${columnSql(c)}`));
  const indexes = TABLE_NAMES.flatMap((t) => {
    const link = parentOf(t);
    return link ? [indexSql(t, link.field)] : [];
  });
  const classes = `from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace`;
  const here = `n.nspname = coalesce($4::text, current_schema())`;
  return {
    query: {
      text: `select
        (select count(*)::int ${classes} where ${here} and c.relkind = 'r' and c.relrowsecurity and c.relname = any($1::text[])) as tables,
        (select count(*)::int ${classes} join pg_catalog.pg_attribute a on a.attrelid = c.oid
          where ${here} and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
            and c.relname || '.' || a.attname = any($2::text[])) as columns,
        (select count(*)::int ${classes} where ${here} and c.relkind = 'i' and c.relname = any($3::text[])) as indexes`,
      params: [tables, columns, indexes, SCHEMA],
    },
    expected: { tables: tables.length, columns: columns.length, indexes: indexes.length },
  };
}

const schemaReady = new WeakMap<Database, Promise<void>>();

/**
 * Once per server instance. The check is a single quick read; the setup itself (several statements,
 * each locking a table) runs only when something is missing: on the first visit, or after a deploy
 * that added a column.
 */
function ensureSchema(db: Database): Promise<void> {
  let ready = schemaReady.get(db);
  if (!ready) {
    ready = (async () => {
      const { query, expected } = schemaCheck();
      const [[found]] = await db.run([query]);
      if (Object.entries(expected).some(([key, count]) => found[key] !== count)) await db.run(schemaQueries());
    })();
    ready.catch(() => schemaReady.delete(db)); // retry on the next request
    schemaReady.set(db, ready);
  }
  return ready;
}

const itemGone = () => new HttpError(404, 'This item no longer exists. Someone may have deleted it.', 'item_gone');

// ── Actions ─────────────────────────────────────────────────────────────────
// Each action is a single SQL statement: one round trip to the database, and atomic without a
// transaction (BEGIN and COMMIT would be two more round trips).

/**
 * Every table as JSON text, built by Postgres: {"Trips":[{"id":…,"startDate":…},…],"Plans":[…],"Votes":[…]}.
 * One statement, so all three tables come from the same moment.
 */
const READ_ALL = `select json_build_object(${TABLE_NAMES.map((t) => {
  const columns = TABLES[t].map((c) => `${columnSql(c)} as "${c}"`).join(', ');
  return `'${t}', (select coalesce(json_agg(r order by r."createdAt", r.id), '[]') from (select ${columns} from ${tableSql(t)}) r)`;
}).join(', ')})::text as data`;

async function readAll(db: Database): Promise<string> {
  const [[row]] = await db.run([{ text: READ_ALL }]);
  return String(row.data);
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
  const name = tableSql(table);
  const sets = columns.map((c, i) => `${columnSql(c)} = $${i + 1}`).join(', ');
  const id = `$${columns.length + 1}`;
  const params = [...columns.map((c) => row[c]), row.id];

  if (!(hasImages(table) && IMAGES_COLUMN in row)) {
    const [updated] = await db.run([{ text: `update ${name} set ${sets} where id = ${id} returning id`, params }]);
    if (updated.length === 0) throw itemGone();
    return;
  }
  // Also returns the photo list from before the update, to delete the photos that were taken off.
  // FOR UPDATE: if someone else is saving this row right now, wait for them and read their list.
  const [updated] = await db.run([
    {
      text: `update ${name} as t set ${sets} from (select id, ${IMAGES_COLUMN} from ${name} where id = ${id} for update) as old
        where t.id = old.id returning old.${IMAGES_COLUMN}`,
      params,
    },
  ]);
  if (updated.length === 0) throw itemGone();
  const kept = new Set(parseImageList(row[IMAGES_COLUMN]));
  await deleteImages(parseImageList(String(updated[0][IMAGES_COLUMN])).filter((url) => !kept.has(url)));
}

async function remove(db: Database, table: TableName, ids: string[]) {
  const child = CASCADE[table];
  // The photos of everything that goes, including child rows that ON DELETE CASCADE removes (a trip's
  // plans). Every part of the statement sees the rows as they were before the delete.
  const photos: string[] = [];
  if (hasImages(table)) photos.push(`select ${IMAGES_COLUMN} from gone`);
  if (child && hasImages(child.table)) {
    photos.push(`select ${IMAGES_COLUMN} from ${tableSql(child.table)} where ${columnSql(child.field)} = any($1::text[])`);
  }
  const [[result]] = await db.run([
    {
      text: `with gone as (delete from ${tableSql(table)} where id = any($1::text[]) returning id${hasImages(table) ? `, ${IMAGES_COLUMN}` : ''})
        select (select count(*)::int from gone) as removed,
          ${photos.length ? `array(${photos.join(' union all ')})` : `'{}'::text[]`} as images`,
      params: [ids],
    },
  ]);
  await deleteImages((result.images as string[]).flatMap((list) => parseImageList(list)));
  return { removed: Number(result.removed) };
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
    if (!schemaValid) {
      throw new HttpError(500, 'DATABASE_SCHEMA must be letters, digits and _ (not starting with a digit or pg_), at most 63 characters.');
    }
    const db = getDatabase();
    await ensureSchema(db);

    // Postgres already built the JSON: put it in the response as is, without parsing it here.
    if (request.method === 'GET') return jsonText(200, `{"ok":true,"data":${await readAll(db)}}`);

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
