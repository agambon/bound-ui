import type { Ref } from 'react';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import choice from '../../styles/choice.module.css';
import styles from './Switch.module.css';

export interface SwitchProps {
  label: string;
  checked?: boolean | undefined;
  defaultChecked?: boolean | undefined;
  onCheckedChange?: ((checked: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
  ref?: Ref<HTMLElement> | undefined;
}

export function Switch({
  label,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  name,
  ref,
}: SwitchProps) {
  return (
    <label className={choice.choice}>
      <BaseSwitch.Root
        ref={ref}
        className={styles.track}
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        name={name}
      >
        <BaseSwitch.Thumb className={styles.thumb} />
      </BaseSwitch.Root>
      {label}
    </label>
  );
}
