import { useCallback, type ReactNode } from 'react';
import { Toast } from '@base-ui/react/toast';
import type { StatusTone } from '@boundui/contracts/literals';
import { useBoundDirection } from '../../theme/direction';
import { usePortalContainer } from '../../theme/portal-container';
import { buttonClass } from '../button/Button';
import { CloseGlyph, closeButtonClass } from '../shared/close';
import styles from './Toast.module.css';

export interface ToastAction {
  readonly label: string;
  readonly onClick: () => void;
}

export interface ToastMessage {
  readonly id?: string | undefined;
  readonly title: string;
  readonly description?: string | undefined;
  readonly tone?: StatusTone | undefined;
  readonly duration?: number | undefined;
  readonly action?: ToastAction | undefined;
}

export interface ToastProviderProps {
  children: ReactNode;
}

const LTR_SWIPE_DIRECTIONS: ('down' | 'right')[] = ['down', 'right'];
const RTL_SWIPE_DIRECTIONS: ('down' | 'left')[] = ['down', 'left'];
const actionButtonClass = buttonClass('secondary', 'sm');

function ToastList() {
  const { toasts } = Toast.useToastManager();
  const container = usePortalContainer();
  const direction = useBoundDirection();
  const swipeDirection = direction === 'rtl' ? RTL_SWIPE_DIRECTIONS : LTR_SWIPE_DIRECTIONS;

  return (
    <Toast.Portal container={container}>
      <Toast.Viewport className={styles.viewport}>
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            toast={toast}
            swipeDirection={swipeDirection}
            className={styles.toast}
          >
            <Toast.Content className={styles.content}>
              <Toast.Title className={styles.title} />
              <Toast.Description className={styles.description} />
            </Toast.Content>
            <Toast.Action className={actionButtonClass} />
            <Toast.Close className={closeButtonClass} aria-label="Dismiss notification">
              <CloseGlyph />
            </Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

/** Hosts one accessible toast viewport for the subtree; render once near the app root. */
export function ToastProvider({ children }: ToastProviderProps) {
  return (
    <Toast.Provider limit={3}>
      {children}
      <ToastList />
    </Toast.Provider>
  );
}

/** Queues or dismisses notifications. Actionable toasts default to 10s; pass duration: 0 to persist. */
export function useToast(): {
  toast: (message: ToastMessage) => string;
  dismiss: (id: string) => void;
} {
  const { add, close } = Toast.useToastManager();
  const toast = useCallback(
    ({ id, title, description, tone = 'neutral', duration, action }: ToastMessage) => {
      let toastId = id ?? '';
      toastId = add({
        id,
        title,
        description,
        type: tone,
        priority: !action && (tone === 'danger' || tone === 'warning') ? 'high' : 'low',
        timeout: duration ?? (action ? 10000 : undefined),
        actionProps: action
          ? {
              children: action.label,
              onClick: () => {
                action.onClick();
                close(toastId);
              },
            }
          : undefined,
      });
      return toastId;
    },
    [add, close],
  );
  return { toast, dismiss: close };
}
