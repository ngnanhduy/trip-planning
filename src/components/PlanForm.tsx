import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { config } from '../config';
import { backend } from '../data';
import { CATEGORIES, FUND_ID, type CategoryId, type Plan, type Trip } from '../data/types';
import { daysInRange, diffDays, formatDay } from '../lib/dates';
import { formatMoney, newId, parseCost } from '../lib/format';
import { resolvePlanSplit } from '../lib/split';
import { useData } from '../state/DataContext';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';

interface PlanFormProps {
  trip: Trip;
  plan?: Plan;
  /** Pre-selected date when adding from a specific day ('' = unscheduled idea). */
  defaultDate?: string;
  onClose: () => void;
}

export function PlanForm({ trip, plan, defaultDate, onClose }: PlanFormProps) {
  const { savePlan } = useData();
  const [userName, setUserName] = useUserName();
  const [title, setTitle] = useState(plan?.title ?? '');
  const [category, setCategory] = useState<CategoryId>(plan?.category ?? 'sightseeing');
  const [date, setDate] = useState(plan?.date ?? defaultDate ?? trip.startDate ?? '');
  const [time, setTime] = useState(plan?.time ?? '');
  const [location, setLocation] = useState(plan?.location ?? '');
  const [cost, setCost] = useState(plan?.cost != null ? String(plan.cost) : '');
  const [notes, setNotes] = useState(plan?.notes ?? '');
  const [images, setImages] = useState<string[]>(plan?.images ?? []);
  const [uploading, setUploading] = useState(0);
  const [who, setWho] = useState(userName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canAttachPhotos = Boolean(backend.uploadImage) || images.length > 0;

  // Money: who paid, and who shares the cost (null = everyone on the trip).
  const members = trip.members;
  const [paidBy, setPaidBy] = useState(() =>
    plan?.paidBy && (plan.paidBy === FUND_ID || members.some((m) => m.id === plan.paidBy)) ? plan.paidBy : '',
  );
  // "Paid from the deposits" is offered once someone has deposited money (or the plan already uses it).
  const hasFund = Object.values(trip.deposits.amounts).some((v) => v > 0) || plan?.paidBy === FUND_ID;
  const fundHolder = members.find((m) => m.id === trip.deposits.holder);
  const [split, setSplit] = useState<string[] | null>(() => {
    const { everyone, participants } = plan ? resolvePlanSplit(plan, members) : { everyone: true, participants: [] };
    return everyone ? null : participants.map((m) => m.id);
  });

  const tripDays = useMemo(() => daysInRange(trip.startDate, trip.endDate), [trip.startDate, trip.endDate]);
  const dateOptions = date && !tripDays.includes(date) ? [...tripDays, date].sort() : tripDays;
  const parsedCost = parseCost(cost);
  const hasCost = parsedCost != null && parsedCost !== 0;
  const showSplit = members.length > 0 && hasCost;
  const sharing = split == null ? members : members.filter((m) => split.includes(m.id));

  function toggleMember(id: string) {
    const current = split ?? members.map((m) => m.id);
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    setSplit(members.every((m) => next.includes(m.id)) ? null : next);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const me = who.trim();
    if (!title.trim()) return setError('What is the plan? Add a title.');
    if (!me) return setError('Add your name so friends know who suggested this.');
    if (cost.trim() && parsedCost == null) return setError('Cost should be a number.');
    if (showSplit && sharing.length === 0) return setError('Pick at least one person to split the cost between.');
    if (uploading > 0) return setError('Please wait until the photos finish uploading.');

    setError(null);
    setSaving(true);
    setUserName(me);
    const now = new Date().toISOString();
    const next: Plan = {
      id: plan?.id ?? newId('p_'),
      tripId: trip.id,
      createdBy: plan?.createdBy || me,
      createdAt: plan?.createdAt || now,
      date,
      time,
      title: title.trim(),
      location: location.trim(),
      category,
      cost: cost.trim() ? parsedCost : null,
      // Without a cost there's nothing to pay or split.
      paidBy: showSplit ? paidBy : '',
      splitWith: showSplit && sharing.length < members.length ? sharing.map((m) => m.id) : [],
      notes: notes.trim(),
      images,
      updatedBy: me,
      updatedAt: now,
    };
    const failure = await savePlan(next, !plan);
    setSaving(false);
    if (failure) return setError(failure);
    onClose();
  }

  return (
    <Modal title={plan ? 'Edit plan' : 'Add a plan'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>What's the plan? *</span>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Sunrise at Langbiang peak"
            maxLength={200}
          />
        </label>

        <div className="field">
          <span>Category</span>
          <div className="chip-group" role="radiogroup" aria-label="Category">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={category === c.id}
                className={`chip ${category === c.id ? 'is-active' : ''}`}
                style={{ '--c': c.color } as CSSProperties}
                onClick={() => setCategory(c.id)}
              >
                <span aria-hidden="true">{c.emoji}</span> {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Day</span>
            {dateOptions.length > 0 ? (
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                {dateOptions.map((d) => {
                  const n = diffDays(trip.startDate, d) + 1;
                  const inTrip = tripDays.includes(d);
                  return (
                    <option key={d} value={d}>
                      {inTrip ? `Day ${n} · ${formatDay(d)}` : formatDay(d)}
                    </option>
                  );
                })}
                <option value="">💡 No date yet (idea)</option>
              </select>
            ) : (
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            )}
          </label>
          <label className="field">
            <span>Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <label className="field">
          <span>Location</span>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Place name, address or Google Maps link"
            maxLength={300}
          />
        </label>

        <label className="field">
          <span>
            Cost ({config.currency}) {members.length > 1 && <small className="muted">total for the group, not per person</small>}
          </span>
          <input
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            placeholder="e.g. 150000"
            maxLength={20}
          />
          {parsedCost != null && parsedCost > 0 && <small className="muted">{formatMoney(parsedCost)}</small>}
          {hasCost && members.length === 0 && (
            <small className="muted">
              To split costs, add the people on this trip first (Split costs tab, or Edit trip).
            </small>
          )}
        </label>

        {showSplit && (
          <div className="split-box">
            <label className="field">
              <span>Paid by</span>
              <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                <option value="">Nobody yet</option>
                {hasFund && (
                  <option value={FUND_ID}>
                    💰 Deposit fund{fundHolder ? ` (held by ${fundHolder.name})` : ''}
                  </option>
                )}
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>Split between</span>
              <div className="chip-group" role="group" aria-label="Split between">
                <button
                  type="button"
                  className={`chip ${split == null ? 'is-active' : ''}`}
                  aria-pressed={split == null}
                  onClick={() => setSplit(null)}
                >
                  Everyone
                </button>
                {members.map((m) => {
                  const on = split == null || split.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'is-active' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggleMember(m.id)}
                    >
                      {on && <Icon name="check" size={14} />} {m.name}
                    </button>
                  );
                })}
              </div>
              <small className="muted">
                {sharing.length === 0
                  ? 'Nobody selected.'
                  : `${formatMoney(parsedCost / sharing.length)} each · ${sharing.length} ${sharing.length === 1 ? 'person' : 'people'}`}
              </small>
            </div>
          </div>
        )}

        <label className="field">
          <span>Notes</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Links, booking info, what to bring…"
            maxLength={2000}
          />
        </label>

        {canAttachPhotos && (
          <div className="field">
            <span>
              Photos <small className="muted">receipts, bills, bank QR codes…</small>
            </span>
            <PhotoPicker
              images={images}
              onChange={setImages}
              onUploadingChange={(delta) => setUploading((n) => n + delta)}
              onError={setError}
            />
          </div>
        )}

        <label className="field">
          <span>Your name *</span>
          <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="e.g. Duy" maxLength={40} />
        </label>

        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={saving || uploading > 0}>
            {uploading > 0 ? 'Uploading photos…' : saving ? 'Saving…' : plan ? 'Save changes' : 'Add plan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
