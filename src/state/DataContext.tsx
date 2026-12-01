import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { config } from '../config';
import { backend } from '../data';
import { planToRow, rowToPlan, rowToTrip, tripToRow } from '../data/schema';
import type { Plan, Trip } from '../data/types';
import { errorMessage } from '../lib/format';

interface Snapshot {
  trips: Trip[];
  plans: Plan[];
}

interface DataContextValue extends Snapshot {
  loaded: boolean;
  syncing: boolean;
  /** Last sync error (null when the last sync worked). */
  error: string | null;
  lastSynced: number | null;
  refresh: () => Promise<void>;
  /** Each mutation resolves to an error message, or null on success. */
  saveTrip: (trip: Trip, isNew: boolean) => Promise<string | null>;
  deleteTrip: (id: string) => Promise<string | null>;
  savePlan: (plan: Plan, isNew: boolean) => Promise<string | null>;
  deletePlan: (id: string) => Promise<string | null>;
}

const DataContext = createContext<DataContextValue | null>(null);

const upsert = <T extends { id: string }>(list: T[], item: T, isNew: boolean) =>
  isNew ? [...list, item] : list.map((x) => (x.id === item.id ? item : x));

export function DataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>({ trips: [], plans: [] });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const [syncCount, setSyncCount] = useState(0);

  // Bumped by every local change. A read that started before a change is discarded,
  // so polling never overwrites an optimistic update with stale data.
  const writeSeq = useRef(0);
  const pendingWrites = useRef(0);

  const refresh = useCallback(async () => {
    const seqAtStart = writeSeq.current;
    setSyncCount((n) => n + 1);
    try {
      const tables = await backend.readAll();
      if (seqAtStart !== writeSeq.current || pendingWrites.current > 0) return;
      setSnapshot({
        trips: tables.Trips.map(rowToTrip).filter((t) => t.id),
        plans: tables.Plans.map(rowToPlan).filter((p) => p.id && p.tripId),
      });
      setLoaded(true);
      setError(null);
      setLastSynced(Date.now());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSyncCount((n) => n - 1);
    }
  }, []);

  const mutate = useCallback(
    async (optimistic: (s: Snapshot) => Snapshot, operation: () => Promise<void>): Promise<string | null> => {
      writeSeq.current++;
      pendingWrites.current++;
      setSnapshot(optimistic);
      try {
        await operation();
        return null;
      } catch (err) {
        return errorMessage(err);
      } finally {
        pendingWrites.current--;
        // Re-read everything: picks up others' changes and rolls back a failed write.
        if (pendingWrites.current === 0) void refresh();
      }
    },
    [refresh],
  );

  // Initial load + polling while the tab is visible.
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, config.refreshSeconds * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const value = useMemo<DataContextValue>(
    () => ({
      ...snapshot,
      loaded,
      syncing: syncCount > 0,
      error,
      lastSynced,
      refresh,
      saveTrip: (trip, isNew) =>
        mutate(
          (s) => ({ ...s, trips: upsert(s.trips, trip, isNew) }),
          () => (isNew ? backend.insert('Trips', tripToRow(trip)) : backend.update('Trips', tripToRow(trip))),
        ),
      deleteTrip: (id) =>
        mutate(
          (s) => ({ trips: s.trips.filter((t) => t.id !== id), plans: s.plans.filter((p) => p.tripId !== id) }),
          () => backend.remove('Trips', [id]),
        ),
      savePlan: (plan, isNew) =>
        mutate(
          (s) => ({ ...s, plans: upsert(s.plans, plan, isNew) }),
          () => (isNew ? backend.insert('Plans', planToRow(plan)) : backend.update('Plans', planToRow(plan))),
        ),
      deletePlan: (id) =>
        mutate(
          (s) => ({ ...s, plans: s.plans.filter((p) => p.id !== id) }),
          () => backend.remove('Plans', [id]),
        ),
    }),
    [snapshot, loaded, syncCount, error, lastSynced, refresh, mutate],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside <DataProvider>');
  return ctx;
}
