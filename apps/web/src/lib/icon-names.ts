// The only Phosphor icons the site ships; lib/icons.ts extracts these bodies at build time.
export const ICON_NAMES = [
  'arrow-down',
  'arrow-right',
  'arrow-up',
  'benchmarks',
  'components',
  'contrast',
  'copy',
  'demo',
  'diff',
  'docs',
  'download',
  'file-text',
  'filters',
  'github',
  'home',
  'link',
  'menu',
  'moon',
  'motion',
  'play',
  'reset',
  'search',
  'sort',
  'sun',
  'swatches',
  'wand',
  'xray',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/** Inner SVG markup per icon on Phosphor's 256 unit viewBox, serialized into each island's props. */
export type IconMap = Readonly<Record<IconName, string>>;

// Homepage-only Phosphor icons, serialized only into `/` so other routes stay lean.
export const OVERVIEW_ICON_NAMES = [
  'warning',
  'verified',
  'specs',
  'tool-tokens',
  'tool-motion',
  'tool-checker',
  'tool-components',
  'tool-docs',
  'adopt-fork',
  'adopt-ai',
] as const;

export type OverviewIconName = (typeof OVERVIEW_ICON_NAMES)[number];
export type OverviewIconMap = Readonly<Record<OverviewIconName, string>>;
