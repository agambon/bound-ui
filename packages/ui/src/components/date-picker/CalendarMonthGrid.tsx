import { useMemo, type KeyboardEvent, type RefObject } from 'react';
import { useBoundDirection } from '../../theme/direction';
import { ChevronLeftIcon, ChevronRightIcon } from '../shared/icons';
import {
  buildMonthGrid,
  dayKeyTarget,
  formatAriaDate,
  formatMonthHeading,
  isBetweenDates,
  isDateDisabled,
  isSameDate,
  weekdayLabels,
  type CalendarDate,
  type WeekStartDay,
} from './calendar-math';
import styles from './DatePicker.module.css';

export interface CalendarMonthGridProps {
  readonly mode: 'single' | 'range';
  readonly rangeState?: 'committed' | 'preview' | undefined;
  readonly headingId: string;
  readonly gridRef: RefObject<HTMLTableElement | null>;
  readonly viewYear: number;
  readonly viewMonth: number;
  readonly canPrev: boolean;
  readonly canNext: boolean;
  readonly locale: string;
  readonly weekStartsOn: WeekStartDay;
  readonly today: CalendarDate;
  readonly focusedDate: CalendarDate;
  readonly minDate: CalendarDate | null;
  readonly maxDate: CalendarDate | null;
  readonly selectedDate?: CalendarDate | null | undefined;
  readonly rangeStart?: CalendarDate | null | undefined;
  readonly rangeEnd?: CalendarDate | null | undefined;
  readonly onShiftMonth: (delta: number) => void;
  readonly onFocusDate: (next: CalendarDate, shouldFocusButton: boolean) => void;
  readonly onSelectDate: (date: CalendarDate) => void;
  readonly onPointerHoverDate?: ((date: CalendarDate | null) => void) | undefined;
}

/**
 * Shared accessible month navigation header and 6x7 calendar grid used by both DatePicker and
 * DateRangePicker so keyboard math, RTL direction handling, and touch cell geometry stay in one place.
 */
export function CalendarMonthGrid({
  mode,
  rangeState = 'committed',
  headingId,
  gridRef,
  viewYear,
  viewMonth,
  canPrev,
  canNext,
  locale,
  weekStartsOn,
  today,
  focusedDate,
  minDate,
  maxDate,
  selectedDate = null,
  rangeStart = null,
  rangeEnd = null,
  onShiftMonth,
  onFocusDate,
  onSelectDate,
  onPointerHoverDate,
}: CalendarMonthGridProps) {
  const direction = useBoundDirection();
  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, weekStartsOn),
    [viewYear, viewMonth, weekStartsOn],
  );
  const weekdays = useMemo(() => weekdayLabels(locale, weekStartsOn), [locale, weekStartsOn]);
  const monthHeading = useMemo(
    () => formatMonthHeading(viewYear, viewMonth, locale),
    [viewYear, viewMonth, locale],
  );
  const weeks = useMemo(
    () => Array.from({ length: 6 }, (_, row) => cells.slice(row * 7, row * 7 + 7)),
    [cells],
  );

  const handleDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: CalendarDate) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const isRtl =
      direction === 'rtl' ||
      (typeof window !== 'undefined' &&
        gridRef.current !== null &&
        window.getComputedStyle(gridRef.current).direction === 'rtl');
    const next = dayKeyTarget(event.key, event.shiftKey, date, isRtl, weekStartsOn);
    if (next !== null) {
      event.preventDefault();
      onFocusDate(next, true);
    }
  };

  const isRangeMode = mode === 'range';
  const isPreview = isRangeMode && rangeState === 'preview';

  return (
    <>
      <div className={styles.header}>
        <button
          type="button"
          className={styles.navButton}
          aria-label="Previous month"
          disabled={!canPrev}
          onClick={() => onShiftMonth(-1)}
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
          disabled={!canNext}
          onClick={() => onShiftMonth(1)}
        >
          <ChevronRightIcon />
        </button>
      </div>

      <table
        ref={gridRef}
        role="grid"
        aria-labelledby={headingId}
        aria-multiselectable={isRangeMode ? 'true' : undefined}
        className={styles.grid}
        onMouseLeave={onPointerHoverDate ? () => onPointerHoverDate(null) : undefined}
      >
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
                const isToday = isSameDate(cell.date, today);
                const isFocused = !cellDisabled && isSameDate(cell.date, focusedDate);

                const isSingleSelected = !isRangeMode && isSameDate(cell.date, selectedDate);
                const isRangeStart = isRangeMode && isSameDate(cell.date, rangeStart);
                const isRangeEnd = isRangeMode && isSameDate(cell.date, rangeEnd);
                const isInRange = isRangeMode && isBetweenDates(cell.date, rangeStart, rangeEnd);
                const isEndpoint = isSingleSelected || isRangeStart || isRangeEnd;
                const isCommittedSelected = !isPreview && (isEndpoint || isInRange);

                let ariaLabel = formatAriaDate(cell.date, locale);
                if (isPreview) {
                  if (isRangeStart && isRangeEnd) {
                    ariaLabel = `${ariaLabel}, range start, choose an end date`;
                  } else if (isRangeStart) {
                    ariaLabel = `${ariaLabel}, pending range start`;
                  } else if (isRangeEnd) {
                    ariaLabel = `${ariaLabel}, pending range end`;
                  } else if (isInRange) {
                    ariaLabel = `${ariaLabel}, in pending range`;
                  }
                } else if (isRangeMode) {
                  if (isRangeStart && isRangeEnd) {
                    ariaLabel = `${ariaLabel}, selected single-day range`;
                  } else if (isRangeStart) {
                    ariaLabel = `${ariaLabel}, start of selected range`;
                  } else if (isRangeEnd) {
                    ariaLabel = `${ariaLabel}, end of selected range`;
                  } else if (isInRange) {
                    ariaLabel = `${ariaLabel}, in selected range`;
                  }
                }

                return (
                  <td
                    key={cell.iso}
                    className={styles.cell}
                    aria-selected={isCommittedSelected || undefined}
                  >
                    <button
                      type="button"
                      data-date={cell.iso}
                      data-outside={!cell.inCurrentMonth ? 'true' : undefined}
                      data-today={isToday ? 'true' : undefined}
                      data-selected={isEndpoint ? 'true' : undefined}
                      data-preview={isPreview && (isEndpoint || isInRange) ? 'true' : undefined}
                      data-range-start={isRangeStart ? 'true' : undefined}
                      data-range-end={isRangeEnd ? 'true' : undefined}
                      data-in-range={isInRange ? 'true' : undefined}
                      disabled={cellDisabled}
                      tabIndex={isFocused ? 0 : -1}
                      aria-label={ariaLabel}
                      aria-current={isToday ? 'date' : undefined}
                      className={styles.day}
                      onClick={() => onSelectDate(cell.date)}
                      onMouseEnter={
                        onPointerHoverDate && !cellDisabled
                          ? () => onPointerHoverDate(cell.date)
                          : undefined
                      }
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
    </>
  );
}
