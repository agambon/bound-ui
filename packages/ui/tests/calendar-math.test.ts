import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  buildMonthGrid,
  canGoNextMonth,
  canGoPrevMonth,
  clampDate,
  dayKeyTarget,
  formatDisplayDate,
  formatDisplayRange,
  formatIsoDate,
  isBoundsInverted,
  isDateDisabled,
  parseDateRange,
  parseIsoDate,
  resolvePresetRange,
  resolveSafeLocale,
  weekdayLabels,
} from '../src/components/date-picker/calendar-math';

describe('calendar-math pure helpers', () => {
  it('parses strict ISO dates and rejects invalid or non-padded dates', () => {
    expect(parseIsoDate('2026-06-15')).toEqual({ year: 2026, month: 6, day: 15 });
    expect(parseIsoDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseIsoDate('2026-02-29')).toBeNull();
    expect(parseIsoDate('2026-6-15')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
    expect(parseIsoDate('')).toBeNull();
    expect(parseIsoDate(null)).toBeNull();
  });

  it('orders reversed ranges and rejects partial invalid ranges', () => {
    expect(parseDateRange({ start: '2026-06-20', end: '2026-06-10' })).toEqual({
      start: { year: 2026, month: 6, day: 10 },
      end: { year: 2026, month: 6, day: 20 },
    });
    expect(parseDateRange({ start: '2026-06-10', end: 'bad-date' })).toBeNull();
    expect(parseDateRange(null)).toBeNull();
  });

  it('clamps month-end days across leap and non-leap years in addMonths', () => {
    expect(addMonths({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(addMonths({ year: 2024, month: 1, day: 31 }, 1)).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(addMonths({ year: 2026, month: 12, day: 15 }, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 15,
    });
    expect(addDays({ year: 2026, month: 2, day: 28 }, 1)).toEqual({
      year: 2026,
      month: 3,
      day: 1,
    });
  });

  it('handles min/max bounds, inverted bounds, and bounded month navigation', () => {
    const min = { year: 2026, month: 6, day: 10 };
    const max = { year: 2026, month: 6, day: 20 };

    expect(isBoundsInverted(min, max)).toBe(false);
    expect(isBoundsInverted(max, min)).toBe(true);
    expect(isDateDisabled({ year: 2026, month: 6, day: 9 }, min, max)).toBe(true);
    expect(isDateDisabled({ year: 2026, month: 6, day: 15 }, min, max)).toBe(false);
    expect(isDateDisabled({ year: 2026, month: 6, day: 15 }, max, min)).toBe(true);

    expect(clampDate({ year: 2026, month: 5, day: 1 }, min, max)).toEqual(min);
    expect(clampDate({ year: 2026, month: 7, day: 1 }, min, max)).toEqual(max);

    expect(canGoPrevMonth(2026, 6, min, max)).toBe(false);
    expect(canGoNextMonth(2026, 6, min, max)).toBe(false);
    expect(canGoPrevMonth(2026, 7, min, max)).toBe(true);
    expect(canGoNextMonth(2026, 5, min, max)).toBe(true);
    expect(canGoPrevMonth(2026, 6, max, min)).toBe(false);
    expect(canGoNextMonth(2026, 6, max, min)).toBe(false);
  });

  it('computes keyboard targets in LTR and RTL including Home, End, and PageUp/PageDown', () => {
    // 2026-06-17 is a Wednesday.
    const wed = { year: 2026, month: 6, day: 17 };
    expect(dayKeyTarget('ArrowRight', false, wed, false)).toEqual({
      year: 2026,
      month: 6,
      day: 18,
    });
    expect(dayKeyTarget('ArrowLeft', false, wed, false)).toEqual({ year: 2026, month: 6, day: 16 });
    expect(dayKeyTarget('ArrowRight', false, wed, true)).toEqual({ year: 2026, month: 6, day: 16 });
    expect(dayKeyTarget('ArrowLeft', false, wed, true)).toEqual({ year: 2026, month: 6, day: 18 });
    expect(dayKeyTarget('ArrowDown', false, wed, false)).toEqual({ year: 2026, month: 6, day: 24 });
    expect(dayKeyTarget('ArrowUp', false, wed, false)).toEqual({ year: 2026, month: 6, day: 10 });
    expect(dayKeyTarget('Home', false, wed, false)).toEqual({ year: 2026, month: 6, day: 14 });
    expect(dayKeyTarget('End', false, wed, false)).toEqual({ year: 2026, month: 6, day: 20 });
    expect(dayKeyTarget('PageUp', false, wed, false)).toEqual({ year: 2026, month: 5, day: 17 });
    expect(dayKeyTarget('PageDown', true, wed, false)).toEqual({ year: 2027, month: 6, day: 17 });
    expect(dayKeyTarget('Escape', false, wed, false)).toBeNull();
  });

  it('builds a 42-cell Sunday-start month grid and formats ranges safely across locales', () => {
    const grid = buildMonthGrid(2026, 6);
    expect(grid).toHaveLength(42);
    expect(grid[0]?.iso).toBe('2026-05-31');
    expect(grid[0]?.inCurrentMonth).toBe(false);
    expect(grid[1]?.iso).toBe('2026-06-01');
    expect(grid[1]?.inCurrentMonth).toBe(true);
    expect(formatIsoDate({ year: 2026, month: 6, day: 5 })).toBe('2026-06-05');

    const d1 = { year: 2026, month: 6, day: 10 };
    const d2 = { year: 2026, month: 6, day: 18 };
    expect(formatDisplayRange(d1, d1, 'en-US')).toBe(formatDisplayDate(d1, 'en-US'));
    expect(formatDisplayRange(d1, d2, 'en-US')).toBe('Jun 10, 2026 to Jun 18, 2026');

    expect(resolveSafeLocale('en_US')).toBe('en-US');
    expect(resolveSafeLocale('invalid!!locale')).toBe('en-US');
    expect(resolveSafeLocale('')).toBe('en-US');
    expect(weekdayLabels('invalid!!locale')).toHaveLength(7);
  });

  it('supports weekStartsOn (Monday and Saturday) across grid layout, headers, Home/End, and lazy presets', () => {
    // June 1, 2026 is a Monday.
    const monGrid = buildMonthGrid(2026, 6, 1);
    expect(monGrid[0]?.iso).toBe('2026-06-01');
    expect(monGrid[0]?.inCurrentMonth).toBe(true);

    const satGrid = buildMonthGrid(2026, 6, 6);
    expect(satGrid[0]?.iso).toBe('2026-05-30');
    expect(satGrid[0]?.inCurrentMonth).toBe(false);

    const monHeaders = weekdayLabels('en-US', 1);
    expect(monHeaders[0]?.long).toBe('Monday');
    expect(monHeaders[6]?.long).toBe('Sunday');

    const satHeaders = weekdayLabels('en-US', 6);
    expect(satHeaders[0]?.long).toBe('Saturday');
    expect(satHeaders[6]?.long).toBe('Friday');

    // 2026-06-17 is Wednesday: Monday-start week spans Jun 15..Jun 21; Saturday-start spans Jun 13..Jun 19.
    const wed = { year: 2026, month: 6, day: 17 };
    expect(dayKeyTarget('Home', false, wed, false, 1)).toEqual({ year: 2026, month: 6, day: 15 });
    expect(dayKeyTarget('End', false, wed, false, 1)).toEqual({ year: 2026, month: 6, day: 21 });
    expect(dayKeyTarget('Home', false, wed, false, 6)).toEqual({ year: 2026, month: 6, day: 13 });
    expect(dayKeyTarget('End', false, wed, false, 6)).toEqual({ year: 2026, month: 6, day: 19 });

    // Sunday 2026-06-14 sits at the end of a Monday-start week (Jun 8..Jun 14).
    const sun = { year: 2026, month: 6, day: 14 };
    expect(dayKeyTarget('Home', false, sun, false, 1)).toEqual({ year: 2026, month: 6, day: 8 });
    expect(dayKeyTarget('End', false, sun, false, 1)).toEqual({ year: 2026, month: 6, day: 14 });

    expect(
      resolvePresetRange({
        label: 'Lazy',
        value: () => ({ start: '2026-06-01', end: '2026-06-07' }),
      }),
    ).toEqual({ start: '2026-06-01', end: '2026-06-07' });
  });
});
