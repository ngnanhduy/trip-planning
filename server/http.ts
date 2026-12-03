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
  return jsonText(status, JSON.stringify(body));
}

/** Like json(), for a body that is already JSON text (e.g. built by Postgres). */
export function jsonText(status: number, text: string): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/**
 * Wraps a handler: HttpErrors become their status, anything else a generic 500.
 * Adds how long the handler took (database, photo storage) as a Server-Timing header: the browser's
 * network panel shows it under Timing, which tells a slow database apart from a slow network.
 */
export async function respond(label: string, fn: () => Promise<Response>): Promise<Response> {
  const started = performance.now();
  let response: Response;
  try {
    response = await fn();
  } catch (err) {
    if (err instanceof HttpError) {
      response = json(err.status, { ok: false, error: err.message, code: err.code });
    } else {
      console.error(`[${label}]`, err);
      response = json(500, { ok: false, error: 'Something went wrong on the server. Please try again.', code: 'server_error' });
    }
  }
  response.headers.set('Server-Timing', `app;dur=${Math.round(performance.now() - started)}`);
  return response;
}
