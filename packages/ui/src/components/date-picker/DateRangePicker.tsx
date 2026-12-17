import { useId, useMemo, useState } from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import { usePortalContainer } from '../../theme/portal-container';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import { cx } from '../shared/cx';
import { CalendarIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import popup from '../../styles/popup.module.css';
import {
  formatAriaDate,
  formatDisplayRange,
  formatIsoDate,
  isDateDisabled,
  isRangeDisabled,
  isSameDate,
  orderDates,
  parseDateRange,
  parseIsoDate,
  resolvePresetRange,
  type CalendarDate,
  type DateRange,
  type DateRangePreset,
  type ParsedDateRange,
  type WeekStartDay,
} from './calendar-math';
import { CalendarMonthGrid } from './CalendarMonthGrid';
import { useCalendarPopover } from './useCalendarPopover';
import styles from './DatePicker.module.css';

export type DateRangeNameProps =
  | {
      startName: string;
      endName: string;
    }
  | {
      startName?: undefined;
      endName?: undefined;
    };

export type DateRangePickerProps = DateRangeNameProps & {
  label: string;
  labelHidden?: boolean | undefined;
  value?: DateRange | null | undefined;
  defaultValue?: DateRange | null | undefined;
  onValueChange?: ((value: DateRange | null) => void) | undefined;
  min?: string | undefined;
  max?: string | undefined;
  placeholder?: string | undefined;
  locale?: string | undefined;
  weekStartsOn?: WeekStartDay | undefined;
  presets?: readonly DateRangePreset[] | undefined;
  clearable?: boolean | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
};

/**
 * Date range calendar popover shipped in the optional `@boundui/ui/date-picker` subpath alongside
 * `DatePicker` so apps without calendars pay zero core bytes. Supports two-click auto-ordered
 * range selection, live hover/focus span preview, optional quick presets, RTL keyboard nav,
 * hidden start/end form inputs, and 44px touch cells on coarse pointers.
 */
export function DateRangePicker({
  label,
  labelHidden = false,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  placeholder = 'Select date range',
  locale = 'en-US',
  weekStartsOn = 0,
  presets,
  clearable = true,
  required = false,
  disabled = false,
  startName,
  endName,
}: DateRangePickerProps) {
  const triggerId = useId();
  const labelId = useId();
  const valueId = useId();
  const headingId = useId();
  const container = usePortalContainer();
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);

  const isControlled = value !== undefined;
  const [uncontrolledRange, setUncontrolledRange] = useState<DateRange | null>(
    defaultValue ?? null,
  );
  const activeRange = isControlled ? (value ?? null) : uncontrolledRange;

  const committed = useMemo(() => parseDateRange(activeRange), [activeRange]);
  const minDate = useMemo(() => parseIsoDate(min), [min]);
  const maxDate = useMemo(() => parseIsoDate(max), [max]);

  const [draftStart, setDraftStart] = useState<CalendarDate | null>(null);
  const [pointerHoverDate, setPointerHoverDate] = useState<CalendarDate | null>(null);
  const [resolvedPresets, setResolvedPresets] = useState<readonly (ParsedDateRange | null)[]>([]);
  const [announcement, setAnnouncement] = useState({ text: '', seq: 0 });

  const calendar = useCalendarPopover({
    initialAnchor: committed?.start ?? null,
    minDate,
    maxDate,
    // Keyboard movement overrides a stale pointer hover so Enter matches the previewed end date.
    onFocusMoved: () => setPointerHoverDate(null),
  });

  const commitRange = (next: DateRange | null) => {
    if (!isControlled) setUncontrolledRange(next);
    onValueChange?.(next);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    calendar.setOpen(nextOpen);
    if (nextOpen) {
      calendar.openToAnchor(committed?.start ?? null);
      // Resolve static and lazy factory presets once per open so rolling windows stay fresh
      // past midnight without re-running during hover/keyboard re-renders or StrictMode renders.
      setResolvedPresets(
        presets ? presets.map((preset) => parseDateRange(resolvePresetRange(preset))) : [],
      );
      setDraftStart(null);
      setPointerHoverDate(null);
      setAnnouncement((prev) => ({ text: '', seq: prev.seq + 1 }));
    } else {
      // Closing mid-selection discards the uncommitted start date without corrupting the saved range.
      setDraftStart(null);
      setPointerHoverDate(null);
    }
  };

  const handleSelectDate = (date: CalendarDate) => {
    if (isDateDisabled(date, minDate, maxDate)) return;
    if (draftStart === null) {
      setDraftStart(date);
      calendar.setFocusedDate(date);
      setPointerHoverDate(null);
      setAnnouncement((prev) => ({
        text: `Start date ${formatAriaDate(date, locale)} selected. Choose an end date.`,
        seq: prev.seq + 1,
      }));
      return;
    }
    const ordered = orderDates(draftStart, date);
    commitRange({
      start: formatIsoDate(ordered.start),
      end: formatIsoDate(ordered.end),
    });
    setDraftStart(null);
    setPointerHoverDate(null);
    calendar.closeAndReturnFocus();
  };

  const applyPreset = (parsed: ParsedDateRange | null) => {
    if (!parsed || isRangeDisabled(parsed, minDate, maxDate)) return;
    commitRange({
      start: formatIsoDate(parsed.start),
      end: formatIsoDate(parsed.end),
    });
    setDraftStart(null);
    setPointerHoverDate(null);
    calendar.closeAndReturnFocus();
  };

  const isPreview = draftStart !== null;
  const displayedRange = useMemo(() => {
    if (draftStart !== null) {
      const end = pointerHoverDate ?? calendar.focusedDate;
      return orderDates(draftStart, end);
    }
    return committed;
  }, [draftStart, pointerHoverDate, calendar.focusedDate, committed]);

  const todayDisabled = isDateDisabled(calendar.today, minDate, maxDate);
  const isValueInvalid =
    (activeRange !== null && committed === null) ||
    (committed !== null && isRangeDisabled(committed, minDate, maxDate));

  return (
    <div className={control.stack}>
      <label id={labelId} htmlFor={triggerId} className={labelHidden ? a11y.srOnly : control.label}>
        {label}
        {isRequired ? (
          <>
            <RequiredMark />
            <span className={a11y.srOnly}> (required)</span>
          </>
        ) : null}
      </label>
      {startName ? (
        <input
          type="hidden"
          name={startName}
          disabled={disabled}
          value={committed ? formatIsoDate(committed.start) : ''}
        />
      ) : null}
      {endName ? (
        <input
          type="hidden"
          name={endName}
          disabled={disabled}
          value={committed ? formatIsoDate(committed.end) : ''}
        />
      ) : null}
      <BasePopover.Root open={calendar.open} onOpenChange={handleOpenChange}>
        <BasePopover.Trigger
          ref={calendar.triggerRef}
          id={triggerId}
          disabled={disabled}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-describedby={field.describedBy}
          aria-invalid={field.invalid || isValueInvalid || undefined}
          className={cx(control.control, control.trigger)}
        >
          <span id={valueId} className={committed ? undefined : control.placeholder}>
            {committed ? formatDisplayRange(committed.start, committed.end, locale) : placeholder}
          </span>
          <span className={control.adornment} aria-hidden="true">
            <CalendarIcon />
          </span>
        </BasePopover.Trigger>
        <BasePopover.Portal container={container}>
          <BasePopover.Positioner className={popup.positioner} align="start" sideOffset={6}>
            <BasePopover.Popup
              className={cx(popup.surface, styles.popover)}
              aria-labelledby={labelId}
            >
              <span role="status" aria-live="polite" aria-atomic="true" className={a11y.srOnly}>
                <span key={announcement.seq}>{announcement.text}</span>
              </span>

              {presets && presets.length > 0 ? (
                <div className={styles.presets} role="group" aria-label="Quick ranges">
                  {presets.map((preset, index) => {
                    const parsed = resolvedPresets[index] ?? null;
                    const presetDisabled = !parsed || isRangeDisabled(parsed, minDate, maxDate);
                    const presetActive =
                      parsed !== null &&
                      committed !== null &&
                      isSameDate(parsed.start, committed.start) &&
                      isSameDate(parsed.end, committed.end);
                    return (
                      <button
                        key={`${index}-${preset.label}`}
                        type="button"
                        className={styles.presetButton}
                        data-active={presetActive ? 'true' : undefined}
                        aria-current={presetActive ? 'true' : undefined}
                        disabled={presetDisabled}
                        onClick={() => applyPreset(parsed)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <CalendarMonthGrid
                mode="range"
                rangeState={isPreview ? 'preview' : 'committed'}
                headingId={headingId}
                gridRef={calendar.gridRef}
                viewYear={calendar.viewYear}
                viewMonth={calendar.viewMonth}
                canPrev={calendar.canPrev}
                canNext={calendar.canNext}
                locale={locale}
                weekStartsOn={weekStartsOn}
                today={calendar.today}
                focusedDate={calendar.focusedDate}
                minDate={minDate}
                maxDate={maxDate}
                rangeStart={displayedRange?.start ?? null}
                rangeEnd={displayedRange?.end ?? null}
                onShiftMonth={calendar.shiftMonth}
                onFocusDate={calendar.syncFocusTo}
                onSelectDate={handleSelectDate}
                onPointerHoverDate={isPreview ? setPointerHoverDate : undefined}
              />

              <div className={styles.footer}>
                <button
                  type="button"
                  className={styles.footerAction}
                  disabled={todayDisabled}
                  onClick={() => calendar.syncFocusTo(calendar.today, true)}
                >
                  Go to today
                </button>
                <span className={styles.statusHint}>
                  {draftStart ? 'Select end date' : 'Select start date'}
                </span>
                {clearable && (committed || draftStart) ? (
                  <button
                    type="button"
                    className={styles.footerAction}
                    onClick={() => {
                      if (committed === null) {
                        // Draft-only reset: cancel the pending start without firing onValueChange(null).
                        setDraftStart(null);
                        setPointerHoverDate(null);
                        setAnnouncement((prev) => ({
                          text: 'Selection reset.',
                          seq: prev.seq + 1,
                        }));
                        return;
                      }
                      setDraftStart(null);
                      setPointerHoverDate(null);
                      commitRange(null);
                      calendar.closeAndReturnFocus();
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
