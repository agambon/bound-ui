import { BREAKPOINTS } from '@boundui/contracts/literals';
import type { NewsletterConfig } from '../../../../site.config';
import type { IconMap, IconName } from './icon-names';

export type { NewsletterConfig };

export type RouteKey =
  | 'overview'
  | 'tokens'
  | 'motion'
  | 'checker'
  | 'components'
  | 'create'
  | 'benchmarks'
  | 'docs'
  | 'privacy'
  | 'not-found';

export type NavGroup = 'system' | 'proof' | 'reference';

export const NAV_GROUP_ORDER: readonly NavGroup[] = ['system', 'proof', 'reference'];

export const NAV_GROUP_LABELS: Readonly<Record<NavGroup, string>> = {
  system: 'System',
  proof: 'Proof',
  reference: 'Reference',
};

export interface NavRoute {
  readonly key: RouteKey;
  readonly href: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly icon: IconName;
  readonly group: NavGroup;
}

/** The overview at `/` is reached from the brand link, so the desktop tabs stay focused on tools. */
export const OVERVIEW_ROUTE: NavRoute = {
  key: 'overview',
  href: '/',
  label: 'Overview',
  icon: 'home',
  group: 'system',
};

export const NAV_ROUTES: readonly NavRoute[] = [
  {
    key: 'components',
    href: '/components/',
    label: 'Components',
    icon: 'components',
    group: 'system',
  },
  { key: 'tokens', href: '/tokens/', label: 'Tokens', icon: 'swatches', group: 'system' },
  { key: 'motion', href: '/motion/', label: 'Motion', icon: 'motion', group: 'system' },
  {
    key: 'create',
    href: '/create/',
    label: 'Create',
    description: 'Theme Workbench',
    icon: 'demo',
    group: 'system',
  },
  { key: 'checker', href: '/checker/', label: 'Code Checker', icon: 'diff', group: 'proof' },
  {
    key: 'benchmarks',
    href: '/benchmarks/',
    label: 'Benchmarks',
    icon: 'benchmarks',
    group: 'proof',
  },
  { key: 'docs', href: '/docs/', label: 'Docs', icon: 'docs', group: 'reference' },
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
