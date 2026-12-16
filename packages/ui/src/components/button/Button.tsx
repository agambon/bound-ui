import { forwardRef, type ReactNode, type Ref } from 'react';
import { Button as BaseButton } from '@base-ui/react/button';
import type { ButtonVariant, ControlSize, IconButtonVariant } from '@boundui/contracts/literals';
import { cx } from '../shared/cx';
import styles from './Button.module.css';

export interface ButtonProps {
  variant?: ButtonVariant | undefined;
  size?: ControlSize | undefined;
  fullWidth?: boolean | undefined;
  loading?: boolean | undefined;
  disabled?: boolean | undefined;
  type?: 'button' | 'submit' | 'reset' | undefined;
  form?: string | undefined;
  name?: string | undefined;
  value?: string | undefined;
  onClick?: (() => void) | undefined;
  ariaExpanded?: boolean | undefined;
  ariaControls?: string | undefined;
  ariaPressed?: boolean | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  children: ReactNode;
}

export interface IconButtonProps {
  label: string;
  variant?: IconButtonVariant | undefined;
  size?: ControlSize | undefined;
  loading?: boolean | undefined;
  disabled?: boolean | undefined;
  type?: 'button' | 'submit' | 'reset' | undefined;
  form?: string | undefined;
  name?: string | undefined;
  value?: string | undefined;
  onClick?: (() => void) | undefined;
  ariaExpanded?: boolean | undefined;
  ariaControls?: string | undefined;
  ariaPressed?: boolean | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  icon: ReactNode;
}

/**
 * Single source of button chrome, shared with Base UI trigger and close parts
 * (Dialog.Close, Menu.Trigger, Toast.Close) so every pressable surface matches.
 */
export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: ControlSize = 'md',
  iconOnly = false,
  fullWidth = false,
): string {
  return cx(
    styles.button,
    styles[variant],
    styles[size],
    iconOnly && styles.icon,
    fullWidth && styles.fullWidth,
  );
}

/** Wraps a glyph so icon sizing follows tokens and assistive tech skips the decorative SVG. */
export function Glyph({ children }: { children: ReactNode }) {
  return (
    <span className={styles.glyph} aria-hidden="true">
      {children}
    </span>
  );
}

// Defaults to secondary so a view only gains a primary action when the author asks for one.
export const Button = forwardRef<HTMLButtonElement, Omit<ButtonProps, 'ref'>>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    fullWidth = false,
    loading = false,
    disabled = false,
    type = 'button',
    form,
    name,
    value,
    onClick,
    ariaExpanded,
    ariaControls,
    ariaPressed,
    children,
  },
  ref,
) {
  return (
    <BaseButton
      ref={ref as Ref<HTMLElement> | undefined}
      type={type}
      form={form}
      name={name}
      value={value}
      className={buttonClass(variant, size, false, fullWidth)}
      disabled={disabled || loading}
      // Pending buttons stay focusable so keyboard focus is not dropped to <body> mid-action.
      focusableWhenDisabled={loading}
      aria-busy={loading || undefined}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-pressed={ariaPressed}
      onClick={onClick}
    >
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : null}
      {children}
    </BaseButton>
  );
});

export const IconButton = forwardRef<HTMLButtonElement, Omit<IconButtonProps, 'ref'>>(
  function IconButton(
    {
      label,
      variant = 'ghost',
      size = 'md',
      loading = false,
      disabled = false,
      type = 'button',
      form,
      name,
      value,
      onClick,
      ariaExpanded,
      ariaControls,
      ariaPressed,
      icon,
    },
    ref,
  ) {
    return (
      <BaseButton
        ref={ref as Ref<HTMLElement> | undefined}
        type={type}
        form={form}
        name={name}
        value={value}
        className={buttonClass(variant, size, true)}
        disabled={disabled || loading}
        focusableWhenDisabled={loading}
        aria-label={label}
        aria-busy={loading || undefined}
        aria-expanded={ariaExpanded}
        aria-controls={ariaControls}
        aria-pressed={ariaPressed}
        onClick={onClick}
      >
        {loading ? <span className={styles.spinner} aria-hidden="true" /> : <Glyph>{icon}</Glyph>}
      </BaseButton>
    );
  },
);
