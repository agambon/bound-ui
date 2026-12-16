import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Linter } from 'eslint';
import stylelint from 'stylelint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { loadBoundGuardConfig } from '../src/config/index.js';
import {
  DEFAULT_DURATION_SUGGESTION_MS,
  contextFromRuleOptions,
  createLintContext,
  lintCss,
  lintTsx,
  suggestFix,
  type LintDiagnostic,
  type MinimalTokenManifest,
} from '../src/core/index.js';
import { recommendedConfig } from '../src/eslint/index.js';
import { createBoundStylelintPlugins, recommendedStylelintRules } from '../src/stylelint/index.js';
import {
  componentMap,
  context as namesOnlyContext,
  manifest,
  protectedTokenGlobs,
} from './fixtures.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const loadedGuard = loadBoundGuardConfig(repoRoot);
const realContext = contextFromRuleOptions(loadedGuard.eslintOptions);

const ids = (diagnostics: readonly LintDiagnostic[]) => diagnostics.map((d) => d.ruleId);
const css = (source: string, ctx = realContext) => lintCss(source, ctx);
const tsx = (source: string, ctx = realContext) => lintTsx(source, ctx);

describe('bound/no-arbitrary-motion', () => {
  it('loads tokenDurationMs from manifest light values including ms and s units', () => {
    expect(realContext.tokenDurationMs?.get('--bound-duration-fast')).toBe(120);
    expect(realContext.tokenDurationMs?.get('--bound-duration-base')).toBe(200);
    expect(realContext.tokenDurationMs?.get('--bound-duration-slow')).toBe(320);
    expect(realContext.tokenDurationMs?.get('--bound-duration-spring-snappy')).toBe(280);
    expect(realContext.tokenDurationMs?.get('--bound-duration-spring')).toBe(330);
    expect(realContext.tokenDurationMs?.get('--bound-duration-spinner')).toBe(700);
    expect(realContext.tokenDurationMs?.get('--bound-duration-ambient')).toBe(1400);

    const secondsManifest: MinimalTokenManifest = {
      prefix: '--bound-',
      tokens: [
        { name: '--bound-duration-fast', tier: 'protected', values: { light: '0.12s' } },
        { name: '--bound-duration-base', tier: 'protected', values: { light: '0.2s' } },
        { name: '--bound-duration-slow', tier: 'protected', values: { light: '.32s' } },
      ],
    };
    const ctx = createLintContext(secondsManifest, componentMap);
    expect(ctx.tokenDurationMs?.get('--bound-duration-fast')).toBe(120);
    expect(ctx.tokenDurationMs?.get('--bound-duration-base')).toBe(200);
    expect(ctx.tokenDurationMs?.get('--bound-duration-slow')).toBe(320);
  });

  it('keeps DEFAULT_DURATION_SUGGESTION_MS equal to the built tokens manifest', () => {
    const built = JSON.parse(
      fs.readFileSync(new URL('../../tokens/dist/tokens.manifest.json', import.meta.url), 'utf8'),
    ) as MinimalTokenManifest;
    const real = createLintContext(built, componentMap);
    const head = '--bound-duration-';
    const fromManifest = Object.fromEntries(
      [...(real.tokenDurationMs ?? [])]
        .filter(([name]) => name.startsWith(head))
        .map(([name, ms]) => [name.slice(head.length), ms]),
    );
    const fromDefaults = Object.fromEntries(
      DEFAULT_DURATION_SUGGESTION_MS.map(({ suffix, ms }) => [suffix, ms]),
    );
    expect(fromManifest).toEqual(fromDefaults);
  });

  it('autofixes only exact positive ms duration matches on the 3-token allowlist and leaves delays suggestion-only', () => {
    const source = [
      '.card {',
      '  transition: opacity 120ms var(--bound-ease-standard), transform 0.2s var(--bound-ease-enter);',
      '  transition-duration: var(--bound-duration-base, 200ms);',
      '  --card-duration: 0.12s;',
      '}',
    ].join('\n');
    const fixed = suggestFix(source, realContext, { syntax: 'css' });
    expect(fixed.appliedCount).toBe(4);
    expect(fixed.remaining).toEqual([]);
    expect(fixed.output).toBe(
      [
        '.card {',
        '  transition: opacity var(--bound-duration-fast) var(--bound-ease-standard), transform var(--bound-duration-base) var(--bound-ease-enter);',
        '  transition-duration: var(--bound-duration-base);',
        '  --card-duration: var(--bound-duration-fast);',
        '}',
      ].join('\n'),
    );

    const delaySource = [
      '.delays {',
      '  transition-delay: 200ms;',
      '  animation-delay: 120ms;',
      '  --card-delay: 320ms;',
      '  transition: opacity 200ms 200ms;',
      '  transition: transform var(--bound-duration-fast) 200ms;',
      '  transition: color 0ms 200ms;',
      '  animation: fade 120ms 200ms;',
      '}',
    ].join('\n');
    const delayFixed = suggestFix(delaySource, realContext, { syntax: 'css' });
    expect(delayFixed.appliedCount).toBe(2);
    expect(delayFixed.output).toBe(
      [
        '.delays {',
        '  transition-delay: 200ms;',
        '  animation-delay: 120ms;',
        '  --card-delay: 320ms;',
        '  transition: opacity var(--bound-duration-base) 200ms;',
        '  transition: transform var(--bound-duration-fast) 200ms;',
        '  transition: color 0ms 200ms;',
        '  animation: fade var(--bound-duration-fast) 200ms;',
        '}',
      ].join('\n'),
    );
    const remainingMotion = delayFixed.remaining.filter(
      (d) => d.ruleId === 'bound/no-arbitrary-motion',
    );
    expect(remainingMotion).toHaveLength(7);
    expect(remainingMotion.map((d) => d.suggestion)).toEqual([
      'var(--bound-duration-base)',
      'var(--bound-duration-fast)',
      'var(--bound-duration-slow)',
      'var(--bound-duration-base)',
      'var(--bound-duration-base)',
      'var(--bound-duration-base)',
      'var(--bound-duration-base)',
    ]);
  });

  it('keeps non-allowlist durations, easings, and negative durations strictly suggestion-only', () => {
    const source = [
      '.non-allowlist {',
      '  transition: opacity 280ms var(--bound-ease-standard);',
      '  transition-duration: 330ms;',
      '  transition-delay: 40ms;',
      '  animation: spin 700ms linear infinite;',
      '  animation-duration: 1400ms;',
      '  animation-delay: -200ms;',
      '  transition-timing-function: ease-out;',
      '  animation-timing-function: cubic-bezier(0.2, 0, 0, 1);',
      '  --panel-ease: linear(0, 0.5 50%, 1);',
      '  --step-easing: steps(4, end);',
      '  --custom-delay: 150ms;',
      '}',
    ].join('\n');
    const fixed = suggestFix(source, realContext, { syntax: 'css' });
    expect(fixed.appliedCount).toBe(0);
    expect(fixed.output).toBe(source);

    const motionDiags = fixed.diagnostics.filter((d) => d.ruleId === 'bound/no-arbitrary-motion');
    expect(motionDiags).toHaveLength(11);
    expect(motionDiags.map((d) => d.suggestion)).toEqual([
      'var(--bound-duration-spring-snappy)',
      'var(--bound-duration-spring)',
      'var(--bound-duration-stagger)',
      'var(--bound-duration-spinner)',
      'var(--bound-duration-ambient)',
      'var(--bound-duration-base)',
      'var(--bound-ease-enter)',
      'var(--bound-ease-standard)',
      'var(--bound-ease-spring)',
      'var(--bound-ease-standard)',
      'var(--bound-duration-fast)',
    ]);
  });

  it('disables autofix when two allowlist tokens share the same ms value or on names-only manifests', () => {
    const collidingManifest: MinimalTokenManifest = {
      prefix: '--bound-',
      tokens: manifest.tokens.map((token) =>
        token.name === '--bound-duration-fast'
          ? { ...token, values: { light: '200ms' } }
          : token.name === '--bound-duration-base'
            ? { ...token, values: { light: '200ms' } }
            : token.name === '--bound-duration-slow'
              ? { ...token, values: { light: '320ms' } }
              : token,
      ),
    };
    const collidingCtx = createLintContext(collidingManifest, componentMap, {
      protectedTokenGlobs,
    });
    const source = '.a { transition: opacity 200ms var(--bound-ease-standard); }';
    const collidingFix = suggestFix(source, collidingCtx, { syntax: 'css' });
    expect(collidingFix.appliedCount).toBe(0);
    expect(collidingFix.output).toBe(source);
    expect(ids(collidingFix.diagnostics)).toEqual(['bound/no-arbitrary-motion']);

    const namesOnlyFix = suggestFix(source, namesOnlyContext, { syntax: 'css' });
    expect(namesOnlyFix.appliedCount).toBe(0);
    expect(namesOnlyFix.output).toBe(source);
    expect(namesOnlyFix.diagnostics[0]?.suggestion).toBe('var(--bound-duration-base)');
  });

  it('flags raw fallbacks inside var() and raw times inside calc() while allowing governed math and bare linear', () => {
    const allowed = [
      '.ok {',
      '  transition: opacity 0ms linear, transform 0s var(--bound-ease-standard);',
      '  transition-timing-function: linear;',
      '  transition-delay: calc(var(--bound-duration-stagger) * var(--i, 0));',
      '  transition-delay: min(calc(var(--bound-duration-stagger) * var(--i, 0)), var(--bound-duration-base));',
      '  transition-duration: max(var(--bound-duration-fast), var(--bound-duration-base));',
      '  animation: pulse var(--bound-duration-ambient) linear 2 alternate forwards running;',
      '  animation: fadeIn var(--bound-duration-fast) linear infinite both paused;',
      '  animation: "ease" var(--bound-duration-base) linear none;',
      '  transition: none;',
      '  transition-duration: inherit;',
      '}',
    ].join('\n');
    expect(css(allowed)).toEqual([]);

    const flagged = [
      '.bad {',
      '  transition: opacity var(--custom-dur, 200ms) var(--custom-ease, ease-in-out);',
      '  transition-delay: calc(var(--bound-duration-stagger) + 100ms);',
      '  transition-timing-function: linear(0, 0.5 50%, 1);',
      '  animation: pulse var(--bound-duration-ambient) step-start infinite;',
      '  animation-timing-function: step-end;',
      '}',
    ].join('\n');
    const result = css(flagged);
    expect(ids(result)).toEqual(Array(6).fill('bound/no-arbitrary-motion'));
  });

  it('checks Tailwind duration, delay, ease, and arbitrary animate utilities with allowlist autofix', () => {
    const allowed = [
      '<div className="duration-0 delay-0 duration-(--bound-duration-fast) duration-[var(--bound-duration-base)]',
      '  delay-(--bound-duration-stagger) delay-[var(--bound-duration-stagger)]',
      '  ease-linear ease-(--bound-ease-standard) ease-[var(--bound-ease-standard)]',
      '  ease-standard ease-enter ease-exit ease-spring ease-spring-snappy',
      '  duration-label delay-card motion-safe:animate-spin animate-none" />',
    ].join(' ');
    expect(tsx(allowed)).toEqual([]);

    const fixable =
      '<div className="duration-200 hover:duration-[120ms] delay-320 delay-[0.2s]" />';
    const fixed = suggestFix(fixable, realContext, { syntax: 'tsx' });
    expect(fixed.appliedCount).toBe(2);
    expect(fixed.output).toBe(
      '<div className="duration-[var(--bound-duration-base)] hover:duration-[var(--bound-duration-fast)] delay-320 delay-[0.2s]" />',
    );
    expect(ids(fixed.remaining)).toEqual([
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
    ]);
    expect(fixed.remaining.map((d) => d.suggestion)).toEqual([
      'delay-[var(--bound-duration-slow)]',
      'delay-[var(--bound-duration-base)]',
    ]);

    const nonFixable =
      '<div className="duration-150 duration-700 duration-[280ms] duration-(--custom-dur) delay-500 ease-in ease-out ease-in-out ease-[cubic-bezier(0.2,0,0,1)] ease-[linear(0,1)] motion-safe:animate-bounce motion-safe:animate-ping motion-safe:animate-pulse motion-safe:animate-[wiggle_1s_infinite]" />';
    const nonFixResult = suggestFix(nonFixable, realContext, { syntax: 'tsx' });
    expect(nonFixResult.appliedCount).toBe(0);
    expect(nonFixResult.output).toBe(nonFixable);
    expect(ids(nonFixResult.diagnostics)).toEqual(Array(14).fill('bound/no-arbitrary-motion'));
  });

  it('honors strict lowercase start-anchored /* motion: <reason> */ escapes and rejects prose comments', () => {
    const cssSource = [
      '.escaped {',
      '  /* motion: hydration fallback timer */',
      '  transition: opacity 2.5s ease-out;',
      '  /* motion: hydration fallback timer; reduced-motion: non-spatial reveal */',
      '  animation: reveal 0s linear 2.5s forwards;',
      '  /* motion: */',
      '  transition: opacity 300ms var(--bound-ease-standard);',
      '  /* reduced-motion: handled in js */',
      '  transition: transform 400ms var(--bound-ease-standard);',
      '  /* Reduced motion: snap */',
      '  transition: opacity 250ms var(--bound-ease-standard);',
      '  /* Motion: fade in */',
      '  transition: opacity 250ms var(--bound-ease-standard);',
      '}',
    ].join('\n');
    const cssResult = css(cssSource);
    expect(ids(cssResult)).toEqual(Array(4).fill('bound/no-arbitrary-motion'));
    expect(cssResult.map((d) => d.line)).toEqual([7, 9, 11, 13]);

    const tsxSource = [
      'export const A = () => (',
      '  <>',
      '    <div /* motion: custom preview */ className="duration-500 ease-out" />',
      '    <div /* motion:   */ className="duration-500" />',
      '    <div /* Reduced motion: snap */ className="duration-500" />',
      '    <div /* Motion: fade in */ className="duration-500" />',
      '    <div style={{ /* motion: demo playback */ transitionDuration: "450ms" }} />',
      '    <div style={{ /* motion: */ transitionDuration: "450ms" }} />',
      '  </>',
      ');',
    ].join('\n');
    const tsxResult = tsx(tsxSource);
    expect(ids(tsxResult)).toEqual(Array(4).fill('bound/no-arbitrary-motion'));
    expect(tsxResult.map((d) => d.line)).toEqual([4, 5, 6, 8]);
  });

  it('flags scaled-up duration multipliers outside bounded min() and unregistered var() in motion longhands', () => {
    const allowed = [
      '.allowed {',
      '  transition-property: opacity, transform;',
      '  transition-duration: calc(var(--bound-duration-fast) * 1);',
      '  transition-duration: calc(var(--bound-duration-fast) * 0.5);',
      '  transition-duration: calc(var(--bound-duration-fast) / 2);',
      '  transition-delay: min(calc(var(--bound-duration-stagger) * var(--i, 0)), var(--bound-duration-base));',
      '  transition-delay: min(calc(var(--bound-duration-stagger) * 3), var(--bound-duration-base));',
      '  transition-duration: calc(var(--bound-duration-fast) * var(--scale, 1));',
      '  /* motion: component-scoped dynamic speed */',
      '  transition-duration: var(--speed);',
      '  /* motion: component-scoped easing */',
      '  transition-timing-function: var(--curve);',
      '}',
    ].join('\n');
    expect(css(allowed)).toEqual([]);

    const flagged = [
      '.bypass {',
      '  transition-property: opacity;',
      '  transition-duration: calc(var(--bound-duration-base) * 50);',
      '  transition-delay: calc(50 * var(--bound-duration-base));',
      '  transition-duration: calc(var(--bound-duration-base) / 0.5);',
      '  transition-duration: var(--speed);',
      '  animation-duration: var(--anim-speed);',
      '  transition-timing-function: var(--custom-ease);',
      '  animation-timing-function: var(--anim-ease);',
      '  transition-duration: calc(var(--speed));',
      '}',
    ].join('\n');
    const result = css(flagged);
    expect(ids(result)).toEqual(Array(8).fill('bound/no-arbitrary-motion'));
    expect(suggestFix(flagged, realContext, { syntax: 'css' }).appliedCount).toBe(0);

    expect(ids(tsx('<div className="duration-[calc(var(--bound-duration-base)*50)]" />'))).toEqual([
      'bound/no-arbitrary-motion',
    ]);
    expect(
      tsx(
        '<div className="delay-[min(calc(var(--bound-duration-stagger)*var(--i,0)),var(--bound-duration-base))]" />',
      ),
    ).toEqual([]);
  });

  it('guards private --_bound-full-* motion tokens via bound/no-protected-token-override across CSS, TSX, and Tailwind', () => {
    expect(realContext.protectedTokens.has('--_bound-full-duration-fast')).toBe(true);
    expect(realContext.protectedTokens.has('--_bound-full-ease-spring')).toBe(true);
    expect(realContext.protectedTokens.has('--_bound-full-motion-enabled')).toBe(true);
    expect(realContext.protectedTokens.has('--_bound-full-neutral-50')).toBe(false);

    expect(namesOnlyContext.protectedTokens.has('--_bound-full-duration-fast')).toBe(true);
    expect(namesOnlyContext.protectedTokens.has('--_bound-full-ease-spring')).toBe(true);

    const customMotionCtx = createLintContext(
      {
        prefix: '--bound-',
        tokens: [
          {
            name: '--bound-duration-zero',
            tier: 'protected',
            category: 'motion',
            motion: { reducedValue: '0s', noneValue: '0ms' },
          },
          {
            name: '--bound-duration-half',
            tier: 'protected',
            category: 'motion',
            motion: { reducedValue: '0ms', noneValue: '50ms' },
          },
          {
            name: '--bound-duration-scoped',
            tier: 'scoped',
            category: 'motion',
            motion: { reducedValue: '0ms', noneValue: '0ms' },
          },
        ],
      },
      componentMap,
      { protectedTokenGlobs },
    );
    expect(customMotionCtx.protectedTokens.has('--_bound-full-duration-zero')).toBe(true);
    expect(customMotionCtx.protectedTokens.has('--_bound-full-duration-scoped')).toBe(false);
    expect(customMotionCtx.zeroInReducedDurationTokens.has('--bound-duration-zero')).toBe(true);
    expect(customMotionCtx.zeroInReducedDurationTokens.has('--bound-duration-half')).toBe(false);

    const cssViolation = [
      ':root {',
      '  --_bound-full-duration-fast: 5s;',
      '  --_bound-full-ease-spring: linear(0, 1);',
      '}',
    ].join('\n');
    expect(ids(css(cssViolation))).toEqual([
      'bound/no-protected-token-override',
      'bound/no-protected-token-override',
    ]);
    expect(
      lintCss(cssViolation, realContext, {
        filePath: 'packages/tokens/src/protected/motion.css',
      }),
    ).toEqual([]);

    const tsxViolation = [
      'export const Override = () => (',
      '  <>',
      '    <div style={{ "--_bound-full-duration-fast": "5s", "--_bound-full-ease-spring": "linear(0, 1)" }} />',
      '    <div style="--_bound-full-duration-fast: 5s" />',
      '    <div className="[--_bound-full-duration-fast:5s] [--_bound-full-ease-spring:linear(0,_1)]" />',
      '  </>',
      ');',
    ].join('\n');
    expect(ids(tsx(tsxViolation))).toEqual(Array(5).fill('bound/no-protected-token-override'));
  });
});

describe('bound/no-layout-animation', () => {
  it('flags layout properties in transition, transition-property, @keyframes, and will-change without autofix', () => {
    const source = [
      '.panel {',
      '  transition: height var(--bound-duration-base) var(--bound-ease-standard), opacity var(--bound-duration-fast);',
      '  transition-property: width, margin-inline-start, grid-template-rows;',
      '  will-change: top, font-size, gap, border-inline-start-width;',
      '}',
      '@keyframes grow {',
      '  from { max-height: 0; opacity: 0; }',
      '  to { max-height: 20rem; padding-block: var(--bound-space-4); }',
      '}',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual(Array(11).fill('bound/no-layout-animation'));
    expect(suggestFix(source, realContext, { syntax: 'css' }).appliedCount).toBe(0);
  });

  it('allows compositor/paint properties, zero durations, transition: none, will-change: all, and escape hatches', () => {
    const source = [
      '.ok {',
      '  transition: transform var(--bound-duration-base), opacity var(--bound-duration-fast), color var(--bound-duration-fast), background-color var(--bound-duration-fast), border-color var(--bound-duration-fast), box-shadow var(--bound-duration-fast), filter var(--bound-duration-fast), clip-path var(--bound-duration-fast);',
      '  transition: height 0ms;',
      '  transition: none;',
      '  will-change: transform, opacity, all;',
      '}',
      '.zero-sibling {',
      '  transition-property: height;',
      '  transition-duration: 0ms;',
      '}',
      '.escaped {',
      '  /* layout-animation: accordion height disclosure */',
      '  transition: height var(--bound-duration-base) var(--bound-ease-standard);',
      '}',
      '/* layout-animation: measured bar growth */',
      '@keyframes measured {',
      '  from { width: 0; }',
      '  to { width: 100%; }',
      '}',
      '@keyframes compositor {',
      '  from { transform: translateY(var(--bound-motion-distance-sm)); opacity: 0; }',
      '  to { transform: translateY(0); opacity: 1; }',
      '}',
    ].join('\n');
    expect(css(source)).toEqual([]);

    const emptyReason = [
      '.bad {',
      '  /* layout-animation: */',
      '  transition: height var(--bound-duration-base);',
      '}',
    ].join('\n');
    expect(ids(css(emptyReason))).toEqual(['bound/no-layout-animation']);
  });

  it('checks inline styles and Tailwind transition-[...] / will-change-[...] utilities', () => {
    const bad = [
      '<div',
      '  className="transition-[height] transition-[width,margin-top] hover:will-change-[top] [will-change:gap]"',
      '  style={{ transition: "height var(--bound-duration-base)", willChange: "width" }}',
      '/>',
    ].join('\n');
    expect(ids(tsx(bad))).toEqual(Array(7).fill('bound/no-layout-animation'));

    const good = [
      '<>',
      '  <div className="transition-[transform,opacity] will-change-[transform,opacity]" />',
      '  <div style={{ transitionProperty: "height", transitionDuration: "0ms" }} />',
      '  <div style="transition-property: height; transition-duration: 0ms" />',
      '  <div style="transition-duration: 0ms; transition-property: height" />',
      '  <div /* layout-animation: indicator tracks active tab */ className="transition-[width]" />',
      '  <div style={{ /* layout-animation: indicator width */ transition: "width var(--bound-duration-base)" }} />',
      '</>',
    ].join('\n');
    expect(tsx(good)).toEqual([]);

    const nonZeroStyleString = [
      '<>',
      '  <div style="transition-property: height; transition-duration: var(--bound-duration-base)" />',
      '  <div style="transition-duration: 0ms; transition: height var(--bound-duration-base)" />',
      '</>',
    ].join('\n');
    expect(ids(tsx(nonZeroStyleString))).toEqual([
      'bound/no-layout-animation',
      'bound/no-layout-animation',
    ]);
  });
});

describe('bound/require-reduced-motion', () => {
  it('passes for zero-in-reduced duration tokens, no-preference media, complete dual overrides, and escape hatches', () => {
    expect(realContext.zeroInReducedDurationTokens.has('--bound-duration-fast')).toBe(true);
    expect(realContext.zeroInReducedDurationTokens.has('--bound-duration-ambient')).toBe(true);
    expect(realContext.zeroInReducedDurationTokens.has('--bound-duration-spinner')).toBe(false);
    expect(realContext.zeroInReducedDurationTokens.has('--bound-duration-crossfade')).toBe(false);

    expect(namesOnlyContext.zeroInReducedDurationTokens.has('--bound-duration-ambient')).toBe(true);
    expect(namesOnlyContext.zeroInReducedDurationTokens.has('--bound-duration-spinner')).toBe(
      false,
    );
    expect(namesOnlyContext.zeroInReducedDurationTokens.has('--bound-duration-crossfade')).toBe(
      false,
    );

    const passing = [
      '.pulse { animation: pulse var(--bound-duration-ambient) linear infinite; }',
      '.fade { animation-name: fade; animation-duration: var(--bound-duration-fast); }',
      '.scaled { animation: pulse calc(var(--bound-duration-ambient) * 0.5) linear infinite; }',
      '.none-anim { animation: none; animation-name: none; }',
      '@media (prefers-reduced-motion: no-preference) {',
      '  .hero { animation-name: float; }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  .already-reduced { animation-name: slow-spin; }',
      '}',
      '[data-motion="reduced"] .scoped-reduced { animation-name: slow-spin; }',
      '[data-motion="none"] .scoped-none { animation-name: slow-spin; }',
      '.dual { animation-name: custom-wave; }',
      '@media (prefers-reduced-motion: reduce) {',
      '  .dual { animation: none; }',
      '}',
      '[data-motion="reduced"] .dual, [data-motion="none"] .dual { animation: none; }',
      '.not-full { animation-name: custom-glow; }',
      '@media (prefers-reduced-motion: reduce) {',
      '  .not-full { animation-play-state: paused; }',
      '}',
      '[data-motion]:not([data-motion="full"]) .not-full { animation-duration: 0ms; }',
      '.iter-zero { animation-name: custom-bounce; }',
      '@media (prefers-reduced-motion: reduce) {',
      '  .iter-zero { animation-iteration-count: 0; }',
      '}',
      ':is([data-motion="reduced"], [data-motion="none"]) .iter-zero { animation-duration: var(--bound-duration-fast); }',
      '.escaped {',
      '  /* reduced-motion: explicit user play toggle */',
      '  animation-name: demo;',
      '}',
      '.spinner-escaped {',
      '  /* reduced-motion: spinner slows to 2000ms in reduced and stops in none */',
      '  animation: spin var(--bound-duration-spinner) linear infinite;',
      '}',
    ].join('\n');
    expect(css(passing)).toEqual([]);
  });

  it('flags non-zero-in-reduced tokens, incomplete or weak overrides, invalid selectors, and empty escape reasons', () => {
    const spinnerAndCrossfade = [
      '.spinner { animation: spin var(--bound-duration-spinner) linear infinite; }',
      '.crossfade { animation: fade var(--bound-duration-crossfade) linear; }',
      '.mixed { animation: pulse max(var(--bound-duration-fast), var(--bound-duration-spinner)) linear infinite; }',
    ].join('\n');
    expect(ids(css(spinnerAndCrossfade))).toEqual([
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
    ]);

    const onlyMedia = [
      '.half-guarded { animation-name: slide; }',
      '@media (prefers-reduced-motion: reduce) { .half-guarded { animation: none; } }',
    ].join('\n');
    expect(ids(css(onlyMedia))).toEqual(['bound/require-reduced-motion']);

    const onlyAttr = [
      '.half-guarded { animation-name: slide; }',
      '[data-motion="reduced"] .half-guarded, [data-motion="none"] .half-guarded { animation: none; }',
    ].join('\n');
    expect(ids(css(onlyAttr))).toEqual(['bound/require-reduced-motion']);

    const missingNoneMode = [
      '.missing-none { animation-name: slide; }',
      '@media (prefers-reduced-motion: reduce) { .missing-none { animation: none; } }',
      '[data-motion="reduced"] .missing-none { animation: none; }',
    ].join('\n');
    expect(ids(css(missingNoneMode))).toEqual(['bound/require-reduced-motion']);

    const bareDataMotion = [
      '.foo { animation-name: slide; }',
      '@media (prefers-reduced-motion: reduce) { .foo { animation: none; } }',
      '[data-motion="reduced"] { animation: none; }',
      '[data-motion="none"] { animation: none; }',
    ].join('\n');
    expect(ids(css(bareDataMotion))).toEqual(['bound/require-reduced-motion']);

    const sameElementDataMotion = [
      '.foo { animation-name: slide; }',
      '@media (prefers-reduced-motion: reduce) { .foo { animation: none; } }',
      '.foo[data-motion="reduced"], .foo[data-motion="none"] { animation: none; }',
    ].join('\n');
    expect(ids(css(sameElementDataMotion))).toEqual(['bound/require-reduced-motion']);

    const nonDisablingOverride = [
      '.weak { animation-name: slide; }',
      '@media (prefers-reduced-motion: reduce) { .weak { animation-duration: 500ms; } }',
      '[data-motion="reduced"] .weak, [data-motion="none"] .weak { animation-duration: 500ms; }',
    ].join('\n');
    expect(
      css(nonDisablingOverride).filter((d) => d.ruleId === 'bound/require-reduced-motion'),
    ).toHaveLength(1);

    const spinnerOverride = [
      '.weak-tok { animation-name: slide; }',
      '@media (prefers-reduced-motion: reduce) { .weak-tok { animation-duration: var(--bound-duration-spinner); } }',
      '[data-motion]:not([data-motion="full"]) .weak-tok { animation-duration: var(--bound-duration-spinner); }',
    ].join('\n');
    expect(ids(css(spinnerOverride))).toEqual(['bound/require-reduced-motion']);

    const tricky = [
      '.fill-none { animation: spin 700ms linear none infinite; }',
      '.raw-fallback { animation: spin var(--bound-duration-ambient, 700ms) linear infinite; }',
      '.not-reduced:not([data-motion="reduced"]) { animation-name: wave; }',
      '.empty-hatch {',
      '  /* reduced-motion:   */',
      '  animation-name: wave;',
      '}',
    ].join('\n');
    const reducedDiags = css(tricky).filter((d) => d.ruleId === 'bound/require-reduced-motion');
    expect(reducedDiags).toHaveLength(4);
  });

  it('checks inline style animations and strict Tailwind motion-reduce animation-disabling siblings', () => {
    const passing = [
      '<>',
      '  <div className="animate-none motion-safe:animate-spin hover:motion-safe:animate-spin" />',
      '  <div className="animate-spin motion-reduce:animate-none" />',
      '  <div className="animate-spin motion-reduce:[animation:none]" />',
      '  <div className="animate-spin motion-reduce:[animation-name:none]" />',
      '  <div className="animate-spin motion-reduce:[animation-duration:0ms]" />',
      '  <div className="animate-spin motion-reduce:[animation-duration:0s]" />',
      '  <div className="animate-spin motion-reduce:[animation-play-state:paused]" />',
      '  <div /* reduced-motion: opt-in preview */ className="animate-spin" />',
      '  <div style={{ animation: "pulse var(--bound-duration-ambient) linear infinite" }} />',
      '  <div style={{ animationName: "fade", animationDuration: "var(--bound-duration-fast)" }} />',
      '  <div style={{ animation: "none" }} />',
      '  <div style={{ /* reduced-motion: explicit demo */ animationName: "demo" }} />',
      '</>',
    ].join('\n');
    expect(tsx(passing)).toEqual([]);

    const failing = [
      '<>',
      '  <div className="animate-spin" />',
      '  <div className="animate-spin motion-reduce:opacity-50" />',
      '  <div className="animate-spin hover:motion-reduce:animate-none" />',
      '  <div className="animate-spin motion-reduce:[animation-duration:500ms]" />',
      '  <div style={{ animationName: "spin" }} />',
      '  <div style={{ animation: "spin var(--bound-duration-spinner) linear infinite" }} />',
      '  <div style={{ animation: "fade var(--bound-duration-crossfade) linear" }} />',
      '  <div style={{ animation: "spin 700ms linear infinite" }} />',
      '  <div style="animation: spin 700ms linear infinite" />',
      '</>',
    ].join('\n');
    const reducedOnly = tsx(failing).filter((d) => d.ruleId === 'bound/require-reduced-motion');
    expect(reducedOnly).toHaveLength(9);
  });
});

describe('Stylelint and ESLint motion governance integration', () => {
  it('autofixes exact allowlist durations in Stylelint while keeping non-allowlist and report-only rules intact', async () => {
    const code = [
      '.card {',
      '  transition: opacity 120ms var(--bound-ease-standard), transform 0.2s var(--bound-ease-enter);',
      '  transition-delay: 0.32s;',
      '  transition-duration: var(--bound-duration-base, 200ms);',
      '}',
      '.still-flagged {',
      '  transition: width 280ms ease-out;',
      '  animation: spin 700ms linear infinite;',
      '}',
      '@keyframes bad {',
      '  from { height: 0; }',
      '  to { height: 100px; }',
      '}',
    ].join('\n');
    const result = await stylelint.lint({
      code,
      codeFilename: 'apps/web/src/motion.css',
      fix: true,
      config: {
        plugins: createBoundStylelintPlugins(),
        rules: recommendedStylelintRules(loadedGuard.stylelintOptions),
      },
    });
    expect(result.errored).toBe(true);
    expect(result.code).toContain(
      'transition: opacity var(--bound-duration-fast) var(--bound-ease-standard), transform var(--bound-duration-base) var(--bound-ease-enter);',
    );
    expect(result.code).toContain('transition-delay: 0.32s;');
    expect(result.code).toContain('transition-duration: var(--bound-duration-base);');
    expect(result.code).toContain('transition: width 280ms ease-out;');
    expect(result.code).toContain('animation: spin 700ms linear infinite;');

    const rules = (result.results[0]?.warnings ?? []).map((w) => w.rule).sort();
    expect(rules).toEqual([
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-layout-animation',
      'bound/no-layout-animation',
      'bound/no-layout-animation',
      'bound/require-reduced-motion',
    ]);
  });

  it('autofixes exact allowlist durations in ESLint while keeping other motion rules report-only', () => {
    const source = [
      'export const Demo = () => (',
      '  <div',
      '    className="duration-200 duration-[120ms] duration-700 ease-out transition-[height] animate-spin"',
      '    style={{ transitionDuration: "320ms", animationName: "spin" }}',
      '  />',
      ');',
    ].join('\n');
    const report = new Linter().verifyAndFix(
      source,
      [
        {
          ...recommendedConfig(loadedGuard.eslintOptions),
          files: ['**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
        },
      ],
      { filename: 'apps/web/src/Demo.tsx' },
    );
    expect(report.fixed).toBe(true);
    expect(report.output).toContain(
      'className="duration-[var(--bound-duration-base)] duration-[var(--bound-duration-fast)] duration-700 ease-out transition-[height] animate-spin"',
    );
    expect(report.output).toContain('transitionDuration: "var(--bound-duration-slow)"');
    expect(report.messages.map((m) => m.ruleId).sort()).toEqual([
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-layout-animation',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
    ]);
  });

  it('enforces JS motion primitives through ESLint and CSS non-transition motion primitives through Stylelint', async () => {
    const tsxSource = [
      'export function BadMotion(el: HTMLElement) {',
      '  el.animate([{ width: "100px" }, { width: "200px" }], { duration: 450, easing: "ease-out" });',
      '  el.scrollIntoView({ behavior: "smooth" });',
      '  document.startViewTransition(() => {});',
      '  return (',
      '    <>',
      '      <motion.div transition={{ duration: 0.4, stiffness: 420 }} animate={{ height: 120 }} />',
      '      <svg><animate attributeName="opacity" from="0" to="1" dur="1s" /></svg>',
      '      <div className="scroll-smooth [scroll-behavior:smooth]" style={{ scrollBehavior: "smooth" }} />',
      '    </>',
      '  );',
      '}',
    ].join('\n');
    const eslintReport = new Linter().verifyAndFix(
      tsxSource,
      [
        {
          ...recommendedConfig(loadedGuard.eslintOptions),
          files: ['**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
        },
      ],
      { filename: 'apps/web/src/BadMotion.tsx' },
    );
    expect(eslintReport.fixed).toBe(false);
    expect(eslintReport.output).toBe(tsxSource);
    expect(eslintReport.messages.map((m) => m.ruleId).sort()).toEqual([
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-motion',
      'bound/no-layout-animation',
      'bound/no-layout-animation',
      'bound/no-layout-animation',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
    ]);

    const cssSource = [
      'html { scroll-behavior: smooth; }',
      '@view-transition { navigation: auto; }',
    ].join('\n');
    const stylelintResult = await stylelint.lint({
      code: cssSource,
      codeFilename: 'apps/web/src/scroll-and-vt.css',
      config: {
        plugins: createBoundStylelintPlugins(),
        rules: recommendedStylelintRules(loadedGuard.stylelintOptions),
      },
    });
    expect(stylelintResult.errored).toBe(true);
    expect((stylelintResult.results[0]?.warnings ?? []).map((w) => w.rule)).toEqual([
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
    ]);
  });
});

describe('JS-driven motion and SVG SMIL governance', () => {
  it('flags WAAPI layout keyframes, raw timing options, and missing reduced-motion guards while allowing governed transitions', () => {
    const bad = [
      'export function badAnimate(el: HTMLElement, kf: Keyframe[]) {',
      '  el.animate([{ width: "100px" }, { width: "200px" }], { duration: 450, easing: "ease-out" });',
      '  el.animate(kf, 300);',
      '  el.animate({ marginLeft: ["0px", "16px"], fontSize: ["14px", "18px"] }, { delay: 120, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });',
      '}',
    ].join('\n');
    const badDiags = tsx(bad);
    expect(badDiags.filter((d) => d.ruleId === 'bound/no-layout-animation')).toHaveLength(4);
    expect(badDiags.filter((d) => d.ruleId === 'bound/no-arbitrary-motion')).toHaveLength(5);
    expect(badDiags.filter((d) => d.ruleId === 'bound/require-reduced-motion')).toHaveLength(3);
    expect(
      badDiags.find((d) => d.ruleId === 'bound/no-arbitrary-motion' && d.line === 3)?.suggestion,
    ).toBe('selectMotionTransition(BOUND_MOTION_SPRINGS.spring, el).waapi');

    const good = [
      'import { BOUND_MOTION_SPRINGS, resolveMotionForElement, selectMotionTransition } from "@boundui/tokens/motion";',
      'export function goodAnimate(el: HTMLElement, kf: Keyframe[]) {',
      '  const { reduced } = resolveMotionForElement(el);',
      '  const transition = selectMotionTransition(BOUND_MOTION_SPRINGS.spring, el);',
      '  el.animate(',
      '    reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],',
      '    { duration: transition.waapi.duration, easing: transition.waapi.easing },',
      '  );',
      '  el.animate([{ opacity: 0 }, { opacity: 1 }], { ...transition.waapi, fill: "both" });',
      '  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 0, delay: 0, easing: "linear" });',
      '}',
      'export function instantAndUnrelated(el: HTMLElement, kf: Keyframe[], ctrl: { animate: (x?: string) => void }) {',
      '  el.animate(kf, 0);',
      '  el.animate([{ width: "100px" }, { width: "200px" }], { duration: 0 });',
      '  ctrl.animate();',
      '  ctrl.animate("intro");',
      '  setTimeout(() => {}, 300);',
      '  requestAnimationFrame(() => {});',
      '}',
      'export function escapedAnimate(el: HTMLElement) {',
      '  /* motion: demo curve; layout-animation: measured bar; reduced-motion: explicit user play */',
      '  const anim = el.animate([{ width: "0px" }, { width: "100px" }], { duration: 400, easing: "linear(0, 1)" });',
      '  return anim;',
      '}',
    ].join('\n');
    expect(tsx(good)).toEqual([]);
  });

  it('checks motion/react JSX props for arbitrary timing, inline springs, and layout animation properties', () => {
    const bad = [
      'export const BadMotionJsx = () => (',
      '  <>',
      '    <motion.div',
      '      transition={{ duration: 0.4, delay: 0.1, ease: "easeOut", stiffness: 420, damping: 11 }}',
      '      animate={{ height: 120, marginLeft: 16 }}',
      '    />',
      '    <motion.section',
      '      transition={{ duration: "350ms", ease: [0.4, 0, 0.2, 1] }}',
      '      initial={{ maxHeight: 0 }}',
      '      exit={{ fontSize: 12 }}',
      '      whileHover={{ borderTopWidth: 2 }}',
      '      whileTap={{ paddingTop: 8 }}',
      '      whileInView={{ gap: 16 }}',
      '      whileFocus={{ lineHeight: 1.5 }}',
      '    />',
      '  </>',
      ');',
    ].join('\n');
    const diags = tsx(bad);
    expect(diags.filter((d) => d.ruleId === 'bound/no-arbitrary-motion')).toHaveLength(7);
    expect(diags.filter((d) => d.ruleId === 'bound/no-layout-animation')).toHaveLength(8);
    expect(diags.filter((d) => d.ruleId === 'bound/require-reduced-motion')).toHaveLength(0);

    const good = [
      'export const GoodMotionJsx = ({ transition }: { transition: { motionReact: object } }) => (',
      '  <>',
      '    <motion.div transition={transition.motionReact} animate={{ opacity: 1, y: 0, scale: 1 }} />',
      '    <motion.div transition={{ ...transition.motionReact }} whileHover={{ x: 4, rotate: 2 }} />',
      '    <motion.div transition={{ duration: 0, delay: 0, ease: "linear" }} animate={{ height: 120 }} />',
      '    {/* motion: showcase spring; layout-animation: measured accordion */}',
      '    <motion.div transition={{ duration: 0.4, stiffness: 420 }} animate={{ height: 120 }} />',
      '    <motion.div',
      '      transition={{ /* motion: custom curve */ duration: 0.4 }}',
      '      animate={{ /* layout-animation: measured drawer */ width: 240 }}',
      '    />',
      '  </>',
      ');',
    ].join('\n');
    expect(tsx(good)).toEqual([]);
  });

  it('flags SVG SMIL elements under bound/require-reduced-motion unless escaped', () => {
    const bad = [
      'export const Spinner = () => (',
      '  <svg>',
      '    <animate attributeName="opacity" from="0" to="1" dur="1s" />',
      '    <animateTransform attributeName="transform" type="rotate" />',
      '    <animateMotion path="M0,0 L10,10" />',
      '  </svg>',
      ');',
    ].join('\n');
    expect(ids(tsx(bad))).toEqual([
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
    ]);

    const good = [
      'export const Escaped = () => (',
      '  <svg>',
      '    {/* reduced-motion: explicit user preview */}',
      '    <animate attributeName="opacity" />',
      '    <animateTransform /* reduced-motion: paused when reduced in host */ attributeName="transform" />',
      '    <animateMotion /* reduced-motion: non-essential demo */ />',
      '    <Animate />',
      '  </svg>',
      ');',
    ].join('\n');
    expect(tsx(good)).toEqual([]);
  });

  it('flags unguarded JS smooth scroll and View Transitions while honoring lexical guards and escapes', () => {
    const bad = [
      'import { resolveMotionForElement } from "@boundui/tokens/motion";',
      'export function guardedSibling(el: HTMLElement) {',
      '  if (resolveMotionForElement(el).enabled) el.scrollIntoView({ behavior: "smooth" });',
      '}',
      'export function unguardedCalls(el: HTMLElement, update: () => void) {',
      '  el.scrollIntoView({ behavior: "smooth" });',
      '  window.scrollTo({ top: 0, behavior: "smooth" });',
      '  window.scrollBy({ top: 100, behavior: "smooth" });',
      '  el.scroll({ top: 0, behavior: "smooth" });',
      '  document.startViewTransition(update);',
      '  startViewTransition(update);',
      '}',
    ].join('\n');
    expect(ids(tsx(bad))).toEqual(Array(6).fill('bound/require-reduced-motion'));

    const good = [
      'export function GuardedComponent({ el, update }: { el: HTMLElement; update: () => void }) {',
      '  const motion = useResolvedMotion();',
      '  const onClick = () => {',
      '    if (motion.enabled) document.startViewTransition(update);',
      '  };',
      '  el.scrollIntoView({ behavior: motion.enabled ? "smooth" : "auto" });',
      '  el.scrollIntoView({ block: "nearest" });',
      '  window.scrollTo({ top: 0, behavior: "instant" });',
      '  return onClick;',
      '}',
      'export function mediaGuarded(el: HTMLElement, update: () => void) {',
      '  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {',
      '    el.scrollIntoView({ behavior: "smooth" });',
      '    document.startViewTransition(update);',
      '  }',
      '}',
      'export function hookGuarded(el: HTMLElement) {',
      '  const pref = useMotionPreference();',
      '  if (pref === "full") window.scrollTo({ top: 0, behavior: "smooth" });',
      '}',
      'export function escapedCalls(el: HTMLElement, update: () => void) {',
      '  /* reduced-motion: user explicitly clicked smooth scroll button */',
      '  el.scrollIntoView({ behavior: "smooth" });',
      '  /* reduced-motion: opt-in gallery transition */',
      '  const vt = document.startViewTransition(update);',
      '  return vt;',
      '}',
    ].join('\n');
    expect(tsx(good)).toEqual([]);
  });
});

describe('CSS, inline, and Tailwind non-transition reduced-motion primitives', () => {
  it('enforces reduced-motion guards on CSS scroll-behavior: smooth and @view-transition navigation: auto', () => {
    const passing = [
      '@media (prefers-reduced-motion: no-preference) {',
      '  html { scroll-behavior: smooth; }',
      '  @view-transition { navigation: auto; }',
      '}',
      '.scroller { scroll-behavior: smooth; }',
      '@media (prefers-reduced-motion: reduce) {',
      '  .scroller { scroll-behavior: auto; }',
      '}',
      '[data-motion="reduced"] .scroller, [data-motion="none"] .scroller { scroll-behavior: auto; }',
      ':root { scroll-behavior: smooth; }',
      '@media (prefers-reduced-motion: reduce) {',
      '  :root { scroll-behavior: auto; }',
      '}',
      ':root[data-motion]:not([data-motion="full"]) { scroll-behavior: auto; }',
      '.escaped {',
      '  /* reduced-motion: explicit user scroll preference */',
      '  scroll-behavior: smooth;',
      '}',
      '/* reduced-motion: opt-in cross-document transition */',
      '@view-transition { navigation: auto; }',
      '@view-transition { navigation: none; }',
      '@view-transition {',
      '  /* reduced-motion: opt-in declaration escape */',
      '  navigation: auto;',
      '}',
    ].join('\n');
    expect(css(passing)).toEqual([]);

    const unguarded = [
      'html { scroll-behavior: smooth; }',
      '.scroller { scroll-behavior: smooth; }',
      '@view-transition { navigation: auto; }',
    ].join('\n');
    expect(ids(css(unguarded))).toEqual([
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
      'bound/require-reduced-motion',
    ]);

    const incompleteOverrides = [
      '.only-media { scroll-behavior: smooth; }',
      '@media (prefers-reduced-motion: reduce) { .only-media { scroll-behavior: auto; } }',
      '.missing-none { scroll-behavior: smooth; }',
      '@media (prefers-reduced-motion: reduce) { .missing-none { scroll-behavior: auto; } }',
      '[data-motion="reduced"] .missing-none { scroll-behavior: auto; }',
      '.anim-override-only { scroll-behavior: smooth; }',
      '@media (prefers-reduced-motion: reduce) { .anim-override-only { animation: none; } }',
      '[data-motion="reduced"] .anim-override-only, [data-motion="none"] .anim-override-only { animation: none; }',
      '.bare-root-does-not-cover-class { scroll-behavior: smooth; }',
      '@media (prefers-reduced-motion: reduce) { .bare-root-does-not-cover-class { scroll-behavior: auto; } }',
      '[data-motion="reduced"], [data-motion="none"] { scroll-behavior: auto; }',
    ].join('\n');
    expect(ids(css(incompleteOverrides))).toEqual(Array(4).fill('bound/require-reduced-motion'));
  });

  it('enforces reduced-motion guards on inline scrollBehavior and Tailwind scroll-smooth utilities', () => {
    const passing = [
      '<>',
      '  <div className="motion-safe:scroll-smooth md:motion-safe:scroll-smooth" />',
      '  <div className="scroll-smooth motion-reduce:scroll-auto" />',
      '  <div className="scroll-smooth motion-reduce:[scroll-behavior:auto]" />',
      '  <div className="motion-safe:[scroll-behavior:smooth]" />',
      '  <div className="[scroll-behavior:smooth] motion-reduce:scroll-auto" />',
      '  <div className="[scroll-behavior:smooth] motion-reduce:[scroll-behavior:auto]" />',
      '  <div className="[scroll-behavior:auto] scroll-auto" />',
      '  <div /* reduced-motion: explicit user toggle */ className="scroll-smooth [scroll-behavior:smooth]" />',
      '  <div style={{ scrollBehavior: "auto" }} />',
      '  <div style={{ /* reduced-motion: explicit user toggle */ scrollBehavior: "smooth" }} />',
      '  <div style="/* reduced-motion: explicit user toggle */ scroll-behavior: smooth" />',
      '</>',
    ].join('\n');
    expect(tsx(passing)).toEqual([]);

    const failing = [
      '<>',
      '  <div className="scroll-smooth" />',
      '  <div className="[scroll-behavior:smooth]" />',
      '  <div className="scroll-smooth motion-reduce:animate-none" />',
      '  <div className="scroll-smooth hover:motion-reduce:scroll-auto" />',
      '  <div className="animate-spin motion-reduce:scroll-auto" />',
      '  <div style={{ scrollBehavior: "smooth" }} />',
      '  <div style="scroll-behavior: smooth" />',
      '</>',
    ].join('\n');
    const diags = tsx(failing);
    expect(ids(diags)).toEqual(Array(7).fill('bound/require-reduced-motion'));
    expect(diags[0]?.suggestion).toBe('motion-safe:scroll-smooth');
    expect(diags[1]?.suggestion).toBe('motion-safe:[scroll-behavior:smooth]');
  });
});
