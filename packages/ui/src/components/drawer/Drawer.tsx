import { useRef, type ReactNode } from 'react';
import { Drawer as BaseDrawer } from '@base-ui/react/drawer';
import type { ButtonVariant, ControlSize, DrawerSide } from '@boundui/contracts/literals';
import { useBoundDirection } from '../../theme/direction';
import { usePortalContainer } from '../../theme/portal-container';
import { buttonClass } from '../button/Button';
import { OverlayFooter, type DialogFooterProps } from '../dialog/Dialog';
import { CloseGlyph, closeButtonClass } from '../shared/close';
import overlay from '../../styles/overlay.module.css';
import styles from './Drawer.module.css';

export interface DrawerProps {
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  side?: DrawerSide | undefined;
  title: string;
  description?: string | undefined;
  trigger?: ReactNode | undefined;
  triggerVariant?: ButtonVariant | undefined;
  triggerSize?: ControlSize | undefined;
  footer?: DialogFooterProps | undefined;
  children: ReactNode;
}

export function Drawer({
  open,
  defaultOpen,
  onOpenChange,
  side = 'end',
  title,
  description,
  trigger,
  triggerVariant = 'secondary',
  triggerSize = 'md',
  footer,
  children,
}: DrawerProps) {
  const container = usePortalContainer();
  const direction = useBoundDirection();
  const actionsRef = useRef<BaseDrawer.Root.Actions | null>(null);
  const resolvedSide: 'left' | 'right' =
    side === 'start'
      ? direction === 'rtl'
        ? 'right'
        : 'left'
      : side === 'end'
        ? direction === 'rtl'
          ? 'left'
          : 'right'
        : side;

  return (
    <BaseDrawer.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      actionsRef={actionsRef}
      // Swiping toward the docked physical edge dismisses the panel.
      swipeDirection={resolvedSide}
    >
      {trigger ? (
        <BaseDrawer.Trigger className={buttonClass(triggerVariant, triggerSize)}>
          {trigger}
        </BaseDrawer.Trigger>
      ) : null}
      <BaseDrawer.Portal container={container}>
        <BaseDrawer.Backdrop className={overlay.backdrop} />
        <BaseDrawer.Viewport className={styles.viewport} data-side={resolvedSide}>
          <BaseDrawer.Popup className={styles.panel} data-side={resolvedSide}>
            <BaseDrawer.Content className={styles.content}>
              <div className={overlay.header}>
                <BaseDrawer.Title className={overlay.title}>{title}</BaseDrawer.Title>
                <BaseDrawer.Close className={closeButtonClass} aria-label="Close">
                  <CloseGlyph />
                </BaseDrawer.Close>
              </div>
              {description ? (
                <BaseDrawer.Description className={overlay.description}>
                  {description}
                </BaseDrawer.Description>
              ) : null}
              <div className={overlay.body}>{children}</div>
              {footer ? (
                <OverlayFooter
                  footer={footer}
                  actionsRef={actionsRef}
                  className={styles.footer}
                  closeRender={
                    <BaseDrawer.Close className={buttonClass('ghost')}>
                      {footer.cancelLabel ?? 'Cancel'}
                    </BaseDrawer.Close>
                  }
                />
              ) : null}
            </BaseDrawer.Content>
          </BaseDrawer.Popup>
        </BaseDrawer.Viewport>
      </BaseDrawer.Portal>
    </BaseDrawer.Root>
  );
}
