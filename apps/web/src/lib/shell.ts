import { BREAKPOINTS } from '@bound/contracts/literals';
import type { NewsletterConfig } from '../../../../site.config';
import type { IconMap, IconName } from './icon-names';

export type { NewsletterConfig };

export type RouteKey =
  | 'overview'
  | 'tokens'
  | 'motion'
  | 'checker'
  | 'components'
  | 'demo'
  | 'evals'
  | 'docs'
  | 'privacy'
  | 'not-found';

export interface NavRoute {
  readonly key: RouteKey;
  readonly href: string;
  readonly label: string;
  readonly icon: IconName;
}

/** The overview at `/` is reached from the brand link, so the desktop tabs stay focused on tools. */
export const OVERVIEW_ROUTE: NavRoute = {
  key: 'overview',
  href: '/',
  label: 'Overview',
  icon: 'home',
};

export const NAV_ROUTES: readonly NavRoute[] = [
  { key: 'tokens', href: '/tokens/', label: 'Tokens', icon: 'swatches' },
  { key: 'motion', href: '/motion/', label: 'Motion', icon: 'motion' },
  { key: 'checker', href: '/checker/', label: 'Code Checker', icon: 'diff' },
  { key: 'components', href: '/components/', label: 'Components', icon: 'components' },
  { key: 'demo', href: '/demo/', label: 'Demo', icon: 'demo' },
  { key: 'evals', href: '/evals/', label: 'Evals', icon: 'xray' },
  { key: 'docs', href: '/docs/', label: 'Docs', icon: 'docs' },
];

/**
 * Matches the CSS breakpoint where the token workbench studio pane and filter facets move into
 * drawers (below 1200px at a 16px root) so the split workspace never crowds into a horizontal scrollbar.
 */
export const COMPACT_LAYOUT_QUERY = `(width < ${BREAKPOINTS.xl})`;

/** Slim, serializable lookup for the command palette, built at compile time per page. */
export interface CommandIndex {
  readonly components: readonly { readonly id: string; readonly name: string }[];
  readonly tokens: readonly string[];
}

/** Props every route island passes to AppShell. */
export interface ShellData {
  readonly route: RouteKey;
  readonly brand: string;
  readonly author: string;
  readonly authorUrl: string;
  readonly projectsUrl: string;
  readonly repoUrl: string;
  readonly newsletter: NewsletterConfig | null;
  readonly commands: CommandIndex;
  readonly icons: IconMap;
}
