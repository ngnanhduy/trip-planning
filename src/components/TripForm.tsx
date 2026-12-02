import { useId, useMemo, useState, type FormEvent } from 'react';
import { emptyDeposits } from '../data/schema';
import type { Deposits, Member, Plan, Trip } from '../data/types';
import { messages, useI18n } from '../i18n';
import { newId } from '../lib/format';
import { memberInUseMessage } from '../lib/split';
import { useData } from '../state/DataContext';
import { useUserName } from '../state/userName';
import { DatePicker } from './DatePicker';
import { Icon } from './Icon';
import { addMemberNames, MembersField } from './MembersField';
import { Modal } from './Modal';

interface TripFormProps {
  trip?: Trip;
  onClose: () => void;
  onSaved?: (trip: Trip) => void;
  /** Open with the cursor in the members box (from the Split costs tab). */
  focusMembers?: boolean;
}

/** Final member list, or an error message. */
function checkMembers(
  members: Member[],
  previous: Member[],
  plans: Plan[],
  deposits: Deposits,
): { members: Member[] } | { error: string } {
  const named = members.map((m) => ({ ...m, name: m.name.trim() })).filter((m) => m.name);
  // Clearing a name counts as removing that person.
  for (const old of previous) {
    if (named.some((m) => m.id === old.id)) continue;
    const blocked = memberInUseMessage(old, plans, deposits);
    if (blocked) return { error: blocked };
  }
  const seen = new Set<string>();
  for (const m of named) {
    const key = m.name.toLocaleLowerCase();
    if (seen.has(key)) return { error: messages().tripForm.errorDuplicateMember(m.name) };
    seen.add(key);
  }
  return { members: named };
}

export function TripForm({ trip, onClose, onSaved, focusMembers = false }: TripFormProps) {
  const { t } = useI18n();
  const { saveTrip, plans } = useData();
  const [userName, setUserName] = useUserName();
  const [name, setName] = useState(trip?.name ?? '');
  const [destination, setDestination] = useState(trip?.destination ?? '');
  const [startDate, setStartDate] = useState(trip?.startDate ?? '');
  const [endDate, setEndDate] = useState(trip?.endDate ?? '');
  const [description, setDescription] = useState(trip?.description ?? '');
  // A new trip starts with its creator on the member list.
  const [members, setMembers] = useState<Member[]>(
    () => trip?.members ?? (userName.trim() ? [{ id: newId('m_'), name: userName.trim() }] : []),
  );
  const [memberDraft, setMemberDraft] = useState('');
  const [who, setWho] = useState(userName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { start: useId(), end: useId() };
  const tripPlans = useMemo(() => (trip ? plans.filter((p) => p.tripId === trip.id) : []), [plans, trip]);
  // Edited in the Deposits tab; kept as they are when the trip is saved here.
  const deposits = trip?.deposits ?? emptyDeposits();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const me = who.trim();
    if (!name.trim()) return setError(t.tripForm.errorName);
    if (!me) return setError(t.tripForm.errorWho);
    if (startDate && endDate && endDate < startDate) return setError(t.tripForm.errorDates);
    // Names still in the "add" box count too.
    const checked = checkMembers(
      memberDraft.trim() ? addMemberNames(members, memberDraft).members : members,
      trip?.members ?? [],
      tripPlans,
      deposits,
    );
    if ('error' in checked) return setError(checked.error);

    setError(null);
    setSaving(true);
    setUserName(me);
    const now = new Date().toISOString();
    const next: Trip = {
      id: trip?.id ?? newId('t_'),
      createdBy: trip?.createdBy || me,
      createdAt: trip?.createdAt || now,
      name: name.trim(),
      destination: destination.trim(),
      startDate,
      endDate: endDate || startDate,
      description: description.trim(),
      members: checked.members,
      deposits,
      updatedBy: me,
      updatedAt: now,
    };
    const failure = await saveTrip(next, !trip);
    setSaving(false);
    if (failure) return setError(failure);
    onSaved?.(next);
    onClose();
  }

  return (
    <Modal title={trip ? t.tripForm.editTitle : t.tripForm.newTitle} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>{t.tripForm.name}</span>
          <input
            autoFocus={!focusMembers}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.tripForm.namePlaceholder}
            maxLength={120}
          />
        </label>
        <label className="field">
          <span>{t.tripForm.destination}</span>
          <span className="input-wrap has-icon">
            <Icon name="pin" size={16} className="input-icon" />
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder={t.tripForm.destinationPlaceholder}
              maxLength={120}
            />
          </span>
        </label>
        <div className="field-row">
          <label className="field">
            <span id={ids.start}>{t.tripForm.startDate}</span>
            <DatePicker
              value={startDate}
              onChange={setStartDate}
              labelledBy={ids.start}
              defaultDate={endDate}
              range={{ start: startDate, end: endDate, editing: 'start' }}
              clearable
            />
          </label>
          <label className="field">
            <span id={ids.end}>{t.tripForm.endDate}</span>
            <DatePicker
              value={endDate}
              onChange={setEndDate}
              labelledBy={ids.end}
              min={startDate || undefined}
              defaultDate={startDate}
              range={{ start: startDate, end: endDate, editing: 'end' }}
              clearable
            />
          </label>
        </div>
        <label className="field">
          <span>{t.tripForm.description}</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.tripForm.descriptionPlaceholder}
            maxLength={2000}
          />
        </label>
        <MembersField
          members={members}
          onChange={setMembers}
          draft={memberDraft}
          onDraftChange={setMemberDraft}
          plans={tripPlans}
          deposits={deposits}
          autoFocus={focusMembers}
        />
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
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? t.common.saving : trip ? t.common.saveChanges : t.tripForm.create}
          </button>
        </div>
      </form>
    </Modal>
  );
}
