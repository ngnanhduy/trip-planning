import { intlLocale, messages } from '../i18n';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

/** Parses YYYY-MM-DD as a local date (no timezone shift). */
export function parseISODate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Turns a stored date (e.g. "12/18/2026" if someone typed it by hand) into YYYY-MM-DD. */
export function normalizeDate(value: string): string {
  const v = value.trim();
  if (!v) return '';
  if (parseISODate(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : toISODate(d);
}

/** Normalizes "8:30", "08:30:00" or "8:30 PM" to HH:mm. */
export function normalizeTime(value: string): string {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i.exec(value.trim());
  if (!m) return '';
  let h = Number(m[1]);
  const min = Number(m[2]);
  const suffix = m[3]?.toLowerCase().replace(/\./g, '');
  if (suffix === 'pm' && h < 12) h += 12;
  if (suffix === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return '';
  return `${pad(h)}:${pad(min)}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  if (!d) return '';
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

const MAX_TRIP_DAYS = 60;

/** Every date from start to end (inclusive). Empty when the range is missing, reversed or very long. */
export function daysInRange(start: string, end: string): string[] {
  if (!parseISODate(start)) return [];
  const last = parseISODate(end) ? end : start;
  const count = diffDays(start, last) + 1;
  if (count < 1 || count > MAX_TRIP_DAYS) return [];
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** Date formatters for the current language ("Wed, Dec 2" / "T4, 2 thg 12"), made once per language. */
const formats = new Map<string, { day: Intl.DateTimeFormat; dayYear: Intl.DateTimeFormat }>();

function dateFormats() {
  const locale = intlLocale();
  let f = formats.get(locale);
  if (!f) {
    f = {
      day: new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' }),
      dayYear: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }),
    };
    formats.set(locale, f);
  }
  return f;
}

export function formatDay(iso: string): string {
  const d = parseISODate(iso);
  return d ? dateFormats().day.format(d) : iso;
}

export function formatDateRange(start: string, end: string): string {
  const a = parseISODate(start);
  const b = parseISODate(end);
  const { day, dayYear } = dateFormats();
  if (!a && !b) return messages().time.datesNotSet;
  if (a && (!b || start === end)) return dayYear.format(a);
  if (!a && b) return messages().time.until(dayYear.format(b));
  return `${day.format(a!)} – ${dayYear.format(b!)}`;
}
