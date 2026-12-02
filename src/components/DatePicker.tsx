import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { intlLocale, useI18n } from '../i18n';
import { addDays, parseISODate, toISODate, todayISO } from '../lib/dates';
import { Icon } from './Icon';
import { Popover } from './Popover';

/** First day of the week as Date.getDay() counts (0 = Sunday); Monday when the browser doesn't say. */
function firstDayOfWeek(locale: string): number {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    return ((info.getWeekInfo?.() ?? info.weekInfo)?.firstDay ?? 1) % 7;
  } catch {
    return 1;
  }
}

interface CalendarLocale {
  /** In the box: "Fri, Dec 18, 2026". */
  box: Intl.DateTimeFormat;
  /** Read out for each day: "Friday, December 18, 2026". */
  full: Intl.DateTimeFormat;
  month: Intl.DateTimeFormat;
  weekStart: number;
  /** Column headers, from the first day of the week. */
  weekdays: { narrow: string; long: string }[];
}

const calendarLocales = new Map<string, CalendarLocale>();

/** Formats and week layout for the app's current language, made once per language. */
function calendarLocale(): CalendarLocale {
  const locale = intlLocale();
  let c = calendarLocales.get(locale);
  if (!c) {
    const weekStart = firstDayOfWeek(locale);
    const narrow = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    const long = new Intl.DateTimeFormat(locale, { weekday: 'long' });
    c = {
      box: new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
      full: new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
      month: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
      weekStart,
      // 4 Jan 2026 was a Sunday.
      weekdays: Array.from({ length: 7 }, (_, i) => {
        const d = new Date(2026, 0, 4 + ((weekStart + i) % 7));
        return { narrow: narrow.format(d), long: long.format(d) };
      }),
    };
    calendarLocales.set(locale, c);
  }
  return c;
}

const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;
/** Column of a date in its week row (0–6). */
const columnOf = (iso: string, weekStart: number) => ((parseISODate(iso)?.getDay() ?? 0) - weekStart + 7) % 7;

/** Same day `n` months later, or the month's last day when it's shorter (31 Jan + 1 → 28 Feb). */
function addMonths(iso: string, n: number): string {
  const d = parseISODate(iso);
  if (!d) return iso;
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return toISODate(target);
}

/** Six full weeks around the month, so the calendar keeps the same height from month to month. */
function monthWeeks(month: string, weekStart: number): string[][] {
  const first = addDays(month, -columnOf(month, weekStart));
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
}

interface DatePickerProps {
  /** YYYY-MM-DD, or '' for no date. */
  value: string;
  onChange: (value: string) => void;
  /** id of the element that names the field. */
  labelledBy?: string;
  placeholder?: string;
  /** Earliest date that can be picked. */
  min?: string;
  /** Month to open on while there's no date yet. */
  defaultDate?: string;
  /** Offer a way to remove the date. */
  clearable?: boolean;
  /** Shade a date range; this picker sets its `editing` end, and hovering previews the new range. */
  range?: { start: string; end: string; editing: 'start' | 'end' };
}

/** A date box that opens a calendar. */
export function DatePicker({
  value,
  onChange,
  labelledBy,
  placeholder,
  min,
  defaultDate,
  clearable = false,
  range,
}: DatePickerProps) {
  const { t } = useI18n();
  const id = useId();
  const titleId = `${id}-title`;
  const valueId = `${id}-value`;
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /** The day the keyboard is on; the calendar shows its month. */
  const [focus, setFocus] = useState('');
  const [hover, setHover] = useState('');
  /** Move keyboard focus to `focus` after the next render. */
  const moveFocus = useRef(false);
  const cal = calendarLocale();
  const today = todayISO();
  const valueDate = parseISODate(value);
  const blocked = (d: string) => Boolean(min && d < min);

  useLayoutEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    popRef.current?.querySelector<HTMLElement>(`[data-date="${focus}"]`)?.focus({ preventScroll: true });
  }, [open, focus]);

  function openCalendar() {
    let start = valueDate ? value : defaultDate && parseISODate(defaultDate) ? defaultDate : today;
    if (min && start < min) start = min;
    setFocus(start);
    moveFocus.current = true;
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    setHover('');
    if (returnFocus) triggerRef.current?.focus();
  }

  function pick(date: string) {
    if (blocked(date)) return;
    if (date !== value) onChange(date);
    close(true);
  }

  function moveTo(date: string, withKeyboard: boolean) {
    moveFocus.current = withKeyboard;
    setFocus(date);
  }

  function onGridKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    let next: string;
    switch (e.key) {
      case 'ArrowLeft':
        next = addDays(focus, -1);
        break;
      case 'ArrowRight':
        next = addDays(focus, 1);
        break;
      case 'ArrowUp':
        next = addDays(focus, -7);
        break;
      case 'ArrowDown':
        next = addDays(focus, 7);
        break;
      case 'Home':
        next = addDays(focus, -columnOf(focus, cal.weekStart));
        break;
      case 'End':
        next = addDays(focus, 6 - columnOf(focus, cal.weekStart));
        break;
      case 'PageUp':
      case 'PageDown':
        next = addMonths(focus, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1));
        break;
      default:
        return;
    }
    e.preventDefault();
    moveTo(next, true);
  }

  function onPopoverKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault(); // close only the calendar, not the dialog it's in
      close(true);
    } else if (e.key === 'Tab') {
      const stops = [...(popRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])].filter(
        (el) => el.tabIndex >= 0,
      );
      if (document.activeElement !== (e.shiftKey ? stops[0] : stops[stops.length - 1])) return;
      // Tabbing out of the calendar: back to the date box, and on from there as usual.
      if (e.shiftKey) e.preventDefault();
      close(true);
    }
  }

  // The shaded range, with the hovered day standing in for the end this picker sets.
  let from = range?.start ?? '';
  let to = range?.end ?? '';
  if (range && hover) {
    if (range.editing === 'end' && from && hover >= from) to = hover;
    if (range.editing === 'start' && to && hover <= to) from = hover;
  }
  const hasRange = Boolean(from && to && from < to);
  /** The other end of the range, ringed so it's easy to see where the trip starts (or ends). */
  const otherEnd = range ? (range.editing === 'end' ? range.start : range.end) : '';
  const month = monthOf(focus || today);

  return (
    <div ref={anchorRef} className={`picker ${clearable && value ? 'has-clear' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`control picker-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={[labelledBy, valueId].filter(Boolean).join(' ')}
        onClick={() => (open ? close(false) : openCalendar())}
      >
        <Icon name="calendar" size={16} className="picker-icon" />
        <span id={valueId} className={`picker-value ${valueDate ? '' : 'is-placeholder'}`}>
          {valueDate ? cal.box.format(valueDate) : value || placeholder || t.pickers.pickDate}
        </span>
        <Icon name="chevronDown" size={16} className="picker-chevron" />
      </button>
      {clearable && value && (
        <button
          type="button"
          className="picker-clear"
          tabIndex={-1}
          onClick={() => onChange('')}
          aria-label={t.pickers.clearDate}
          title={t.pickers.clear}
        >
          <Icon name="x" size={14} />
        </button>
      )}

      {open && (
        <Popover
          anchorRef={anchorRef}
          popoverRef={popRef}
          onDismiss={() => close(false)}
          role="dialog"
          aria-labelledby={titleId}
          className="calendar"
          onKeyDown={onPopoverKeyDown}
        >
          <div className="cal-head">
            <button
              type="button"
              className="icon-btn"
              onClick={() => moveTo(addMonths(focus, -1), false)}
              aria-label={t.pickers.previousMonth}
            >
              <Icon name="chevronLeft" />
            </button>
            <h2 id={titleId} className="cal-title" aria-live="polite">
              {cal.month.format(parseISODate(month)!)}
            </h2>
            <button
              type="button"
              className="icon-btn"
              onClick={() => moveTo(addMonths(focus, 1), false)}
              aria-label={t.pickers.nextMonth}
            >
              <Icon name="chevronRight" />
            </button>
          </div>

          <div role="grid" aria-labelledby={titleId} onKeyDown={onGridKeyDown} onMouseLeave={() => setHover('')}>
            <div role="row" className="cal-row">
              {cal.weekdays.map((w) => (
                <span key={w.long} role="columnheader" aria-label={w.long} className="cal-weekday">
                  {w.narrow}
                </span>
              ))}
            </div>
            {monthWeeks(month, cal.weekStart).map((week) => (
              <div key={week[0]} role="row" className="cal-row">
                {week.map((d) => {
                  const cell = [
                    'cal-cell',
                    hasRange && d >= from && d <= to && 'in-range',
                    hasRange && d === from && 'range-start',
                    hasRange && d === to && 'range-end',
                  ];
                  const day = [
                    'cal-day',
                    d.slice(0, 7) !== month.slice(0, 7) && 'is-outside',
                    d === today && 'is-today',
                    d === otherEnd && 'is-other-end',
                  ];
                  return (
                    <div key={d} role="gridcell" aria-selected={d === value} className={cell.filter(Boolean).join(' ')}>
                      <button
                        type="button"
                        data-date={d}
                        tabIndex={d === focus ? 0 : -1}
                        className={day.filter(Boolean).join(' ')}
                        aria-label={cal.full.format(parseISODate(d)!)}
                        aria-current={d === today ? 'date' : undefined}
                        aria-disabled={blocked(d) || undefined}
                        onClick={() => pick(d)}
                        onMouseEnter={() => setHover(d)}
                        onFocus={() => setHover(d)}
                      >
                        {Number(d.slice(8))}
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="cal-foot">
            <button type="button" className="btn ghost sm" onClick={() => pick(today)} disabled={blocked(today)}>
              {t.pickers.today}
            </button>
            {clearable && value && (
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  onChange('');
                  close(true);
                }}
              >
                {t.pickers.clear}
              </button>
            )}
          </div>
        </Popover>
      )}
    </div>
  );
}
