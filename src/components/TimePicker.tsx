import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { Popover, useKeepInView } from './Popover';

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
/** Minutes offered in the picker. A time typed with other minutes (08:17) adds its own to the column. */
const MINUTE_STEP = 5;
const MINUTES = Array.from({ length: 60 / MINUTE_STEP }, (_, i) => i * MINUTE_STEP);
/** While no time is set, the hour column opens at 08, and a minute picked first goes with it. */
const DEFAULT_HOUR = 8;
/** Rows to jump with Page Up / Page Down. */
const PAGE = 6;
/** Phones and tablets: tapping the box opens just the picker, without the on-screen keyboard. */
const TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/**
 * Reads a typed time: "8", "830", "8:30", "8h30", "20.15", "8pm", "8:30 a.m." → "HH:mm".
 * '' for an empty box, null when it isn't a time.
 */
export function parseTimeInput(text: string): string | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/([ap])\.?m?\.?$/, '$1m');
  if (!t) return '';
  const m = /^(\d{1,2})(?:[:h.g]?(\d{2})|[:h.g])?(am|pm)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    if (m[3] === 'pm' && h < 12) h += 12;
    if (m[3] === 'am' && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** "08:30" → [8, 30]; null for no time. */
function splitTime(time: string): [number, number] | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

interface TimePickerProps {
  /** HH:mm, or '' for no time. */
  value: string;
  onChange: (value: string) => void;
  /** id of the element that names the field. */
  labelledBy?: string;
  placeholder?: string;
}

type Column = 'hour' | 'minute';

/** A time box: type a time, or pick the hour and the minutes in the two columns that open under it. */
export function TimePicker({ value, onChange, labelledBy, placeholder }: TimePickerProps) {
  const { t } = useI18n();
  const id = useId();
  const dialogId = `${id}-picker`;
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLDivElement>(null);
  const minuteRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(value);
  const [typing, setTyping] = useState(false);
  const [open, setOpen] = useState(false);
  /** The keyboard highlight in each column (also what the columns scroll to). */
  const [activeHour, setActiveHour] = useState(DEFAULT_HOUR);
  const [activeMinute, setActiveMinute] = useState(0);
  /** Column to move keyboard focus to after the next render. */
  const focusNext = useRef<Column | null>(null);

  // Outside the box being typed in, show the saved time (it may also change from outside).
  if (!typing && text !== value) setText(value);

  const parts = splitTime(value);
  const minutes = parts && !MINUTES.includes(parts[1]) ? [...MINUTES, parts[1]].sort((a, b) => a - b) : MINUTES;
  useKeepInView(hourRef, open, activeHour);
  useKeepInView(minuteRef, open, minutes.indexOf(activeMinute));

  useLayoutEffect(() => {
    if (!focusNext.current) return;
    (focusNext.current === 'hour' ? hourRef : minuteRef).current?.focus({ preventScroll: true });
    focusNext.current = null;
  });

  function show(focusColumn: boolean) {
    setActiveHour(parts ? parts[0] : DEFAULT_HOUR);
    setActiveMinute(parts ? parts[1] : 0);
    setOpen(true);
    if (focusColumn) focusNext.current = 'hour';
  }

  function close(focusInput: boolean) {
    setOpen(false);
    if (focusInput) inputRef.current?.focus();
  }

  function commit(h: number, m: number) {
    const time = `${pad(h)}:${pad(m)}`;
    if (time !== value) onChange(time);
    setText(time);
    setActiveHour(h);
    setActiveMinute(m);
  }

  /** Picking the hour keeps the picker open for the minutes. */
  function pickHour(h: number, withKeyboard: boolean) {
    commit(h, parts ? parts[1] : 0);
    if (withKeyboard) minuteRef.current?.focus({ preventScroll: true });
  }

  /** Picking the minutes finishes the time. */
  function pickMinute(m: number) {
    commit(parts ? parts[0] : activeHour, m);
    close(true);
  }

  function type(next: string) {
    setText(next);
    setTyping(true);
    const time = parseTimeInput(next);
    if (time !== null) {
      // Saved as you type, so pressing Enter to submit the form already has it.
      if (time !== value) onChange(time);
      const p = splitTime(time);
      if (p) {
        setActiveHour(p[0]);
        setActiveMinute(p[1]);
      }
    }
    setOpen(true);
  }

  /** Tidies what was typed ("8h30" → "08:30"), or puts back the saved time if it isn't one. */
  const tidy = () => setText(parseTimeInput(text) ?? value);

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) hourRef.current?.focus();
      else show(true);
    } else if (e.key === 'Enter' && open) {
      e.preventDefault(); // close the picker; with it closed, Enter submits the form
      close(false);
      tidy();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault(); // close only the picker, not the dialog it's in
      close(false);
    }
  }

  function onColumnKeyDown(e: KeyboardEvent<HTMLDivElement>, column: Column) {
    const list = column === 'hour' ? HOURS : minutes;
    const index = Math.max(0, list.indexOf(column === 'hour' ? activeHour : activeMinute));
    const move = (i: number) => {
      e.preventDefault();
      const next = list[Math.max(0, Math.min(list.length - 1, i))];
      if (column === 'hour') setActiveHour(next);
      else setActiveMinute(next);
    };
    switch (e.key) {
      case 'ArrowDown':
        return move(index + 1);
      case 'ArrowUp':
        return move(index - 1);
      case 'PageDown':
        return move(index + PAGE);
      case 'PageUp':
        return move(index - PAGE);
      case 'Home':
        return move(0);
      case 'End':
        return move(list.length - 1);
      case 'ArrowRight':
      case 'ArrowLeft':
        e.preventDefault();
        (e.key === 'ArrowRight' ? minuteRef : hourRef).current?.focus({ preventScroll: true });
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (column === 'hour') pickHour(list[index], true);
        else pickMinute(list[index]);
        return;
    }
  }

  function onPopoverKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault(); // close only the picker, not the dialog it's in
      close(true);
    } else if (e.key === 'Tab') {
      const stops = [...(popRef.current?.querySelectorAll<HTMLElement>('[tabindex="0"], button:not(:disabled)') ?? [])];
      if (document.activeElement !== (e.shiftKey ? stops[0] : stops[stops.length - 1])) return;
      // Tabbing out of the picker: back to the time box, and on from there as usual.
      if (e.shiftKey) e.preventDefault();
      close(true);
    }
  }

  const column = (kind: Column) => {
    const isHour = kind === 'hour';
    const list = isHour ? HOURS : minutes;
    const active = isHour ? activeHour : activeMinute;
    const selected = parts ? parts[isHour ? 0 : 1] : null;
    const optionId = (n: number) => `${id}-${kind}-${n}`;
    return (
      <div className="time-col">
        <div id={`${id}-${kind}-head`} className="time-col-head">
          {isHour ? t.pickers.hour : t.pickers.minute}
        </div>
        <div
          ref={isHour ? hourRef : minuteRef}
          role="listbox"
          tabIndex={0}
          aria-labelledby={`${id}-${kind}-head`}
          aria-activedescendant={optionId(active)}
          className="time-list"
          onKeyDown={(e) => onColumnKeyDown(e, kind)}
        >
          {list.map((n, i) => (
            <div
              key={n}
              id={optionId(n)}
              role="option"
              aria-selected={n === selected}
              data-index={isHour ? n : i}
              className={`time-cell ${n === active ? 'is-active' : ''}`}
              onClick={() => (isHour ? pickHour(n, false) : pickMinute(n))}
            >
              {pad(n)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div ref={anchorRef} className={`picker ${value ? 'has-clear' : ''}`}>
      <Icon name="clock" size={16} className="picker-icon" />
      <input
        ref={inputRef}
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-labelledby={labelledBy}
        className={`control picker-input ${open ? 'is-open' : ''}`}
        value={text}
        placeholder={placeholder ?? t.pickers.anyTime}
        readOnly={TOUCH}
        autoComplete="off"
        spellCheck={false}
        maxLength={12}
        onChange={(e) => type(e.target.value)}
        onFocus={() => setTyping(true)}
        onBlur={(e) => {
          setTyping(false);
          tidy();
          // Moving into the picker with the keyboard keeps it open.
          if (!popRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
        }}
        onClick={() => !open && show(false)}
        onKeyDown={onInputKeyDown}
      />
      {value && (
        <button
          type="button"
          className="picker-clear"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange('');
            setText('');
            setOpen(false);
          }}
          aria-label={t.pickers.clearTime}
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
          // On phones, as wide as the box, so the columns are easy to tap.
          matchWidth={TOUCH}
          id={dialogId}
          role="dialog"
          aria-label={t.pickers.chooseTime}
          className="timepop"
          onKeyDown={onPopoverKeyDown}
          // Clicking in the picker keeps focus (and the cursor) in the time box.
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="time-cols">
            {column('hour')}
            {column('minute')}
          </div>
          <div className="time-foot">
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                const now = new Date();
                commit(now.getHours(), now.getMinutes());
                close(true);
              }}
            >
              {t.pickers.now}
            </button>
            <button type="button" className="btn primary sm" onClick={() => close(true)}>
              {t.pickers.ok}
            </button>
          </div>
        </Popover>
      )}
    </div>
  );
}
