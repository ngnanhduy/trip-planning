import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { config } from '../config';
import { backend } from '../data';
import {
  emptyTables,
  planToRow,
  rowToPlan,
  rowToTrip,
  rowToVote,
  serializeFlag,
  tripToRow,
  voteToRow,
  type Tables,
} from '../data/schema';
import { sameName, type Plan, type Trip, type Vote } from '../data/types';
import { errorMessage, newId } from '../lib/format';

interface Snapshot {
  trips: Trip[];
  plans: Plan[];
  votes: Vote[];
}

const toSnapshot = (tables: Tables): Snapshot => ({
  trips: tables.Trips.map(rowToTrip).filter((t) => t.id),
  plans: tables.Plans.map(rowToPlan).filter((p) => p.id && p.tripId),
  votes: tables.Votes.map(rowToVote).filter((v) => v.id && v.planId && v.voter),
});

// ── Last visit's data ───────────────────────────────────────────────────────
// With the database, the data of the last sync is kept in this browser and shown at once on the next
// visit, while the first sync runs. (Demo mode needs none: its data is in this browser anyway.)

const CACHE_KEY = 'tripPlanner.lastSync.v1';

/** The cached tables as JSON (the same text a sync compares, see `refresh`), and what they show. */
function readCache(): { key: string; snapshot: Snapshot } | null {
  if (backend.mode !== 'api') return null;
  try {
    const key = localStorage.getItem(CACHE_KEY);
    if (!key) return null;
    const snapshot = toSnapshot({ ...emptyTables(), ...(JSON.parse(key) as Partial<Tables>) });
    return snapshot.trips.length ? { key, snapshot } : null;
  } catch {
    return null; // unreadable: wait for the sync
  }
}

function writeCache(key: string): void {
  if (backend.mode !== 'api') return;
  try {
    localStorage.setItem(CACHE_KEY, key);
  } catch {
    /* storage full or off: the next visit just waits for the sync */
  }
}

interface DataContextValue extends Snapshot {
  /** There is data to show (from a sync, or from the last visit while the first sync runs). */
  loaded: boolean;
  /** The data is the last visit's, and this visit's first sync hasn't finished yet. */
  fromCache: boolean;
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

interface SyncStatus {
  syncing: boolean;
  /** Last sync error (null when the last sync worked). */
  error: string | null;
  lastSynced: number | null;
  refresh: () => Promise<void>;
}

// Two contexts: the sync status changes on every poll, the data only when something changed. Only the
// few components showing the status re-render on each poll.
const DataContext = createContext<DataContextValue | null>(null);
const SyncContext = createContext<SyncStatus | null>(null);

const upsert = <T extends { id: string }>(list: T[], item: T, isNew: boolean) =>
  isNew ? [...list, item] : list.map((x) => (x.id === item.id ? item : x));

export function DataProvider({ children }: { children: ReactNode }) {
  const [cached] = useState(readCache);
  const [snapshot, setSnapshot] = useState<Snapshot>(() => cached?.snapshot ?? { trips: [], plans: [], votes: [] });
  const [loaded, setLoaded] = useState(cached != null);
  const [fromCache, setFromCache] = useState(cached != null);
  const [error, setError] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const [syncCount, setSyncCount] = useState(0);

  // Bumped by every local change. A read that started before a change is discarded,
  // so polling never overwrites an optimistic update with stale data.
  const writeSeq = useRef(0);
  const pendingWrites = useRef(0);
  /** The tables (as JSON) that `snapshot` shows. null after a local change: the next read is applied in any case. */
  const shownKey = useRef<string | null>(cached?.key ?? null);

  const refresh = useCallback(async () => {
    const seqAtStart = writeSeq.current;
    setSyncCount((n) => n + 1);
    try {
      const tables = await backend.readAll();
      if (seqAtStart !== writeSeq.current || pendingWrites.current > 0) return;
      const key = JSON.stringify(tables);
      // Most polls find nothing new: keep the same objects then, so nothing re-renders.
      if (key !== shownKey.current) {
        shownKey.current = key;
        setSnapshot(toSnapshot(tables));
        writeCache(key);
      }
      setLoaded(true);
      setError(null);
      setLastSynced(Date.now());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setFromCache(false);
      setSyncCount((n) => n - 1);
    }
  }, []);

  const mutate = useCallback(
    async (optimistic: (s: Snapshot) => Snapshot, operation: () => Promise<void>): Promise<string | null> => {
      writeSeq.current++;
      pendingWrites.current++;
      // The snapshot no longer matches any read: apply the next one even if the server didn't change
      // (that's how a failed write is rolled back).
      shownKey.current = null;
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

  const status = useMemo<SyncStatus>(
    () => ({ syncing: syncCount > 0, error, lastSynced, refresh }),
    [syncCount, error, lastSynced, refresh],
  );

  const value = useMemo<DataContextValue>(
    () => ({
      ...snapshot,
      loaded,
      fromCache,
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
    [snapshot, loaded, fromCache, mutate],
  );

  return (
    <DataContext.Provider value={value}>
      <SyncContext.Provider value={status}>{children}</SyncContext.Provider>
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside <DataProvider>');
  return ctx;
}

/** Whether a sync is running, how the last one went, and a way to start one. */
export function useSyncStatus(): SyncStatus {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSyncStatus must be used inside <DataProvider>');
  return ctx;
}
