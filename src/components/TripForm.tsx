import { useMemo, useState, type FormEvent } from 'react';
import { emptyDeposits } from '../data/schema';
import type { Deposits, Member, Plan, Trip } from '../data/types';
import { newId } from '../lib/format';
import { memberInUseMessage } from '../lib/split';
import { useData } from '../state/DataContext';
import { useUserName } from '../state/userName';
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
    if (seen.has(key)) return { error: `Two members are called "${m.name}". Add an initial to tell them apart.` };
    seen.add(key);
  }
  return { members: named };
}

export function TripForm({ trip, onClose, onSaved, focusMembers = false }: TripFormProps) {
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
  const tripPlans = useMemo(() => (trip ? plans.filter((p) => p.tripId === trip.id) : []), [plans, trip]);
  // Edited in the Deposits tab; kept as they are when the trip is saved here.
  const deposits = trip?.deposits ?? emptyDeposits();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const me = who.trim();
    if (!name.trim()) return setError('Give the trip a name.');
    if (!me) return setError('Add your name so friends know who created this.');
    if (startDate && endDate && endDate < startDate) return setError('The end date is before the start date.');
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
    <Modal title={trip ? 'Edit trip' : 'New trip'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>Trip name *</span>
          <input
            autoFocus={!focusMembers}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Đà Lạt with friends"
            maxLength={120}
          />
        </label>
        <label className="field">
          <span>Destination</span>
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="e.g. Đà Lạt, Lâm Đồng"
            maxLength={120}
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Start date</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label className="field">
            <span>End date</span>
            <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Budget, meeting point, anything everyone should know…"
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
          <span>Your name *</span>
          <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="e.g. Duy" maxLength={40} />
        </label>

        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? 'Saving…' : trip ? 'Save changes' : 'Create trip'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
