import { useSyncExternalStore } from 'react';
import { en, type Messages } from './en';
import { vi } from './vi';

export type { Messages };
export type Locale = 'vi' | 'en';

export const DEFAULT_LOCALE: Locale = 'vi';

/** Languages offered in the header picker, in menu order. `intl` is used to format dates and money. */
export const LOCALES: readonly { id: Locale; short: string; name: string; intl: string }[] = [
  { id: 'vi', short: 'VI', name: 'Tiếng Việt', intl: 'vi-VN' },
  { id: 'en', short: 'EN', name: 'English', intl: 'en-US' },
];

const MESSAGES: Record<Locale, Messages> = { vi, en };
const KEY = 'tripPlanner.locale';
const listeners = new Set<() => void>();

const isLocale = (value: unknown): value is Locale => LOCALES.some((l) => l.id === value);

/** The language picked in this browser, or Vietnamese. */
function readStored(): Locale {
  try {
    const value = localStorage.getItem(KEY);
    return isLocale(value) ? value : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

let current = readStored();

function apply(locale: Locale): void {
  current = locale;
  document.documentElement.lang = locale;
  listeners.forEach((l) => l());
}

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale): void {
  if (locale === current) return;
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    /* ignore: the choice just isn't remembered */
  }
  apply(locale);
}

/** Messages in the current language, for code outside components (formatting, error messages). */
export function messages(): Messages {
  return MESSAGES[current];
}

/** BCP 47 tag of the current language, for Intl (dates, numbers, money). */
export function intlLocale(): string {
  return LOCALES.find((l) => l.id === current)?.intl ?? 'vi-VN';
}

// Another tab switched language.
window.addEventListener('storage', (e) => {
  if (e.key === KEY && readStored() !== current) apply(readStored());
});
document.documentElement.lang = current;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current language and its messages. Components using it re-render when the language changes. */
export function useI18n(): { t: Messages; locale: Locale; setLocale: (locale: Locale) => void } {
  const locale = useSyncExternalStore(subscribe, getLocale);
  return { t: MESSAGES[locale], locale, setLocale };
}
