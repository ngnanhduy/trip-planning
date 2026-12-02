/**
 * Errors people may see. The browser shows its own translation for each code (`serverErrors` in src/i18n)
 * and falls back to the English message.
 */
export type ErrorCode =
  | 'item_gone'
  | 'trip_gone'
  | 'duplicate_id'
  | 'no_database'
  | 'no_photo_storage'
  | 'photo_too_large'
  | 'bad_image_type'
  | 'request_too_large'
  | 'server_error';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: ErrorCode,
  ) {
    super(message);
  }
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** Wraps a handler: HttpErrors become their status, anything else a generic 500. */
export async function respond(label: string, fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { ok: false, error: err.message, code: err.code });
    console.error(`[${label}]`, err);
    return json(500, { ok: false, error: 'Something went wrong on the server. Please try again.', code: 'server_error' });
  }
}
