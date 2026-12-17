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
  formatDisplayDate,
  formatIsoDate,
  isDateDisabled,
  parseIsoDate,
  type CalendarDate,
  type WeekStartDay,
} from './calendar-math';
import { CalendarMonthGrid } from './CalendarMonthGrid';
import { useCalendarPopover } from './useCalendarPopover';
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
  weekStartsOn?: WeekStartDay | undefined;
  clearable?: boolean | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
}

/**
 * Single-date calendar popover shipped as an optional subpath (`@boundui/ui/date-picker`) so
 * apps that do not need a calendar pay zero bytes in core `@boundui/ui`. Uses ISO `YYYY-MM-DD`
 * strings, RTL-aware Arrow/PageUp/PageDown/Home/End keyboard navigation, and 44px touch targets
 * on coarse pointers.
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
  weekStartsOn = 0,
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

  const isControlled = value !== undefined;
  const [uncontrolledIso, setUncontrolledIso] = useState<string | null>(defaultValue ?? null);
  const activeIso = isControlled ? (value ?? null) : uncontrolledIso;

  const selectedDate = useMemo(() => parseIsoDate(activeIso), [activeIso]);
  const minDate = useMemo(() => parseIsoDate(min), [min]);
  const maxDate = useMemo(() => parseIsoDate(max), [max]);

  const calendar = useCalendarPopover({
    initialAnchor: selectedDate,
    minDate,
    maxDate,
  });

  const commitValue = (next: string | null) => {
    if (!isControlled) setUncontrolledIso(next);
    onValueChange?.(next);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    calendar.setOpen(nextOpen);
    if (nextOpen) calendar.openToAnchor(selectedDate);
  };

  const selectDate = (date: CalendarDate) => {
    if (isDateDisabled(date, minDate, maxDate)) return;
    commitValue(formatIsoDate(date));
    calendar.closeAndReturnFocus();
  };

  const todayDisabled = isDateDisabled(calendar.today, minDate, maxDate);
  const isValueInvalid =
    (activeIso !== null && selectedDate === null) ||
    (selectedDate !== null && isDateDisabled(selectedDate, minDate, maxDate));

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
      {name ? (
        <input
          type="hidden"
          name={name}
          disabled={disabled}
          value={selectedDate ? formatIsoDate(selectedDate) : ''}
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
              aria-labelledby={labelId}
            >
              <CalendarMonthGrid
                mode="single"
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
                selectedDate={selectedDate}
                onShiftMonth={calendar.shiftMonth}
                onFocusDate={calendar.syncFocusTo}
                onSelectDate={selectDate}
              />

              <div className={styles.footer}>
                <button
                  type="button"
                  className={styles.footerAction}
                  disabled={todayDisabled}
                  onClick={() => selectDate(calendar.today)}
                >
                  Today
                </button>
                {clearable && selectedDate ? (
                  <button
                    type="button"
                    className={styles.footerAction}
                    onClick={() => {
                      commitValue(null);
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
