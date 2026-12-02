import { messages } from '../i18n';

const MAX_DIMENSION = 1600; // px: plenty to read a receipt or scan a QR code
const JPEG_QUALITY = 0.85;
const KEEP_AS_IS_BYTES = 500_000;
const UPLOADABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * Shrinks a phone photo (often 3–8 MB) to a ~200–600 KB JPEG before upload.
 * Small JPG/PNG/WebP/GIF files are sent unchanged.
 */
export async function prepareImage(file: File): Promise<Blob> {
  if (UPLOADABLE_TYPES.includes(file.type) && file.size <= KEEP_AS_IS_BYTES) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(messages().photos.cantRead(file.name));
  }
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(messages().photos.noCanvas);
  ctx.fillStyle = '#ffffff'; // transparent PNG areas become white instead of black
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!blob) throw new Error(messages().photos.cantProcess(file.name));
  return blob;
}

/** Only render http(s) links or inline image data, never e.g. `javascript:` URLs. */
export function isDisplayableImageUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(url);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(messages().photos.readFailed));
    reader.readAsDataURL(blob);
  });
}
