import type { Backend } from './backend';
import { emptyTables, type Row, type TableName, type Tables } from './schema';

interface ApiResponse<T> {
  ok?: boolean;
  data?: T;
  error?: string;
}

/** Talks to this app's own server API (api/data.ts → Postgres, api/upload.ts → Vercel Blob). */
export class ApiBackend implements Backend {
  readonly mode = 'api' as const;

  constructor(
    private readonly dataUrl: string,
    private readonly uploadUrl: string,
  ) {}

  async readAll(): Promise<Tables> {
    const data = await this.call<Partial<Tables>>(this.dataUrl, { method: 'GET' });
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

  private async call<T>(url: string, init: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, { ...init, cache: 'no-store' });
    } catch {
      throw new Error("Couldn't reach the server. Check your internet connection.");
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
          ? `The API was not found at ${url}. Is the app deployed on Vercel (or running with npm run dev)?`
          : res.status === 413
            ? 'That file is too large.'
            : `Server error (HTTP ${res.status}).`,
      );
    }
    if (!res.ok || !json.ok) throw new Error(json.error || `Server error (HTTP ${res.status}).`);
    return json.data as T;
  }
}
