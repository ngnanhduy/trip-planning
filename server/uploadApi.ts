/**
 * Photo upload for plans (receipts, bills, bank QR codes…).
 *
 *   POST /api/upload   body: the image bytes   → { ok, data: { url } }
 *
 * The browser shrinks photos before sending them (see src/lib/images.ts), so uploads stay
 * well under Vercel's 4.5 MB request limit.
 */
import { HttpError, json, respond } from './http.js';
import { getImageStore } from './storage.js';

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** Identify the format from the file's first bytes; never trust the declared Content-Type. */
const FORMATS = [
  { type: 'image/jpeg', ext: 'jpg', matches: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', ext: 'png', matches: (b: Uint8Array) => ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n' },
  { type: 'image/gif', ext: 'gif', matches: (b: Uint8Array) => ascii(b, 0, 4) === 'GIF8' },
  { type: 'image/webp', ext: 'webp', matches: (b: Uint8Array) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' },
];

export function handleUploadRequest(request: Request): Promise<Response> {
  return respond('api/upload', async () => {
    if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
    const store = getImageStore();
    if (!store) throw new HttpError(503, 'Photo storage is not connected (no Vercel Blob store).', 'no_photo_storage');

    const tooLarge = () => new HttpError(413, 'Photo is too large (max 4 MB).', 'photo_too_large');
    if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES) throw tooLarge();
    const body = await request.arrayBuffer();
    if (body.byteLength === 0) throw new HttpError(400, 'Empty upload.');
    if (body.byteLength > MAX_UPLOAD_BYTES) throw tooLarge();

    const format = FORMATS.find((f) => f.matches(new Uint8Array(body, 0, Math.min(16, body.byteLength))));
    if (!format) throw new HttpError(415, 'Only JPG, PNG, WebP or GIF images can be uploaded.', 'bad_image_type');

    const month = new Date().toISOString().slice(0, 7);
    const url = await store.save(`photos/${month}/photo.${format.ext}`, body, format.type);
    return json(200, { ok: true, data: { url } });
  });
}
