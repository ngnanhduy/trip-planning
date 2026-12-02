import { useMemo } from 'react';
import type { Member, Plan, Trip } from '../data/types';
import { useI18n, type Messages } from '../i18n';
import { copyText } from '../lib/clipboard';
import { daysInRange, diffDays, formatDay } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { computeSplit, isFund, type FundSummary, type SplitSummary } from '../lib/split';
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

function Balance({ value }: { value: number }) {
  const { t } = useI18n();
  if (value > 0) return <span className="balance is-positive">{t.split.getsBack(formatMoney(value))}</span>;
  if (value < 0) return <span className="balance is-negative">{t.split.owes(formatMoney(-value))}</span>;
  return <span className="balance">{t.split.even}</span>;
}

const partyName = (m: Member, fund: FundSummary | null, t: Messages) =>
  isFund(m) ? t.split.fund(fund?.holder?.name ?? null) : m.name;

/** "deposit ₫2,000,000 · paid ₫400,000" (parts that are zero are left out). */
const contributions = (p: SplitSummary['people'][number], fund: FundSummary | null, t: Messages) =>
  [
    fund ? (p.deposit ? t.split.deposit(formatMoney(p.deposit)) : t.split.noDeposit) : '',
    p.paid ? t.split.paid(formatMoney(p.paid)) : '',
  ]
    .filter(Boolean)
    .join(' · ');

/** Plain-text summary to paste into the group chat. */
function summaryText(trip: Trip, s: SplitSummary, link: string, t: Messages): string {
  const { fund } = s;
  const text = t.split.summary;
  const lines = [text.title(trip.name), text.total(formatMoney(s.total), t.common.people(s.people.length))];
  if (fund) {
    lines.push(
      text.fund(
        formatMoney(fund.collected),
        fund.holder?.name ?? null,
        formatMoney(fund.spent),
        formatMoney(fund.left),
      ),
    );
  }
  lines.push('', text.eachPays);
  for (const p of s.people) {
    const extra = contributions(p, fund, t);
    lines.push(`• ${p.member.name}: ${formatMoney(p.share)}${extra ? ` (${extra})` : ''}`);
  }
  lines.push('', text.settleUp);
  if (!fund && s.paid === 0) lines.push(text.nobodyPaid);
  else if (s.transfers.length === 0) lines.push(text.allEven);
  for (const tr of s.transfers) {
    lines.push(`• ${partyName(tr.from, fund, t)} → ${partyName(tr.to, fund, t)}: ${formatMoney(tr.amount)}`);
  }
  if (s.unpaid !== 0) {
    lines.push('', text.unpaid(formatMoney(s.unpaid), t.common.plans(s.unpaidCount), Boolean(fund)));
  }
  lines.push('', link);
  return lines.join('\n');
}

export function SplitView({ trip, plans, onEditMembers, onEditPlan }: SplitViewProps) {
  const { t } = useI18n();
  const toast = useToast();
  const { members } = trip;
  const summary = useMemo(() => computeSplit(plans, members, trip.deposits), [plans, members, trip.deposits]);
  const { fund } = summary;
  const tripDays = useMemo(() => new Set(daysInRange(trip.startDate, trip.endDate)), [trip.startDate, trip.endDate]);

  if (members.length === 0) {
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          👥
        </div>
        <h2>{t.split.emptyTitle}</h2>
        <p className="muted">{t.split.emptyHint}</p>
        <button type="button" className="btn primary" onClick={onEditMembers}>
          <Icon name="plus" /> {t.common.addMembers}
        </button>
      </div>
    );
  }

  const dayLabel = (date: string) =>
    !date ? t.split.idea : tripDays.has(date) ? t.common.dayN(diffDays(trip.startDate, date) + 1) : formatDay(date);

  async function copySummary() {
    const ok = await copyText(summaryText(trip, summary, window.location.href, t));
    if (ok) toast.success(t.split.copied);
    else toast.error(t.split.copyFailed);
  }

  return (
    <div className="split">
      <section className="card">
        <header className="card-head">
          <div>
            <h3>{t.split.members}</h3>
            <p className="muted small">{t.common.people(members.length)}</p>
          </div>
          <div className="card-actions">
            <button type="button" className="btn sm" onClick={() => void copySummary()}>
              <Icon name="copy" size={16} /> <span className="hide-sm">{t.split.copySummary}</span>
              <span className="show-sm">{t.split.copy}</span>
            </button>
            <button type="button" className="btn sm" onClick={onEditMembers}>
              <Icon name="edit" size={16} /> {t.common.edit}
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

      <section className="money-stats" aria-label={t.split.totals}>
        <div>
          <span>{t.split.totalCosts}</span>
          <strong>{formatMoney(summary.total)}</strong>
        </div>
        {fund && (
          <div>
            <span>{t.split.deposits}</span>
            <strong>{formatMoney(fund.collected)}</strong>
          </div>
        )}
        <div>
          <span>{t.split.paidSoFar}</span>
          <strong>{formatMoney(summary.paid)}</strong>
        </div>
        <div>
          <span>{t.split.notPaidYet}</span>
          <strong>{formatMoney(summary.unpaid)}</strong>
        </div>
      </section>

      <section className="card">
        <header className="card-head">
          <div>
            <h3>{t.split.eachPays}</h3>
            <p className="muted small">{t.split.eachPaysHint}</p>
          </div>
        </header>
        <ul className="people">
          {summary.people.map((p) => (
            <li key={p.member.id} className="person">
              <MemberAvatar member={p.member} size={34} />
              <div className="person-main">
                <strong>{p.member.name}</strong>
                <span className="muted small">
                  {contributions(p, fund, t) || t.split.nothingPaid}
                  {(fund || summary.paid > 0) && (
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
            <h3>{t.split.settleUp}</h3>
            <p className="muted small">
              {fund ? t.split.settleWithFund(fund.holder?.name ?? null) : t.split.settleFewest}
            </p>
          </div>
        </header>
        {!fund && summary.paid === 0 ? (
          <p className="card-empty">{t.split.nobodyPaid}</p>
        ) : summary.transfers.length === 0 ? (
          <p className="card-empty">{t.split.allEven}</p>
        ) : (
          <ul className="transfers">
            {summary.transfers.map((tr) => (
              <li key={`${tr.from.id}-${tr.to.id}`} className="transfer">
                <span className="transfer-who">
                  <MemberAvatar member={tr.from} size={24} />
                  <b>{partyName(tr.from, fund, t)}</b>
                  <span className="transfer-arrow" aria-label={t.split.pays}>
                    →
                  </span>
                  <MemberAvatar member={tr.to} size={24} />
                  <b>{partyName(tr.to, fund, t)}</b>
                </span>
                <strong className="transfer-amount">{formatMoney(tr.amount)}</strong>
              </li>
            ))}
          </ul>
        )}
        {summary.unpaid !== 0 && (fund || summary.paid !== 0) && (
          <p className="muted small card-note">
            {fund
              ? t.split.unpaidIncluded(formatMoney(summary.unpaid), t.common.plans(summary.unpaidCount))
              : t.split.unpaidExcluded(formatMoney(summary.unpaid), t.common.plans(summary.unpaidCount))}
          </p>
        )}
        {fund && !fund.holder && <p className="muted small card-note">{t.split.chooseHolder}</p>}
      </section>

      <section className="card">
        <header className="card-head">
          <div>
            <h3>{t.split.expenses}</h3>
            <p className="muted small">
              {summary.expenses.length
                ? t.split.expensesHint(t.common.plans(summary.expenses.length))
                : t.split.noExpenses}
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
                          <Icon name="check" size={13} />{' '}
                          {isFund(e.payer) ? t.split.paidFromFund : t.split.personPaid(e.payer.name)}
                        </span>
                      ) : (
                        <span className="expense-unpaid">{t.split.notPaidYet}</span>
                      )}
                      <span>
                        {e.everyone
                          ? t.split.everyoneCount(e.participants.length)
                          : e.participants.map((m) => m.name).join(', ')}
                      </span>
                      {e.participants.length > 1 && (
                        <span>{t.split.each(formatMoney(e.amount / e.participants.length))}</span>
                      )}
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
