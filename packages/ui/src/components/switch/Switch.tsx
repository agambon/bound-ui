import { forwardRef, useId, type Ref } from 'react';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import type { ToggleControlLayout } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import choice from '../../styles/choice.module.css';
import styles from './Switch.module.css';

export interface SwitchProps {
  label: string;
  description?: string | undefined;
  layout?: ToggleControlLayout | undefined;
  checked?: boolean | undefined;
  defaultChecked?: boolean | undefined;
  onCheckedChange?: ((checked: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLElement> | undefined;
}

export const Switch = forwardRef<HTMLElement, Omit<SwitchProps, 'ref'>>(function Switch(
  {
    label,
    description,
    layout = 'inline',
    checked,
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
  const isRow = layout === 'row';
  const hasSeparateText = Boolean(description) || isRow;
  const controlNode = (
    <BaseSwitch.Root
      ref={ref}
      className={styles.track}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      name={name}
      aria-labelledby={hasSeparateText ? labelId : undefined}
      aria-describedby={description ? descriptionId : undefined}
    >
      <BaseSwitch.Thumb className={styles.thumb} />
    </BaseSwitch.Root>
  );
  const textNode = hasSeparateText ? (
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
