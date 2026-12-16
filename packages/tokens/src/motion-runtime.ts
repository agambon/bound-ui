import type { MotionMode } from './index.js';

export type { MotionMode };

/** Structural DOM Element shape so @boundui/tokens compiles without DOM lib globals. */
export interface MotionElementLike {
  readonly nodeType: number;
}

export interface ResolvedMotionConfig {
  readonly mode: MotionMode;
  readonly enabled: boolean;
  readonly reduced: boolean;
  readonly source: 'css-token' | 'media' | 'default';
}

export interface BoundSpringFullConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly dampingRatio: number;
  readonly overshootPercent: number;
  readonly t90Ms: number;
  readonly settlingMs: number;
  readonly stopCount: number;
  readonly cssLinear: string;
  readonly fallbackBezier: readonly [number, number, number, number];
  readonly fallbackCss: string;
}

export interface BoundSpringReducedConfig {
  readonly durationMs: number;
  readonly easing: string;
  readonly bezier: readonly [number, number, number, number];
}

export interface BoundSpringConfig {
  readonly full: BoundSpringFullConfig;
  readonly reduced: BoundSpringReducedConfig;
  readonly none?: BoundSpringReducedConfig | undefined;
}

export interface SelectedMotionTransition {
  readonly mode: MotionMode;
  readonly reduced: boolean;
  readonly fallbackEasing: string;
  /** Options ready for Element.prototype.animate(). */
  readonly waapi: {
    readonly duration: number;
    readonly easing: string;
  };
  /** Transition config ready for motion/react. */
  readonly motionReact:
    | {
        readonly type: 'spring';
        readonly stiffness: number;
        readonly damping: number;
        readonly mass: number;
      }
    | {
        readonly type: 'tween';
        readonly duration: number;
        readonly ease: readonly [number, number, number, number];
      };
}

interface BrowserGlobalLike {
  readonly getComputedStyle?: (el: MotionElementLike) => {
    getPropertyValue(property: string): string;
  };
  readonly matchMedia?: (query: string) => { readonly matches: boolean };
  readonly document?: { readonly documentElement?: MotionElementLike | null };
  readonly CSS?: { readonly supports?: (property: string, value?: string) => boolean };
}

/**
 * Resolves effective motion governance for an element or the document root. Reads the inherited
 * `--bound-motion-enabled` token first so scoped `<ThemeProvider motion="...">` overrides take
 * precedence, then falls back to `prefers-reduced-motion: reduce`. SSR-safe.
 */
export function resolveMotionForElement(el?: MotionElementLike | null): ResolvedMotionConfig {
  const browser = globalThis as unknown as BrowserGlobalLike;
  const target = el ?? browser.document?.documentElement ?? null;

  if (target !== null && typeof browser.getComputedStyle === 'function') {
    const computed = browser.getComputedStyle(target);
    const enabledRaw = computed.getPropertyValue('--bound-motion-enabled').trim();
    if (enabledRaw === '0') {
      const spinnerRaw = computed.getPropertyValue('--bound-duration-spinner').trim();
      const mode: MotionMode = spinnerRaw === '0ms' || spinnerRaw === '0s' ? 'none' : 'reduced';
      return { mode, enabled: false, reduced: true, source: 'css-token' };
    }
    if (enabledRaw === '1') {
      return { mode: 'full', enabled: true, reduced: false, source: 'css-token' };
    }
  }

  if (typeof browser.matchMedia === 'function') {
    const prefersReduced = browser.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      return { mode: 'reduced', enabled: false, reduced: true, source: 'media' };
    }
    return { mode: 'full', enabled: true, reduced: false, source: 'media' };
  }

  return { mode: 'full', enabled: true, reduced: false, source: 'default' };
}

/** Selects full, reduced, or none WAAPI and motion/react transition configs for a target element. */
export function selectMotionTransition(
  springConfig: BoundSpringConfig,
  el?: MotionElementLike | null,
): SelectedMotionTransition {
  const resolved = resolveMotionForElement(el);
  if (resolved.mode === 'full') {
    const { full } = springConfig;
    const browser = globalThis as unknown as BrowserGlobalLike;
    const supportsLinear =
      typeof browser.CSS?.supports === 'function'
        ? browser.CSS.supports('animation-timing-function', 'linear(0, 1)')
        : true;
    return {
      mode: 'full',
      reduced: false,
      fallbackEasing: full.fallbackCss,
      waapi: {
        duration: full.settlingMs,
        easing: supportsLinear ? full.cssLinear : full.fallbackCss,
      },
      motionReact: {
        type: 'spring',
        stiffness: full.stiffness,
        damping: full.damping,
        mass: full.mass,
      },
    };
  }

  const reducedSpec =
    resolved.mode === 'none'
      ? (springConfig.none ?? {
          durationMs: 0,
          easing: springConfig.reduced.easing,
          bezier: springConfig.reduced.bezier,
        })
      : springConfig.reduced;

  return {
    mode: resolved.mode,
    reduced: true,
    fallbackEasing: reducedSpec.easing,
    waapi: {
      duration: reducedSpec.durationMs,
      easing: reducedSpec.easing,
    },
    motionReact: {
      type: 'tween',
      duration: reducedSpec.durationMs / 1000,
      ease: reducedSpec.bezier,
    },
  };
}
