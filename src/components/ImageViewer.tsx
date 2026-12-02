import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { Icon } from './Icon';

interface ImageViewerProps {
  images: string[];
  startIndex: number;
  title: string;
  onClose: () => void;
}

/** Full-screen photo viewer with previous/next (arrow keys or buttons). */
export function ImageViewer({ images, startIndex, title, onClose }: ImageViewerProps) {
  const { t } = useI18n();
  const [index, setIndex] = useState(startIndex);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const count = images.length;
  const url = images[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + count) % count);
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % count);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [count]);

  if (!url) return null;

  return createPortal(
    <div
      className="viewer"
      role="dialog"
      aria-modal="true"
      aria-label={t.photos.viewerLabel(title, index + 1, count)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header className="viewer-bar">
        <span className="viewer-title">
          {title}
          {count > 1 && <span className="viewer-count">{` · ${index + 1} / ${count}`}</span>}
        </span>
        <div className="viewer-actions">
          {!url.startsWith('data:') && (
            <a
              className="icon-btn"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              title={t.photos.openOriginal}
              aria-label={t.photos.openOriginal}
            >
              <Icon name="external" />
            </a>
          )}
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t.common.close} title={t.common.close}>
            <Icon name="x" />
          </button>
        </div>
      </header>
      <img className="viewer-image" src={url} alt={t.photos.viewerAlt(title, index + 1)} />
      {count > 1 && (
        <>
          <button
            type="button"
            className="viewer-nav prev"
            onClick={() => setIndex((index - 1 + count) % count)}
            aria-label={t.photos.previous}
          >
            <Icon name="chevronLeft" size={26} />
          </button>
          <button
            type="button"
            className="viewer-nav next"
            onClick={() => setIndex((index + 1) % count)}
            aria-label={t.photos.next}
          >
            <Icon name="chevronRight" size={26} />
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
