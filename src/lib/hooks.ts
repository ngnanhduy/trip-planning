import { useEffect, useState } from 'react';

export type TripTab = 'plans' | 'deposits' | 'money';
const TABS: readonly string[] = ['plans', 'deposits', 'money'];
export type Route = { name: 'home' } | { name: 'trip'; id: string; tab: TripTab };

function parseHash(hash: string): Route {
  const match = /^#\/trip\/([^/?#]+)(?:\/([^/?#]+))?/.exec(hash);
  if (!match) return { name: 'home' };
  const tab = (TABS.includes(match[2]) ? match[2] : 'plans') as TripTab;
  return { name: 'trip', id: decodeURIComponent(match[1]), tab };
}

/** Switching tabs within a trip keeps the scroll position; opening another page starts at the top. */
const pageOf = (route: Route) => (route.name === 'trip' ? `trip/${route.id}` : route.name);

/** Hash-based routing (#/trip/abc, #/trip/abc/money) so links work on any static host. */
export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    let page = pageOf(parseHash(window.location.hash));
    const onChange = () => {
      const next = parseHash(window.location.hash);
      if (pageOf(next) !== page) window.scrollTo(0, 0);
      page = pageOf(next);
      setRoute(next);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(path: string): void {
  window.location.hash = path;
}

export function tripPath(id: string, tab: TripTab = 'plans'): string {
  return `#/trip/${encodeURIComponent(id)}${tab === 'plans' ? '' : `/${tab}`}`;
}

/** Re-renders every `intervalMs`, for "synced 2 min ago" labels. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
