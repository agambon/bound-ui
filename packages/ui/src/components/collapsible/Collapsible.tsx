import type { ReactNode } from 'react';
import { Collapsible as BaseCollapsible } from '@base-ui/react/collapsible';
import { ChevronDownIcon } from '../shared/icons';
import styles from './Collapsible.module.css';

export interface CollapsibleProps {
  trigger: ReactNode;
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  keepMounted?: boolean | undefined;
  children: ReactNode;
}

export function Collapsible({
  trigger,
  open,
  defaultOpen,
  onOpenChange,
  disabled,
  keepMounted,
  children,
}: CollapsibleProps) {
  return (
    <BaseCollapsible.Root
      className={styles.root}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
      disabled={disabled}
    >
      <BaseCollapsible.Trigger className={styles.trigger}>
        <span className={styles.label}>{trigger}</span>
        <span className={styles.chevron} aria-hidden="true">
          <ChevronDownIcon />
        </span>
      </BaseCollapsible.Trigger>
      <BaseCollapsible.Panel className={styles.panel} keepMounted={keepMounted}>
        <div className={styles.panelInner}>{children}</div>
      </BaseCollapsible.Panel>
    </BaseCollapsible.Root>
  );
}
