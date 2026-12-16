import { useRef, type ReactNode, type RefObject } from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { ButtonVariant, ControlSize, DialogSize } from '@boundui/contracts/literals';
import { usePortalContainer } from '../../theme/portal-container';
import { Button, buttonClass } from '../button/Button';
import { CloseGlyph, closeButtonClass } from '../shared/close';
import { cx } from '../shared/cx';
import overlay from '../../styles/overlay.module.css';

export interface ActionDescriptor {
  readonly label: string;
  readonly onClick?: (() => void) | undefined;
  readonly type?: 'button' | 'submit' | undefined;
  readonly form?: string | undefined;
  readonly loading?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly closesDialog?: boolean | undefined;
}

export interface DialogFooterProps {
  primaryAction?: ActionDescriptor | undefined;
  secondaryAction?: ActionDescriptor | undefined;
  cancelLabel?: string | undefined;
}

export type DialogTitleProps =
  { title: string; ariaLabelledBy?: never } | { title?: never; ariaLabelledBy: string };

export type DialogProps = DialogTitleProps & {
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  size?: DialogSize | undefined;
  description?: string | undefined;
  trigger?: ReactNode | undefined;
  triggerVariant?: ButtonVariant | undefined;
  triggerSize?: ControlSize | undefined;
  footer?: DialogFooterProps | undefined;
  children: ReactNode;
};

type DialogActions = BaseDialog.Root.Actions;

export interface OverlayCloseActions {
  close: () => void;
}

function FooterAction({
  action,
  variant,
  actionsRef,
}: {
  action: ActionDescriptor;
  variant: 'primary' | 'secondary';
  actionsRef: RefObject<OverlayCloseActions | null>;
}) {
  return (
    <Button
      type={action.type ?? 'button'}
      form={action.form}
      variant={variant}
      loading={action.loading}
      disabled={action.disabled}
      onClick={
        action.onClick || action.closesDialog
          ? () => {
              action.onClick?.();
              // Imperative close routes through onOpenChange, so controlled callers stay in sync.
              if (action.closesDialog) actionsRef.current?.close();
            }
          : undefined
      }
    >
      {action.label}
    </Button>
  );
}

/** Shared footer action bar for Dialog and Drawer so ActionDescriptor behavior stays identical. */
export function OverlayFooter({
  footer,
  actionsRef,
  closeRender,
  className,
}: {
  footer: DialogFooterProps;
  actionsRef: RefObject<OverlayCloseActions | null>;
  closeRender: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div className={cx(overlay.footer, className)}>
      {closeRender}
      {footer.secondaryAction ? (
        <FooterAction action={footer.secondaryAction} variant="secondary" actionsRef={actionsRef} />
      ) : null}
      {footer.primaryAction ? (
        <FooterAction action={footer.primaryAction} variant="primary" actionsRef={actionsRef} />
      ) : null}
    </div>
  );
}

export function Dialog({
  title,
  ariaLabelledBy,
  open,
  defaultOpen,
  onOpenChange,
  size = 'md',
  description,
  trigger,
  triggerVariant = 'secondary',
  triggerSize = 'md',
  footer,
  children,
}: DialogProps) {
  const container = usePortalContainer();
  const actionsRef = useRef<DialogActions | null>(null);
  // Only override Base UI's automatic Title labelling when the caller labels the dialog externally.
  const labelledBy = ariaLabelledBy ? { 'aria-labelledby': ariaLabelledBy } : {};

  return (
    <BaseDialog.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      actionsRef={actionsRef}
    >
      {trigger ? (
        <BaseDialog.Trigger className={buttonClass(triggerVariant, triggerSize)}>
          {trigger}
        </BaseDialog.Trigger>
      ) : null}
      <BaseDialog.Portal container={container}>
        <BaseDialog.Backdrop className={overlay.backdrop} />
        <BaseDialog.Popup
          className={cx(
            overlay.dialog,
            size === 'sm' && overlay.dialogSm,
            size === 'lg' && overlay.dialogLg,
          )}
          {...labelledBy}
        >
          <div className={overlay.header}>
            {title !== undefined ? (
              <BaseDialog.Title className={overlay.title}>{title}</BaseDialog.Title>
            ) : null}
            <BaseDialog.Close className={closeButtonClass} aria-label="Close">
              <CloseGlyph />
            </BaseDialog.Close>
          </div>
          {description ? (
            <BaseDialog.Description className={overlay.description}>
              {description}
            </BaseDialog.Description>
          ) : null}
          <div className={overlay.body}>{children}</div>
          {footer ? (
            <OverlayFooter
              footer={footer}
              actionsRef={actionsRef}
              closeRender={
                <BaseDialog.Close className={buttonClass('ghost')}>
                  {footer.cancelLabel ?? 'Cancel'}
                </BaseDialog.Close>
              }
            />
          ) : null}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
