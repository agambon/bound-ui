import { Fragment, isValidElement, type ReactNode } from 'react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { usePortalContainer } from '../../theme/portal-container';
import { Button, IconButton } from '../button/Button';
import { Link } from '../link/Link';
import { LinkButton } from '../link-button/LinkButton';
import styles from './Tooltip.module.css';

export interface TooltipProps {
  content: string;
  children: ReactNode;
}

const FOCUSABLE_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea']);
const FOCUSABLE_COMPONENTS = new Set<unknown>([Button, IconButton, Link, LinkButton]);

/** True when the trigger content already provides its own Tab stop. */
function hasOwnTabStop(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some(hasOwnTabStop);
  if (!isValidElement<{ children?: ReactNode; tabIndex?: number }>(node)) return false;
  if (node.type === Fragment) return hasOwnTabStop(node.props.children);
  if (node.props.tabIndex !== undefined) return true;
  return typeof node.type === 'string'
    ? FOCUSABLE_TAGS.has(node.type)
    : FOCUSABLE_COMPONENTS.has(node.type);
}

/**
 * Supplementary plain-text hint. The trigger renders as a <span> wrapper so interactive children
 * (an IconButton) keep their own semantics while focus and hover bubble to the wrapper. Text and
 * other non-interactive children make the wrapper itself the Tab stop, so keyboard users can still
 * reach the hint.
 */
export function Tooltip({ content, children }: TooltipProps) {
  const container = usePortalContainer();

  return (
    <BaseTooltip.Provider>
      <BaseTooltip.Root>
        <BaseTooltip.Trigger
          render={<span />}
          className={styles.anchor}
          tabIndex={hasOwnTabStop(children) ? undefined : 0}
        >
          {children}
        </BaseTooltip.Trigger>
        <BaseTooltip.Portal container={container}>
          <BaseTooltip.Positioner className={styles.positioner} sideOffset={6}>
            <BaseTooltip.Popup className={styles.tooltip}>{content}</BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </BaseTooltip.Provider>
  );
}
