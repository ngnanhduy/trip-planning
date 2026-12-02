import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { config } from '../config';
import { backend } from '../data';
import { planToRow, rowToPlan, rowToTrip, rowToVote, serializeFlag, tripToRow, voteToRow } from '../data/schema';
import { sameName, type Plan, type Trip, type Vote } from '../data/types';
import { errorMessage, newId } from '../lib/format';

interface Snapshot {
  trips: Trip[];
  plans: Plan[];
  votes: Vote[];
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
  /** Ticks a plan off (or back on). Saves only that field, so it can't undo someone else's recent edit. */
  setPlanVisited: (id: string, visited: boolean) => Promise<string | null>;
  /** Adds or takes back `voter`'s vote for a plan. */
  setVote: (planId: string, voter: string, on: boolean) => Promise<string | null>;
}

const DataContext = createContext<DataContextValue | null>(null);

const upsert = <T extends { id: string }>(list: T[], item: T, isNew: boolean) =>
  isNew ? [...list, item] : list.map((x) => (x.id === item.id ? item : x));

export function DataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>({ trips: [], plans: [], votes: [] });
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
        votes: tables.Votes.map(rowToVote).filter((v) => v.id && v.planId && v.voter),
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
          (s) => ({
            trips: s.trips.filter((t) => t.id !== id),
            plans: s.plans.filter((p) => p.tripId !== id),
            votes: s.votes.filter((v) => s.plans.some((p) => p.id === v.planId && p.tripId !== id)),
          }),
          () => backend.remove('Trips', [id]),
        ),
      savePlan: (plan, isNew) =>
        mutate(
          (s) => ({ ...s, plans: upsert(s.plans, plan, isNew) }),
          () => (isNew ? backend.insert('Plans', planToRow(plan)) : backend.update('Plans', planToRow(plan))),
        ),
      deletePlan: (id) =>
        mutate(
          (s) => ({ ...s, plans: s.plans.filter((p) => p.id !== id), votes: s.votes.filter((v) => v.planId !== id) }),
          () => backend.remove('Plans', [id]),
        ),
      setPlanVisited: (id, visited) =>
        mutate(
          (s) => ({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...p, visited } : p)) }),
          () => backend.update('Plans', { id, visited: serializeFlag(visited) }),
        ),
      setVote: (planId, voter, on) => {
        if (on) {
          const vote: Vote = { id: newId('v_'), planId, voter: voter.trim(), createdAt: new Date().toISOString() };
          return mutate(
            (s) => ({ ...s, votes: [...s.votes, vote] }),
            () => backend.insert('Votes', voteToRow(vote)),
          );
        }
        // Every vote this person has on the plan (two tabs voting at once can leave two).
        const mine = (v: Vote) => v.planId === planId && sameName(v.voter, voter);
        const ids = snapshot.votes.filter(mine).map((v) => v.id);
        return mutate(
          (s) => ({ ...s, votes: s.votes.filter((v) => !mine(v)) }),
          () => (ids.length ? backend.remove('Votes', ids) : Promise.resolve()),
        );
      },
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
