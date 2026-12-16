import type { ReactNode } from 'react';
import { Popover as BasePopover } from '@base-ui/react/popover';
import type {
  ButtonVariant,
  ControlSize,
  PopoverAlign,
  PopoverSide,
} from '@boundui/contracts/literals';
import { usePortalContainer } from '../../theme/portal-container';
import { Glyph, buttonClass } from '../button/Button';
import { cx } from '../shared/cx';
import popup from '../../styles/popup.module.css';
import styles from './Popover.module.css';

export type PopoverTriggerModeProps =
  | {
      triggerIconOnly?: false | undefined;
      triggerLabel?: string | undefined;
    }
  | {
      triggerIconOnly: true;
      triggerLabel: string;
    };

export type PopoverProps = PopoverTriggerModeProps & {
  trigger: ReactNode;
  triggerVariant?: ButtonVariant | undefined;
  triggerSize?: ControlSize | undefined;
  title?: string | undefined;
  align?: PopoverAlign | undefined;
  side?: PopoverSide | undefined;
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  children: ReactNode;
};

const UNTITLED_NAME = 'Details';

/**
 * `trigger` is the content of the system trigger button, which keeps a single focusable control.
 * The popup is a dialog, so without a title it borrows triggerLabel or a text trigger as its name.
 */
export function Popover({
  trigger,
  triggerVariant = 'secondary',
  triggerSize = 'md',
  triggerIconOnly = false,
  triggerLabel,
  title,
  align,
  side,
  open,
  defaultOpen,
  onOpenChange,
  children,
}: PopoverProps) {
  const container = usePortalContainer();
  const fallbackName = title
    ? {}
    : {
        'aria-label':
          triggerLabel || (typeof trigger === 'string' && trigger ? trigger : UNTITLED_NAME),
      };

  return (
    <BasePopover.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <BasePopover.Trigger
        className={buttonClass(triggerVariant, triggerSize, triggerIconOnly)}
        aria-label={triggerLabel}
      >
        {triggerIconOnly ? <Glyph>{trigger}</Glyph> : trigger}
      </BasePopover.Trigger>
      <BasePopover.Portal container={container}>
        <BasePopover.Positioner
          className={popup.positioner}
          align={align}
          side={side}
          sideOffset={8}
        >
          <BasePopover.Popup className={cx(popup.surface, styles.popover)} {...fallbackName}>
            {title ? <BasePopover.Title className={styles.title}>{title}</BasePopover.Title> : null}
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
