import { useMemo } from 'react';
import type { Plan, Trip } from '../data/types';
import { daysInRange, diffDays, formatDay } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { computeSplit, type SplitSummary } from '../lib/split';
import { useToast } from '../state/toast';
import { Icon } from './Icon';
import { MemberAvatar } from './MembersField';

interface SplitViewProps {
  trip: Trip;
  /** The trip's plans, sorted. */
  plans: Plan[];
  onEditMembers: () => void;
  onEditPlan: (plan: Plan) => void;
}

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
const planCount = (n: number) => `${n} ${n === 1 ? 'plan' : 'plans'}`;

function Balance({ value }: { value: number }) {
  if (value > 0) return <span className="balance is-positive">gets back {formatMoney(value)}</span>;
  if (value < 0) return <span className="balance is-negative">owes {formatMoney(-value)}</span>;
  return <span className="balance">even</span>;
}

/** Plain-text summary to paste into the group chat. */
function summaryText(trip: Trip, s: SplitSummary, link: string): string {
  const lines = [`💰 ${trip.name}: costs`, `Total ${formatMoney(s.total)} · ${people(s.people.length)}`, '', 'What each person pays:'];
  for (const p of s.people) {
    lines.push(`• ${p.member.name}: ${formatMoney(p.share)}${p.paid ? ` (paid ${formatMoney(p.paid)})` : ''}`);
  }
  lines.push('', 'Settle up:');
  if (s.paid === 0) lines.push('Nobody has paid for anything yet.');
  else if (s.transfers.length === 0) lines.push('Everyone is even.');
  for (const t of s.transfers) lines.push(`• ${t.from.name} → ${t.to.name}: ${formatMoney(t.amount)}`);
  if (s.unpaid !== 0) lines.push('', `Not paid yet: ${formatMoney(s.unpaid)} (${planCount(s.unpaidCount)})`);
  lines.push('', link);
  return lines.join('\n');
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or a page served over plain http.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function SplitView({ trip, plans, onEditMembers, onEditPlan }: SplitViewProps) {
  const toast = useToast();
  const { members } = trip;
  const summary = useMemo(() => computeSplit(plans, members), [plans, members]);
  const tripDays = useMemo(() => new Set(daysInRange(trip.startDate, trip.endDate)), [trip.startDate, trip.endDate]);

  if (members.length === 0) {
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          👥
        </div>
        <h2>Who's coming?</h2>
        <p className="muted">
          Add the people on this trip. Each plan's cost is then split between them, and you'll see how much everyone pays
          and who owes whom.
        </p>
        <button type="button" className="btn primary" onClick={onEditMembers}>
          <Icon name="plus" /> Add members
        </button>
      </div>
    );
  }

  const dayLabel = (date: string) =>
    !date ? 'Idea' : tripDays.has(date) ? `Day ${diffDays(trip.startDate, date) + 1}` : formatDay(date);

  async function copySummary() {
    const ok = await copyText(summaryText(trip, summary, window.location.href));
    if (ok) toast.success('Summary copied. Paste it in your group chat!');
    else toast.error("Couldn't copy. Your browser blocked it.");
  }

  return (
    <div className="split">
      <section className="card">
        <header className="card-head">
          <div>
            <h3>Members</h3>
            <p className="muted small">{people(members.length)}</p>
          </div>
          <div className="card-actions">
            <button type="button" className="btn sm" onClick={() => void copySummary()}>
              <Icon name="copy" size={16} /> <span className="hide-sm">Copy summary</span>
              <span className="show-sm">Copy</span>
            </button>
            <button type="button" className="btn sm" onClick={onEditMembers}>
              <Icon name="edit" size={16} /> Edit
            </button>
          </div>
        </header>
        <ul className="member-chips">
          {members.map((m) => (
            <li key={m.id}>
              <MemberAvatar member={m} size={22} /> {m.name}
            </li>
          ))}
        </ul>
      </section>

      <section className="money-stats" aria-label="Totals">
        <div>
          <span>Total costs</span>
          <strong>{formatMoney(summary.total)}</strong>
        </div>
        <div>
          <span>Paid so far</span>
          <strong>{formatMoney(summary.paid)}</strong>
        </div>
        <div>
          <span>Not paid yet</span>
          <strong>{formatMoney(summary.unpaid)}</strong>
        </div>
      </section>

      <section className="card">
        <header className="card-head">
          <div>
            <h3>What each person pays</h3>
            <p className="muted small">Their part of every plan with a cost, paid or not.</p>
          </div>
        </header>
        <ul className="people">
          {summary.people.map((p) => (
            <li key={p.member.id} className="person">
              <MemberAvatar member={p.member} size={34} />
              <div className="person-main">
                <strong>{p.member.name}</strong>
                <span className="muted small">
                  {p.paid ? `paid ${formatMoney(p.paid)}` : 'hasn’t paid for anything'}
                  {summary.paid > 0 && (
                    <>
                      {' · '}
                      <Balance value={p.balance} />
                    </>
                  )}
                </span>
              </div>
              <strong className="person-share">{formatMoney(p.share)}</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <header className="card-head">
          <div>
            <h3>Settle up</h3>
            <p className="muted small">The fewest payments to make everyone even, counting what's been paid so far.</p>
          </div>
        </header>
        {summary.paid === 0 ? (
          <p className="card-empty">
            Nobody has paid for anything yet. When someone pays, edit that plan and choose <b>Paid by</b>.
          </p>
        ) : summary.transfers.length === 0 ? (
          <p className="card-empty">Everyone is even. 🎉</p>
        ) : (
          <ul className="transfers">
            {summary.transfers.map((t) => (
              <li key={`${t.from.id}-${t.to.id}`} className="transfer">
                <span className="transfer-who">
                  <MemberAvatar member={t.from} size={24} />
                  <b>{t.from.name}</b>
                  <span className="transfer-arrow" aria-label="pays">
                    →
                  </span>
                  <MemberAvatar member={t.to} size={24} />
                  <b>{t.to.name}</b>
                </span>
                <strong className="transfer-amount">{formatMoney(t.amount)}</strong>
              </li>
            ))}
          </ul>
        )}
        {summary.paid !== 0 && summary.unpaid !== 0 && (
          <p className="muted small card-note">
            {formatMoney(summary.unpaid)} ({planCount(summary.unpaidCount)}) isn't paid yet, so it's not in this list.
          </p>
        )}
      </section>

      <section className="card">
        <header className="card-head">
          <div>
            <h3>Expenses</h3>
            <p className="muted small">
              {summary.expenses.length
                ? `${planCount(summary.expenses.length)} with a cost. Tap one to change who paid or who shares it.`
                : 'No plan has a cost yet.'}
            </p>
          </div>
        </header>
        {summary.expenses.length > 0 && (
          <ul className="expenses">
            {summary.expenses.map((e) => (
              <li key={e.plan.id}>
                <button type="button" className="expense" onClick={() => onEditPlan(e.plan)}>
                  <span className="expense-main">
                    <span className="expense-title">
                      <span className="muted">{dayLabel(e.plan.date)} · </span>
                      {e.plan.title}
                    </span>
                    <span className="expense-meta">
                      {e.payer ? (
                        <span className="expense-paid">
                          <Icon name="check" size={13} /> {e.payer.name} paid
                        </span>
                      ) : (
                        <span className="expense-unpaid">Not paid yet</span>
                      )}
                      <span>
                        {e.everyone ? `Everyone (${e.participants.length})` : e.participants.map((m) => m.name).join(', ')}
                      </span>
                      {e.participants.length > 1 && <span>{formatMoney(e.amount / e.participants.length)} each</span>}
                    </span>
                  </span>
                  <strong className="expense-amount">{formatMoney(e.amount)}</strong>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
