import type { ReactNode } from 'react';
import type { ButtonVariant, ControlSize } from '@boundui/contracts/literals';
import { BoundAnchor } from '../../theme/link-context';
import { buttonClass } from '../button/Button';
import { ExternalCue } from '../link/Link';

export interface LinkButtonProps {
  href: string;
  variant?: ButtonVariant | undefined;
  size?: ControlSize | undefined;
  fullWidth?: boolean | undefined;
  external?: boolean | undefined;
  ariaCurrent?: 'page' | undefined;
  children: ReactNode;
}

/**
 * Semantic anchor styled with Button chrome so navigation links never masquerade as `<button>`.
 * Uses ThemeProvider's `linkComponent` adapter for internal URLs and a native anchor when external.
 */
export function LinkButton({
  href,
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  external = false,
  ariaCurrent,
  children,
}: LinkButtonProps) {
  return (
    <BoundAnchor
      external={external}
      href={href}
      className={buttonClass(variant, size, false, fullWidth)}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      aria-current={ariaCurrent}
    >
      {children}
      {external ? <ExternalCue /> : null}
    </BoundAnchor>
  );
}
