import { useEffect, useRef, useState } from 'react';
import {
  addMonths,
  canGoNextMonth,
  canGoPrevMonth,
  clampDate,
  formatIsoDate,
  todayCalendarDate,
  type CalendarDate,
} from './calendar-math';

interface UseCalendarPopoverOptions {
  readonly initialAnchor: CalendarDate | null;
  readonly minDate: CalendarDate | null;
  readonly maxDate: CalendarDate | null;
  readonly onFocusMoved?: ((date: CalendarDate) => void) | undefined;
}

/**
 * Shared popover open, midnight-safe `today`, bounded month navigation, and roving-focus state
 * used by both DatePicker and DateRangePicker.
 */
export function useCalendarPopover({
  initialAnchor,
  minDate,
  maxDate,
  onFocusMoved,
}: UseCalendarPopoverOptions) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLTableElement>(null);

  const [today, setToday] = useState<CalendarDate>(() => todayCalendarDate());
  const [open, setOpen] = useState(false);
  const [focusedDate, setFocusedDate] = useState<CalendarDate>(() =>
    clampDate(initialAnchor ?? today, minDate, maxDate),
  );
  const focusedDateRef = useRef<CalendarDate>(focusedDate);
  focusedDateRef.current = focusedDate;
  const [viewYear, setViewYear] = useState(focusedDate.year);
  const [viewMonth, setViewMonth] = useState(focusedDate.month);

  const focusDayButton = (date: CalendarDate) => {
    const selector = `button[data-date="${formatIsoDate(date)}"]`;
    // Focus synchronously within the mounted month so rapid arrow repeats never drop a day;
    // defer cross-month transitions until the new month's grid rows commit.
    if (date.year === viewYear && date.month === viewMonth) {
      const immediate = gridRef.current?.querySelector<HTMLButtonElement>(selector);
      if (immediate && !immediate.disabled) {
        immediate.focus();
        return;
      }
    }
    requestAnimationFrame(() => {
      gridRef.current?.querySelector<HTMLButtonElement>(selector)?.focus();
    });
  };

  const syncFocusTo = (next: CalendarDate, shouldFocusButton: boolean) => {
    const clamped = clampDate(next, minDate, maxDate);
    focusedDateRef.current = clamped;
    setFocusedDate(clamped);
    setViewYear(clamped.year);
    setViewMonth(clamped.month);
    onFocusMoved?.(clamped);
    if (shouldFocusButton) {
      focusDayButton(clamped);
    }
  };

  const openToAnchor = (anchorDate: CalendarDate | null) => {
    const freshToday = todayCalendarDate();
    setToday(freshToday);
    const anchor = clampDate(anchorDate ?? freshToday, minDate, maxDate);
    focusedDateRef.current = anchor;
    setFocusedDate(anchor);
    setViewYear(anchor.year);
    setViewMonth(anchor.month);
  };

  const closeAndReturnFocus = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const target = gridRef.current?.querySelector<HTMLButtonElement>(
        `button[data-date="${formatIsoDate(focusedDateRef.current)}"]`,
      );
      target?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const canPrev = canGoPrevMonth(viewYear, viewMonth, minDate, maxDate);
  const canNext = canGoNextMonth(viewYear, viewMonth, minDate, maxDate);

  const shiftMonth = (delta: number) => {
    if (delta < 0 && !canPrev) return;
    if (delta > 0 && !canNext) return;
    const shifted = addMonths({ year: viewYear, month: viewMonth, day: focusedDate.day }, delta);
    const clamped = clampDate(shifted, minDate, maxDate);
    setViewYear(clamped.year);
    setViewMonth(clamped.month);
    focusedDateRef.current = clamped;
    setFocusedDate(clamped);
    onFocusMoved?.(clamped);
  };

  return {
    triggerRef,
    gridRef,
    today,
    open,
    setOpen,
    focusedDate,
    setFocusedDate,
    viewYear,
    viewMonth,
    canPrev,
    canNext,
    syncFocusTo,
    shiftMonth,
    openToAnchor,
    closeAndReturnFocus,
  };
}
