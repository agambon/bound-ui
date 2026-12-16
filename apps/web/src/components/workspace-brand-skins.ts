import type { ThemeMode } from '@boundui/tokens';
import { solveSpring } from '@boundui/tokens/motion';
import { BRAND_TOKEN_NAMES, solveBrandAccent } from './workbench/oklch-brand';
import { MOTION_FEEL_PROFILES, type FeelProfileId } from './motion/motion-presets';
import type {
  ExampleBrandThemeColors,
  ExplicitAccentMap,
  ThemePaletteMap,
} from './workspace-brand-palette-helpers';
import {
  EDITORIAL_THEMES,
  FROSTED_THEMES,
  INDUSTRIAL_ACCENTS,
  INDUSTRIAL_THEMES,
  SWISS_ACCENTS,
  SWISS_THEMES,
} from './workspace-brand-palettes-core';
import {
  CARBON_LIME_ACCENTS,
  CARBON_LIME_THEMES,
  CLINICAL_THEMES,
  EUCALYPTUS_ACCENTS,
  EUCALYPTUS_THEMES,
  VIOLET_THEMES,
} from './workspace-brand-palettes-extended';

export type { ExampleBrandThemeColors } from './workspace-brand-palette-helpers';

export const EXAMPLE_BRAND_IDS = [
  'default',
  'editorial',
  'swiss',
  'industrial',
  'frosted',
  'clinical',
  'carbon-lime',
  'eucalyptus',
  'violet',
] as const;
export type ExampleBrandId = (typeof EXAMPLE_BRAND_IDS)[number];
export type WorkspaceRailStyle = 'panel' | 'floating' | 'inverted';

export interface ExampleBrandSpec {
  readonly id: ExampleBrandId;
  readonly label: string;
  readonly description: string;
  readonly motionProfileId: FeelProfileId;
  readonly motionLabel: string;
  readonly railStyle: WorkspaceRailStyle;
  readonly chartBarRadius: number;
  /** When true, the rail and third KPI card nest an inverted-polarity ThemeProvider. */
  readonly hybridAccentCard?: boolean | undefined;
  /** Optional OKLCH accent solver input; omitted for Bound default and explicit accent maps. */
  readonly accent?: { readonly hue: number; readonly chroma: number } | undefined;
  /** Explicit four-theme accent maps for skins using dark ink on bright fills or achromatic CTAs. */
  readonly explicitAccent?: ExplicitAccentMap | undefined;
  readonly geometryVars: Readonly<Record<string, string>>;
  /** Scoped --bound-comp-* overrides mirroring WorkspacePreview.module.css for inspection export. */
  readonly scopedCompVars: Readonly<Record<string, string>>;
  readonly themeColors?: ThemePaletteMap | undefined;
}

const EDITORIAL_DISPLAY_SERIF =
  "'Newsreader', Georgia, 'Iowan Old Style', 'Palatino Linotype', serif";
const TECHNICAL_DISPLAY_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

export const EXAMPLE_BRANDS: readonly ExampleBrandSpec[] = [
  {
    id: 'default',
    label: 'Bound default',
    description:
      'The neutral starter shipped by Bound UI. Pick an example brand to see how token swaps reshape the same components.',
    motionProfileId: 'crisp',
    motionLabel: 'Crisp 280ms',
    railStyle: 'panel',
    chartBarRadius: 3,
    geometryVars: {},
    scopedCompVars: {},
  },
  {
    id: 'editorial',
    label: 'Editorial',
    description:
      'Warm alabaster stone, ivory cards, Newsreader serif display headings, burnt sienna accent, and 4px corners.',
    motionProfileId: 'calm',
    motionLabel: 'Calm 0% bounce',
    railStyle: 'panel',
    chartBarRadius: 2,
    accent: { hue: 52, chroma: 0.115 },
    geometryVars: {
      '--bound-font-display': EDITORIAL_DISPLAY_SERIF,
      '--bound-weight-bold': '600',
      '--bound-radius-sm': '0.1875rem',
      '--bound-radius-md': '0.25rem',
      '--bound-radius-lg': '0.375rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-badge-radius': 'var(--bound-radius-sm)',
    },
    themeColors: EDITORIAL_THEMES,
  },
  {
    id: 'swiss',
    label: 'Swiss Mono',
    description:
      'Pure achromatic ink and paper, monospace headings, sharp 0px corners everywhere, and flat elevation.',
    motionProfileId: 'snappy',
    motionLabel: 'Snappy 170ms',
    railStyle: 'panel',
    chartBarRadius: 0,
    explicitAccent: SWISS_ACCENTS,
    geometryVars: {
      '--bound-font-display': TECHNICAL_DISPLAY_MONO,
      '--bound-weight-bold': '600',
      '--bound-tracking-tight': '-0.03em',
      '--bound-radius-sm': '0px',
      '--bound-radius-md': '0px',
      '--bound-radius-lg': '0px',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-badge-radius': '0px',
    },
    themeColors: SWISS_THEMES,
  },
  {
    id: 'industrial',
    label: 'Industrial',
    description:
      'Putty-taupe backdrop, warm bone 18px cards, nested dark sidebar and quota card, signal orange CTA, and 6px controls.',
    motionProfileId: 'snappy',
    motionLabel: 'Snappy 170ms',
    railStyle: 'inverted',
    chartBarRadius: 2,
    hybridAccentCard: true,
    explicitAccent: INDUSTRIAL_ACCENTS,
    geometryVars: {
      '--bound-tracking-tight': '-0.03em',
      '--bound-radius-sm': '0.25rem',
      '--bound-radius-md': '0.375rem',
      '--bound-radius-lg': '1.125rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-badge-radius': 'var(--bound-radius-sm)',
      '--bound-comp-table-header-bg': 'var(--bound-surface-inset)',
    },
    themeColors: INDUSTRIAL_THEMES,
  },
  {
    id: 'frosted',
    label: 'Frosted',
    description:
      'Icy blue-white canvas, floating nav rail, pure white elevated cards with soft shadows, electric cobalt accent, and pill controls.',
    motionProfileId: 'lively',
    motionLabel: 'Lively 8% controls',
    railStyle: 'floating',
    chartBarRadius: 5,
    accent: { hue: 262, chroma: 0.195 },
    geometryVars: {
      '--bound-weight-bold': '500',
      '--bound-weight-semibold': '500',
      '--bound-tracking-tight': '-0.015em',
      '--bound-radius-sm': '0.5rem',
      '--bound-radius-md': '0.875rem',
      '--bound-radius-lg': '1.25rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-button-radius': 'var(--bound-radius-full)',
      '--bound-comp-input-radius': 'var(--bound-radius-full)',
    },
    themeColors: FROSTED_THEMES,
  },
  {
    id: 'clinical',
    label: 'Clinical',
    description:
      'Pure white hairline-first cards on a cool pale canvas, shaded slate table headers, clinical azure accent, and 8px controls.',
    motionProfileId: 'calm',
    motionLabel: 'Calm 0% bounce',
    railStyle: 'panel',
    chartBarRadius: 3,
    accent: { hue: 244, chroma: 0.165 },
    geometryVars: {
      '--bound-weight-bold': '600',
      '--bound-radius-sm': '0.375rem',
      '--bound-radius-md': '0.5rem',
      '--bound-radius-lg': '0.75rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-badge-radius': 'var(--bound-radius-sm)',
      '--bound-comp-table-header-bg': 'var(--bound-surface-inset)',
    },
    themeColors: CLINICAL_THEMES,
  },
  {
    id: 'carbon-lime',
    label: 'Carbon Lime',
    description:
      'Olive-carbon surfaces, acid chartreuse CTA with dark ink, monospace KPI numerals, nested contrast rail, and 4px tags.',
    motionProfileId: 'snappy',
    motionLabel: 'Snappy 170ms',
    railStyle: 'inverted',
    chartBarRadius: 2,
    hybridAccentCard: true,
    explicitAccent: CARBON_LIME_ACCENTS,
    geometryVars: {
      '--bound-font-display': TECHNICAL_DISPLAY_MONO,
      '--bound-weight-bold': '600',
      '--bound-tracking-tight': '-0.03em',
      '--bound-radius-sm': '0.25rem',
      '--bound-radius-md': '0.5rem',
      '--bound-radius-lg': '0.875rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-badge-radius': 'var(--bound-radius-sm)',
      '--bound-comp-table-header-bg': 'var(--bound-surface-inset)',
    },
    themeColors: CARBON_LIME_THEMES,
  },
  {
    id: 'eucalyptus',
    label: 'Eucalyptus',
    description:
      'Desaturated sage-mist canvas, floating nav rail, frosted mint cards, light display weights, and pill controls.',
    motionProfileId: 'calm',
    motionLabel: 'Calm 0% bounce',
    railStyle: 'floating',
    chartBarRadius: 5,
    explicitAccent: EUCALYPTUS_ACCENTS,
    geometryVars: {
      '--bound-weight-bold': '500',
      '--bound-weight-semibold': '500',
      '--bound-tracking-tight': '-0.015em',
      '--bound-radius-sm': '0.5rem',
      '--bound-radius-md': '0.875rem',
      '--bound-radius-lg': '1.25rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-button-radius': 'var(--bound-radius-full)',
      '--bound-comp-input-radius': 'var(--bound-radius-full)',
    },
    themeColors: EUCALYPTUS_THEMES,
  },
  {
    id: 'violet',
    label: 'Violet',
    description:
      'Lavender-mist Light and cosmic midnight Dark surfaces, electric amethyst accent, 16px cards, and pill buttons.',
    motionProfileId: 'lively',
    motionLabel: 'Lively 8% controls',
    railStyle: 'panel',
    chartBarRadius: 5,
    accent: { hue: 286, chroma: 0.175 },
    geometryVars: {
      '--bound-weight-bold': '600',
      '--bound-radius-sm': '0.5rem',
      '--bound-radius-md': '0.625rem',
      '--bound-radius-lg': '1rem',
      '--bound-border-width-thin': '1px',
    },
    scopedCompVars: {
      '--bound-comp-button-radius': 'var(--bound-radius-full)',
    },
    themeColors: VIOLET_THEMES,
  },
];

export const EXAMPLE_BRAND_OPTIONS = EXAMPLE_BRANDS.map((brand) => ({
  value: brand.id,
  label: brand.label,
}));

const MOTION_VAR_NAMES = [
  '--_bound-full-ease-spring',
  '--_bound-full-duration-spring',
  '--_bound-full-ease-spring-snappy',
  '--_bound-full-duration-spring-snappy',
  '--_bound-full-duration-fast',
  '--_bound-full-duration-base',
  '--_bound-full-duration-slow',
  '--_bound-full-motion-distance-sm',
  '--_bound-full-motion-distance-md',
] as const;

const GEOMETRY_VAR_NAMES = [
  '--bound-font-display',
  '--bound-weight-bold',
  '--bound-weight-semibold',
  '--bound-tracking-tight',
  '--bound-radius-sm',
  '--bound-radius-md',
  '--bound-radius-lg',
  '--bound-border-width-thin',
] as const;

const SURFACE_VAR_NAMES: readonly (keyof ExampleBrandThemeColors)[] = [
  '--bound-surface-canvas',
  '--bound-surface-subtle',
  '--bound-surface-elevated',
  '--bound-surface-inset',
  '--bound-text-primary',
  '--bound-text-secondary',
  '--bound-text-muted',
  '--bound-border-subtle',
  '--bound-border-default',
  '--bound-border-strong',
  '--bound-action-secondary-bg',
  '--bound-action-secondary-hover',
  '--bound-action-secondary-fg',
  '--bound-action-ghost-hover',
  '--bound-shadow-sm',
  '--bound-shadow-popover',
];

export const ALL_EXAMPLE_BRAND_VAR_NAMES: readonly string[] = [
  ...BRAND_TOKEN_NAMES,
  ...SURFACE_VAR_NAMES,
  ...GEOMETRY_VAR_NAMES,
  ...MOTION_VAR_NAMES,
];

/** Flips Light <-> Dark while keeping standard vs high contrast aligned for nested bento modules. */
export function getInvertedThemeMode(theme: ThemeMode): ThemeMode {
  switch (theme) {
    case 'light':
      return 'dark';
    case 'dark':
      return 'light';
    case 'light-contrast':
      return 'dark-contrast';
    case 'dark-contrast':
      return 'light-contrast';
  }
}

function buildMotionVars(profileId: FeelProfileId): Record<string, string> {
  const profile = MOTION_FEEL_PROFILES.find((entry) => entry.id === profileId);
  if (!profile) return {};
  const { config } = profile;
  const overlays = solveSpring(config.overlays);
  const controls = solveSpring(config.controls);
  return {
    '--_bound-full-ease-spring': overlays.cssLinear,
    '--_bound-full-duration-spring': `${overlays.settlingMs}ms`,
    '--_bound-full-ease-spring-snappy': controls.cssLinear,
    '--_bound-full-duration-spring-snappy': `${controls.settlingMs}ms`,
    '--_bound-full-duration-fast': `${config.fastMs}ms`,
    '--_bound-full-duration-base': `${config.baseMs}ms`,
    '--_bound-full-duration-slow': `${config.slowMs}ms`,
    '--_bound-full-motion-distance-sm': `${config.distanceSmPx}px`,
    '--_bound-full-motion-distance-md': `${config.distanceMdPx}px`,
  };
}

/** Resolves all CSS custom properties for an example brand in the active theme mode. */
export function resolveExampleBrandVars(
  brandId: ExampleBrandId,
  theme: ThemeMode,
): Readonly<Record<string, string>> {
  const brand = EXAMPLE_BRANDS.find((entry) => entry.id === brandId);
  if (!brand || brand.id === 'default') return {};

  const accentVars: Record<string, string> = brand.accent
    ? { ...solveBrandAccent(brand.accent.hue, brand.accent.chroma).themes[theme].cssVars }
    : brand.explicitAccent
      ? { ...brand.explicitAccent[theme] }
      : {};

  return {
    ...accentVars,
    ...(brand.themeColors ? brand.themeColors[theme] : {}),
    ...brand.geometryVars,
    ...buildMotionVars(brand.motionProfileId),
  };
}

/** Builds a copyable token CSS snapshot showing every active override for the inspection dialog. */
export function formatBrandTokenCss(
  brand: ExampleBrandSpec,
  theme: ThemeMode,
): { readonly css: string; readonly count: number } {
  if (brand.id === 'default') {
    return {
      count: 0,
      css: [
        '/* Bound default: 0 custom overrides. */',
        '/* Every component reads the shipped packages/tokens/dist/tokens.css values directly. */',
      ].join('\n'),
    };
  }

  const vars = resolveExampleBrandVars(brand.id, theme);
  const publicEntries = Object.entries(vars).filter(([name]) => !name.startsWith('--_bound-'));
  const scopedEntries = Object.entries(brand.scopedCompVars);
  const totalCount = publicEntries.length + scopedEntries.length;

  const lines: string[] = [
    `/* ${brand.label} example brand (${theme}) | ${totalCount} token overrides, 0 component CSS edits */`,
    '/* In a fork, commit these values in packages/tokens/src/protected/ and src/scoped/ then run npm run build. */',
    `:root[data-theme='${theme.startsWith('dark') ? 'dark' : 'light'}'] {`,
    ...publicEntries.map(([name, value]) => `  ${name}: ${value};`),
    ...scopedEntries.map(([name, value]) => `  ${name}: ${value};`),
    '}',
  ];

  if (brand.hybridAccentCard) {
    lines.push(
      '',
      '/* Opposite-polarity sidebar and Build quota card use <ThemeProvider theme="dark" | "light"> natively. */',
    );
  }

  return { css: lines.join('\n'), count: totalCount };
}
