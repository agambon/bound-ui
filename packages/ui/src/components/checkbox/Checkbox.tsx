import { forwardRef, useId, type Ref } from 'react';
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import type { ToggleControlLayout } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import { CheckIcon, MinusIcon } from '../shared/icons';
import a11y from '../../styles/a11y.module.css';
import choice from '../../styles/choice.module.css';
import styles from './Checkbox.module.css';

export interface CheckboxProps {
  label: string;
  labelHidden?: boolean | undefined;
  description?: string | undefined;
  layout?: ToggleControlLayout | undefined;
  checked?: boolean | undefined;
  indeterminate?: boolean | undefined;
  defaultChecked?: boolean | undefined;
  onCheckedChange?: ((checked: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLElement> | undefined;
}

export const Checkbox = forwardRef<HTMLElement, Omit<CheckboxProps, 'ref'>>(function Checkbox(
  {
    label,
    labelHidden = false,
    description,
    layout = 'inline',
    checked,
    indeterminate,
    defaultChecked,
    onCheckedChange,
    disabled,
    name,
  },
  ref,
) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const descriptionId = `${baseId}-description`;
  const isRow = layout === 'row' && !labelHidden;
  const hasSeparateText = !labelHidden && (Boolean(description) || isRow);
  const controlNode = (
    <BaseCheckbox.Root
      ref={ref}
      className={styles.box}
      checked={checked}
      indeterminate={indeterminate}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      name={name}
      aria-labelledby={hasSeparateText || labelHidden ? labelId : undefined}
      aria-describedby={description ? descriptionId : undefined}
    >
      <BaseCheckbox.Indicator className={styles.indicator}>
        {indeterminate ? <MinusIcon /> : <CheckIcon />}
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
  const textNode = labelHidden ? (
    <span id={labelId} className={a11y.srOnly}>
      {label}
    </span>
  ) : hasSeparateText ? (
    <span className={choice.choiceText}>
      <span id={labelId} className={choice.choiceLabel}>
        {label}
      </span>
      {description ? (
        <span id={descriptionId} className={choice.choiceDescription}>
          {description}
        </span>
      ) : null}
    </span>
  ) : (
    label
  );

  return (
    <label
      className={cx(
        choice.choice,
        isRow ? choice.choiceRow : Boolean(description) && choice.choiceWithDesc,
      )}
    >
      {isRow ? (
        <>
          {textNode}
          {controlNode}
        </>
      ) : (
        <>
          {controlNode}
          {textNode}
        </>
      )}
    </label>
  );
});
