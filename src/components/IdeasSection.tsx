import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { sameName, type Plan, type Trip } from '../data/types';
import { useI18n } from '../i18n';
import { daysInRange, diffDays, formatDay } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { useData } from '../state/DataContext';
import { useToast } from '../state/toast';
import { useUserName } from '../state/userName';
import { Icon } from './Icon';
import { NameDialog } from './NameDialog';
import { Pagination } from './Pagination';
import { PlanCard } from './PlanCard';
import { Popover } from './Popover';

/** Ideas per page. The cards sit two to a row on wide screens, so keep it even. */
export const IDEAS_PER_PAGE = 6;

/** Newest first, so an idea you just added is at the top of page 1. */
const newestFirst = (a: Plan, b: Plan) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);

type IdeaSort = 'newest' | 'votes';
const SORTS: readonly IdeaSort[] = ['newest', 'votes'];

interface IdeasSectionProps {
  trip: Trip;
  /** The trip's plans without a date (already filtered by category). */
  ideas: Plan[];
  /** How many plans each date has, shown when picking a day for an idea. */
  dayCounts: Map<string, number>;
  /** 1-based; past the last page means the last page. */
  page: number;
  onPageChange: (page: number) => void;
  onAdd: () => void;
  /** Opens the plan form, with `date` picked in it when given. */
  onEdit: (plan: Plan, date?: string) => void;
  onDelete: (plan: Plan) => void;
}

export function IdeasSection({ trip, ideas, dayCounts, page, onPageChange, onAdd, onEdit, onDelete }: IdeasSectionProps) {
  const { t } = useI18n();
  const { savePlan, votes, setVote } = useData();
  const [userName] = useUserName();
  const toast = useToast();
  const sectionRef = useRef<HTMLElement>(null);
  const [sort, setSort] = useState<IdeaSort>('newest');
  /** The idea someone tried to vote for before setting their name. */
  const [askingNameFor, setAskingNameFor] = useState<Plan | null>(null);
  /** Ideas with a vote being saved: one save at a time, so a double click can't reach the server out of order. */
  const voting = useRef(new Set<string>());

  /** Who wants to go to each idea: each person once, in the order they voted. */
  const votersByPlan = useMemo(() => {
    const ids = new Set(ideas.map((p) => p.id));
    const map = new Map<string, string[]>();
    for (const v of [...votes].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      if (!ids.has(v.planId)) continue;
      const names = map.get(v.planId) ?? [];
      if (!names.some((name) => sameName(name, v.voter))) names.push(v.voter);
      map.set(v.planId, names);
    }
    return map;
  }, [ideas, votes]);

  const sorted = useMemo(() => {
    const count = (p: Plan) => votersByPlan.get(p.id)?.length ?? 0;
    return [...ideas].sort((a, b) => (sort === 'votes' ? count(b) - count(a) : 0) || newestFirst(a, b));
  }, [ideas, sort, votersByPlan]);
  const days = useMemo(() => daysInRange(trip.startDate, trip.endDate), [trip.startDate, trip.endDate]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / IDEAS_PER_PAGE));
  // Deleting or scheduling the last idea on the last page leaves that page empty: show the one before.
  const current = Math.min(Math.max(page, 1), pageCount);
  const shown = sorted.slice((current - 1) * IDEAS_PER_PAGE, current * IDEAS_PER_PAGE);
  const total = sorted.reduce((sum, p) => sum + (p.cost ?? 0), 0);
  const dayLabel = (date: string) => t.common.dayN(diffDays(trip.startDate, date) + 1);

  function goToPage(next: number) {
    onPageChange(next);
    // Paging from the bottom of a long page: bring the top of the list back into view.
    const section = sectionRef.current;
    if (!section) return;
    const offset = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
    if (section.getBoundingClientRect().top < offset) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  async function moveToDay(plan: Plan, date: string) {
    const me = userName.trim();
    // Changes are signed with your name: without one, open the form (with the day picked) so you can add it.
    if (!me) return onEdit(plan, date);
    const failure = await savePlan({ ...plan, date, updatedBy: me, updatedAt: new Date().toISOString() }, false);
    if (failure) toast.error(t.ideas.moveFailed(failure));
    else toast.success(t.ideas.moved(plan.title, dayLabel(date)));
  }

  function changeSort(next: IdeaSort) {
    setSort(next);
    onPageChange(1);
  }

  async function vote(plan: Plan, on: boolean, name = userName.trim()) {
    // A vote is someone's name: without one, ask for it first (the vote is cast once it's saved).
    if (!name) return setAskingNameFor(plan);
    if (voting.current.has(plan.id)) return;
    voting.current.add(plan.id);
    const failure = await setVote(plan.id, name, on);
    voting.current.delete(plan.id);
    if (failure) toast.error(t.ideas.voteFailed(failure));
  }

  return (
    <section ref={sectionRef} className="day day-ideas">
      <header className="day-header">
        <div>
          <h3>
            <Icon name="bulb" size={18} /> {t.trip.ideas}
            {sorted.length > 0 && <span className="count-pill">{sorted.length}</span>}
          </h3>
          {total > 0 && <span className="muted small">{formatMoney(total)}</span>}
        </div>
        <button type="button" className="btn ghost sm" onClick={onAdd}>
          <Icon name="plus" size={16} /> {t.trip.addIdea}
        </button>
      </header>

      {sorted.length > 0 ? (
        <>
          <div className="ideas-bar">
            <div className="chip-group" role="group" aria-label={t.ideas.sortLabel}>
              {SORTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${sort === s ? 'is-active' : ''}`}
                  aria-pressed={sort === s}
                  onClick={() => changeSort(s)}
                >
                  {s === 'votes' && <Icon name="heart" size={13} />}
                  {s === 'newest' ? t.ideas.sortNewest : t.ideas.sortVotes}
                </button>
              ))}
            </div>
            <p className="muted small">{days.length > 0 ? t.ideas.hintWithDays : t.ideas.hint}</p>
          </div>
          <div className="idea-grid">
            {shown.map((p) => (
              <PlanCard
                key={p.id}
                idea
                plan={p}
                destination={trip.destination}
                members={trip.members}
                onEdit={() => onEdit(p)}
                onDelete={() => onDelete(p)}
                footer={
                  <VoteRow
                    plan={p}
                    voters={votersByPlan.get(p.id) ?? []}
                    me={userName}
                    onVote={(on) => void vote(p, on)}
                  />
                }
                actions={
                  days.length > 0 && (
                    <PickDayButton
                      plan={p}
                      days={days}
                      dayCounts={dayCounts}
                      dayLabel={dayLabel}
                      onPick={(date) => void moveToDay(p, date)}
                    />
                  )
                }
              />
            ))}
          </div>
          <Pagination
            page={current}
            pageCount={pageCount}
            total={sorted.length}
            pageSize={IDEAS_PER_PAGE}
            onChange={goToPage}
            label={t.ideas.pagesLabel}
          />
        </>
      ) : (
        <button type="button" className="day-empty" onClick={onAdd}>
          {t.trip.ideasEmpty}
        </button>
      )}

      {askingNameFor && (
        <NameDialog
          hint={t.ideas.voteNameHint}
          onClose={() => setAskingNameFor(null)}
          onSaved={(name) => {
            const voters = votersByPlan.get(askingNameFor.id) ?? [];
            if (!voters.some((v) => sameName(v, name))) void vote(askingNameFor, true, name);
          }}
        />
      )}
    </section>
  );
}

interface VoteRowProps {
  plan: Plan;
  /** Everyone who wants to go, each once. */
  voters: string[];
  /** This visitor's name ('' if not set). */
  me: string;
  onVote: (on: boolean) => void;
}

/** "Want to go" heart with the vote count, and who voted. */
function VoteRow({ plan, voters, me, onVote }: VoteRowProps) {
  const { t } = useI18n();
  const mine = me.trim() !== '' && voters.some((v) => sameName(v, me));
  const names = voters.join(', ');

  return (
    <div className="vote-row">
      <button
        type="button"
        className={`vote-btn ${mine ? 'is-on' : ''}`}
        aria-pressed={mine}
        aria-label={t.ideas.voteAria(plan.title, voters.length)}
        title={mine ? t.ideas.unvote : t.ideas.vote}
        onClick={() => onVote(!mine)}
      >
        <Icon name="heart" size={15} />
        <span>{t.ideas.wantToGo}</span>
        {voters.length > 0 && <span className="vote-count">{voters.length}</span>}
      </button>
      {names && (
        <span className="vote-names" title={names}>
          {names}
        </span>
      )}
    </div>
  );
}

interface PickDayButtonProps {
  plan: Plan;
  /** The trip's days, in order. */
  days: string[];
  dayCounts: Map<string, number>;
  dayLabel: (date: string) => string;
  onPick: (date: string) => void;
}

/** A calendar button that opens a menu of the trip's days; picking one gives the idea that date. */
function PickDayButton({ plan, days, dayCounts, dayLabel, onPick }: PickDayButtonProps) {
  const { t } = useI18n();
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const focus = (i: number) => {
      e.preventDefault();
      items[(i + items.length) % items.length]?.focus();
    };
    switch (e.key) {
      case 'ArrowDown':
        return focus(index + 1);
      case 'ArrowUp':
        return focus(index - 1);
      case 'Home':
        return focus(0);
      case 'End':
        return focus(items.length - 1);
      case 'Escape':
      case 'Tab':
        e.preventDefault();
        return close();
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`icon-btn ${open ? 'is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t.ideas.pickDayAria(plan.title)}
        title={t.ideas.pickDay}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="calendarPlus" size={16} />
      </button>
      {open && (
        <Popover
          anchorRef={buttonRef}
          popoverRef={menuRef}
          onDismiss={() => setOpen(false)}
          id={menuId}
          role="menu"
          aria-label={t.ideas.pickDayAria(plan.title)}
          className="listbox day-menu"
          onKeyDown={onKeyDown}
        >
          <p className="day-menu-title" aria-hidden="true">
            {t.ideas.pickDay}
          </p>
          {days.map((date) => {
            const count = dayCounts.get(date) ?? 0;
            return (
              <button
                key={date}
                type="button"
                role="menuitem"
                className="option"
                onClick={() => {
                  setOpen(false);
                  onPick(date);
                }}
              >
                <span className="option-icon">
                  <Icon name="calendar" size={16} />
                </span>
                <span className="option-label">
                  {dayLabel(date)} <span className="muted">· {formatDay(date)}</span>
                </span>
                <span className="option-hint">{count > 0 ? t.common.plans(count) : t.ideas.free}</span>
              </button>
            );
          })}
        </Popover>
      )}
    </>
  );
}
