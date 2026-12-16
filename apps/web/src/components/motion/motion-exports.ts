import {
  BOUND_MOTION_DURATIONS,
  BOUND_MOTION_SPRINGS,
  solveSpring,
  type BoundGeneratedSpring,
  type SpringSolution,
} from '@boundui/tokens/motion';
import rawMotionSource from '@boundui/tokens/motion-source';
import type { MotionStudioConfig } from './motion-presets';

export const CSS_EXPORT_NOTE =
  'Local prototype or protected token sheet excerpt (governed app CSS blocks overriding --_bound-full-*; download motion.tokens.json and build via npx @boundui/cli tokens build --motion motion.tokens.json, or replace packages/tokens/src/protected/motion.tokens.json in a fork).';

const OVERLAY_SPRING = BOUND_MOTION_SPRINGS.spring;
const CONTROL_SPRING = BOUND_MOTION_SPRINGS['spring-snappy'];
const CROSSFADE = BOUND_MOTION_DURATIONS.crossfade;
const SPINNER_REDUCED_MS = BOUND_MOTION_DURATIONS.spinner.reducedMs;

type JsonRecord = Record<string, unknown>;

const SPRING_DESC_PARAMS_RE = /\(k=[^,]+,\s*c=[^,]+,\s*m=[^)]+\)/;
const NUMBER_TUPLE_4_RE =
  /\[\n\s+(-?\d+(?:\.\d+)?),\n\s+(-?\d+(?:\.\d+)?),\n\s+(-?\d+(?:\.\d+)?),\n\s+(-?\d+(?:\.\d+)?)\n\s+\]/g;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function countTokenNodes(tree: JsonRecord): number {
  let count = 0;
  for (const [key, value] of Object.entries(tree)) {
    if (key.startsWith('$') || !isJsonRecord(value)) continue;
    if ('$value' in value) count += 1;
    else count += countTokenNodes(value);
  }
  return count;
}

/** Dynamic count of leaf `$value` motion tokens in `packages/tokens/src/protected/motion.tokens.json`. */
export const MOTION_TOKEN_COUNT = countTokenNodes(rawMotionSource as unknown as JsonRecord);

function getSection(tree: JsonRecord, key: string): JsonRecord {
  const section = tree[key];
  if (!isJsonRecord(section)) {
    throw new Error(`Expected motion token group "${key}" in @boundui/tokens/motion-source.`);
  }
  return section;
}

function patchTokenValue(group: JsonRecord, key: string, value: number, unit: 'ms' | 'px'): void {
  const token = group[key];
  if (!isJsonRecord(token)) {
    throw new Error(`Expected motion token "${key}" in @boundui/tokens/motion-source.`);
  }
  token.$value = { value, unit };
}

function patchSpringToken(
  easeGroup: JsonRecord,
  key: 'spring-snappy' | 'spring',
  stiffness: number,
  damping: number,
  mass: number,
): void {
  const token = easeGroup[key];
  if (!isJsonRecord(token) || !isJsonRecord(token.$extensions)) {
    throw new Error(`Expected spring token "ease.${key}" in @boundui/tokens/motion-source.`);
  }
  token.$extensions['bound.spring'] = { stiffness, damping, mass };
  if (typeof token.$description === 'string') {
    token.$description = token.$description.replace(
      SPRING_DESC_PARAMS_RE,
      `(k=${stiffness}, c=${damping}, m=${mass})`,
    );
  }
}

/**
 * Clones the verbatim `packages/tokens/src/protected/motion.tokens.json` tree and patches only
 * the studio-tuned `$value`s, spring extensions, and `(k=..., c=..., m=...)` substrings so every
 * untouched token, mode, and description stays identical to the build source of truth.
 */
export function buildStudioMotionTree(
  config: MotionStudioConfig,
  overlaysSol?: SpringSolution,
  controlsSol?: SpringSolution,
): Record<string, unknown> {
  const oMass = Number(config.overlays.mass.toFixed(1));
  const cMass = Number(config.controls.mass.toFixed(1));
  const effectiveOverlaysSol =
    overlaysSol && oMass === config.overlays.mass
      ? overlaysSol
      : solveSpring({
          stiffness: config.overlays.stiffness,
          damping: config.overlays.damping,
          mass: oMass,
        });
  const effectiveControlsSol =
    controlsSol && cMass === config.controls.mass
      ? controlsSol
      : solveSpring({
          stiffness: config.controls.stiffness,
          damping: config.controls.damping,
          mass: cMass,
        });

  const tree = structuredClone(rawMotionSource) as unknown as JsonRecord;
  const duration = getSection(tree, 'duration');
  const ease = getSection(tree, 'ease');
  const motion = getSection(tree, 'motion');

  patchTokenValue(duration, 'fast', config.fastMs, 'ms');
  patchTokenValue(duration, 'base', config.baseMs, 'ms');
  patchTokenValue(duration, 'slow', config.slowMs, 'ms');
  patchTokenValue(duration, 'spring-snappy', effectiveControlsSol.settlingMs, 'ms');
  patchTokenValue(duration, 'spring', effectiveOverlaysSol.settlingMs, 'ms');
  patchTokenValue(duration, 'stagger', config.staggerMs, 'ms');
  patchTokenValue(duration, 'spinner', config.spinnerMs, 'ms');
  patchTokenValue(duration, 'ambient', config.ambientMs, 'ms');

  patchTokenValue(motion, 'distance-sm', config.distanceSmPx, 'px');
  patchTokenValue(motion, 'distance-md', config.distanceMdPx, 'px');

  patchSpringToken(
    ease,
    'spring-snappy',
    config.controls.stiffness,
    config.controls.damping,
    cMass,
  );
  patchSpringToken(ease, 'spring', config.overlays.stiffness, config.overlays.damping, oMass);

  return tree;
}

/** Generates a complete standalone tokens.css motion block for all 4 tiers. */
export function buildStudioCssExport(
  config: MotionStudioConfig,
  overlaysSol: SpringSolution = solveSpring(config.overlays),
  controlsSol: SpringSolution = solveSpring(config.controls),
): string {
  const oMass = Number(config.overlays.mass.toFixed(1));
  const cMass = Number(config.controls.mass.toFixed(1));
  const reducedDeclarations = [
    '--bound-duration-fast: 0ms;',
    '--bound-duration-base: 0ms;',
    '--bound-duration-slow: 0ms;',
    '--bound-duration-spring-snappy: 0ms;',
    '--bound-duration-spring: 0ms;',
    '--bound-duration-stagger: 0ms;',
    `--bound-duration-crossfade: ${CROSSFADE.reducedMs}ms;`,
    `--bound-duration-spinner: ${SPINNER_REDUCED_MS}ms;`,
    '--bound-duration-ambient: 0ms;',
    '--bound-motion-distance-sm: 0px;',
    '--bound-motion-distance-md: 0px;',
    `--bound-ease-spring-snappy: ${CONTROL_SPRING.reduced.easing};`,
    `--bound-ease-spring: ${OVERLAY_SPRING.reduced.easing};`,
  ];
  return [
    `/* ${CSS_EXPORT_NOTE} */`,
    `/* Overlays spring: k=${config.overlays.stiffness}, c=${config.overlays.damping}, m=${oMass}, zeta=${overlaysSol.dampingRatio.toFixed(3)} */`,
    `/* Controls spring: k=${config.controls.stiffness}, c=${config.controls.damping}, m=${cMass}, zeta=${controlsSol.dampingRatio.toFixed(3)} */`,
    '@layer bound.tokens {',
    '  :root {',
    `    --_bound-full-duration-fast: ${config.fastMs}ms;`,
    `    --_bound-full-duration-base: ${config.baseMs}ms;`,
    `    --_bound-full-duration-slow: ${config.slowMs}ms;`,
    `    --_bound-full-duration-spring-snappy: ${controlsSol.settlingMs}ms;`,
    `    --_bound-full-duration-spring: ${overlaysSol.settlingMs}ms;`,
    `    --_bound-full-duration-stagger: ${config.staggerMs}ms;`,
    `    --_bound-full-duration-crossfade: ${CROSSFADE.fullMs}ms;`,
    `    --_bound-full-duration-spinner: ${config.spinnerMs}ms;`,
    `    --_bound-full-duration-ambient: ${config.ambientMs}ms;`,
    `    --_bound-full-motion-distance-sm: ${config.distanceSmPx}px;`,
    `    --_bound-full-motion-distance-md: ${config.distanceMdPx}px;`,
    `    --_bound-full-ease-spring-snappy: ${CONTROL_SPRING.full.fallbackCss};`,
    `    --_bound-full-ease-spring: ${OVERLAY_SPRING.full.fallbackCss};`,
    '  }',
    '',
    '  @supports (animation-timing-function: linear(0, 1)) {',
    '    :root {',
    `      --_bound-full-ease-spring-snappy: ${controlsSol.cssLinear};`,
    `      --_bound-full-ease-spring: ${overlaysSol.cssLinear};`,
    '    }',
    '  }',
    '',
    '  :root,',
    '  [data-motion="full"] {',
    '    --bound-duration-fast: var(--_bound-full-duration-fast);',
    '    --bound-duration-base: var(--_bound-full-duration-base);',
    '    --bound-duration-slow: var(--_bound-full-duration-slow);',
    '    --bound-duration-spring-snappy: var(--_bound-full-duration-spring-snappy);',
    '    --bound-duration-spring: var(--_bound-full-duration-spring);',
    '    --bound-duration-stagger: var(--_bound-full-duration-stagger);',
    '    --bound-duration-crossfade: var(--_bound-full-duration-crossfade);',
    '    --bound-duration-spinner: var(--_bound-full-duration-spinner);',
    '    --bound-duration-ambient: var(--_bound-full-duration-ambient);',
    '    --bound-motion-distance-sm: var(--_bound-full-motion-distance-sm);',
    '    --bound-motion-distance-md: var(--_bound-full-motion-distance-md);',
    '    --bound-ease-spring-snappy: var(--_bound-full-ease-spring-snappy);',
    '    --bound-ease-spring: var(--_bound-full-ease-spring);',
    '  }',
    '',
    '  [data-motion="reduced"] {',
    ...reducedDeclarations.map((line) => `    ${line}`),
    '  }',
    '',
    '  [data-motion="none"] {',
    '    --bound-duration-fast: 0ms;',
    '    --bound-duration-base: 0ms;',
    '    --bound-duration-slow: 0ms;',
    '    --bound-duration-spring-snappy: 0ms;',
    '    --bound-duration-spring: 0ms;',
    '    --bound-duration-stagger: 0ms;',
    '    --bound-duration-crossfade: 0ms;',
    '    --bound-duration-spinner: 0ms;',
    '    --bound-duration-ambient: 0ms;',
    '    --bound-motion-distance-sm: 0px;',
    '    --bound-motion-distance-md: 0px;',
    `    --bound-ease-spring-snappy: ${CONTROL_SPRING.none.easing};`,
    `    --bound-ease-spring: ${OVERLAY_SPRING.none.easing};`,
    '  }',
    '',
    '  @media (prefers-reduced-motion: reduce) {',
    '    :root:not([data-motion="full"]):not([data-motion="none"]) {',
    ...reducedDeclarations.map((line) => `      ${line}`),
    '    }',
    '  }',
    '}',
  ].join('\n');
}

/**
 * Generates a complete, drop-in W3C DTCG 2025.10 file for
 * `packages/tokens/src/protected/motion.tokens.json` with pre-matched settlingMs on both springs
 * so `npm run build` passes on first run.
 */
export function buildStudioDtcgExport(
  config: MotionStudioConfig,
  overlaysSol?: SpringSolution,
  controlsSol?: SpringSolution,
): string {
  const tree = buildStudioMotionTree(config, overlaysSol, controlsSol);
  return JSON.stringify(tree, null, 2).replace(NUMBER_TUPLE_4_RE, '[$1, $2, $3, $4]');
}

function springBlock(
  name: string,
  params: { readonly stiffness: number; readonly damping: number; readonly mass: number },
  solution: SpringSolution,
  spec: BoundGeneratedSpring,
): readonly string[] {
  const mass = Number(params.mass.toFixed(1));
  return [
    `export const ${name}: BoundSpringConfig = {`,
    '  full: {',
    `    stiffness: ${params.stiffness},`,
    `    damping: ${params.damping},`,
    `    mass: ${mass},`,
    `    dampingRatio: ${Number(solution.dampingRatio.toFixed(4))},`,
    `    overshootPercent: ${Number(solution.overshootPercent.toFixed(2))},`,
    `    t90Ms: ${solution.t90Ms},`,
    `    settlingMs: ${solution.settlingMs},`,
    `    stopCount: ${solution.stopCount},`,
    `    cssLinear: '${solution.cssLinear}',`,
    `    fallbackBezier: [${spec.full.fallbackBezier.join(', ')}],`,
    `    fallbackCss: '${spec.full.fallbackCss}',`,
    '  },',
    '  reduced: {',
    `    durationMs: ${spec.reduced.durationMs},`,
    `    easing: '${spec.reduced.easing}',`,
    `    bezier: [${spec.reduced.bezier.join(', ')}],`,
    '  },',
    '};',
  ];
}

/** Generates a typed JS/TS snippet for motion/react and Web Animations API covering all 4 tiers. */
export function buildStudioJsExport(
  config: MotionStudioConfig,
  overlaysSol: SpringSolution = solveSpring(config.overlays),
  controlsSol: SpringSolution = solveSpring(config.controls),
): string {
  return [
    "import { resolveMotionForElement, selectMotionTransition, type BoundSpringConfig } from '@boundui/tokens/motion';",
    '',
    ...springBlock('customSpring', config.overlays, overlaysSol, OVERLAY_SPRING),
    '',
    ...springBlock('customSnappySpring', config.controls, controlsSol, CONTROL_SPRING),
    '',
    'export const CUSTOM_MOTION_TIMING = {',
    `  fastMs: ${config.fastMs},`,
    `  baseMs: ${config.baseMs},`,
    `  slowMs: ${config.slowMs},`,
    `  staggerMs: ${config.staggerMs},`,
    `  distanceSmPx: ${config.distanceSmPx},`,
    `  distanceMdPx: ${config.distanceMdPx},`,
    `  spinnerMs: ${config.spinnerMs},`,
    `  ambientMs: ${config.ambientMs},`,
    '} as const;',
    '',
    '// Respects nearest scoped <ThemeProvider motion="..."> and OS prefers-reduced-motion.',
    'export function animateEntrance(el: HTMLElement) {',
    '  const motion = resolveMotionForElement(el);',
    '  const transition = selectMotionTransition(customSpring, el);',
    '  if (!motion.enabled) return null;',
    '  return el.animate(',
    `    [{ opacity: 0, transform: 'translateY(${config.distanceMdPx}px)' }, { opacity: 1, transform: 'translateY(0)' }],`,
    "    { duration: transition.waapi.duration, easing: transition.waapi.easing, fill: 'both' },",
    '  );',
    '}',
  ].join('\n');
}
