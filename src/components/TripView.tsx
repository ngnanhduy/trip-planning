import { useMemo, useState, type CSSProperties } from 'react';
import { comparePlans } from '../data/schema';
import { CATEGORIES, type CategoryId, type Plan } from '../data/types';
import { daysInRange, diffDays, formatDateRange, formatDay } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { navigate, tripPath, type TripTab } from '../lib/hooks';
import { useData } from '../state/DataContext';
import { useToast } from '../state/toast';
import { Icon } from './Icon';
import { PlanCard } from './PlanCard';
import { PlanForm } from './PlanForm';
import { DepositsView } from './DepositsView';
import { SplitView } from './SplitView';
import { TripForm } from './TripForm';
import { coverFor } from './TripList';

type PlanDialog = { plan?: Plan; date?: string } | null;

const sumCost = (plans: Plan[]) => plans.reduce((total, p) => total + (p.cost ?? 0), 0);

export function TripView({ id, tab }: { id: string; tab: TripTab }) {
  const { trips, plans, deleteTrip, deletePlan } = useData();
  const toast = useToast();
  const [filter, setFilter] = useState<CategoryId | 'all'>('all');
  const [planDialog, setPlanDialog] = useState<PlanDialog>(null);
  /** 'members' opens the trip form with the cursor in the members box. */
  const [editingTrip, setEditingTrip] = useState<false | 'trip' | 'members'>(false);

  const trip = trips.find((t) => t.id === id);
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
    return (
      <div className="empty">
        <div className="empty-emoji" aria-hidden="true">
          🗺️
        </div>
        <h2>Trip not found</h2>
        <p className="muted">It may have been deleted, or the link is incomplete.</p>
        <a className="btn primary" href="#/">
          See all trips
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
  for (const p of tripPlans) categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1);
  const total = sumCost(tripPlans);

  async function handleDeleteTrip() {
    if (!trip) return;
    const ok = window.confirm(
      `Delete "${trip.name}" and its ${tripPlans.length} plan(s) for everyone? This can't be undone.`,
    );
    if (!ok) return;
    navigate('/');
    const failure = await deleteTrip(trip.id);
    if (failure) toast.error(`Couldn't delete the trip: ${failure}`);
    else toast.success('Trip deleted');
  }

  async function handleDeletePlan(plan: Plan) {
    if (!window.confirm(`Delete "${plan.title}"?`)) return;
    const failure = await deletePlan(plan.id);
    if (failure) toast.error(`Couldn't delete: ${failure}`);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied. Send it to your friends!');
    } catch {
      window.prompt('Copy this link:', window.location.href);
    }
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
        <Icon name="back" size={16} /> All trips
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
            {tripDays.size > 0 && ` · ${tripDays.size} ${tripDays.size === 1 ? 'day' : 'days'}`}
          </p>
          {trip.description && <p className="hero-description">{trip.description}</p>}
        </div>
        <div className="hero-actions">
          <button type="button" className="btn glass" onClick={() => void copyLink()}>
            <Icon name="link" size={16} /> <span className="hide-sm">Share link</span>
          </button>
          <button type="button" className="btn glass" onClick={() => setEditingTrip('trip')} aria-label="Edit trip">
            <Icon name="edit" size={16} /> <span className="hide-sm">Edit</span>
          </button>
          <button type="button" className="btn glass" onClick={() => void handleDeleteTrip()} aria-label="Delete trip">
            <Icon name="trash" size={16} />
          </button>
        </div>
      </section>

      <section className="stats">
        <div className="stat">
          <Icon name="list" />
          <div>
            <strong>{tripPlans.length}</strong>
            <span>{tripPlans.length === 1 ? 'plan' : 'plans'}</span>
          </div>
        </div>
        <div className="stat">
          <Icon name="wallet" />
          <div>
            <strong>{formatMoney(total)}</strong>
            <span>estimated total</span>
          </div>
        </div>
        <div className="stat">
          <Icon name="users" />
          <div>
            <strong>{people.length}</strong>
            <span className="stat-names" title={people.join(', ')}>
              {people.length ? people.join(', ') : trip.members.length ? 'members' : 'contributors'}
            </span>
          </div>
        </div>
      </section>

      <nav className="tabs" aria-label="Trip sections">
        <a href={tripPath(trip.id)} className="tab" aria-current={tab === 'plans' ? 'page' : undefined}>
          <Icon name="calendar" size={16} /> Plans
        </a>
        <a href={tripPath(trip.id, 'deposits')} className="tab" aria-current={tab === 'deposits' ? 'page' : undefined}>
          <Icon name="wallet" size={16} /> Deposits
        </a>
        <a href={tripPath(trip.id, 'money')} className="tab" aria-current={tab === 'money' ? 'page' : undefined}>
          <Icon name="split" size={16} /> Split costs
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
            <div className="chip-group" role="group" aria-label="Filter by category">
              <button
                type="button"
                className={`chip ${filter === 'all' ? 'is-active' : ''}`}
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All <span className="chip-count">{tripPlans.length}</span>
              </button>
              {CATEGORIES.filter((c) => categoryCounts.has(c.id)).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${filter === c.id ? 'is-active' : ''}`}
                  aria-pressed={filter === c.id}
                  style={{ '--c': c.color } as CSSProperties}
                  onClick={() => setFilter(filter === c.id ? 'all' : c.id)}
                >
                  <span aria-hidden="true">{c.emoji}</span> {c.label} <span className="chip-count">{categoryCounts.get(c.id)}</span>
                </button>
              ))}
            </div>
            <button type="button" className="btn primary" onClick={() => setPlanDialog({})}>
              <Icon name="plus" /> Add plan
            </button>
          </div>
    
          {tripPlans.length === 0 && groups.days.length === 0 && (
            <div className="empty">
              <div className="empty-emoji" aria-hidden="true">
                ✨
              </div>
              <h2>No plans yet</h2>
              <p className="muted">Add the first idea: a place to see, food to try, or how to get there.</p>
              <button type="button" className="btn primary" onClick={() => setPlanDialog({})}>
                <Icon name="plus" /> Add plan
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
                        {tripDays.has(date) && <span className="day-number">Day {diffDays(trip.startDate, date) + 1}</span>}
                        {formatDay(date)}
                      </h3>
                      {subtotal > 0 && <span className="muted small">{formatMoney(subtotal)}</span>}
                    </div>
                    <button type="button" className="btn ghost sm" onClick={() => setPlanDialog({ date })}>
                      <Icon name="plus" size={16} /> Add
                    </button>
                  </header>
                  {dayPlans.length > 0 ? (
                    <div className="plan-list">{renderPlans(dayPlans)}</div>
                  ) : (
                    <button type="button" className="day-empty" onClick={() => setPlanDialog({ date })}>
                      Nothing planned yet. Add something.
                    </button>
                  )}
                </section>
              );
            })}
    
            {(groups.ideas.length > 0 || (filter === 'all' && tripPlans.length > 0)) && (
              <section className="day day-ideas">
                <header className="day-header">
                  <div>
                    <h3>
                      <Icon name="bulb" size={18} /> Ideas, no date yet
                    </h3>
                    {sumCost(groups.ideas) > 0 && <span className="muted small">{formatMoney(sumCost(groups.ideas))}</span>}
                  </div>
                  <button type="button" className="btn ghost sm" onClick={() => setPlanDialog({ date: '' })}>
                    <Icon name="plus" size={16} /> Add idea
                  </button>
                </header>
                {groups.ideas.length > 0 ? (
                  <div className="plan-list">{renderPlans(groups.ideas)}</div>
                ) : (
                  <button type="button" className="day-empty" onClick={() => setPlanDialog({ date: '' })}>
                    Not sure when yet? Drop the idea here.
                  </button>
                )}
              </section>
            )}
          </div>
        </>
      )}

      {planDialog && (
        <PlanForm trip={trip} plan={planDialog.plan} defaultDate={planDialog.date} onClose={() => setPlanDialog(null)} />
      )}
      {editingTrip && (
        <TripForm trip={trip} focusMembers={editingTrip === 'members'} onClose={() => setEditingTrip(false)} />
      )}
    </>
  );
}
