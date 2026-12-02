import { useEffect, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/** Space between the field and the popover, and the least space kept from the window edges. */
const GAP = 6;
const MARGIN = 8;

interface PopoverProps extends HTMLAttributes<HTMLDivElement> {
  /** The field the popover opens from. */
  anchorRef: RefObject<HTMLElement | null>;
  popoverRef: RefObject<HTMLDivElement | null>;
  /** Called on a click outside the field and the popover. */
  onDismiss: () => void;
  /** At least as wide as the field (dropdown lists). */
  matchWidth?: boolean;
  children: ReactNode;
}

/**
 * A floating panel under a field (or above it when there's more room there). It's rendered at the end of
 * <body> so a dialog's scrolling box can't cut it off, and it follows the field when anything scrolls.
 */
export function Popover({ anchorRef, popoverRef, onDismiss, matchWidth = false, className, children, ...rest }: PopoverProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const pop = popoverRef.current;
    if (!anchor || !pop) return;
    let frame = 0;

    const place = () => {
      frame = 0;
      const r = anchor.getBoundingClientRect();
      const viewWidth = document.documentElement.clientWidth;
      if (matchWidth) pop.style.minWidth = `${r.width}px`;
      pop.style.removeProperty('--avail');
      const height = pop.offsetHeight;
      const below = window.innerHeight - r.bottom - GAP - MARGIN;
      const above = r.top - GAP - MARGIN;
      const onTop = height > below && above > below;
      const avail = Math.max(onTop ? above : below, 120);
      pop.style.setProperty('--avail', `${avail}px`);
      pop.style.top = `${onTop ? r.top - GAP - Math.min(height, avail) : r.bottom + GAP}px`;
      pop.style.left = `${Math.max(MARGIN, Math.min(r.left, viewWidth - pop.offsetWidth - MARGIN))}px`;
      pop.dataset.side = onTop ? 'top' : 'bottom';
    };
    const schedule = (e?: Event) => {
      if (e?.target instanceof Node && pop.contains(e.target)) return; // scrolling the list itself
      if (!frame) frame = requestAnimationFrame(place);
    };

    place();
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(() => schedule());
    observer.observe(pop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
    };
  }, [anchorRef, popoverRef, matchWidth]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      // The click only closes the popover: it shouldn't also close the dialog behind it.
      e.stopPropagation();
      onDismissRef.current();
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [anchorRef, popoverRef]);

  return createPortal(
    <div ref={popoverRef} className={`popover ${className ?? ''}`} {...rest}>
      {children}
    </div>,
    document.body,
  );
}

/**
 * Keeps option `index` of an open list visible: centered when the list opens, then scrolled just
 * enough as the highlight moves. Options need a `data-index` attribute.
 */
export function useKeepInView(listRef: RefObject<HTMLElement | null>, open: boolean, index: number) {
  const centered = useRef(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !list) {
      centered.current = false;
      return;
    }
    const el = list.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (!el) return;
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
    if (!centered.current) {
      centered.current = true;
      list.scrollTop = top - (list.clientHeight - el.offsetHeight) / 2;
    } else if (top < list.scrollTop) {
      list.scrollTop = top - 4;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight + 4;
    }
  }, [listRef, open, index]);
}
