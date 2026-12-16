export interface CalendarDate {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(raw: string | null | undefined): CalendarDate | null {
  if (!raw) return null;
  const m = ISO_RE.exec(raw.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatIsoDate(date: CalendarDate): string {
  const y = String(date.year).padStart(4, '0');
  const m = String(date.month).padStart(2, '0');
  const d = String(date.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayCalendarDate(): CalendarDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function isSameDate(a: CalendarDate | null, b: CalendarDate | null): boolean {
  return a !== null && b !== null && compareDates(a, b) === 0;
}

export function addDays(date: CalendarDate, delta: number): CalendarDate {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + delta));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

export function addMonths(date: CalendarDate, delta: number): CalendarDate {
  const targetMonthIndex = date.month - 1 + delta;
  const probe = new Date(Date.UTC(date.year, targetMonthIndex, 1));
  const year = probe.getUTCFullYear();
  const month = probe.getUTCMonth() + 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day: Math.min(date.day, daysInMonth) };
}

export function isDateDisabled(
  date: CalendarDate,
  min: CalendarDate | null,
  max: CalendarDate | null,
): boolean {
  if (min !== null && compareDates(date, min) < 0) return true;
  if (max !== null && compareDates(date, max) > 0) return true;
  return false;
}

export function clampDate(
  date: CalendarDate,
  min: CalendarDate | null,
  max: CalendarDate | null,
): CalendarDate {
  if (min !== null && compareDates(date, min) < 0) return min;
  if (max !== null && compareDates(date, max) > 0) return max;
  return date;
}

export interface CalendarCell {
  readonly date: CalendarDate;
  readonly iso: string;
  readonly inCurrentMonth: boolean;
}

/** Builds a 6-row × 7-column calendar grid (Sunday start) for the given year and 1-based month. */
export function buildMonthGrid(year: number, month: number): readonly CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const startOffset = firstOfMonth.getUTCDay();
  const startDate = addDays({ year, month, day: 1 }, -startOffset);
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const date = addDays(startDate, i);
    cells.push({
      date,
      iso: formatIsoDate(date),
      inCurrentMonth: date.year === year && date.month === month,
    });
  }
  return cells;
}

export function formatMonthHeading(year: number, month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatDisplayDate(date: CalendarDate, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export function formatAriaDate(date: CalendarDate, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export function weekdayLabels(locale: string): readonly { short: string; long: string }[] {
  const shortFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const longFmt = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  // 2024-01-07 is a known Sunday in UTC.
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(2024, 0, 7 + i));
    return { short: shortFmt.format(d), long: longFmt.format(d) };
  });
}
