import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import { usePortalContainer } from '../../theme/portal-container';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import { cx } from '../shared/cx';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import popup from '../../styles/popup.module.css';
import {
  addDays,
  addMonths,
  buildMonthGrid,
  clampDate,
  formatAriaDate,
  formatDisplayDate,
  formatIsoDate,
  formatMonthHeading,
  isDateDisabled,
  isSameDate,
  parseIsoDate,
  todayCalendarDate,
  weekdayLabels,
  type CalendarDate,
} from './calendar-math';
import styles from './DatePicker.module.css';

export interface DatePickerProps {
  label: string;
  labelHidden?: boolean | undefined;
  value?: string | null | undefined;
  defaultValue?: string | null | undefined;
  onValueChange?: ((value: string | null) => void) | undefined;
  min?: string | undefined;
  max?: string | undefined;
  placeholder?: string | undefined;
  locale?: string | undefined;
  clearable?: boolean | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
}

/**
 * Single-date calendar popover shipped as an optional subpath (`@boundui/ui/date-picker`) so
 * apps that do not need a calendar pay zero bytes in core `@boundui/ui`. Uses ISO `YYYY-MM-DD`
 * strings, RTL-aware Arrow/PageUp/PageDown/Home/End keyboard navigation, and 44px touch targets.
 */
export function DatePicker({
  label,
  labelHidden = false,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  placeholder = 'Select date',
  locale = 'en-US',
  clearable = true,
  required = false,
  disabled = false,
  name,
}: DatePickerProps) {
  const triggerId = useId();
  const labelId = useId();
  const valueId = useId();
  const headingId = useId();
  const container = usePortalContainer();
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLTableElement>(null);

  const isControlled = value !== undefined;
  const [uncontrolledIso, setUncontrolledIso] = useState<string | null>(defaultValue ?? null);
  const activeIso = isControlled ? (value ?? null) : uncontrolledIso;

  const selectedDate = useMemo(() => parseIsoDate(activeIso), [activeIso]);
  const minDate = useMemo(() => parseIsoDate(min), [min]);
  const maxDate = useMemo(() => parseIsoDate(max), [max]);
  const today = useMemo(() => todayCalendarDate(), []);

  const [open, setOpen] = useState(false);
  const [focusedDate, setFocusedDate] = useState<CalendarDate>(() =>
    clampDate(selectedDate ?? today, minDate, maxDate),
  );
  const focusedDateRef = useRef<CalendarDate>(focusedDate);
  focusedDateRef.current = focusedDate;
  const [viewYear, setViewYear] = useState(focusedDate.year);
  const [viewMonth, setViewMonth] = useState(focusedDate.month);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);
  const monthHeading = useMemo(
    () => formatMonthHeading(viewYear, viewMonth, locale),
    [viewYear, viewMonth, locale],
  );
  const weeks = useMemo(
    () => Array.from({ length: 6 }, (_, row) => cells.slice(row * 7, row * 7 + 7)),
    [cells],
  );

  const commitValue = (next: string | null) => {
    if (!isControlled) setUncontrolledIso(next);
    onValueChange?.(next);
  };

  const syncFocusTo = (next: CalendarDate, shouldFocusButton: boolean) => {
    const clamped = clampDate(next, minDate, maxDate);
    setFocusedDate(clamped);
    setViewYear(clamped.year);
    setViewMonth(clamped.month);
    if (shouldFocusButton) {
      requestAnimationFrame(() => {
        const target = gridRef.current?.querySelector<HTMLButtonElement>(
          `button[data-date="${formatIsoDate(clamped)}"]`,
        );
        target?.focus();
      });
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      const anchor = clampDate(selectedDate ?? today, minDate, maxDate);
      focusedDateRef.current = anchor;
      setFocusedDate(anchor);
      setViewYear(anchor.year);
      setViewMonth(anchor.month);
    }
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

  const handleDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: CalendarDate) => {
    const isRtl =
      typeof window !== 'undefined' &&
      gridRef.current !== null &&
      window.getComputedStyle(gridRef.current).direction === 'rtl';
    const horizontalDir = isRtl ? -1 : 1;

    let next: CalendarDate | null = null;
    if (event.key === 'ArrowRight') next = addDays(date, horizontalDir);
    else if (event.key === 'ArrowLeft') next = addDays(date, -horizontalDir);
    else if (event.key === 'ArrowDown') next = addDays(date, 7);
    else if (event.key === 'ArrowUp') next = addDays(date, -7);
    else if (event.key === 'Home') {
      const dow = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
      next = addDays(date, -dow);
    } else if (event.key === 'End') {
      const dow = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
      next = addDays(date, 6 - dow);
    } else if (event.key === 'PageUp') {
      next = addMonths(date, event.shiftKey ? -12 : -1);
    } else if (event.key === 'PageDown') {
      next = addMonths(date, event.shiftKey ? 12 : 1);
    }

    if (next !== null) {
      event.preventDefault();
      syncFocusTo(next, true);
    }
  };

  const selectDate = (date: CalendarDate) => {
    if (isDateDisabled(date, minDate, maxDate)) return;
    commitValue(formatIsoDate(date));
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const shiftMonth = (delta: number) => {
    const shifted = addMonths({ year: viewYear, month: viewMonth, day: focusedDate.day }, delta);
    setViewYear(shifted.year);
    setViewMonth(shifted.month);
    setFocusedDate(clampDate(shifted, minDate, maxDate));
  };

  const todayDisabled = isDateDisabled(today, minDate, maxDate);

  return (
    <div className={control.stack}>
      <label id={labelId} htmlFor={triggerId} className={labelHidden ? a11y.srOnly : control.label}>
        {label}
        {isRequired ? <RequiredMark /> : null}
      </label>
      {name ? <input type="hidden" name={name} value={activeIso ?? ''} /> : null}
      <BasePopover.Root open={open} onOpenChange={handleOpenChange}>
        <BasePopover.Trigger
          ref={triggerRef}
          id={triggerId}
          disabled={disabled}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid || undefined}
          aria-required={isRequired || undefined}
          className={cx(control.control, control.trigger)}
        >
          <span id={valueId} className={selectedDate ? undefined : control.placeholder}>
            {selectedDate ? formatDisplayDate(selectedDate, locale) : placeholder}
          </span>
          <span className={control.adornment} aria-hidden="true">
            <CalendarIcon />
          </span>
        </BasePopover.Trigger>
        <BasePopover.Portal container={container}>
          <BasePopover.Positioner className={popup.positioner} align="start" sideOffset={6}>
            <BasePopover.Popup
              className={cx(popup.surface, styles.popover)}
              aria-labelledby={headingId}
            >
              <div className={styles.header}>
                <button
                  type="button"
                  className={styles.navButton}
                  aria-label="Previous month"
                  onClick={() => shiftMonth(-1)}
                >
                  <ChevronLeftIcon />
                </button>
                <div id={headingId} className={styles.monthLabel} aria-live="polite">
                  {monthHeading}
                </div>
                <button
                  type="button"
                  className={styles.navButton}
                  aria-label="Next month"
                  onClick={() => shiftMonth(1)}
                >
                  <ChevronRightIcon />
                </button>
              </div>

              <table ref={gridRef} role="grid" aria-labelledby={headingId} className={styles.grid}>
                <thead>
                  <tr>
                    {weekdays.map((wd) => (
                      <th key={wd.long} scope="col" abbr={wd.long} className={styles.weekday}>
                        {wd.short}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((week, rowIdx) => (
                    <tr key={week[0]?.iso ?? rowIdx}>
                      {week.map((cell) => {
                        const cellDisabled = isDateDisabled(cell.date, minDate, maxDate);
                        const selected = isSameDate(cell.date, selectedDate);
                        const isToday = isSameDate(cell.date, today);
                        const isFocused = isSameDate(cell.date, focusedDate);
                        return (
                          <td
                            key={cell.iso}
                            className={styles.cell}
                            aria-selected={selected || undefined}
                          >
                            <button
                              type="button"
                              data-date={cell.iso}
                              data-outside={!cell.inCurrentMonth ? 'true' : undefined}
                              data-today={isToday ? 'true' : undefined}
                              data-selected={selected ? 'true' : undefined}
                              disabled={cellDisabled}
                              tabIndex={isFocused ? 0 : -1}
                              aria-label={formatAriaDate(cell.date, locale)}
                              aria-current={isToday ? 'date' : undefined}
                              aria-pressed={selected}
                              className={styles.day}
                              onClick={() => selectDate(cell.date)}
                              onKeyDown={(event) => handleDayKeyDown(event, cell.date)}
                            >
                              {cell.date.day}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className={styles.footer}>
                <button
                  type="button"
                  className={styles.footerAction}
                  disabled={todayDisabled}
                  onClick={() => selectDate(today)}
                >
                  Today
                </button>
                {clearable && selectedDate ? (
                  <button
                    type="button"
                    className={styles.footerAction}
                    onClick={() => {
                      commitValue(null);
                      setOpen(false);
                      requestAnimationFrame(() => triggerRef.current?.focus());
                    }}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </BasePopover.Popup>
          </BasePopover.Positioner>
        </BasePopover.Portal>
      </BasePopover.Root>
    </div>
  );
}
