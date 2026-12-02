import { useId, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { config } from '../config';
import { backend } from '../data';
import { CATEGORIES, FUND_ID, type CategoryId, type Plan, type Trip } from '../data/types';
import { useI18n } from '../i18n';
import { daysInRange, diffDays, formatDay } from '../lib/dates';
import { formatMoney, newId, parseCost } from '../lib/format';
import { resolvePlanSplit } from '../lib/split';
import { useData } from '../state/DataContext';
import { useUserName } from '../state/userName';
import { AmountInput } from './AmountInput';
import { DatePicker } from './DatePicker';
import { Icon } from './Icon';
import { MemberAvatar } from './MembersField';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { Select, type SelectOption } from './Select';
import { TimePicker } from './TimePicker';

interface PlanFormProps {
  trip: Trip;
  plan?: Plan;
  /** Pre-selected date ('' = unscheduled idea): the day you added from, or the day picked for an idea. */
  defaultDate?: string;
  onClose: () => void;
  /** Called after the plan is saved, just before the form closes. */
  onSaved?: (plan: Plan, isNew: boolean) => void;
}

export function PlanForm({ trip, plan, defaultDate, onClose, onSaved }: PlanFormProps) {
  const { t } = useI18n();
  const { savePlan } = useData();
  const [userName, setUserName] = useUserName();
  const [title, setTitle] = useState(plan?.title ?? '');
  const [category, setCategory] = useState<CategoryId>(plan?.category ?? 'sightseeing');
  const [date, setDate] = useState(defaultDate ?? plan?.date ?? trip.startDate ?? '');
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

  const ids = { day: useId(), time: useId(), paidBy: useId() };
  const tripDays = useMemo(() => daysInRange(trip.startDate, trip.endDate), [trip.startDate, trip.endDate]);
  const dateOptions = date && !tripDays.includes(date) ? [...tripDays, date].sort() : tripDays;
  const dayOptions: SelectOption[] = [
    ...dateOptions.map((d) =>
      tripDays.includes(d)
        ? {
            value: d,
            label: t.common.dayN(diffDays(trip.startDate, d) + 1),
            hint: formatDay(d),
            icon: <Icon name="calendar" size={16} />,
          }
        : { value: d, label: formatDay(d), hint: t.planForm.outsideTrip, icon: <Icon name="calendar" size={16} /> },
    ),
    { value: '', label: t.planForm.noDate, hint: t.planForm.noDateHint, icon: <Icon name="bulb" size={16} /> },
  ];
  const payerOptions: SelectOption[] = [
    { value: '', label: t.planForm.nobodyYet, icon: <span className="avatar is-empty" aria-hidden="true" /> },
    ...(hasFund
      ? [
          {
            value: FUND_ID,
            label: t.planForm.fund,
            hint: fundHolder ? t.planForm.heldBy(fundHolder.name) : undefined,
            icon: <MemberAvatar member={{ id: FUND_ID, name: t.planForm.fund }} size={22} />,
          },
        ]
      : []),
    ...members.map((m) => ({ value: m.id, label: m.name, icon: <MemberAvatar member={m} size={22} /> })),
  ];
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
    if (!title.trim()) return setError(t.planForm.errorTitle);
    if (!me) return setError(t.planForm.errorWho);
    if (cost.trim() && parsedCost == null) return setError(t.planForm.errorCost);
    if (showSplit && sharing.length === 0) return setError(t.planForm.errorSplit);
    if (uploading > 0) return setError(t.planForm.errorUploading);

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
      visited: plan?.visited ?? false,
      updatedBy: me,
      updatedAt: now,
    };
    const failure = await savePlan(next, !plan);
    setSaving(false);
    if (failure) return setError(failure);
    onSaved?.(next, !plan);
    onClose();
  }

  return (
    <Modal title={plan ? t.planForm.editTitle : t.planForm.addTitle} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>{t.planForm.what}</span>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.planForm.whatPlaceholder}
            maxLength={200}
          />
        </label>

        <div className="field">
          <span>{t.planForm.category}</span>
          <div className="chip-group" role="radiogroup" aria-label={t.planForm.category}>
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
                <span aria-hidden="true">{c.emoji}</span> {t.categories[c.id]}
              </button>
            ))}
          </div>
        </div>

        <div className="field-row">
          {dateOptions.length > 0 ? (
            <div className="field">
              <span id={ids.day}>{t.planForm.day}</span>
              <Select value={date} onChange={setDate} options={dayOptions} labelledBy={ids.day} />
            </div>
          ) : (
            <label className="field">
              <span id={ids.day}>{t.planForm.day}</span>
              <DatePicker
                value={date}
                onChange={setDate}
                labelledBy={ids.day}
                placeholder={t.planForm.noDateIdea}
                clearable
              />
            </label>
          )}
          <label className="field">
            <span id={ids.time}>{t.planForm.time}</span>
            <TimePicker value={time} onChange={setTime} labelledBy={ids.time} />
          </label>
        </div>

        <label className="field">
          <span>{t.planForm.location}</span>
          <span className="input-wrap has-icon">
            <Icon name="pin" size={16} className="input-icon" />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t.planForm.locationPlaceholder}
              maxLength={300}
            />
          </span>
        </label>

        <label className="field">
          <span>
            {t.planForm.cost} {members.length > 1 && <small className="muted">{t.planForm.costHint}</small>}
          </span>
          <span className="input-wrap has-icon has-suffix">
            <Icon name="wallet" size={16} className="input-icon" />
            <AmountInput
              value={cost}
              onChange={setCost}
              placeholder={t.planForm.costPlaceholder}
              maxLength={20}
              aria-invalid={cost.trim() !== '' && parsedCost == null}
            />
            <span className="input-suffix">{config.currency}</span>
          </span>
          {parsedCost != null && parsedCost > 0 && <small className="muted">{formatMoney(parsedCost)}</small>}
          {hasCost && members.length === 0 && <small className="muted">{t.planForm.addMembersFirst}</small>}
        </label>

        {showSplit && (
          <div className="split-box">
            <div className="field">
              <span id={ids.paidBy}>{t.planForm.paidBy}</span>
              <Select value={paidBy} onChange={setPaidBy} options={payerOptions} labelledBy={ids.paidBy} />
            </div>
            <div className="field">
              <span>{t.planForm.splitBetween}</span>
              <div className="chip-group" role="group" aria-label={t.planForm.splitBetween}>
                <button
                  type="button"
                  className={`chip ${split == null ? 'is-active' : ''}`}
                  aria-pressed={split == null}
                  onClick={() => setSplit(null)}
                >
                  {t.common.everyone}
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
                  ? t.planForm.nobodySelected
                  : t.planForm.perPerson(formatMoney(parsedCost / sharing.length), t.common.people(sharing.length))}
              </small>
            </div>
          </div>
        )}

        <label className="field">
          <span>{t.planForm.notes}</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t.planForm.notesPlaceholder}
            maxLength={2000}
          />
        </label>

        {canAttachPhotos && (
          <div className="field">
            <span>
              {t.planForm.photos} <small className="muted">{t.planForm.photosHint}</small>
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
          <span>{t.common.yourNameRequired}</span>
          <span className="input-wrap has-icon">
            <Icon name="user" size={16} className="input-icon" />
            <input
              value={who}
              onChange={(e) => setWho(e.target.value)}
              placeholder={t.common.namePlaceholder}
              maxLength={40}
            />
          </span>
        </label>

        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="btn primary" disabled={saving || uploading > 0}>
            {uploading > 0
              ? t.planForm.uploading
              : saving
                ? t.common.saving
                : plan
                  ? t.common.saveChanges
                  : t.planForm.submitAdd}
          </button>
        </div>
      </form>
    </Modal>
  );
}
