import { messages } from '../i18n';
import type { Backend } from './backend';
import { emptyTables, type Row, type TableName, type Tables } from './schema';

interface ApiResponse<T> {
  ok?: boolean;
  data?: T;
  error?: string;
  /** Identifies a known error (see `serverErrors` in src/i18n). */
  code?: string;
}

declare global {
  interface Window {
    /**
     * The first read of /api/data, started by a script in index.html while the app's code is still
     * downloading (see vite.config.ts). null if it couldn't reach the server.
     */
    __initialData?: Promise<Response | null>;
  }
}

/** Talks to this app's own server API (api/data.ts → Postgres, api/upload.ts → Vercel Blob). */
export class ApiBackend implements Backend {
  readonly mode = 'api' as const;

  constructor(
    private readonly dataUrl: string,
    private readonly uploadUrl: string,
  ) {}

  async readAll(): Promise<Tables> {
    // The first read uses the request index.html already started; later ones (polling) fetch anew.
    const early = window.__initialData;
    window.__initialData = undefined;
    const data = await this.call<Partial<Tables>>(this.dataUrl, { method: 'GET' }, await early);
    return { ...emptyTables(), ...data };
  }

  insert(table: TableName, row: Row): Promise<void> {
    return this.post({ action: 'insert', table, row });
  }

  update(table: TableName, row: Row): Promise<void> {
    return this.post({ action: 'update', table, row });
  }

  remove(table: TableName, ids: string[]): Promise<void> {
    return this.post({ action: 'remove', table, ids });
  }

  async uploadImage(image: Blob): Promise<string> {
    const data = await this.call<{ url: string }>(this.uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': image.type || 'application/octet-stream' },
      body: image,
    });
    return data.url;
  }

  private async post(body: object): Promise<void> {
    await this.call(this.dataUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** Sends the request, or reads `started`: a response to the same request that is already there. */
  private async call<T>(url: string, init: RequestInit, started?: Response | null): Promise<T> {
    const t = messages();
    let res: Response;
    try {
      res = started ?? (await fetch(url, { ...init, cache: 'no-store' }));
    } catch {
      throw new Error(t.network.offline);
    }
    let json: ApiResponse<T> | null = null;
    try {
      json = (await res.json()) as ApiResponse<T>;
    } catch {
      /* not JSON, handled below */
    }
    if (!json) {
      throw new Error(
        res.status === 404
          ? t.network.apiNotFound(url)
          : res.status === 413
            ? t.network.tooLarge
            : t.network.serverError(res.status),
      );
    }
    if (!res.ok || !json.ok) {
      // Known errors come with a code, so they can be shown in the user's language.
      const known: Record<string, string> = t.serverErrors;
      const translated = json.code && Object.hasOwn(known, json.code) ? known[json.code] : '';
      throw new Error(translated || json.error || t.network.serverError(res.status));
    }
    return json.data as T;
  }
}
