import postgres from 'postgres';
import { HttpError } from './http.js';

export interface Query {
  text: string;
  params?: unknown[];
}

export interface Database {
  /** Runs the queries in a single transaction and returns the rows of each. */
  run(queries: Query[]): Promise<Record<string, unknown>[][]>;
}

type Params = postgres.ParameterOrJSON<never>[];
type SslMode = 'allow' | 'prefer' | 'require' | 'verify-full';

const SSL_MODES: readonly string[] = ['disable', 'allow', 'prefer', 'require', 'verify-full'];
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * postgres.js sends every URL parameter it doesn't know to the server as a setting, and Postgres
 * refuses unknown settings, e.g. the `supa=base-pooler.x` that Vercel's Supabase integration adds to
 * POSTGRES_URL. So the query string is dropped, apart from `sslmode`. Without an `sslmode` the
 * connection is encrypted, unless the database runs on this computer (`supabase start`).
 *
 * The URL is split the same way postgres.js reads it, so a password that isn't URL-encoded still works.
 */
function parseConnectionString(connectionString: string): { url: string; ssl: SslMode | false } {
  const schemeEnd = connectionString.indexOf('://') + 3;
  const rest = connectionString.slice(schemeEnd);
  const authorityEnd = rest.search(/[/?]/);
  const authority = authorityEnd === -1 ? rest : rest.slice(0, authorityEnd);
  const host = authority.slice(authority.lastIndexOf('@') + 1);

  const queryStart = connectionString.indexOf('?', schemeEnd + authority.length);
  const url = queryStart === -1 ? connectionString : connectionString.slice(0, queryStart);
  const sslmode = queryStart === -1 ? null : new URLSearchParams(connectionString.slice(queryStart + 1)).get('sslmode');

  const mode = sslmode && SSL_MODES.includes(sslmode) ? sslmode : LOCAL_HOST.test(host) ? 'disable' : 'require';
  return { url, ssl: mode === 'disable' ? false : (mode as SslMode) };
}

/**
 * Supabase Postgres through postgres.js. Meant for Supabase's "Transaction pooler" connection string
 * (port 6543): it suits short-lived Vercel Functions and works over IPv4, which Vercel needs.
 */
function supabaseDatabase(connectionString: string): Database {
  const { url, ssl } = parseConnectionString(connectionString);
  const sql = postgres(url, {
    ssl,
    // The transaction pooler can't keep prepared statements, and Supavisor before 2.10 hangs on
    // pipelined queries, so queries go one at a time.
    prepare: false,
    max_pipeline: 1,
    max: 3,
    idle_timeout: 20, // seconds: don't hold pooler connections while the function sits idle
    connect_timeout: 10,
    query_timeout: 20, // backstop in case the pooler stops answering
    onnotice: false, // the schema setup's "already exists, skipping" notices on every cold start
  });
  return {
    async run(queries) {
      if (queries.length === 1) return [await sql.unsafe(queries[0].text, queries[0].params as Params | undefined)];
      return sql.begin(async (tx) => {
        const results: Record<string, unknown>[][] = [];
        // Awaited one by one: returning them all at once would pipeline them (see above).
        for (const q of queries) results.push(await tx.unsafe(q.text, q.params as Params | undefined));
        return results;
      });
    },
  };
}

let override: Database | null = null;
let cached: { url: string; db: Database } | null = null;

/** Swap the database implementation (used by tests). Pass null to restore the default. */
export function setDatabase(db: Database | null): void {
  override = db;
}

export function getDatabase(): Database {
  if (override) return override;
  // DATABASE_URL: a connection string you set yourself. POSTGRES_URL: set by Vercel's Supabase integration.
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    throw new HttpError(503, 'No database is connected (neither POSTGRES_URL nor DATABASE_URL is set).', 'no_database');
  }
  if (cached?.url !== url) cached = { url, db: supabaseDatabase(url) };
  return cached.db;
}
