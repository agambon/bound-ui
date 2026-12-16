import { icons as phosphor } from '@iconify-json/ph';
import {
  ICON_NAMES,
  OVERVIEW_ICON_NAMES,
  type IconMap,
  type IconName,
  type OverviewIconMap,
  type OverviewIconName,
} from './icon-names';

// Server only: imported from Astro frontmatter so the full Phosphor set never reaches a client chunk.
const PHOSPHOR_NAMES: Readonly<Record<IconName, string>> = {
  'arrow-down': 'arrow-down',
  'arrow-right': 'arrow-right',
  'arrow-up': 'arrow-up',
  benchmarks: 'chart-bar',
  components: 'squares-four',
  contrast: 'circle-half',
  copy: 'copy',
  demo: 'layout',
  diff: 'file-code',
  docs: 'book-open-text',
  download: 'download-simple',
  'file-text': 'file-text',
  filters: 'sliders-horizontal',
  github: 'github-logo',
  home: 'house',
  link: 'link-simple',
  menu: 'list',
  moon: 'moon',
  motion: 'wave-sine',
  play: 'play',
  reset: 'arrow-counter-clockwise',
  search: 'magnifying-glass',
  sort: 'arrows-down-up',
  sun: 'sun',
  swatches: 'swatches',
  wand: 'magic-wand',
  xray: 'scan',
};

const OVERVIEW_PHOSPHOR_NAMES: Readonly<Record<OverviewIconName, string>> = {
  warning: 'warning-circle-duotone',
  verified: 'check-circle-duotone',
  specs: 'ruler',
  'tool-tokens': 'swatches-duotone',
  'tool-motion': 'wave-sine-duotone',
  'tool-checker': 'file-code-duotone',
  'tool-components': 'squares-four-duotone',
  'tool-docs': 'book-open-text-duotone',
  'adopt-fork': 'git-fork-duotone',
  'adopt-ai': 'plugs-connected-duotone',
};

function phosphorBody(phName: string): string {
  const icon = phosphor.icons[phName];
  if (!icon) throw new Error(`Phosphor icon "${phName}" is missing from @iconify-json/ph.`);
  return icon.body;
}

function iconBody(name: IconName): string {
  return phosphorBody(PHOSPHOR_NAMES[name]);
}

/** Every shipped icon body, keyed by name, for the island `icons` prop. */
export function buildIconMap(): IconMap {
  return Object.fromEntries(ICON_NAMES.map((name) => [name, iconBody(name)])) as Record<
    IconName,
    string
  >;
}

/** Homepage-only Phosphor duotone icon bodies, serialized into `/` without bloating other routes. */
export function buildOverviewIconMap(): OverviewIconMap {
  return Object.fromEntries(
    OVERVIEW_ICON_NAMES.map((name) => [name, phosphorBody(OVERVIEW_PHOSPHOR_NAMES[name])]),
  ) as Record<OverviewIconName, string>;
}

/** Complete inline SVG for static Astro markup. */
export function iconSvg(name: IconName): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 256 256" aria-hidden="true" focusable="false">${iconBody(name)}</svg>`;
}
