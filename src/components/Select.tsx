import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { Popover, useKeepInView } from './Popover';

export interface SelectOption {
  value: string;
  /** Shown in the list and in the box; type-ahead matches it. */
  label: string;
  /** Quieter text after the label, e.g. the date of "Day 2". */
  hint?: string;
  icon?: ReactNode;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** id of the element that names the field. */
  labelledBy?: string;
  placeholder?: string;
}

/** Options to jump with Page Up / Page Down. */
const PAGE = 6;
/** Typing pauses longer than this start a new type-ahead search. */
const TYPEAHEAD_MS = 800;

/** A dropdown that looks like the rest of the app. Works like a native <select> from the keyboard. */
export function Select({ value, options, onChange, labelledBy, placeholder }: SelectProps) {
  const { t } = useI18n();
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;
  const triggerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef({ text: '', at: 0 });

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];
  useKeepInView(listRef, open, active);

  function show(index: number) {
    setActive(Math.max(0, Math.min(options.length - 1, index)));
    setOpen(true);
  }

  function choose(index: number) {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    setOpen(false);
  }

  function typeAhead(key: string) {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > TYPEAHEAD_MS ? key : t.text + key;
    t.at = now;
    const query = t.text.toLocaleLowerCase();
    // Pressing the same letter again moves on to the next option that starts with it.
    const repeat = [...query].every((c) => c === query[0]);
    const current = open ? active : Math.max(selectedIndex, 0);
    const from = repeat ? current + 1 : current;
    for (let k = 0; k < options.length; k++) {
      const i = (from + k) % options.length;
      const label = options[i].label.toLocaleLowerCase();
      if (label.startsWith(repeat ? query[0] : query)) return show(i);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const start = Math.max(selectedIndex, 0);
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        return open ? show(active + (e.key === 'ArrowDown' ? 1 : -1)) : show(start);
      case 'Home':
        e.preventDefault();
        return show(0);
      case 'End':
        e.preventDefault();
        return show(options.length - 1);
      case 'PageDown':
      case 'PageUp':
        if (!open) return;
        e.preventDefault();
        return show(active + (e.key === 'PageDown' ? PAGE : -PAGE));
      case ' ':
      case 'Enter':
        e.preventDefault();
        // A space in the middle of typing a name is part of the name.
        if (e.key === ' ' && typed.current.text && Date.now() - typed.current.at < TYPEAHEAD_MS) return typeAhead(' ');
        return open ? choose(active) : show(start);
      case 'Escape':
        if (!open) return;
        e.preventDefault(); // close only the list, not the dialog it's in
        return setOpen(false);
      case 'Tab':
        return setOpen(false);
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          typeAhead(e.key);
        }
    }
  }

  return (
    <>
      <div
        ref={triggerRef}
        role="combobox"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-labelledby={labelledBy}
        className={`control select-trigger ${open ? 'is-open' : ''}`}
        onClick={() => (open ? setOpen(false) : show(Math.max(selectedIndex, 0)))}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      >
        {selected?.icon && <span className="select-icon">{selected.icon}</span>}
        <span className={`select-value ${selected ? '' : 'is-placeholder'}`}>{selected?.label ?? placeholder ?? t.pickers.choose}</span>
        {selected?.hint && <span className="select-hint">{selected.hint}</span>}
        <Icon name="chevronDown" size={16} className="select-chevron" />
      </div>
      {open && (
        <Popover
          anchorRef={triggerRef}
          popoverRef={listRef}
          onDismiss={() => setOpen(false)}
          matchWidth
          id={listId}
          role="listbox"
          aria-labelledby={labelledBy}
          className="listbox"
          // Keep focus in the box while clicking an option or the scrollbar.
          onMouseDown={(e) => e.preventDefault()}
        >
          {options.map((o, i) => (
            <div
              key={o.value}
              id={optionId(i)}
              role="option"
              aria-selected={i === selectedIndex}
              data-index={i}
              className={`option ${i === active ? 'is-active' : ''}`}
              onMouseMove={() => i !== active && setActive(i)}
              onClick={() => choose(i)}
            >
              {o.icon && <span className="option-icon">{o.icon}</span>}
              <span className="option-label">{o.label}</span>
              {o.hint && <span className="option-hint">{o.hint}</span>}
              <Icon name="check" size={16} className="option-check" />
            </div>
          ))}
        </Popover>
      )}
    </>
  );
}
