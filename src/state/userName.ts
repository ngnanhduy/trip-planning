import { useSyncExternalStore } from 'react';

const KEY = 'tripPlanner.userName';
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function setUserName(name: string): void {
  try {
    localStorage.setItem(KEY, name.trim());
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** The visitor's display name, remembered in this browser. Used for "added by". */
export function useUserName(): [string, (name: string) => void] {
  return [useSyncExternalStore(subscribe, read), setUserName];
}
