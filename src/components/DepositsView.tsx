import { useMemo, useState, type FormEvent } from 'react';
import { config } from '../config';
import { serializeDeposits } from '../data/schema';
import type { Deposits, Plan, Trip } from '../data/types';
import { formatMoney, parseCost } from '../lib/format';
import { computeSplit } from '../lib/split';
import { useData } from '../state/DataContext';
import { useToast } from '../state/toast';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { MemberAvatar } from './MembersField';

interface DepositsViewProps {
  trip: Trip;
  /** The trip's plans, to show how much of the deposits has been spent. */
  plans: Plan[];
  onEditMembers: () => void;
}

interface Draft {
  holder: string;
  /** What's typed in each member's box. */
  amounts: Record<string, string>;
}

function toDraft(trip: Trip): Draft {
  const { members, deposits } = trip;
  return {
    holder: members.some((m) => m.id === deposits.holder) ? deposits.holder : '',
    amounts: Object.fromEntries(members.map((m) => [m.id, deposits.amounts[m.id] ? String(deposits.amounts[m.id]) : ''])),
  };
}

export function DepositsView({ trip, plans, onEditMembers }: DepositsViewProps) {
  const { saveTrip } = useData();
  const toast = useToast();
  const [userName, setUserName] = useUserName();
  const { members } = trip;

  // Local edits until "Save". While nothing is being edited, pick up changes others saved.
  const savedKey = `${serializeDeposits(trip.deposits)}|${members.map((m) => m.id).join(',')}`;
  const [draft, setDraft] = useState(() => toDraft(trip));
  const [baseKey, setBaseKey] = useState(savedKey);
  const [dirty, setDirty] = useState(false);
  if (!dirty && baseKey !== savedKey) {
    setBaseKey(savedKey);
    setDraft(toDraft(trip));
  }

  const [fill, setFill] = useState('');
  const [who, setWho] = useState(userName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => computeSplit(plans, members, trip.deposits), [plans, members, trip.deposits]);

  if (members.length === 0) {
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          💰
        </div>
        <h2>Who's putting money in?</h2>
        <p className="muted">Add the people on this trip first, then enter how much each person deposits.</p>
        <button type="button" className="btn primary" onClick={onEditMembers}>
          <Icon name="plus" /> Add members
        </button>
      </div>
    );
  }

  const rows = members.map((m) => {
    const text = draft.amounts[m.id] ?? '';
    const value = text.trim() ? parseCost(text) : 0;
    return { member: m, text, value, bad: value == null || value < 0 };
  });
  const draftTotal = rows.reduce((sum, r) => sum + (r.bad ? 0 : (r.value ?? 0)), 0);

  function edit(change: (d: Draft) => Draft) {
    setDraft(change);
    setDirty(true);
    setError(null);
  }

  function fillEveryone() {
    const value = parseCost(fill);
    if (value == null || value < 0) return setError('Type an amount to give everyone, e.g. 2000000.');
    edit((d) => ({ ...d, amounts: Object.fromEntries(members.map((m) => [m.id, String(value)])) }));
    setFill('');
  }

  function undo() {
    setDraft(toDraft(trip));
    setBaseKey(savedKey);
    setDirty(false);
    setError(null);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const me = (userName || who).trim();
    const bad = rows.find((r) => r.bad);
    if (bad) return setError(`${bad.member.name}'s deposit should be a number (0 or more).`);
    if (!me) return setError('Add your name so friends know who changed the deposits.');
    const deposits: Deposits = {
      holder: draft.holder,
      amounts: Object.fromEntries(rows.filter((r) => (r.value ?? 0) > 0).map((r) => [r.member.id, r.value as number])),
    };
    setSaving(true);
    setUserName(me);
    const failure = await saveTrip({ ...trip, deposits, updatedBy: me, updatedAt: new Date().toISOString() }, false);
    setSaving(false);
    if (failure) return setError(failure);
    setDirty(false);
    toast.success('Deposits saved');
  }

  const fund = summary.fund;
  const afterUnpaid = fund ? fund.left - summary.unpaid : 0;

  return (
    <div className="split">
      <section className="card">
        <header className="card-head">
          <div>
            <h3>Deposits</h3>
            <p className="muted small">
              Money each person puts into the group fund. To pay a plan with it, edit the plan and choose{' '}
              <b>Paid by → Deposit fund</b>. The Split costs tab then shows who adds money and who gets some back.
            </p>
          </div>
        </header>

        <form className="form" onSubmit={save}>
          <div className="field-row deposit-settings">
            <label className="field">
              <span>Who holds the money?</span>
              <select value={draft.holder} onChange={(e) => edit((d) => ({ ...d, holder: e.target.value }))}>
                <option value="">Not chosen yet</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>Same amount for everyone</span>
              <div className="member-add">
                <input
                  inputMode="decimal"
                  value={fill}
                  onChange={(e) => setFill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      fillEveryone();
                    }
                  }}
                  placeholder="e.g. 2000000"
                  aria-label={`Amount for everyone (${config.currency})`}
                  maxLength={20}
                />
                <button type="button" className="btn sm" onClick={fillEveryone} disabled={!fill.trim()}>
                  Fill
                </button>
              </div>
            </div>
          </div>

          <ul className="deposit-list">
            {rows.map(({ member, text, value, bad }) => (
              <li key={member.id} className="deposit-row">
                <MemberAvatar member={member} size={30} />
                <label className="deposit-name" htmlFor={`deposit-${member.id}`}>
                  <strong>{member.name}</strong>
                  {member.id === draft.holder && <span className="muted small">holds the money</span>}
                </label>
                <div className="deposit-amount">
                  <input
                    id={`deposit-${member.id}`}
                    inputMode="decimal"
                    value={text}
                    onChange={(e) => edit((d) => ({ ...d, amounts: { ...d.amounts, [member.id]: e.target.value } }))}
                    placeholder="0"
                    aria-invalid={bad}
                    maxLength={20}
                  />
                  <small className={bad ? 'deposit-bad' : 'muted'}>
                    {bad ? 'Not a number' : value ? formatMoney(value) : ' '}
                  </small>
                </div>
              </li>
            ))}
          </ul>
          <div className="deposit-total">
            <span>Total deposits</span>
            <strong>{formatMoney(draftTotal)}</strong>
          </div>

          {!userName && (
            <label className="field">
              <span>Your name *</span>
              <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="e.g. Duy" maxLength={40} />
            </label>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="form-actions">
            {dirty && (
              <button type="button" className="btn ghost" onClick={undo}>
                Undo changes
              </button>
            )}
            <button type="submit" className="btn primary" disabled={!dirty || saving}>
              {saving ? 'Saving…' : dirty ? 'Save deposits' : 'Saved'}
            </button>
          </div>
        </form>
      </section>

      {fund && (
        <section className="card">
          <header className="card-head">
            <div>
              <h3>The fund</h3>
              <p className="muted small">
                {fund.holder ? `${fund.holder.name} holds the money.` : 'Nobody is chosen to hold the money yet.'}
              </p>
            </div>
          </header>
          <div className="money-stats">
            <div>
              <span>Deposited</span>
              <strong>{formatMoney(fund.collected)}</strong>
            </div>
            <div>
              <span>Spent from it</span>
              <strong>{formatMoney(fund.spent)}</strong>
            </div>
            <div>
              <span>Left now</span>
              <strong>{formatMoney(fund.left)}</strong>
            </div>
          </div>
          {summary.unpaid !== 0 && (
            <p className="muted small card-note">
              Plans not paid yet: {formatMoney(summary.unpaid)}.{' '}
              {afterUnpaid >= 0
                ? `If they're paid from the fund, ${formatMoney(afterUnpaid)} will be left over. Split costs shows who gets what back.`
                : `If they're paid from the fund, it will be ${formatMoney(-afterUnpaid)} short. Split costs shows who adds what.`}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
