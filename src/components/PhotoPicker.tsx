import { useState, type ChangeEvent } from 'react';
import { backend } from '../data';
import { MAX_IMAGES_PER_PLAN } from '../data/schema';
import { useI18n } from '../i18n';
import { errorMessage } from '../lib/format';
import { isDisplayableImageUrl, prepareImage } from '../lib/images';
import { Icon } from './Icon';

interface PhotoPickerProps {
  images: string[];
  onChange: (update: (images: string[]) => string[]) => void;
  /** Number of uploads in progress, so the form can wait for them. */
  onUploadingChange: (delta: number) => void;
  onError: (message: string) => void;
}

/** Thumbnails + "Add photos" button. Photos are shrunk in the browser, then uploaded right away. */
export function PhotoPicker({ images, onChange, onUploadingChange, onError }: PhotoPickerProps) {
  const { t } = useI18n();
  const [pending, setPending] = useState(0);
  const upload = backend.uploadImage?.bind(backend);
  const free = MAX_IMAGES_PER_PLAN - images.length - pending;

  async function handleFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // allow picking the same file again
    if (!upload || files.length === 0) return;
    if (files.length > free) onError(t.photos.tooMany(MAX_IMAGES_PER_PLAN));

    const batch = files.slice(0, Math.max(0, free));
    setPending((n) => n + batch.length);
    onUploadingChange(batch.length);
    // Upload in parallel, but add the photos in the order they were picked.
    const urls = await Promise.all(
      batch.map(async (file) => {
        try {
          return await upload(await prepareImage(file));
        } catch (err) {
          onError(errorMessage(err));
          return null;
        }
      }),
    );
    onChange((list) => [...list, ...urls.filter((u): u is string => u != null)]);
    setPending((n) => n - batch.length);
    onUploadingChange(-batch.length);
  }

  return (
    <div className="photo-grid">
      {images.map((url, i) => (
        <div key={`${i}-${url.slice(-32)}`} className="photo-thumb">
          {isDisplayableImageUrl(url) && <img src={url} alt={t.photos.alt(i + 1)} loading="lazy" />}
          <button
            type="button"
            className="photo-remove"
            onClick={() => onChange((list) => list.filter((_, j) => j !== i))}
            aria-label={t.photos.removeAria(i + 1)}
            title={t.common.remove}
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
      {Array.from({ length: pending }, (_, i) => (
        <div key={`pending-${i}`} className="photo-thumb is-loading" aria-label={t.photos.uploading}>
          <div className="spinner sm" />
        </div>
      ))}
      {upload && free > 0 && (
        <label className="photo-add">
          <input type="file" accept="image/*" multiple className="visually-hidden" onChange={(e) => void handleFiles(e)} />
          <Icon name="camera" size={20} />
          <span>{t.common.add}</span>
        </label>
      )}
    </div>
  );
}
