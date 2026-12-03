import { useMemo, useState, type CSSProperties } from 'react';
import { comparePlans } from '../data/schema';
import { CATEGORIES, type CategoryId, type Plan } from '../data/types';
import { useI18n } from '../i18n';
import { copyText } from '../lib/clipboard';
import { daysInRange, diffDays, formatDateRange, formatDay } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { navigate, tripPath, type TripTab } from '../lib/hooks';
import { useConfirm } from '../state/confirm';
import { useData } from '../state/DataContext';
import { useToast } from '../state/toast';
import { Icon } from './Icon';
import { Loading } from './Loading';
import { PlanCard } from './PlanCard';
import { PlanForm } from './PlanForm';
import { DepositsView } from './DepositsView';
import { IdeasSection } from './IdeasSection';
import { SplitView } from './SplitView';
import { TripForm } from './TripForm';
import { coverFor } from './TripList';

type PlanDialog = { plan?: Plan; date?: string } | null;

const sumCost = (plans: Plan[]) => plans.reduce((total, p) => total + (p.cost ?? 0), 0);

export function TripView({ id, tab }: { id: string; tab: TripTab }) {
  const { t } = useI18n();
  const { trips, plans, fromCache, deleteTrip, deletePlan } = useData();
  const toast = useToast();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<CategoryId | 'all'>('all');
  const [ideasPage, setIdeasPage] = useState(1);
  const [planDialog, setPlanDialog] = useState<PlanDialog>(null);
  /** 'members' opens the trip form with the cursor in the members box. */
  const [editingTrip, setEditingTrip] = useState<false | 'trip' | 'members'>(false);

  const trip = trips.find((x) => x.id === id);
  const tripPlans = useMemo(() => plans.filter((p) => p.tripId === id).sort(comparePlans), [plans, id]);

  const groups = useMemo(() => {
    if (!trip) return { days: [] as { date: string; plans: Plan[] }[], ideas: [] as Plan[] };
    const visible = filter === 'all' ? tripPlans : tripPlans.filter((p) => p.category === filter);
    const dates = new Set(daysInRange(trip.startDate, trip.endDate));
    for (const p of tripPlans) if (p.date) dates.add(p.date);
    const days = [...dates].sort().map((date) => ({ date, plans: visible.filter((p) => p.date === date) }));
    return {
      days: filter === 'all' ? days : days.filter((d) => d.plans.length > 0),
      ideas: visible.filter((p) => !p.date),
    };
  }, [trip, tripPlans, filter]);

  if (!trip) {
    // Not in the last visit's data, e.g. a trip made since then: wait for the sync before saying it's gone.
    if (fromCache) return <Loading />;
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          🗺️
        </div>
        <h2>{t.trip.notFound}</h2>
        <p className="muted">{t.trip.notFoundHint}</p>
        <a className="btn primary" href="#/">
          {t.trip.seeAll}
        </a>
      </div>
    );
  }

  const tripDays = new Set(daysInRange(trip.startDate, trip.endDate));
  // Show the trip's members once they're set; until then, everyone who has added or edited plans.
  const people = trip.members.length
    ? trip.members.map((m) => m.name)
    : [...new Set(tripPlans.flatMap((p) => [p.createdBy, p.updatedBy]).concat(trip.createdBy))].filter(Boolean);
  const categoryCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  for (const p of tripPlans) {
    categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1);
    if (p.date) dayCounts.set(p.date, (dayCounts.get(p.date) ?? 0) + 1);
  }
  const total = sumCost(tripPlans);
  // Only plans on a day can be ticked off (ideas have no checkbox).
  const visitedCount = tripPlans.filter((p) => p.date && p.visited).length;

  /** A different filter shows a different list of ideas: start it at page 1. */
  function changeFilter(next: CategoryId | 'all') {
    setFilter(next);
    setIdeasPage(1);
  }

  async function handleDeleteTrip() {
    if (!trip) return;
    const ok = await confirm({
      title: t.trip.deleteTitle,
      message: t.trip.deleteMessage(trip.name, tripPlans.length),
      confirmLabel: t.trip.deleteTrip,
      danger: true,
    });
    if (!ok) return;
    navigate('/');
    const failure = await deleteTrip(trip.id);
    if (failure) toast.error(t.trip.deleteFailed(failure));
    else toast.success(t.trip.deleted);
  }

  async function handleDeletePlan(plan: Plan) {
    const ok = await confirm({
      title: t.trip.deletePlanTitle,
      message: t.trip.deletePlanMessage(plan.title),
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!ok) return;
    const failure = await deletePlan(plan.id);
    if (failure) toast.error(t.trip.deletePlanFailed(failure));
  }

  async function copyLink() {
    if (await copyText(window.location.href)) toast.success(t.trip.linkCopied);
    else toast.error(t.trip.copyFailed);
  }

  const renderPlans = (list: Plan[]) =>
    list.map((p) => (
      <PlanCard
        key={p.id}
        plan={p}
        destination={trip.destination}
        members={trip.members}
        onEdit={() => setPlanDialog({ plan: p })}
        onDelete={() => void handleDeletePlan(p)}
      />
    ));

  return (
    <>
      <a href="#/" className="back-link">
        <Icon name="back" size={16} /> {t.trip.back}
      </a>

      <section className="hero" style={{ background: coverFor(trip.id) }}>
        <div className="hero-text">
          {trip.destination && (
            <p className="hero-destination">
              <Icon name="pin" size={15} /> {trip.destination}
            </p>
          )}
          <h1>{trip.name}</h1>
          <p className="hero-dates">
            <Icon name="calendar" size={15} /> {formatDateRange(trip.startDate, trip.endDate)}
            {tripDays.size > 0 && ` · ${t.common.days(tripDays.size)}`}
          </p>
          {trip.description && <p className="hero-description">{trip.description}</p>}
        </div>
        <div className="hero-actions">
          <button type="button" className="btn glass" onClick={() => void copyLink()}>
            <Icon name="link" size={16} /> <span className="hide-sm">{t.trip.shareLink}</span>
          </button>
          <button type="button" className="btn glass" onClick={() => setEditingTrip('trip')} aria-label={t.trip.editTrip}>
            <Icon name="edit" size={16} /> <span className="hide-sm">{t.common.edit}</span>
          </button>
          <button type="button" className="btn glass" onClick={() => void handleDeleteTrip()} aria-label={t.trip.deleteTrip}>
            <Icon name="trash" size={16} />
          </button>
        </div>
      </section>

      <section className="stats">
        <div className="stat">
          <Icon name="list" />
          <div>
            <strong>{tripPlans.length}</strong>
            <span>
              {t.common.planWord(tripPlans.length)}
              {visitedCount > 0 && ` · ${t.trip.visitedCount(visitedCount)}`}
            </span>
          </div>
        </div>
        <div className="stat">
          <Icon name="wallet" />
          <div>
            <strong>{formatMoney(total)}</strong>
            <span>{t.trip.estimatedTotal}</span>
          </div>
        </div>
        <div className="stat">
          <Icon name="users" />
          <div>
            <strong>{people.length}</strong>
            <span className="stat-names" title={people.join(', ')}>
              {people.length ? people.join(', ') : trip.members.length ? t.trip.membersWord : t.trip.contributorsWord}
            </span>
          </div>
        </div>
      </section>

      <nav className="tabs" aria-label={t.trip.sections}>
        <a href={tripPath(trip.id)} className="tab" aria-current={tab === 'plans' ? 'page' : undefined}>
          <Icon name="calendar" size={16} /> {t.trip.tabPlans}
        </a>
        <a href={tripPath(trip.id, 'deposits')} className="tab" aria-current={tab === 'deposits' ? 'page' : undefined}>
          <Icon name="wallet" size={16} /> {t.trip.tabDeposits}
        </a>
        <a href={tripPath(trip.id, 'money')} className="tab" aria-current={tab === 'money' ? 'page' : undefined}>
          <Icon name="split" size={16} /> {t.trip.tabSplit}
        </a>
      </nav>

      {tab === 'deposits' ? (
        <DepositsView trip={trip} plans={tripPlans} onEditMembers={() => setEditingTrip('members')} />
      ) : tab === 'money' ? (
        <SplitView
          trip={trip}
          plans={tripPlans}
          onEditMembers={() => setEditingTrip('members')}
          onEditPlan={(plan) => setPlanDialog({ plan })}
        />
      ) : (
        <>
          <div className="toolbar">
            <div className="chip-group" role="group" aria-label={t.trip.filterByCategory}>
              <button
                type="button"
                className={`chip ${filter === 'all' ? 'is-active' : ''}`}
                aria-pressed={filter === 'all'}
                onClick={() => changeFilter('all')}
              >
                {t.trip.all} <span className="chip-count">{tripPlans.length}</span>
              </button>
              {CATEGORIES.filter((c) => categoryCounts.has(c.id)).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${filter === c.id ? 'is-active' : ''}`}
                  aria-pressed={filter === c.id}
                  style={{ '--c': c.color } as CSSProperties}
                  onClick={() => changeFilter(filter === c.id ? 'all' : c.id)}
                >
                  <span aria-hidden="true">{c.emoji}</span> {t.categories[c.id]}{' '}
                  <span className="chip-count">{categoryCounts.get(c.id)}</span>
                </button>
              ))}
            </div>
            <button type="button" className="btn primary" onClick={() => setPlanDialog({})}>
              <Icon name="plus" /> {t.trip.addPlan}
            </button>
          </div>

          {tripPlans.length === 0 && groups.days.length === 0 && (
            <div className="empty">
              <div className="empty-emoji" aria-hidden="true">
                ✨
              </div>
              <h2>{t.trip.noPlans}</h2>
              <p className="muted">{t.trip.noPlansHint}</p>
              <button type="button" className="btn primary" onClick={() => setPlanDialog({})}>
                <Icon name="plus" /> {t.trip.addPlan}
              </button>
            </div>
          )}

          <div className="days">
            {groups.days.map(({ date, plans: dayPlans }) => {
              const subtotal = sumCost(dayPlans);
              return (
                <section key={date} className="day">
                  <header className="day-header">
                    <div>
                      <h3>
                        {tripDays.has(date) && (
                          <span className="day-number">{t.common.dayN(diffDays(trip.startDate, date) + 1)}</span>
                        )}
                        {formatDay(date)}
                      </h3>
                      {subtotal > 0 && <span className="muted small">{formatMoney(subtotal)}</span>}
                    </div>
                    <button type="button" className="btn ghost sm" onClick={() => setPlanDialog({ date })}>
                      <Icon name="plus" size={16} /> {t.common.add}
                    </button>
                  </header>
                  {dayPlans.length > 0 ? (
                    <div className="plan-list">{renderPlans(dayPlans)}</div>
                  ) : (
                    <button type="button" className="day-empty" onClick={() => setPlanDialog({ date })}>
                      {t.trip.dayEmpty}
                    </button>
                  )}
                </section>
              );
            })}

            {(groups.ideas.length > 0 || (filter === 'all' && tripPlans.length > 0)) && (
              <IdeasSection
                trip={trip}
                ideas={groups.ideas}
                dayCounts={dayCounts}
                page={ideasPage}
                onPageChange={setIdeasPage}
                onAdd={() => setPlanDialog({ date: '' })}
                onEdit={(plan, date) => setPlanDialog({ plan, date })}
                onDelete={(plan) => void handleDeletePlan(plan)}
              />
            )}
          </div>
        </>
      )}

      {planDialog && (
        <PlanForm
          trip={trip}
          plan={planDialog.plan}
          defaultDate={planDialog.date}
          onClose={() => setPlanDialog(null)}
          // A new idea goes to the top of the list: show page 1 so you see it.
          onSaved={(saved, isNew) => isNew && !saved.date && setIdeasPage(1)}
        />
      )}
      {editingTrip && (
        <TripForm trip={trip} focusMembers={editingTrip === 'members'} onClose={() => setEditingTrip(false)} />
      )}
    </>
  );
}
