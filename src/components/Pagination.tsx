import { useI18n } from '../i18n';
import { Icon } from './Icon';

/** Page buttons shown at most (plus Previous / Next), so the bar keeps the same width on every page. */
const SLOTS = 7;

/** The page numbers to show, with 'gap' for the "…" between them: 1 … 4 5 6 … 12. */
export function pageItems(page: number, pageCount: number): (number | 'gap')[] {
  if (pageCount <= SLOTS) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const side = SLOTS - 2; // pages shown next to the first or last one, gap included
  if (page < side) return [...Array.from({ length: side }, (_, i) => i + 1), 'gap', pageCount];
  if (page > pageCount - side + 1)
    return [1, 'gap', ...Array.from({ length: side }, (_, i) => pageCount - side + 1 + i)];
  return [1, 'gap', page - 1, page, page + 1, 'gap', pageCount];
}

interface PaginationProps {
  /** 1-based. */
  page: number;
  pageCount: number;
  /** Items in the whole list, for "7–12 of 23". */
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  /** Names the navigation landmark, e.g. "Ideas pages". */
  label: string;
}

export function Pagination({ page, pageCount, total, pageSize, onChange, label }: PaginationProps) {
  const { t } = useI18n();
  if (pageCount <= 1) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav className="pager" aria-label={label}>
      <p className="pager-summary">{t.pager.showing(first, last, total)}</p>
      <div className="pager-pages">
        <button
          type="button"
          className="pager-btn"
          onClick={() => onChange(page - 1)}
          disabled={page === 1}
          aria-label={t.pager.previous}
          title={t.pager.previous}
        >
          <Icon name="chevronLeft" size={16} />
        </button>
        {pageItems(page, pageCount).map((item, i) =>
          item === 'gap' ? (
            <span key={`gap-${i}`} className="pager-gap" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className="pager-btn"
              onClick={() => item !== page && onChange(item)}
              aria-current={item === page ? 'page' : undefined}
              aria-label={t.pager.page(item)}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          className="pager-btn"
          onClick={() => onChange(page + 1)}
          disabled={page === pageCount}
          aria-label={t.pager.next}
          title={t.pager.next}
        >
          <Icon name="chevronRight" size={16} />
        </button>
      </div>
    </nav>
  );
}
