export interface CalendarDate {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

export interface DateRange {
  readonly start: string;
  readonly end: string;
}

export type WeekStartDay = 0 | 1 | 6;

export interface DateRangePreset {
  readonly label: string;
  readonly value: DateRange | (() => DateRange);
}

export function resolvePresetRange(preset: DateRangePreset): DateRange {
  return typeof preset.value === 'function' ? preset.value() : preset.value;
}

export interface ParsedDateRange {
  readonly start: CalendarDate;
  readonly end: CalendarDate;
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FALLBACK_LOCALE = 'en-US';

const localeCache = new Map<string, string>();
const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Resolves a BCP 47 locale tag safely, falling back to `en-US` instead of throwing RangeError. */
export function resolveSafeLocale(raw: string | undefined): string {
  const key = raw?.trim() ?? '';
  if (!key) return FALLBACK_LOCALE;
  const cached = localeCache.get(key);
  if (cached !== undefined) return cached;
  const normalized = key.replace(/_/g, '-');
  let resolved: string;
  try {
    const supported = Intl.DateTimeFormat.supportedLocalesOf(normalized);
    resolved = supported[0] ?? FALLBACK_LOCALE;
  } catch {
    resolved = FALLBACK_LOCALE;
  }
  localeCache.set(key, resolved);
  return resolved;
}

function getFormatter(
  locale: string,
  kind: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const safeLocale = resolveSafeLocale(locale);
  const cacheKey = `${safeLocale}|${kind}`;
  let fmt = formatterCache.get(cacheKey);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(safeLocale, options);
    formatterCache.set(cacheKey, fmt);
  }
  return fmt;
}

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

export function orderDates(a: CalendarDate, b: CalendarDate): ParsedDateRange {
  return compareDates(a, b) <= 0 ? { start: a, end: b } : { start: b, end: a };
}

export function parseDateRange(raw: DateRange | null | undefined): ParsedDateRange | null {
  if (!raw) return null;
  const start = parseIsoDate(raw.start);
  const end = parseIsoDate(raw.end);
  if (!start || !end) return null;
  return orderDates(start, end);
}

export function isBetweenDates(
  date: CalendarDate,
  start: CalendarDate | null,
  end: CalendarDate | null,
): boolean {
  if (!start || !end) return false;
  return compareDates(date, start) > 0 && compareDates(date, end) < 0;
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

export function isBoundsInverted(min: CalendarDate | null, max: CalendarDate | null): boolean {
  return min !== null && max !== null && compareDates(min, max) > 0;
}

export function isDateDisabled(
  date: CalendarDate,
  min: CalendarDate | null,
  max: CalendarDate | null,
): boolean {
  if (isBoundsInverted(min, max)) return true;
  if (min !== null && compareDates(date, min) < 0) return true;
  if (max !== null && compareDates(date, max) > 0) return true;
  return false;
}

export function isRangeDisabled(
  range: ParsedDateRange,
  min: CalendarDate | null,
  max: CalendarDate | null,
): boolean {
  return isDateDisabled(range.start, min, max) || isDateDisabled(range.end, min, max);
}

export function clampDate(
  date: CalendarDate,
  min: CalendarDate | null,
  max: CalendarDate | null,
): CalendarDate {
  if (isBoundsInverted(min, max)) return date;
  if (min !== null && compareDates(date, min) < 0) return min;
  if (max !== null && compareDates(date, max) > 0) return max;
  return date;
}

/** True when at least one day in the month preceding (year, month) is on or after min. */
export function canGoPrevMonth(
  year: number,
  month: number,
  min: CalendarDate | null,
  max: CalendarDate | null,
): boolean {
  if (isBoundsInverted(min, max)) return false;
  if (min === null) return true;
  const lastDayOfPrev = addDays({ year, month, day: 1 }, -1);
  return compareDates(lastDayOfPrev, min) >= 0;
}

/** True when at least one day in the month following (year, month) is on or before max. */
export function canGoNextMonth(
  year: number,
  month: number,
  min: CalendarDate | null,
  max: CalendarDate | null,
): boolean {
  if (isBoundsInverted(min, max)) return false;
  if (max === null) return true;
  const firstDayOfNext = addMonths({ year, month, day: 1 }, 1);
  return compareDates(firstDayOfNext, max) <= 0;
}

export function dayKeyTarget(
  key: string,
  shiftKey: boolean,
  date: CalendarDate,
  isRtl: boolean,
  weekStartsOn: WeekStartDay = 0,
): CalendarDate | null {
  const horizontalDir = isRtl ? -1 : 1;
  if (key === 'ArrowRight') return addDays(date, horizontalDir);
  if (key === 'ArrowLeft') return addDays(date, -horizontalDir);
  if (key === 'ArrowDown') return addDays(date, 7);
  if (key === 'ArrowUp') return addDays(date, -7);
  if (key === 'Home') {
    const dow = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
    const offset = (dow - weekStartsOn + 7) % 7;
    return addDays(date, -offset);
  }
  if (key === 'End') {
    const dow = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
    const offset = (dow - weekStartsOn + 7) % 7;
    return addDays(date, 6 - offset);
  }
  if (key === 'PageUp') return addMonths(date, shiftKey ? -12 : -1);
  if (key === 'PageDown') return addMonths(date, shiftKey ? 12 : 1);
  return null;
}

export interface CalendarCell {
  readonly date: CalendarDate;
  readonly iso: string;
  readonly inCurrentMonth: boolean;
}

/** Builds a 6-row × 7-column calendar grid starting on weekStartsOn (0=Sun, 1=Mon, 6=Sat). */
export function buildMonthGrid(
  year: number,
  month: number,
  weekStartsOn: WeekStartDay = 0,
): readonly CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const startOffset = (firstOfMonth.getUTCDay() - weekStartsOn + 7) % 7;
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
  return getFormatter(locale, 'monthHeading', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatDisplayDate(date: CalendarDate, locale: string): string {
  return getFormatter(locale, 'displayDate', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export function formatDisplayRange(start: CalendarDate, end: CalendarDate, locale: string): string {
  if (isSameDate(start, end)) return formatDisplayDate(start, locale);
  return `${formatDisplayDate(start, locale)} to ${formatDisplayDate(end, locale)}`;
}

export function formatAriaDate(date: CalendarDate, locale: string): string {
  return getFormatter(locale, 'ariaDate', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export function weekdayLabels(
  locale: string,
  weekStartsOn: WeekStartDay = 0,
): readonly { short: string; long: string }[] {
  const shortFmt = getFormatter(locale, 'weekdayShort', { weekday: 'short', timeZone: 'UTC' });
  const longFmt = getFormatter(locale, 'weekdayLong', { weekday: 'long', timeZone: 'UTC' });
  // 2024-01-07 is a known Sunday in UTC.
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(2024, 0, 7 + ((weekStartsOn + i) % 7)));
    return { short: shortFmt.format(d), long: longFmt.format(d) };
  });
}
