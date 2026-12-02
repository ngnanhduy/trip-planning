import { useMemo, useState } from 'react';
import type { Trip } from '../data/types';
import { useI18n, type Messages } from '../i18n';
import { diffDays, formatDateRange, todayISO } from '../lib/dates';
import { navigate, tripPath } from '../lib/hooks';
import { useData } from '../state/DataContext';
import { Icon } from './Icon';
import { TripForm } from './TripForm';

const COVERS = [
  'linear-gradient(135deg, #2f6f4f 0%, #7fa98f 100%)',
  'linear-gradient(135deg, #5b5f97 0%, #b8a1d9 100%)',
  'linear-gradient(135deg, #b5446e 0%, #f0a6c1 100%)',
  'linear-gradient(135deg, #2c6e8f 0%, #8fc1d4 100%)',
  'linear-gradient(135deg, #c8553d 0%, #f2a65a 100%)',
];

export function coverFor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return COVERS[Math.abs(hash) % COVERS.length];
}

function countdown(trip: Trip, today: string, t: Messages['tripList']): string | null {
  if (!trip.startDate) return null;
  const end = trip.endDate || trip.startDate;
  if (today < trip.startDate) {
    const days = diffDays(today, trip.startDate);
    return days === 1 ? t.tomorrow : t.inDays(days);
  }
  if (today <= end) return t.now;
  return null;
}

function TripCard({ trip, planCount, today }: { trip: Trip; planCount: number; today: string }) {
  const { t } = useI18n();
  const badge = countdown(trip, today, t.tripList);
  return (
    <a className="trip-card" href={tripPath(trip.id)}>
      <div className="trip-card-cover" style={{ background: coverFor(trip.id) }}>
        {badge && <span className="pill">{badge}</span>}
        {trip.destination && (
          <span className="trip-card-destination">
            <Icon name="pin" size={14} /> {trip.destination}
          </span>
        )}
      </div>
      <div className="trip-card-body">
        <h3>{trip.name}</h3>
        <p className="muted with-icon">
          <Icon name="calendar" size={15} /> {formatDateRange(trip.startDate, trip.endDate)}
        </p>
        <p className="muted with-icon">
          <Icon name="list" size={15} /> {t.common.plans(planCount)}
        </p>
        {trip.members.length > 0 && (
          <p className="muted with-icon" title={trip.members.map((m) => m.name).join(', ')}>
            <Icon name="users" size={15} /> {t.common.members(trip.members.length)}
          </p>
        )}
      </div>
    </a>
  );
}

export function TripList() {
  const { t } = useI18n();
  const { trips, plans } = useData();
  const [creating, setCreating] = useState(false);
  const today = todayISO();

  const planCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of plans) counts.set(p.tripId, (counts.get(p.tripId) ?? 0) + 1);
    return counts;
  }, [plans]);

  const { upcoming, past } = useMemo(() => {
    const isPast = (t: Trip) => {
      const end = t.endDate || t.startDate;
      return Boolean(end) && end < today;
    };
    const byStart = (a: Trip, b: Trip) =>
      (a.startDate || '9999').localeCompare(b.startDate || '9999') || a.name.localeCompare(b.name);
    return {
      upcoming: trips.filter((t) => !isPast(t)).sort(byStart),
      past: trips.filter(isPast).sort((a, b) => byStart(b, a)),
    };
  }, [trips, today]);

  return (
    <>
      <section className="page-head">
        <div>
          <h1>{t.tripList.title}</h1>
          <p className="muted">{t.tripList.intro}</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setCreating(true)}>
          <Icon name="plus" /> {t.tripList.newTrip}
        </button>
      </section>

      {trips.length === 0 ? (
        <div className="empty">
          <div className="empty-emoji" aria-hidden="true">
            🧳
          </div>
          <h2>{t.tripList.empty}</h2>
          <p className="muted">{t.tripList.emptyHint}</p>
          <button type="button" className="btn primary" onClick={() => setCreating(true)}>
            <Icon name="plus" /> {t.tripList.newTrip}
          </button>
        </div>
      ) : (
        <div className="trip-grid">
          {upcoming.map((t) => (
            <TripCard key={t.id} trip={t} planCount={planCounts.get(t.id) ?? 0} today={today} />
          ))}
        </div>
      )}

      {past.length > 0 && (
        <>
          <h2 className="section-title">{t.tripList.past}</h2>
          <div className="trip-grid is-past">
            {past.map((t) => (
              <TripCard key={t.id} trip={t} planCount={planCounts.get(t.id) ?? 0} today={today} />
            ))}
          </div>
        </>
      )}

      {creating && <TripForm onClose={() => setCreating(false)} onSaved={(t) => navigate(tripPath(t.id).slice(1))} />}
    </>
  );
}
