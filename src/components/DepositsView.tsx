import { useId, useState, type FormEvent } from 'react';
import { config } from '../config';
import { serializeDeposits } from '../data/schema';
import type { Deposits, Plan, Trip } from '../data/types';
import { useI18n } from '../i18n';
import { formatMoney, parseCost } from '../lib/format';
import { computeSplit } from '../lib/split';
import { useData } from '../state/DataContext';
import { useToast } from '../state/toast';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { MemberAvatar } from './MembersField';
import { Select } from './Select';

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
  const { t } = useI18n();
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

  const holderLabelId = useId();
  const [fill, setFill] = useState('');
  const [who, setWho] = useState(userName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (members.length === 0) {
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          💰
        </div>
        <h2>{t.deposits.emptyTitle}</h2>
        <p className="muted">{t.deposits.emptyHint}</p>
        <button type="button" className="btn primary" onClick={onEditMembers}>
          <Icon name="plus" /> {t.common.addMembers}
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
  // The deposits as typed so far (amounts that aren't numbers count as nothing). The fund card is
  // worked out from these, so it recalculates as you type instead of only after saving.
  const draftDeposits: Deposits = {
    holder: draft.holder,
    amounts: Object.fromEntries(
      rows.filter((r) => !r.bad && (r.value ?? 0) > 0).map((r) => [r.member.id, r.value as number]),
    ),
  };
  const summary = computeSplit(plans, members, draftDeposits);

  function edit(change: (d: Draft) => Draft) {
    setDraft(change);
    setDirty(true);
    setError(null);
  }

  function fillEveryone() {
    const value = parseCost(fill);
    if (value == null || value < 0) return setError(t.deposits.errorFill);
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
    if (bad) return setError(t.deposits.errorAmount(bad.member.name));
    if (!me) return setError(t.deposits.errorWho);
    setSaving(true);
    setUserName(me);
    const failure = await saveTrip(
      { ...trip, deposits: draftDeposits, updatedBy: me, updatedAt: new Date().toISOString() },
      false,
    );
    setSaving(false);
    if (failure) return setError(failure);
    setDirty(false);
    toast.success(t.deposits.savedToast);
  }

  const fund = summary.fund;
  const afterUnpaid = fund ? fund.left - summary.unpaid : 0;

  return (
    <div className="split">
      <section className="card">
        <header className="card-head">
          <div>
            <h3>{t.deposits.title}</h3>
            <p className="muted small">{t.deposits.intro}</p>
          </div>
        </header>

        <form className="form" onSubmit={save}>
          <div className="field-row deposit-settings">
            <div className="field">
              <span id={holderLabelId}>{t.deposits.holder}</span>
              <Select
                value={draft.holder}
                onChange={(holder) => edit((d) => ({ ...d, holder }))}
                labelledBy={holderLabelId}
                options={[
                  { value: '', label: t.deposits.notChosen, icon: <span className="avatar is-empty" aria-hidden="true" /> },
                  ...members.map((m) => ({ value: m.id, label: m.name, icon: <MemberAvatar member={m} size={22} /> })),
                ]}
              />
            </div>
            <div className="field">
              <span>{t.deposits.sameAmount}</span>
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
                  placeholder={t.deposits.fillPlaceholder}
                  aria-label={t.deposits.fillAria(config.currency)}
                  maxLength={20}
                />
                <button type="button" className="btn sm" onClick={fillEveryone} disabled={!fill.trim()}>
                  {t.deposits.fill}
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
                  {member.id === draft.holder && <span className="muted small">{t.deposits.holdsMoney}</span>}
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
                    {bad ? t.deposits.notANumber : value ? formatMoney(value) : ' '}
                  </small>
                </div>
              </li>
            ))}
          </ul>
          <div className="deposit-total">
            <span>{t.deposits.total}</span>
            <strong>{formatMoney(draftTotal)}</strong>
          </div>

          {!userName && (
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
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="form-actions">
            {dirty && (
              <button type="button" className="btn ghost" onClick={undo}>
                {t.deposits.undo}
              </button>
            )}
            <button type="submit" className="btn primary" disabled={!dirty || saving}>
              {saving ? t.common.saving : dirty ? t.deposits.saveButton : t.common.saved}
            </button>
          </div>
        </form>
      </section>

      {fund && (
        <section className="card">
          <header className="card-head">
            <div>
              <h3>{t.deposits.fundTitle}</h3>
              <p className="muted small">
                {fund.holder ? t.deposits.fundHolder(fund.holder.name) : t.deposits.fundNoHolder}
              </p>
              {dirty && <p className="muted small">{t.deposits.fundUnsaved}</p>}
            </div>
          </header>
          <div className="money-stats">
            <div>
              <span>{t.deposits.collected}</span>
              <strong>{formatMoney(fund.collected)}</strong>
            </div>
            <div>
              <span>{t.deposits.spent}</span>
              <strong>{formatMoney(fund.spent)}</strong>
            </div>
            <div>
              <span>{t.deposits.left}</span>
              <strong>{formatMoney(fund.left)}</strong>
            </div>
          </div>
          {summary.unpaid !== 0 && (
            <p className="muted small card-note">
              {t.deposits.unpaid(formatMoney(summary.unpaid))}{' '}
              {afterUnpaid >= 0
                ? t.deposits.unpaidLeftOver(formatMoney(afterUnpaid))
                : t.deposits.unpaidShort(formatMoney(-afterUnpaid))}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
