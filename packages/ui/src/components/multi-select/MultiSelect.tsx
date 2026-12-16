import { useId, useMemo, useRef } from 'react';
import { Combobox as BaseCombobox } from '@base-ui/react/combobox';
import { usePortalContainer } from '../../theme/portal-container';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import type { SelectOption } from '../select/Select';
import { cx } from '../shared/cx';
import { CheckIcon, ChevronDownIcon, CloseIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import popup from '../../styles/popup.module.css';
import styles from './MultiSelect.module.css';

export interface MultiSelectProps {
  label: string;
  labelHidden?: boolean | undefined;
  options: readonly SelectOption[];
  value?: readonly string[] | undefined;
  defaultValue?: readonly string[] | undefined;
  onValueChange?: ((value: readonly string[]) => void) | undefined;
  placeholder?: string | undefined;
  emptyMessage?: string | undefined;
  maxVisibleTags?: number | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
}

/**
 * Filterable multi-value combobox with chip tags, Backspace removal, overflow summary,
 * and native multi-value FormData submission when `name` is set.
 */
export function MultiSelect({
  label,
  labelHidden,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Select options',
  emptyMessage = 'No matches',
  maxVisibleTags = 3,
  required,
  disabled,
  name,
}: MultiSelectProps) {
  const inputId = useId();
  const labelId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const container = usePortalContainer();
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);

  const labelByValue = useMemo(
    () => new Map(options.map((option) => [option.value, option.label])),
    [options],
  );
  const items = useMemo(
    () =>
      BaseCombobox.createItems(options, {
        getValue: (option) => option.value,
        getLabel: (option) => option.label,
      }),
    [options],
  );

  return (
    <BaseCombobox.Root
      multiple
      items={items}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next)}
      required={isRequired || undefined}
      disabled={disabled}
      name={name}
    >
      <div className={control.stack}>
        <label id={labelId} htmlFor={inputId} className={labelHidden ? a11y.srOnly : control.label}>
          {label}
          {isRequired ? <RequiredMark /> : null}
        </label>
        <div
          ref={anchorRef}
          className={cx(control.control, styles.control)}
          data-disabled={disabled ? '' : undefined}
          data-invalid={field.invalid ? '' : undefined}
        >
          <BaseCombobox.Chips className={styles.chips}>
            <BaseCombobox.Value>
              {(selected: readonly string[]) => {
                const visible = selected.slice(0, Math.max(1, maxVisibleTags));
                const overflow = selected.length - visible.length;
                return (
                  <>
                    {visible.map((itemValue) => {
                      const text = labelByValue.get(itemValue) ?? itemValue;
                      return (
                        <BaseCombobox.Chip key={itemValue} className={styles.chip}>
                          <span>{text}</span>
                          <BaseCombobox.ChipRemove
                            className={styles.chipRemove}
                            aria-label={`Remove ${text}`}
                          >
                            <CloseIcon />
                          </BaseCombobox.ChipRemove>
                        </BaseCombobox.Chip>
                      );
                    })}
                    {overflow > 0 ? (
                      <span className={cx(styles.chip, styles.overflowChip)}>+{overflow} more</span>
                    ) : null}
                    <BaseCombobox.Input
                      id={inputId}
                      aria-labelledby={labelId}
                      aria-describedby={field.describedBy}
                      aria-invalid={field.invalid || undefined}
                      className={styles.input}
                      placeholder={selected.length === 0 ? placeholder : undefined}
                    />
                  </>
                );
              }}
            </BaseCombobox.Value>
          </BaseCombobox.Chips>
          <BaseCombobox.Trigger className={styles.trigger} aria-label={`Show ${label} options`}>
            <span className={control.adornment}>
              <ChevronDownIcon />
            </span>
          </BaseCombobox.Trigger>
        </div>
      </div>
      <BaseCombobox.Portal container={container}>
        <BaseCombobox.Positioner anchor={anchorRef} className={popup.positioner} sideOffset={6}>
          <BaseCombobox.Popup className={popup.surface}>
            <BaseCombobox.Empty className={popup.empty}>{emptyMessage}</BaseCombobox.Empty>
            <BaseCombobox.List className={popup.list}>
              {(option: (typeof options)[number]) => (
                <BaseCombobox.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cx(popup.item, Boolean(option.description) && popup.itemWithDesc)}
                >
                  <span className={popup.slot}>
                    <BaseCombobox.ItemIndicator className={popup.indicator}>
                      <CheckIcon />
                    </BaseCombobox.ItemIndicator>
                  </span>
                  {option.description ? (
                    <span className={popup.itemStack}>
                      <span className={popup.itemText}>{option.label}</span>
                      <span className={popup.itemDescription}>{option.description}</span>
                    </span>
                  ) : (
                    <span className={popup.itemText}>{option.label}</span>
                  )}
                </BaseCombobox.Item>
              )}
            </BaseCombobox.List>
          </BaseCombobox.Popup>
        </BaseCombobox.Positioner>
      </BaseCombobox.Portal>
    </BaseCombobox.Root>
  );
}
