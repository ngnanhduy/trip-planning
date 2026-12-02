import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { getCategory, type Member, type Plan } from '../data/types';
import { useI18n } from '../i18n';
import { formatMoney } from '../lib/format';
import { isDisplayableImageUrl } from '../lib/images';
import { isFund, resolvePlanSplit } from '../lib/split';
import { useData } from '../state/DataContext';
import { useToast } from '../state/toast';
import { Icon } from './Icon';
import { ImageViewer } from './ImageViewer';

const URL_RE = /(https?:\/\/[^\s]+)/g;

/** Turns http(s) URLs in plain text into links. */
function linkify(text: string): ReactNode[] {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function mapsUrl(location: string, destination: string): string {
  if (/^https?:\/\//i.test(location)) return location;
  const query =
    destination && !location.toLowerCase().includes(destination.split(',')[0].toLowerCase())
      ? `${location}, ${destination}`
      : location;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

interface PlanCardProps {
  plan: Plan;
  destination: string;
  /** The trip's members, to show who paid and who shares the cost. */
  members: Member[];
  onEdit: () => void;
  onDelete: () => void;
  /** An unscheduled idea: no time column (a time, if set, shows with the details instead). */
  idea?: boolean;
  /** More buttons, shown before Edit. */
  actions?: ReactNode;
  /** Shown under the details (the vote button on ideas). */
  footer?: ReactNode;
}

export function PlanCard({ plan, destination, members, onEdit, onDelete, idea = false, actions, footer }: PlanCardProps) {
  const { t } = useI18n();
  const { setPlanVisited } = useData();
  const toast = useToast();
  const category = getCategory(plan.category);
  const isLink = /^https?:\/\//i.test(plan.location);
  const photos = plan.images.filter(isDisplayableImageUrl);
  const [viewing, setViewing] = useState<number | null>(null);
  const savingVisited = useRef(false);
  // Ideas aren't on the schedule yet, so they can't be ticked off (an old tick shows again once it's on a day).
  const visited = !idea && plan.visited;
  const hasCost = plan.cost != null && plan.cost > 0;
  const split = hasCost && members.length > 0 ? resolvePlanSplit(plan, members) : null;

  /** A tick is a status, not an edit: it needs no name and doesn't show as "edited by". */
  async function setVisited(visited: boolean) {
    // One save at a time, so a quick double click can't reach the server in the wrong order.
    if (savingVisited.current) return;
    savingVisited.current = true;
    const failure = await setPlanVisited(plan.id, visited);
    savingVisited.current = false;
    if (failure) toast.error(t.planCard.visitedFailed(failure));
  }

  return (
    <article
      className={`plan ${idea ? 'is-idea' : ''} ${visited ? 'is-visited' : ''}`}
      style={{ '--c': category.color } as CSSProperties}
    >
      {!idea && <div className="plan-time">{plan.time || <span className="muted">—</span>}</div>}
      <div className="plan-body">
        <div className="plan-title-row">
          {!idea && (
            <label className="plan-check" title={t.planCard.visited}>
              <input
                type="checkbox"
                checked={plan.visited}
                onChange={(e) => void setVisited(e.target.checked)}
                aria-label={t.planCard.visitedAria(plan.title)}
              />
            </label>
          )}
          <span className="badge">
            <span aria-hidden="true">{category.emoji}</span> {t.categories[category.id]}
          </span>
          <h4 className="plan-title">{plan.title}</h4>
          {visited && (
            <span className="visited-pill">
              <Icon name="check" size={12} /> {t.planCard.visitedBadge}
            </span>
          )}
        </div>
        {plan.location && (
          <a className="plan-location" href={mapsUrl(plan.location, destination)} target="_blank" rel="noopener noreferrer">
            <Icon name="pin" size={14} />
            <span>{isLink ? t.planCard.openLink : plan.location}</span>
          </a>
        )}
        {plan.notes && <p className="plan-notes">{linkify(plan.notes)}</p>}
        {photos.length > 0 && (
          <div className="plan-photos">
            {photos.map((url, i) => (
              <button
                key={`${i}-${url.slice(-32)}`}
                type="button"
                className="plan-photo"
                onClick={() => setViewing(i)}
                aria-label={t.planCard.viewPhoto(i + 1, photos.length)}
              >
                <img src={url} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
        <div className="plan-meta">
          {idea && plan.time && (
            <span className="plan-meta-time">
              <Icon name="clock" size={13} /> {plan.time}
            </span>
          )}
          {hasCost && <span className="plan-cost">{formatMoney(plan.cost!)}</span>}
          {split?.payer && (
            <span className="plan-paid">
              {isFund(split.payer) ? t.planCard.paidFromFund : t.planCard.paidBy(split.payer.name)}
            </span>
          )}
          {split && !split.everyone && <span>{t.planCard.split(split.participants.map((m) => m.name).join(', '))}</span>}
          {plan.createdBy && <span>{t.planCard.addedBy(plan.createdBy)}</span>}
          {plan.updatedBy && plan.updatedBy !== plan.createdBy && <span>{t.planCard.editedBy(plan.updatedBy)}</span>}
        </div>
        {footer}
      </div>
      <div className="plan-actions">
        {actions}
        <button
          type="button"
          className="icon-btn"
          onClick={onEdit}
          aria-label={t.planCard.editAria(plan.title)}
          title={t.common.edit}
        >
          <Icon name="edit" size={16} />
        </button>
        <button
          type="button"
          className="icon-btn danger"
          onClick={onDelete}
          aria-label={t.planCard.deleteAria(plan.title)}
          title={t.common.delete}
        >
          <Icon name="trash" size={16} />
        </button>
      </div>
      {viewing != null && (
        <ImageViewer images={photos} startIndex={viewing} title={plan.title} onClose={() => setViewing(null)} />
      )}
    </article>
  );
}
