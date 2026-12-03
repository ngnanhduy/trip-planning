// @vercel/blob is loaded only when a photo is saved or deleted: importing it takes ~100 ms, which every
// cold start of /api/data (mostly reads) would otherwise pay.
const blob = () => import('@vercel/blob');

/** Where uploaded photos live. */
export interface ImageStore {
  /** Stores the file and returns its public URL. */
  save(pathname: string, body: ArrayBuffer, contentType: string): Promise<string>;
  /** Deletes files by URL. URLs that don't belong to this store are ignored. */
  remove(urls: string[]): Promise<void>;
}

function isVercelBlobUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith('.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

/** Vercel Blob. Connected via the project's Storage tab, which sets BLOB_READ_WRITE_TOKEN. */
const vercelBlobStore: ImageStore = {
  async save(pathname, body, contentType) {
    const { put } = await blob();
    // The random suffix makes URLs unguessable and avoids name clashes.
    const saved = await put(pathname, body, { access: 'public', contentType, addRandomSuffix: true });
    return saved.url;
  },
  async remove(urls) {
    const ours = urls.filter(isVercelBlobUrl);
    if (!ours.length) return;
    const { del } = await blob();
    await del(ours);
  },
};

let override: ImageStore | null = null;

/** Swap the storage implementation (used by tests). Pass null to restore the default. */
export function setImageStore(store: ImageStore | null): void {
  override = store;
}

/** The configured store, or null when no Blob store is connected. */
export function getImageStore(): ImageStore | null {
  if (override) return override;
  return process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID ? vercelBlobStore : null;
}

/** Best-effort cleanup: a failed delete should never fail the user's action. */
export async function deleteImages(urls: string[]): Promise<void> {
  const store = getImageStore();
  if (!store || urls.length === 0) return;
  try {
    await store.remove([...new Set(urls)]);
  } catch (err) {
    console.error('[storage] could not delete images', err);
  }
}
