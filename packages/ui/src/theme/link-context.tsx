import { createContext, useContext, type ComponentType, type ReactNode } from 'react';

/** Props forwarded to a custom router link adapter provided via ThemeProvider. */
export interface BoundLinkRenderProps {
  href: string;
  className?: string | undefined;
  target?: string | undefined;
  rel?: string | undefined;
  'aria-current'?: 'page' | undefined;
  'aria-label'?: string | undefined;
  children: ReactNode;
}

export type BoundLinkComponent = ComponentType<BoundLinkRenderProps>;

/**
 * Router link adapter context. Defaults to `null`, which renders native `<a>` elements.
 * External links bypass this adapter and always render native anchors.
 */
export const LinkComponentContext = createContext<BoundLinkComponent | null>(null);

/** Returns the active router link component from ThemeProvider, or `null` for native anchors. */
export function useLinkComponent(): BoundLinkComponent | null {
  return useContext(LinkComponentContext);
}

interface BoundAnchorProps extends BoundLinkRenderProps {
  external?: boolean | undefined;
}

/** Matches scheme-qualified URLs (`https:`, `mailto:`, `tel:`) and protocol-relative `//` URLs. */
const NATIVE_HREF_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * Internal anchor renderer shared by Link, LinkButton, Breadcrumbs, and Pagination.
 * Uses the ThemeProvider link adapter for relative app routes and a native anchor when `external`
 * is set or `href` carries a URL scheme (`mailto:`, `tel:`, `https://`) or protocol-relative `//`.
 */
export function BoundAnchor({
  external = false,
  href,
  className,
  target,
  rel,
  'aria-current': ariaCurrent,
  'aria-label': ariaLabel,
  children,
}: BoundAnchorProps) {
  const LinkComponent = useLinkComponent();

  if (!external && !NATIVE_HREF_RE.test(href) && LinkComponent !== null) {
    return (
      <LinkComponent
        href={href}
        className={className}
        target={target}
        rel={rel}
        aria-current={ariaCurrent}
        aria-label={ariaLabel}
      >
        {children}
      </LinkComponent>
    );
  }

  return (
    <a
      href={href}
      className={className}
      target={target}
      rel={rel}
      aria-current={ariaCurrent}
      aria-label={ariaLabel}
    >
      {children}
    </a>
  );
}
