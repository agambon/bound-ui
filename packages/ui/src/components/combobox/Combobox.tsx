import { useId, useMemo } from 'react';
import { Combobox as BaseCombobox } from '@base-ui/react/combobox';
import { usePortalContainer } from '../../theme/portal-container';
import { useFieldContext } from '../field/field-context';
import { RequiredMark } from '../field/RequiredMark';
import type { SelectOption } from '../select/Select';
import { cx } from '../shared/cx';
import { CheckIcon, ChevronDownIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import popup from '../../styles/popup.module.css';
import styles from './Combobox.module.css';

export interface ComboboxProps {
  label: string;
  labelHidden?: boolean | undefined;
  options: readonly SelectOption[];
  value?: string | null | undefined;
  defaultValue?: string | null | undefined;
  onValueChange?: ((value: string | null) => void) | undefined;
  placeholder?: string | undefined;
  emptyMessage?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
}

/**
 * Base UI 1.9 clears the input and the selection when Escape is pressed with the popup
 * closed, and stops propagation so a parent Dialog stays open. Both changes share one
 * details object: cancelling keeps the selection, and allowing propagation lets the same
 * keypress close an enclosing Dialog.
 */
function keepSelectionOnEscape(details: {
  reason: string;
  cancel(): void;
  allowPropagation(): void;
}) {
  if (details.reason !== 'escape-key') return false;
  details.cancel();
  details.allowPropagation();
  return true;
}

/**
 * Filterable single select. Values are option ids; labels drive filtering and typeahead.
 * Base UI registers the popup as a child floating node, so Escape with the list open closes
 * only this popup even when the combobox sits inside a Dialog. Escape with the list closed
 * keeps the selection and reaches the parent. Clearing the text by editing reports `null`.
 */
export function Combobox({
  label,
  labelHidden,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  emptyMessage = 'No matches',
  required,
  disabled,
  name,
}: ComboboxProps) {
  const inputId = useId();
  const labelId = useId();
  const container = usePortalContainer();
  const field = useFieldContext();
  const isRequired = Boolean(required || field.required);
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
      items={items}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next, details) => {
        if (keepSelectionOnEscape(details)) return;
        onValueChange?.(next);
      }}
      onInputValueChange={(_next, details) => {
        keepSelectionOnEscape(details);
      }}
      required={isRequired || undefined}
      disabled={disabled}
      name={name}
    >
      <div className={control.stack}>
        <label id={labelId} htmlFor={inputId} className={labelHidden ? a11y.srOnly : control.label}>
          {label}
          {isRequired ? <RequiredMark /> : null}
        </label>
        <BaseCombobox.InputGroup className={cx(control.control, styles.group)}>
          {/* Base UI hides everything outside an open popup, the label included, so the input also
              names itself through aria-labelledby, which still resolves while the label is hidden. */}
          <BaseCombobox.Input
            id={inputId}
            aria-labelledby={labelId}
            className={styles.input}
            placeholder={placeholder}
          />
          <BaseCombobox.Trigger className={styles.trigger} aria-label={`Show ${label} options`}>
            <span className={control.adornment}>
              <ChevronDownIcon />
            </span>
          </BaseCombobox.Trigger>
        </BaseCombobox.InputGroup>
      </div>
      <BaseCombobox.Portal container={container}>
        <BaseCombobox.Positioner className={popup.positioner} sideOffset={6}>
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
