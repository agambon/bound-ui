import Color from 'colorjs.io';
import { WCAG_CONTRAST_FLOORS } from '../brand-accent.js';
import type { ContrastPairMeasurement, ContrastRole, ThemeMode, TokenName } from '../index.js';

// WCAG 2.1 minimums per theme and role. High contrast modes raise every floor one tier.
const WCAG_MIN: Record<ThemeMode, Readonly<Record<ContrastRole, number>>> = {
  light: WCAG_CONTRAST_FLOORS.standard,
  dark: WCAG_CONTRAST_FLOORS.standard,
  'light-contrast': WCAG_CONTRAST_FLOORS.high,
  'dark-contrast': WCAG_CONTRAST_FLOORS.high,
};

// APCA floors: Lc 45 is the minimum for readable large text, Lc 15 the minimum for perceivable
// non-text. Dark display text also has a ceiling of Lc 90 to prevent halation on dark canvas.
const APCA_FLOOR: Record<ContrastRole, number> = { display: 45, text: 45, ui: 15, focus: 15 };
const APCA_DARK_DISPLAY_CEILING = 90;

interface PairSpec {
  readonly role: ContrastRole;
  readonly fg: TokenName;
  readonly bg: TokenName;
  /** Surface a translucent background is composited over before measuring. */
  readonly over?: TokenName;
}

const SURFACES = [
  '--bound-surface-canvas',
  '--bound-surface-subtle',
  '--bound-surface-elevated',
  '--bound-surface-inset',
] as const satisfies readonly TokenName[];
const [CANVAS, SUBTLE, ELEVATED, INSET] = SURFACES;
const READING_SURFACES = [CANVAS, SUBTLE, ELEVATED];
const STATUSES = ['success', 'warning', 'danger', 'info'] as const;
const CHART_SERIES = ['1', '2', '3', '4', '5', '6'] as const;
const SYNTAX = ['keyword', 'string', 'number', 'comment', 'punct', 'fn'] as const;

function pairs(role: ContrastRole, fg: TokenName, bgs: readonly TokenName[]): PairSpec[] {
  return bgs.map((bg) => ({ role, fg, bg }));
}

// Every foreground and background combination the components and docs actually render.
// Disabled pairs are omitted because WCAG 1.4.3 exempts inactive controls. Secondary text inside a
// highlighted popup row (hints, shortcuts) inherits the row foreground, so the selected and danger
// status pairs below cover it and muted text is never painted on a highlight.
export const CONTRAST_PAIRS: readonly PairSpec[] = [
  ...pairs('display', '--bound-text-primary', READING_SURFACES),
  ...pairs('text', '--bound-text-primary', [INSET]),
  ...pairs('text', '--bound-text-secondary', SURFACES),
  ...pairs('text', '--bound-text-muted', SURFACES),
  ...pairs('text', '--bound-text-link', READING_SURFACES),
  ...pairs('text', '--bound-text-link-hover', [CANVAS, SUBTLE]),
  ...pairs('text', '--bound-text-inverse', ['--bound-text-primary']),
  ...pairs('text', '--bound-comp-tooltip-fg', ['--bound-comp-tooltip-bg']),
  ...pairs('text', '--bound-comp-avatar-fg', ['--bound-comp-avatar-bg']),
  ...pairs('text', '--bound-action-primary-fg', [
    '--bound-action-primary-bg',
    '--bound-action-primary-hover',
    '--bound-action-primary-active',
  ]),
  ...pairs('text', '--bound-action-secondary-fg', [
    '--bound-action-secondary-bg',
    '--bound-action-secondary-hover',
  ]),
  { role: 'text', fg: '--bound-text-primary', bg: '--bound-action-ghost-hover', over: CANVAS },
  { role: 'text', fg: '--bound-text-primary', bg: '--bound-action-ghost-hover', over: SUBTLE },
  ...pairs('text', '--bound-action-danger-fg', [
    '--bound-action-danger-bg',
    '--bound-action-danger-hover',
  ]),
  ...pairs('text', '--bound-selected-fg', ['--bound-selected-bg']),
  ...pairs('text', '--bound-selection-fg', ['--bound-selection-bg']),
  ...STATUSES.flatMap((s) =>
    pairs('text', `--bound-status-${s}-fg`, [`--bound-status-${s}-bg`, CANVAS, ELEVATED]),
  ),
  ...SYNTAX.flatMap((s) => pairs('text', `--bound-syntax-${s}`, [SUBTLE, INSET])),
  ...pairs('text', '--bound-diff-add-fg', ['--bound-diff-add-bg']),
  ...pairs('text', '--bound-diff-remove-fg', ['--bound-diff-remove-bg']),
  ...pairs('ui', '--bound-border-default', READING_SURFACES),
  ...pairs('ui', '--bound-border-strong', SURFACES),
  ...pairs('ui', '--bound-action-primary-bg', [CANVAS]),
  ...pairs('ui', '--bound-action-danger-bg', [CANVAS]),
  ...pairs('ui', '--bound-selected-border', [CANVAS]),
  ...pairs('ui', '--bound-comp-progress-fill-bg', ['--bound-comp-progress-track-bg']),
  ...(['success', 'warning', 'danger'] as const).flatMap((s) =>
    pairs('ui', `--bound-status-${s}-fg`, ['--bound-comp-progress-track-bg']),
  ),
  ...pairs('ui', '--bound-comp-slider-range-bg', [
    '--bound-comp-slider-track-bg',
    ...READING_SURFACES,
  ]),
  ...CHART_SERIES.flatMap((n) => pairs('ui', `--bound-chart-${n}`, READING_SURFACES)),
  ...pairs('focus', '--bound-focus-ring', SURFACES),
];

export function parseColor(css: string): Color {
  return new Color(css);
}

export function toHex(color: Color): string {
  return color.to('srgb').toString({ format: 'hex', collapse: false });
}

export function inSrgb(color: Color): boolean {
  return color.inGamut('srgb');
}

/** Source-over compositing in gamma-encoded sRGB, matching how browsers paint translucent layers. */
function composite(top: Color, base: Color): Color {
  const t = top.to('srgb');
  const b = base.to('srgb');
  const a = t.alpha;
  const coords = t.coords.map((c, i) => (c ?? 0) * a + (b.coords[i] ?? 0) * (1 - a));
  return new Color('srgb', coords as [number, number, number], 1);
}

const short = (name: TokenName): string => name.replace(/^--bound-/, '');

export function measurePair(
  theme: ThemeMode,
  spec: PairSpec,
  resolve: (name: TokenName) => string,
): ContrastPairMeasurement {
  const rawBg = parseColor(resolve(spec.bg));
  const base = spec.over === undefined ? undefined : parseColor(resolve(spec.over));
  if (rawBg.alpha < 1 && base === undefined) {
    throw new Error(`${spec.bg} is translucent in ${theme}; the pair needs an "over" surface.`);
  }
  const bg = base === undefined ? rawBg : composite(rawBg, base);
  const rawFg = parseColor(resolve(spec.fg));
  const fg = rawFg.alpha < 1 ? composite(rawFg, bg) : rawFg;

  const wcag = fg.contrast(bg, 'WCAG21');
  const lc = bg.contrast(fg, 'APCA');
  const minWcag = WCAG_MIN[theme][spec.role];
  const absLc = Math.abs(lc);
  const underCeiling =
    theme !== 'dark' || spec.role !== 'display' || absLc < APCA_DARK_DISPLAY_CEILING;

  return {
    id: `${theme}/${spec.role}/${short(spec.fg)}/on/${short(spec.bg)}${
      spec.over === undefined ? '' : `/over/${short(spec.over)}`
    }`,
    theme,
    role: spec.role,
    foregroundToken: spec.fg,
    backgroundToken: spec.bg,
    // Truncate toward zero so a displayed value never overstates the measured contrast.
    wcagRatio: Math.trunc(wcag * 100) / 100,
    apcaLc: Math.trunc(lc * 10) / 10,
    minWcagRequired: minWcag,
    passesWcag: wcag >= minWcag,
    passesApca: absLc >= APCA_FLOOR[spec.role] && underCeiling,
    inSrgbGamut: [rawBg, rawFg, ...(base === undefined ? [] : [base])].every(inSrgb),
  };
}
