import { Fragment, type ReactNode } from 'react';
import { Menu as BaseMenu } from '@base-ui/react/menu';
import type { ButtonVariant, ControlSize } from '@boundui/contracts/literals';
import { usePortalContainer } from '../../theme/portal-container';
import { Glyph, buttonClass } from '../button/Button';
import { cx } from '../shared/cx';
import popup from '../../styles/popup.module.css';
import styles from './Menu.module.css';

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly tone?: 'default' | 'danger' | undefined;
  readonly separatorBefore?: boolean | undefined;
  readonly onSelect: () => void;
}

export type MenuTriggerModeProps =
  | {
      triggerIconOnly?: false | undefined;
      triggerLabel?: string | undefined;
    }
  | {
      triggerIconOnly: true;
      triggerLabel: string;
    };

export type MenuProps = MenuTriggerModeProps & {
  trigger: ReactNode;
  triggerVariant?: ButtonVariant | undefined;
  triggerSize?: ControlSize | undefined;
  items: readonly MenuItem[];
  align?: 'start' | 'center' | 'end' | undefined;
};

/** `trigger` is the content of the system trigger button, which keeps a single focusable control. */
export function Menu({
  trigger,
  triggerVariant = 'secondary',
  triggerSize = 'md',
  triggerIconOnly = false,
  triggerLabel,
  items,
  align = 'start',
}: MenuProps) {
  const container = usePortalContainer();

  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger
        className={buttonClass(triggerVariant, triggerSize, triggerIconOnly)}
        aria-label={triggerLabel}
      >
        {triggerIconOnly ? <Glyph>{trigger}</Glyph> : trigger}
      </BaseMenu.Trigger>
      <BaseMenu.Portal container={container}>
        <BaseMenu.Positioner className={popup.positioner} align={align} sideOffset={4}>
          <BaseMenu.Popup className={popup.surface}>
            {items.map((item, index) => (
              <Fragment key={item.id}>
                {item.separatorBefore && index > 0 ? (
                  <BaseMenu.Separator className={styles.separator} />
                ) : null}
                <BaseMenu.Item
                  className={cx(popup.item, item.tone === 'danger' && styles.danger)}
                  disabled={item.disabled}
                  onClick={item.onSelect}
                >
                  <span className={popup.itemText}>{item.label}</span>
                  {item.shortcut ? <kbd className={styles.shortcut}>{item.shortcut}</kbd> : null}
                </BaseMenu.Item>
              </Fragment>
            ))}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
