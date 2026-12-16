import { useRef, useState, type ReactNode } from 'react';
import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog';
import type {
  AlertDialogConfirmVariant,
  ButtonVariant,
  ControlSize,
} from '@boundui/contracts/literals';
import { usePortalContainer } from '../../theme/portal-container';
import { Alert } from '../alert/Alert';
import { Button, buttonClass } from '../button/Button';
import overlay from '../../styles/overlay.module.css';

export interface AlertDialogProps {
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: AlertDialogConfirmVariant | undefined;
  cancelLabel: string;
  onConfirm: () => void | Promise<void>;
  trigger?: ReactNode | undefined;
  triggerVariant?: ButtonVariant | undefined;
  triggerSize?: ControlSize | undefined;
}

const FALLBACK_ERROR = 'The action did not complete. Try again.';

function describeError(error: unknown): string {
  return error instanceof Error && error.message ? error.message : FALLBACK_ERROR;
}

/** Accepts any thenable, including Promises from another realm and non-native libraries. */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return value != null && typeof (value as PromiseLike<unknown>).then === 'function';
}

/**
 * Destructive confirmation. Focus starts on Cancel so a stray Enter never confirms.
 * An async `onConfirm` locks the dialog until it settles: resolution closes it, rejection keeps it
 * open with the error shown inline so the user can retry or cancel.
 */
export function AlertDialog({
  open,
  defaultOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  confirmVariant = 'destructive',
  cancelLabel,
  onConfirm,
  trigger,
  triggerVariant = 'destructive',
  triggerSize = 'md',
}: AlertDialogProps) {
  const container = usePortalContainer();
  const actionsRef = useRef<BaseAlertDialog.Root.Actions | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  // The ref guards re-entry synchronously; state alone would let a fast double click through.
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (
    nextOpen: boolean,
    details: BaseAlertDialog.Root.ChangeEventDetails,
  ) => {
    if (!nextOpen && pendingRef.current) {
      details.cancel();
      return;
    }
    if (!nextOpen) setError(null);
    onOpenChange?.(nextOpen);
  };

  const setLocked = (locked: boolean) => {
    pendingRef.current = locked;
    setPending(locked);
  };

  const confirm = () => {
    if (pendingRef.current) return;
    setError(null);
    let result: unknown;
    try {
      result = onConfirm();
    } catch (failure) {
      setError(describeError(failure));
      return;
    }
    if (!isThenable(result)) {
      actionsRef.current?.close();
      return;
    }
    setLocked(true);
    result.then(
      () => {
        setLocked(false);
        actionsRef.current?.close();
      },
      (failure: unknown) => {
        setLocked(false);
        setError(describeError(failure));
      },
    );
  };

  return (
    <BaseAlertDialog.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={handleOpenChange}
      actionsRef={actionsRef}
    >
      {trigger ? (
        <BaseAlertDialog.Trigger className={buttonClass(triggerVariant, triggerSize)}>
          {trigger}
        </BaseAlertDialog.Trigger>
      ) : null}
      <BaseAlertDialog.Portal container={container}>
        <BaseAlertDialog.Backdrop className={overlay.backdrop} />
        <BaseAlertDialog.Popup className={overlay.dialog} initialFocus={cancelRef}>
          <BaseAlertDialog.Title className={overlay.title}>{title}</BaseAlertDialog.Title>
          <BaseAlertDialog.Description className={overlay.description}>
            {description}
          </BaseAlertDialog.Description>
          {error ? <Alert tone="danger" title={error} /> : null}
          <div className={overlay.footer}>
            {/* aria-disabled rather than disabled keeps focus on Cancel while pending, instead of
                dropping it to <body>; the click guard blocks the close. */}
            <BaseAlertDialog.Close
              ref={cancelRef}
              className={buttonClass('secondary')}
              aria-disabled={pending || undefined}
              onClick={(event) => {
                if (pendingRef.current) event.preventBaseUIHandler();
              }}
            >
              {cancelLabel}
            </BaseAlertDialog.Close>
            <Button variant={confirmVariant} loading={pending} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </BaseAlertDialog.Popup>
      </BaseAlertDialog.Portal>
    </BaseAlertDialog.Root>
  );
}
