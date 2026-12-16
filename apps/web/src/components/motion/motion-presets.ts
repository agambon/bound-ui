import type { TokenName } from '@boundui/tokens';
import {
  BOUND_MOTION_DURATIONS,
  BOUND_MOTION_SPRINGS,
  DEFAULT_SPRING_GRID,
  type NumericGridRange,
  type SpringGridBounds,
  type SpringParams,
} from '@boundui/tokens/motion';
import rawMotionSource from '@boundui/tokens/motion-source';

export type SliderRange = NumericGridRange;

export type MotionEditTier = 'overlays' | 'controls' | 'panels' | 'loaders';
export type SpringTier = 'overlays' | 'controls';
export type FeelProfileId =
  'crisp' | 'snappy' | 'calm' | 'lively' | 'editorial' | 'expressive' | 'bouncy';

export interface MotionStudioConfig {
  readonly overlays: SpringParams;
  readonly controls: SpringParams;
  readonly fastMs: number;
  readonly baseMs: number;
  readonly slowMs: number;
  readonly staggerMs: number;
  readonly distanceSmPx: number;
  readonly distanceMdPx: number;
  readonly spinnerMs: number;
  readonly ambientMs: number;
}

export interface MotionFeelProfile {
  readonly id: FeelProfileId;
  readonly label: string;
  readonly description: string;
  readonly config: MotionStudioConfig;
}

export const STUDIO_SPRING_GRID: SpringGridBounds = DEFAULT_SPRING_GRID;

export const STIFFNESS_RANGE: SliderRange = STUDIO_SPRING_GRID.stiffness;
export const DAMPING_RANGE: SliderRange = STUDIO_SPRING_GRID.damping;
export const MASS_RANGE: SliderRange = STUDIO_SPRING_GRID.mass;

export const FAST_RANGE: SliderRange = { min: 0, max: 300, step: 10 };
export const BASE_RANGE: SliderRange = { min: 0, max: 400, step: 10 };
export const SLOW_RANGE: SliderRange = { min: 0, max: 600, step: 10 };
export const STAGGER_RANGE: SliderRange = STUDIO_SPRING_GRID.stagger;
export const DISTANCE_SM_RANGE: SliderRange = { min: 0, max: 12, step: 1 };
export const DISTANCE_MD_RANGE: SliderRange = { min: 0, max: 32, step: 2 };

export const SPINNER_RANGE: SliderRange = { min: 300, max: 1500, step: 50 };
export const AMBIENT_RANGE: SliderRange = { min: 600, max: 3000, step: 100 };

export const DEFAULT_MOTION_CONFIG: MotionStudioConfig = {
  overlays: {
    stiffness: BOUND_MOTION_SPRINGS.spring.full.stiffness,
    damping: BOUND_MOTION_SPRINGS.spring.full.damping,
    mass: BOUND_MOTION_SPRINGS.spring.full.mass,
  },
  controls: {
    stiffness: BOUND_MOTION_SPRINGS['spring-snappy'].full.stiffness,
    damping: BOUND_MOTION_SPRINGS['spring-snappy'].full.damping,
    mass: BOUND_MOTION_SPRINGS['spring-snappy'].full.mass,
  },
  fastMs: BOUND_MOTION_DURATIONS.fast.fullMs,
  baseMs: BOUND_MOTION_DURATIONS.base.fullMs,
  slowMs: BOUND_MOTION_DURATIONS.slow.fullMs,
  staggerMs: BOUND_MOTION_DURATIONS.stagger.fullMs,
  distanceSmPx: rawMotionSource.motion['distance-sm'].$value.value,
  distanceMdPx: rawMotionSource.motion['distance-md'].$value.value,
  spinnerMs: BOUND_MOTION_DURATIONS.spinner.fullMs,
  ambientMs: BOUND_MOTION_DURATIONS.ambient.fullMs,
};

export const MOTION_FEEL_PROFILES: readonly MotionFeelProfile[] = [
  {
    id: 'crisp',
    label: 'Crisp (Bound default)',
    description:
      'Light 6% spring bounce on overlays and switches, with 120ms hovers, 200ms accordions, and 320ms drawers.',
    config: DEFAULT_MOTION_CONFIG,
  },
  {
    id: 'snappy',
    label: 'Snappy',
    description:
      'Fastest critically damped 0% bounce curves (170ms) and tight panels for keyboard-first power tools.',
    config: {
      overlays: { stiffness: 800, damping: 40, mass: 0.5 },
      controls: { stiffness: 800, damping: 40, mass: 0.5 },
      fastMs: 80,
      baseMs: 140,
      slowMs: 200,
      staggerMs: 15,
      distanceSmPx: 2,
      distanceMdPx: 6,
      spinnerMs: 450,
      ambientMs: 900,
    },
  },
  {
    id: 'calm',
    label: 'Calm',
    description:
      'Calm critically damped 0% bounce curves and tighter panels for dense productivity apps.',
    config: {
      overlays: { stiffness: 480, damping: 44, mass: 1 },
      controls: { stiffness: 700, damping: 53, mass: 1 },
      fastMs: 100,
      baseMs: 180,
      slowMs: 280,
      staggerMs: 30,
      distanceSmPx: 2,
      distanceMdPx: 8,
      spinnerMs: 650,
      ambientMs: 1200,
    },
  },
  {
    id: 'lively',
    label: 'Lively',
    description:
      'Steady 0% bounce overlays paired with punchy 8% bounce switches, tabs, and segmented controls.',
    config: {
      overlays: { stiffness: 480, damping: 44, mass: 1 },
      controls: { stiffness: 620, damping: 31, mass: 1 },
      fastMs: 110,
      baseMs: 190,
      slowMs: 300,
      staggerMs: 35,
      distanceSmPx: 4,
      distanceMdPx: 10,
      spinnerMs: 700,
      ambientMs: 1400,
    },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    description:
      'Heavier mass and unhurried 0% bounce deceleration for reading and content-led surfaces.',
    config: {
      overlays: { stiffness: 260, damping: 38, mass: 1.4 },
      controls: { stiffness: 360, damping: 42, mass: 1.2 },
      fastMs: 140,
      baseMs: 240,
      slowMs: 380,
      staggerMs: 30,
      distanceSmPx: 4,
      distanceMdPx: 14,
      spinnerMs: 900,
      ambientMs: 1800,
    },
  },
  {
    id: 'expressive',
    label: 'Expressive',
    description:
      'Livelier 8 to 9% spring settle (still inside the 9.48% guardrail) with slightly longer travel.',
    config: {
      overlays: { stiffness: 320, damping: 22, mass: 1 },
      controls: { stiffness: 460, damping: 26, mass: 1 },
      fastMs: 120,
      baseMs: 220,
      slowMs: 360,
      staggerMs: 45,
      distanceSmPx: 6,
      distanceMdPx: 16,
      spinnerMs: 750,
      ambientMs: 1600,
    },
  },
  {
    id: 'bouncy',
    label: 'Too bouncy (fails checks)',
    description:
      'Intentionally breaks damping, settling, stagger, and travel limits across groups so you can test automatic fixes.',
    config: {
      overlays: { stiffness: 420, damping: 11, mass: 1 },
      controls: { stiffness: 520, damping: 14, mass: 1 },
      fastMs: 160,
      baseMs: 260,
      slowMs: 420,
      staggerMs: 100,
      distanceSmPx: 10,
      distanceMdPx: 28,
      spinnerMs: 900,
      ambientMs: 1800,
    },
  },
];

export const PLAYBACK_SPEEDS = [
  { value: '1', label: '1x', multiplier: 1 },
  { value: '0.5', label: '0.5x', multiplier: 0.5 },
  { value: '0.25', label: '0.25x', multiplier: 0.25 },
] as const;

export type PlaybackSpeedValue = (typeof PLAYBACK_SPEEDS)[number]['value'];

function springsEqual(a: SpringParams, b: SpringParams): boolean {
  return a.stiffness === b.stiffness && a.damping === b.damping && Math.abs(a.mass - b.mass) < 1e-6;
}

export function configsEqual(a: MotionStudioConfig, b: MotionStudioConfig): boolean {
  return (
    springsEqual(a.overlays, b.overlays) &&
    springsEqual(a.controls, b.controls) &&
    a.fastMs === b.fastMs &&
    a.baseMs === b.baseMs &&
    a.slowMs === b.slowMs &&
    a.staggerMs === b.staggerMs &&
    a.distanceSmPx === b.distanceSmPx &&
    a.distanceMdPx === b.distanceMdPx &&
    a.spinnerMs === b.spinnerMs &&
    a.ambientMs === b.ambientMs
  );
}

export function matchingFeelProfileId(config: MotionStudioConfig): FeelProfileId | 'custom' {
  const match = MOTION_FEEL_PROFILES.find((profile) => configsEqual(profile.config, config));
  return match ? match.id : 'custom';
}

export function modifiedTiers(config: MotionStudioConfig): readonly MotionEditTier[] {
  const base = DEFAULT_MOTION_CONFIG;
  const changed: MotionEditTier[] = [];
  if (!springsEqual(config.overlays, base.overlays)) changed.push('overlays');
  if (!springsEqual(config.controls, base.controls)) changed.push('controls');
  if (
    config.fastMs !== base.fastMs ||
    config.baseMs !== base.baseMs ||
    config.slowMs !== base.slowMs ||
    config.staggerMs !== base.staggerMs ||
    config.distanceSmPx !== base.distanceSmPx ||
    config.distanceMdPx !== base.distanceMdPx
  ) {
    changed.push('panels');
  }
  if (config.spinnerMs !== base.spinnerMs || config.ambientMs !== base.ambientMs) {
    changed.push('loaders');
  }
  return changed;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundToStep(value: number, step: number): number {
  const scaled = Math.round(value / step) * step;
  return Number(scaled.toFixed(4));
}

function parseFiniteParam(params: URLSearchParams, key: string): number | undefined {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return undefined;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

/** Parses full 4-tier shareable query parameters (backward-compatible with ?k=&c=&m=&stagger=). */
export function readMotionConfigFromSearch(search: string): MotionStudioConfig | null {
  const query = new URLSearchParams(search);
  const keys = [
    'k',
    'c',
    'm',
    'ck',
    'cc',
    'cm',
    'fast',
    'base',
    'slow',
    'stagger',
    'dsm',
    'dmd',
    'spinner',
    'ambient',
  ];
  if (!keys.some((key) => parseFiniteParam(query, key) !== undefined)) return null;

  const base = DEFAULT_MOTION_CONFIG;
  const pick = (key: string, fallback: number, min: number, max: number, step = 1) => {
    const raw = parseFiniteParam(query, key);
    return raw === undefined ? fallback : roundToStep(clamp(raw, min, max), step);
  };

  return {
    overlays: {
      stiffness: pick('k', base.overlays.stiffness, STIFFNESS_RANGE.min, STIFFNESS_RANGE.max),
      damping: pick('c', base.overlays.damping, DAMPING_RANGE.min, DAMPING_RANGE.max),
      mass: pick('m', base.overlays.mass, MASS_RANGE.min, MASS_RANGE.max, MASS_RANGE.step),
    },
    controls: {
      stiffness: pick('ck', base.controls.stiffness, STIFFNESS_RANGE.min, STIFFNESS_RANGE.max),
      damping: pick('cc', base.controls.damping, DAMPING_RANGE.min, DAMPING_RANGE.max),
      mass: pick('cm', base.controls.mass, MASS_RANGE.min, MASS_RANGE.max, MASS_RANGE.step),
    },
    fastMs: pick('fast', base.fastMs, FAST_RANGE.min, FAST_RANGE.max),
    baseMs: pick('base', base.baseMs, BASE_RANGE.min, BASE_RANGE.max),
    slowMs: pick('slow', base.slowMs, SLOW_RANGE.min, SLOW_RANGE.max),
    staggerMs: pick('stagger', base.staggerMs, STAGGER_RANGE.min, STAGGER_RANGE.max),
    distanceSmPx: pick('dsm', base.distanceSmPx, DISTANCE_SM_RANGE.min, DISTANCE_SM_RANGE.max),
    distanceMdPx: pick('dmd', base.distanceMdPx, DISTANCE_MD_RANGE.min, DISTANCE_MD_RANGE.max),
    spinnerMs: pick('spinner', base.spinnerMs, SPINNER_RANGE.min, SPINNER_RANGE.max),
    ambientMs: pick('ambient', base.ambientMs, AMBIENT_RANGE.min, AMBIENT_RANGE.max),
  };
}

/** Encodes the full 4-tier motion config as a compact query string (omitting unchanged defaults). */
export function buildMotionConfigSearch(config: MotionStudioConfig): string {
  const base = DEFAULT_MOTION_CONFIG;
  const query = new URLSearchParams();
  query.set('k', String(Math.round(config.overlays.stiffness)));
  query.set('c', String(Math.round(config.overlays.damping)));
  query.set('m', String(Number(config.overlays.mass.toFixed(1))));
  query.set('stagger', String(Math.round(config.staggerMs)));

  if (!springsEqual(config.controls, base.controls)) {
    query.set('ck', String(Math.round(config.controls.stiffness)));
    query.set('cc', String(Math.round(config.controls.damping)));
    query.set('cm', String(Number(config.controls.mass.toFixed(1))));
  }
  if (config.fastMs !== base.fastMs) query.set('fast', String(Math.round(config.fastMs)));
  if (config.baseMs !== base.baseMs) query.set('base', String(Math.round(config.baseMs)));
  if (config.slowMs !== base.slowMs) query.set('slow', String(Math.round(config.slowMs)));
  if (config.distanceSmPx !== base.distanceSmPx) {
    query.set('dsm', String(Math.round(config.distanceSmPx)));
  }
  if (config.distanceMdPx !== base.distanceMdPx) {
    query.set('dmd', String(Math.round(config.distanceMdPx)));
  }
  if (config.spinnerMs !== base.spinnerMs) {
    query.set('spinner', String(Math.round(config.spinnerMs)));
  }
  if (config.ambientMs !== base.ambientMs) {
    query.set('ambient', String(Math.round(config.ambientMs)));
  }
  return `?${query.toString()}`;
}

export interface XraySpecimen {
  readonly id: MotionEditTier;
  readonly title: string;
  readonly tier: string;
  readonly summary: string;
  readonly tokens: readonly TokenName[];
}

/** Contract-typed token manifest per bench card; verified against ALL_TOKEN_NAMES in unit tests. */
export const XRAY_SPECIMENS_BY_TIER: Readonly<Record<MotionEditTier, XraySpecimen>> = {
  overlays: {
    id: 'overlays',
    title: 'Overlays and notifications',
    tier: 'Overlays spring',
    summary:
      'Dialogs, alerts, and notifications enter on --bound-ease-spring, exit fast on --bound-ease-exit, and fade over 100ms in reduced mode.',
    tokens: [
      '--bound-duration-spring',
      '--bound-ease-spring',
      '--bound-duration-crossfade',
      '--bound-duration-fast',
      '--bound-ease-enter',
      '--bound-ease-exit',
      '--bound-motion-distance-md',
      '--bound-motion-scale-enter',
    ],
  },
  controls: {
    id: 'controls',
    title: 'Controls and switches',
    tier: 'Controls spring',
    summary:
      'Fixed-travel switches and popovers use --bound-ease-spring-snappy; variable-width tabs and toggle-group tracks stay critically damped on --bound-ease-standard so indicators never overshoot their container.',
    tokens: [
      '--bound-duration-spring-snappy',
      '--bound-ease-spring-snappy',
      '--bound-duration-fast',
      '--bound-duration-base',
      '--bound-ease-standard',
      '--bound-duration-crossfade',
      '--bound-ease-enter',
      '--bound-ease-exit',
      '--bound-motion-distance-sm',
      '--bound-motion-scale-enter',
    ],
  },
  panels: {
    id: 'panels',
    title: 'Panels and lists',
    tier: 'Non-spring timing and stagger',
    summary:
      'Accordions and edge drawers use monotonic --bound-ease-standard with base and slow durations; lists stagger up to --bound-duration-base.',
    tokens: [
      '--bound-duration-fast',
      '--bound-duration-base',
      '--bound-duration-slow',
      '--bound-duration-spring',
      '--bound-duration-spring-snappy',
      '--bound-duration-stagger',
      '--bound-ease-standard',
      '--bound-ease-exit',
      '--bound-ease-spring',
      '--bound-ease-spring-snappy',
      '--bound-motion-distance-sm',
      '--bound-motion-distance-md',
    ],
  },
  loaders: {
    id: 'loaders',
    title: 'Loaders and ambient',
    tier: 'Continuous loops',
    summary:
      'Spinner rotates on --bound-duration-spinner (slowing to 2000ms in reduced mode); Skeleton and indeterminate Progress halt cleanly via --bound-motion-enabled.',
    tokens: [
      '--bound-duration-spinner',
      '--bound-duration-ambient',
      '--bound-ease-in-out',
      '--bound-ease-standard',
      '--bound-motion-enabled',
    ],
  },
};

export const XRAY_SPECIMENS: readonly XraySpecimen[] = [
  XRAY_SPECIMENS_BY_TIER.overlays,
  XRAY_SPECIMENS_BY_TIER.controls,
  XRAY_SPECIMENS_BY_TIER.panels,
  XRAY_SPECIMENS_BY_TIER.loaders,
];
