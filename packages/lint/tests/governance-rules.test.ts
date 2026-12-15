import * as astroParser from 'astro-eslint-parser';
import { Linter } from 'eslint';
import stylelint from 'stylelint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import {
  createLintContext,
  isBoundLintRuleOptions,
  lintCss,
  lintTsx,
  suggestFix,
  type LintDiagnostic,
} from '../src/core/index.js';
import { recommendedConfig } from '../src/eslint/index.js';
import { createBoundStylelintPlugins, recommendedStylelintRules } from '../src/stylelint/index.js';
import { componentMap, context, manifest, protectedTokenGlobs, ruleOptions } from './fixtures.js';

const ids = (diagnostics: readonly LintDiagnostic[]) => diagnostics.map((d) => d.ruleId);
const css = (source: string, filePath?: string) => lintCss(source, context, { filePath });
const tsx = (source: string, filePath?: string) => lintTsx(source, context, { filePath });

describe('bound/no-arbitrary-z-index', () => {
  it('flags arbitrary z-index values in CSS and custom properties without auto-fix', () => {
    const source = [
      '.modal {',
      '  z-index: 999;',
      '  --drawer-z: 50;',
      '  --panel-z-index: calc(var(--bound-z-overlay) + 2);',
      '  --custom-z: var(--local-z);',
      '}',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual([
      'bound/no-arbitrary-z-index',
      'bound/no-arbitrary-z-index',
      'bound/no-arbitrary-z-index',
      'bound/no-arbitrary-z-index',
    ]);
    for (const diagnostic of result) {
      expect(diagnostic.severity).toBe('error');
      expect(diagnostic.message).toContain('--bound-z-base');
      expect(diagnostic.message).toContain('--bound-z-sticky');
      expect(diagnostic.message).toContain('--bound-z-overlay');
      expect(diagnostic.message).toContain('--bound-z-popover');
      expect(diagnostic.message).toContain('--bound-z-toast');
      expect(diagnostic.suggestion).toBe('var(--bound-z-*)');
    }
    const fix = suggestFix(source, context, { syntax: 'css' });
    expect(fix.appliedCount).toBe(0);
    expect(fix.output).toBe(source);
  });

  it('allows local z-index levels, CSS keywords, semantic z tokens, and +/- 1 offsets', () => {
    const source = [
      '.allowed {',
      '  z-index: auto;',
      '  z-index: inherit;',
      '  z-index: -1;',
      '  z-index: 0;',
      '  z-index: 1;',
      '  z-index: var(--bound-z-overlay);',
      '  z-index: calc(var(--bound-z-overlay) + 1);',
      '  z-index: calc(var(--bound-z-popover) - 1);',
      '  --popover-z: var(--bound-z-popover);',
      '}',
    ].join('\n');
    expect(css(source)).toEqual([]);
  });

  it('checks inline JSX style objects, style strings, and Tailwind classes', () => {
    const jsx = [
      'export const A = () => (',
      '  <div',
      '    className="z-0 z-1 -z-1 z-auto z-[var(--bound-z-overlay)] z-(--bound-z-toast) z-10 -z-20 z-[999] z-(--custom-z) hover:z-50"',
      "    style={{ zIndex: 10, '--modal-z': 50, '--ok-z': 'var(--bound-z-sticky)' }}",
      '  />',
      ');',
    ].join('\n');
    const result = tsx(jsx);
    expect(ids(result)).toEqual(Array(7).fill('bound/no-arbitrary-z-index'));
    expect(result.map((d) => d.suggestion)).toEqual([
      'z-(--bound-z-*)',
      'z-(--bound-z-*)',
      'z-(--bound-z-*)',
      'z-(--bound-z-*)',
      'z-(--bound-z-*)',
      'var(--bound-z-*)',
      'var(--bound-z-*)',
    ]);
    expect(suggestFix(jsx, context, { syntax: 'tsx' }).appliedCount).toBe(0);

    expect(
      tsx(
        '<><div style={{ zIndex: -1 }} /><div style={{ zIndex: 0 }} /><div style={{ zIndex: 1 }} /></>',
      ),
    ).toEqual([]);
    expect(ids(tsx('<div style="z-index: 42; --badge-z: 99" />'))).toEqual([
      'bound/no-arbitrary-z-index',
      'bound/no-arbitrary-z-index',
    ]);
  });

  it('ignores 3D transform z custom properties, length/angle units, and allows valid Tailwind z-[...] expressions', () => {
    const safeCss = [
      '.transform {',
      '  --translate-z: 20px;',
      '  --rotate-z: 45deg;',
      '  --scale-z: 1.5;',
      '  --tw-scale-z: 2;',
      '  --tw-translate-z: 10px;',
      '  --depth-z: 1rem;',
      '  --angle-z: 0.5turn;',
      '  --z-offset: 20;',
      '}',
    ].join('\n');
    expect(css(safeCss)).toEqual([]);

    const safeTw =
      '<div className="z-[0] z-[1] z-[-1] z-[auto] z-[var(--bound-z-overlay)] z-[calc(var(--bound-z-overlay)+1)] z-[calc(var(--bound-z-overlay)-1)] z-[calc(1+var(--bound-z-overlay))]" />';
    expect(tsx(safeTw)).toEqual([]);

    expect(ids(tsx('<div className="z-[calc(var(--bound-z-overlay)+2)]" />'))).toEqual([
      'bound/no-arbitrary-z-index',
    ]);
  });
});

describe('bound/no-raw-vh', () => {
  it('flags raw vh in governed CSS height properties and custom properties without auto-fix', () => {
    const source = [
      '.shell {',
      '  height: 100vh;',
      '  min-height: calc(100vh - 4rem);',
      '  max-height: 80vh;',
      '  block-size: 90vh;',
      '  min-block-size: 50vh;',
      '  max-block-size: 95vh;',
      '  flex: 1 0 100vh;',
      '  flex-basis: 100vh;',
      '  grid-template: 100vh 1fr / 1fr;',
      '  grid-template-rows: 100vh 1fr;',
      '  grid-auto-rows: 50vh;',
      '  --drawer-height: 100vh;',
      '}',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual(Array(12).fill('bound/no-raw-vh'));
    for (const diagnostic of result) {
      expect(diagnostic.message).toContain('dvh');
      expect(diagnostic.message).toContain('svh');
      expect(diagnostic.suggestion).toMatch(/^\d+dvh \| \d+svh$/);
    }
    expect(suggestFix(source, context, { syntax: 'css' }).appliedCount).toBe(0);
  });

  it('exempts vh immediately followed by the same property using dvh, svh, or lvh', () => {
    const progressive = [
      '.shell {',
      '  min-height: 100vh;',
      '  min-height: 100dvh;',
      '  height: 80vh;',
      '  /* Progressive enhancement fallback */',
      '  height: 80svh;',
      '  max-height: calc(100vh - 4rem);',
      '  max-height: calc(100lvh - 4rem);',
      '}',
    ].join('\n');
    expect(css(progressive)).toEqual([]);

    const nonConsecutive = [
      '.broken {',
      '  height: 100vh;',
      '  display: grid;',
      '  height: 100dvh;',
      '}',
    ].join('\n');
    expect(ids(css(nonConsecutive))).toEqual(['bound/no-raw-vh']);

    const mismatchedProp = '.mismatch { height: 100vh; min-height: 100dvh; }';
    expect(ids(css(mismatchedProp))).toEqual(['bound/no-raw-vh']);
  });

  it('checks inline JSX style and Tailwind h-screen / arbitrary vh utilities', () => {
    const jsx = [
      '<div',
      '  className="h-screen min-h-screen max-h-screen h-[100vh] min-h-[calc(100vh-4rem)] max-h-[80vh] h-dvh min-h-svh h-[100dvh]"',
      "  style={{ height: '100vh', minBlockSize: 'calc(100vh - 2rem)', maxHeight: '80dvh' }}",
      '/>',
    ].join('\n');
    const vhResult = tsx(jsx);
    expect(ids(vhResult)).toEqual(Array(8).fill('bound/no-raw-vh'));
    expect(vhResult.map((d) => d.suggestion)).toEqual([
      'h-dvh | h-svh',
      'min-h-dvh | min-h-svh',
      'max-h-dvh | max-h-svh',
      '100dvh | 100svh',
      '100dvh | 100svh',
      '80dvh | 80svh',
      '100dvh | 100svh',
      '100dvh | 100svh',
    ]);
    expect(suggestFix(jsx, context, { syntax: 'tsx' }).appliedCount).toBe(0);
  });

  it('recognizes dvh, svh, and lvh as viewport units in bare font-size checks', () => {
    expect(ids(css('.a { font-size: 4dvh; }'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(css('.a { font-size: 4svh; }'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(css('.a { font-size: 4lvh; }'))).toEqual(['bound/no-off-scale-spacing']);
    expect(
      css('.a { font-size: clamp(var(--bound-text-sm), 4dvh, var(--bound-text-lg)); }'),
    ).toEqual([]);
  });
});

describe('bound/no-transition-all', () => {
  it('flags all, omitted transition properties, and standalone transition-duration in CSS', () => {
    const source = [
      '.bad {',
      '  transition: all var(--bound-duration-base) var(--bound-ease-standard);',
      '  transition: var(--bound-duration-base) var(--bound-ease-standard);',
      '  transition: opacity var(--bound-duration-base) var(--bound-ease-standard), var(--bound-duration-fast) linear;',
      '  transition-property: opacity, all;',
      '}',
      '.duration-only {',
      '  transition-duration: var(--bound-duration-base);',
      '}',
      '.discrete-without-prop {',
      '  transition-duration: var(--bound-duration-base);',
      '  transition-behavior: allow-discrete;',
      '}',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual(Array(6).fill('bound/no-transition-all'));
    for (const diagnostic of result) {
      expect(diagnostic.message).toContain('opacity, transform, translate, scale');
      expect(diagnostic.message).toContain('color, background-color, border-color');
      expect(diagnostic.message).toContain('avoid layout properties');
      expect(diagnostic.suggestion).toBeUndefined();
    }
    expect(suggestFix(source, context, { syntax: 'css' }).appliedCount).toBe(0);
  });

  it('flags transition: var(--bound-duration-stagger) as omitting a transition property', () => {
    const result = css('.cascade { transition: var(--bound-duration-stagger); }');
    expect(ids(result)).toEqual(['bound/no-transition-all']);
    expect(result[0]?.message).toContain('omits transition-property');
  });

  it('allows explicit transition properties, transition: none, and zero transition-duration', () => {
    const source = [
      '.good {',
      '  transition: opacity var(--bound-duration-fast) var(--bound-ease-standard), transform var(--bound-duration-base) var(--bound-ease-enter);',
      '  transition: display var(--bound-duration-base) allow-discrete, opacity var(--bound-duration-base) var(--bound-ease-standard);',
      '}',
      '.reduced {',
      '  transition: none;',
      '  transition-duration: 0s;',
      '}',
      '.zero-ms { transition-duration: 0ms; }',
      '.paired { transition-property: opacity; transition-duration: var(--bound-duration-base); }',
      '.with-shorthand { transition: opacity var(--bound-duration-fast) var(--bound-ease-standard); transition-duration: var(--bound-duration-base); }',
      '.var-props { transition: var(--card-props) var(--bound-duration-base) var(--bound-ease-standard); }',
      '.card { transition-property: opacity, transform; transition-duration: var(--bound-duration-fast); }',
      '.card:hover { transition-duration: var(--bound-duration-slow); }',
      '.card[data-open] { transition-duration: var(--bound-duration-base); }',
      '.nested { transition: opacity var(--bound-duration-fast) var(--bound-ease-standard); &:hover { transition-duration: var(--bound-duration-slow); } }',
    ].join('\n');
    expect(css(source)).toEqual([]);

    const falseLookalikes = [
      '.card { transition-property: opacity; }',
      '.card-title { transition-duration: var(--bound-duration-slow); }',
      '.card .child { transition-duration: var(--bound-duration-slow); }',
      '.bad-var { transition: var(--bound-duration-fast) var(--bound-duration-base); }',
    ].join('\n');
    expect(ids(css(falseLookalikes))).toEqual(Array(3).fill('bound/no-transition-all'));
  });

  it('checks inline JSX style and Tailwind transition-all / transition-[all]', () => {
    const jsx = [
      '<div',
      '  className="transition transition-colors transition-opacity transition-all hover:transition-[all]"',
      "  style={{ transition: 'var(--bound-duration-base) var(--bound-ease-standard)', transitionProperty: 'all' }}",
      '/>',
    ].join('\n');
    const transitionJsx = tsx(jsx);
    expect(ids(transitionJsx)).toEqual(Array(4).fill('bound/no-transition-all'));
    for (const diagnostic of transitionJsx) {
      expect(diagnostic.suggestion).toBeUndefined();
    }
    expect(suggestFix(jsx, context, { syntax: 'tsx' }).appliedCount).toBe(0);
  });
});

describe('bound/no-off-scale-font-weight', () => {
  it('auto-fixes exact scale weights and flags off-scale weights without editing them in CSS', () => {
    const exact = [
      '.text {',
      '  font-weight: 400;',
      '  font-weight: normal;',
      '  font-weight: 500;',
      '  font-weight: 600;',
      '  font-weight: 700;',
      '  font-weight: bold;',
      '  font: italic 600 var(--bound-text-base)/1.5 var(--bound-font-sans);',
      '}',
    ].join('\n');
    const fixed = suggestFix(exact, context, { syntax: 'css' });
    expect(fixed.appliedCount).toBe(7);
    expect(fixed.remaining).toEqual([]);
    expect(fixed.output).toBe(
      [
        '.text {',
        '  font-weight: var(--bound-weight-regular);',
        '  font-weight: var(--bound-weight-regular);',
        '  font-weight: var(--bound-weight-medium);',
        '  font-weight: var(--bound-weight-semibold);',
        '  font-weight: var(--bound-weight-bold);',
        '  font-weight: var(--bound-weight-bold);',
        '  font: italic var(--bound-weight-semibold) var(--bound-text-base)/1.5 var(--bound-font-sans);',
        '}',
      ].join('\n'),
    );

    const offScale =
      '.off { font-weight: 100; font-weight: 300; font-weight: 550; font-weight: 800; font-weight: 900; }';
    const offFix = suggestFix(offScale, context, { syntax: 'css' });
    expect(offFix.appliedCount).toBe(0);
    expect(offFix.output).toBe(offScale);
    expect(ids(offFix.diagnostics)).toEqual(Array(5).fill('bound/no-off-scale-font-weight'));
    expect(offFix.diagnostics.map((d) => d.suggestion)).toEqual([
      'var(--bound-weight-regular)',
      'var(--bound-weight-regular)',
      'var(--bound-weight-medium)',
      'var(--bound-weight-bold)',
      'var(--bound-weight-bold)',
    ]);
  });

  it('exempts @font-face, @property, @font-palette-values, relative keywords, and weight tokens', () => {
    const source = [
      '@font-face { font-family: Inter; font-weight: 400 700; }',
      '@property --heading-weight { syntax: "<number>"; initial-value: 600; inherits: true; font-weight: 600; }',
      '@font-palette-values --brand { font-family: Inter; font-weight: 300; }',
      '.ok {',
      '  font-weight: var(--bound-weight-semibold);',
      '  font-weight: inherit;',
      '  font-weight: bolder;',
      '  font-weight: lighter;',
      '  font: italic var(--bound-weight-bold) var(--bound-text-base)/1.5 var(--bound-font-sans);',
      '}',
    ].join('\n');
    expect(css(source)).toEqual([]);
  });

  it('auto-fixes exact JSX fontWeight and flags off-scale Tailwind weights', () => {
    const exactJsx =
      "<><span style={{ fontWeight: 600 }} /><em style={{ fontWeight: 'bold' }} /></>";
    const fixedJsx = suggestFix(exactJsx, context, { syntax: 'tsx' });
    expect(fixedJsx.appliedCount).toBe(2);
    expect(fixedJsx.remaining).toEqual([]);
    expect(fixedJsx.output).toBe(
      "<><span style={{ fontWeight: 'var(--bound-weight-semibold)' }} /><em style={{ fontWeight: 'var(--bound-weight-bold)' }} /></>",
    );

    const offJsx =
      '<div className="font-normal font-medium font-semibold font-bold font-sans font-thin font-extralight font-light font-extrabold font-black font-[300] font-[800]" style={{ fontWeight: 300 }} />';
    const offResult = suggestFix(offJsx, context, { syntax: 'tsx' });
    expect(offResult.appliedCount).toBe(0);
    expect(ids(offResult.diagnostics)).toEqual(Array(8).fill('bound/no-off-scale-font-weight'));

    const exactTw = '<div className="md:font-[600] font-[700]" />';
    const fixedTw = suggestFix(exactTw, context, { syntax: 'tsx' });
    expect(fixedTw.appliedCount).toBe(0);
    expect(fixedTw.output).toBe(exactTw);
    expect(fixedTw.diagnostics.map((d) => d.suggestion)).toEqual([
      'md:font-(--bound-weight-semibold)',
      'font-(--bound-weight-bold)',
    ]);
  });

  it('skips font-weight auto-fix when a fork retunes a weight token value', () => {
    const retunedManifest = {
      prefix: manifest.prefix,
      tokens: manifest.tokens.map((token) =>
        token.name === '--bound-weight-medium'
          ? { ...token, values: { light: '550' } }
          : token.name === '--bound-weight-bold'
            ? { ...token, values: { light: '700' } }
            : token,
      ),
    };
    const retunedContext = createLintContext(retunedManifest, componentMap, {
      protectedTokenGlobs,
    });
    const source = '.a { font-weight: 500; font-weight: 700; }';
    const fixed = suggestFix(source, retunedContext, { syntax: 'css' });
    expect(fixed.appliedCount).toBe(1);
    expect(fixed.output).toBe('.a { font-weight: 500; font-weight: var(--bound-weight-bold); }');
    expect(fixed.remaining).toHaveLength(1);
    expect(fixed.remaining[0]?.suggestion).toBe('var(--bound-weight-medium)');
  });
});

describe('bound/no-physical-direction', () => {
  it('flags physical CSS properties and text-align left/right as errors by default', () => {
    const source = [
      '.box {',
      '  margin-left: var(--bound-space-4);',
      '  padding-right: var(--bound-space-2);',
      '  border-left: 1px solid var(--bound-border-subtle);',
      '  border-top-left-radius: var(--bound-radius-md);',
      '  border-bottom-right-radius: var(--bound-radius-sm);',
      '  left: 0;',
      '  right: 0;',
      '  text-align: left;',
      '  text-align: right;',
      '  float: left;',
      '  clear: right;',
      '  scroll-margin-left: var(--bound-space-4);',
      '  scroll-padding-right: var(--bound-space-2);',
      '  justify-content: left;',
      '  justify-self: safe right;',
      '}',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual(Array(15).fill('bound/no-physical-direction'));
    for (const diagnostic of result) {
      expect(diagnostic.severity).toBe('error');
    }
    expect(result.map((d) => d.suggestion)).toEqual([
      'margin-inline-start',
      'padding-inline-end',
      'border-inline-start',
      'border-start-start-radius',
      'border-end-end-radius',
      'inset-inline-start',
      'inset-inline-end',
      'start',
      'end',
      'inline-start',
      'inline-end',
      'scroll-margin-inline-start',
      'scroll-padding-inline-end',
      'start',
      'end',
    ]);
    expect(result[0]?.message).toBe(
      'Physical CSS property "margin-left" does not flip in RTL layouts; use logical "margin-inline-start" instead.',
    );
    expect(result[7]?.message).toBe(
      'Physical direction "left" in "text-align" does not flip in RTL layouts; use logical "start" instead.',
    );
    expect(suggestFix(source, context, { syntax: 'css' }).appliedCount).toBe(0);
  });

  it('respects contiguous /* physical: <reason> */ directives and rejects empty or prose comments', () => {
    const source = [
      '.overlay {',
      '  /* physical: centered overlay */ left: 50%;',
      '  /* physical: viewport edge */',
      '  right: 0;',
      '  /* physical: centered overlay */ /* motion: synced */',
      '  left: 50%;',
      '  /* motion: synced; physical: centered overlay */',
      '  margin-left: var(--bound-space-4);',
      '  /* physical: applies only to next line */',
      '  top: 0;',
      '  left: 0;',
      '  /* physical: */',
      '  right: 0;',
      '  /* Physical: centered overlay */',
      '  left: 0;',
      '}',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual([
      'bound/no-physical-direction',
      'bound/no-physical-direction',
      'bound/no-physical-direction',
    ]);
    expect(result.map((d) => d.line)).toEqual([11, 13, 15]);
  });

  it('checks inline JSX style and Tailwind physical utilities without false positives on rounded-lg', () => {
    const jsx = [
      '<div',
      '  className="rounded-lg rounded-md rounded-s-lg ms-4 pe-2 text-start ml-4 -mr-2 pl-2 pr-4 left-0 -right-2 text-left text-right border-l border-r-2 rounded-l rounded-r-md rounded-tl rounded-br-sm"',
      "  style={{ marginLeft: 'auto', paddingRight: 'var(--bound-space-2)', textAlign: 'left', borderTopLeftRadius: 'var(--bound-radius-md)' }}",
      '/>',
    ].join('\n');
    const result = tsx(jsx);
    expect(ids(result)).toEqual(Array(18).fill('bound/no-physical-direction'));
    expect(result[14]?.message).toBe(
      'Physical CSS property "marginLeft" does not flip in RTL layouts; use logical "marginInlineStart" instead.',
    );
    expect(result[16]?.message).toBe(
      'Physical direction "left" in "textAlign" does not flip in RTL layouts; use logical "start" instead.',
    );
    expect(suggestFix(jsx, context, { syntax: 'tsx' }).appliedCount).toBe(0);
  });

  it('validates Tailwind physical utility values so arbitrary BEM class names never false-positive', () => {
    const safeBem =
      '<div className="left-panel right-rail pl-table ml-model-card border-left-accent border-l-accent rounded-l-card scroll-ml-pane" />';
    expect(tsx(safeBem)).toEqual([]);

    const realUtilities =
      '<div className="left-0 -right-2 ml-4 border-l-2 rounded-tl-md scroll-ml-4 scroll-pr-2 float-left clear-right" />';
    const result = tsx(realUtilities);
    expect(ids(result)).toEqual(Array(9).fill('bound/no-physical-direction'));
    expect(result.map((d) => d.suggestion)).toEqual([
      'start-0',
      '-end-2',
      'ms-4',
      'border-s-2',
      'rounded-ss-md',
      'scroll-ms-4',
      'scroll-pe-2',
      'float-start',
      'clear-end',
    ]);
  });

  it('exempts left-1/2 and right-1/2 paired with physical horizontal centering transforms', () => {
    const centered = [
      '<div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />',
      '<div className="right-1/2 translate-x-1/2" />',
      '<div className="left-1/2 -translate-x-[50%]" />',
      '<div className="left-1/2 translate-x-[-50%]" />',
    ].join('\n');
    expect(tsx(`<>${centered}</>`)).toEqual([]);

    expect(ids(tsx('<div className="left-1/2" />'))).toEqual(['bound/no-physical-direction']);
  });

  it('respects /* physical: ... */ and // physical: ... comment escape hatches in TSX and ESLint', () => {
    const source = [
      'export const A = ({ x, y }: { x: number; y: number }) => (',
      '  <>',
      '    <div style={{ /* physical: pointer coords */ left: x, right: y }} />',
      '    <div style={{',
      '      // physical: pointer coords',
      '      left: x,',
      '      right: y,',
      '    }} />',
      '    <div style={{',
      '      /* physical: only top */',
      '      top: 0,',
      '      left: 0,',
      '    }} />',
      '    <div /* physical: pointer edge */ className="left-0" />',
      '    <div /* physical: pointer edge */ /* motion: synced */ className="left-0 duration-500" />',
      '    <div /* physical: */ className="left-0" />',
      '    <div className={/* physical: pointer edge */ "right-0"} />',
      '    <div /* physical: pointer edge */ style={{ left: x, textAlign: "left" }} />',
      '    <div className={clsx(/* physical: edge */ "left-0", "right-0")} />',
      '  </>',
      ');',
    ].join('\n');
    const result = tsx(source);
    expect(ids(result)).toEqual(Array(5).fill('bound/no-physical-direction'));
    expect(result.map((d) => d.line)).toEqual([3, 7, 12, 16, 19]);

    const config = recommendedConfig(ruleOptions);
    const messages = new Linter().verify(
      source,
      [{ ...config, files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } }],
      { filename: 'apps/web/src/A.tsx' },
    );
    const physicalMessages = messages.filter((m) => m.ruleId === 'bound/no-physical-direction');
    expect(physicalMessages.map((m) => m.line)).toEqual([3, 7, 12, 16, 19]);
  });

  it('catches Tailwind arbitrary-property classes [prop:value] across CSS governance rules', () => {
    const bad = [
      '<div className="[z-index:9999] [transition:all_.2s] [height:100vh] [margin-left:1rem] [font-weight:900] [color:#f00] [float:left]" />',
    ].join('\n');
    const result = tsx(bad);
    expect(ids(result)).toEqual([
      'bound/no-arbitrary-z-index',
      'bound/no-arbitrary-motion',
      'bound/no-transition-all',
      'bound/no-raw-vh',
      'bound/no-off-scale-spacing',
      'bound/no-physical-direction',
      'bound/no-off-scale-font-weight',
      'bound/no-hardcoded-color',
      'bound/no-physical-direction',
    ]);
    expect(suggestFix(bad, context, { syntax: 'tsx' }).appliedCount).toBe(0);

    const good =
      '<div className="[z-index:var(--bound-z-overlay)] [transition:opacity_var(--bound-duration-base)_var(--bound-ease-standard)] [height:100dvh] [font-weight:var(--bound-weight-bold)] [color:var(--bound-text-primary)] [margin-inline-start:var(--bound-space-4)]" />';
    expect(tsx(good)).toEqual([]);
  });
});

describe('bound/no-arbitrary-breakpoint', () => {
  it('flags non-canonical @media widths while allowing canonical rem breakpoints and @container', () => {
    const source = [
      '@media (min-width: 40rem) { .a { display: grid; } }',
      '@media (min-width: 48rem) { .a { display: grid; } }',
      '@media (max-width: 64rem) { .a { display: block; } }',
      '@media (width >= 75rem) { .a { display: flex; } }',
      '@media (prefers-reduced-motion: reduce) { .a { transition: none; } }',
      '@container (min-width: 500px) { .a { display: block; } }',
      '@container card (width < 32rem) { .a { display: block; } }',
      '@media (max-width: 61.25rem) { .a { display: block; } }',
      '@media (min-width: 768px) { .a { display: grid; } }',
      '@media (width < 50rem) { .a { display: block; } }',
      '@media (40rem <= width < 60rem) { .a { display: grid; } }',
      '@media (width >= calc(50rem)) { .a { display: grid; } }',
    ].join('\n');
    const result = css(source);
    expect(ids(result)).toEqual(Array(5).fill('bound/no-arbitrary-breakpoint'));
    for (const diagnostic of result) {
      expect(diagnostic.severity).toBe('error');
    }
    expect(result.map((d) => d.suggestion)).toEqual(['64rem', '48rem', '48rem', '64rem', '48rem']);
    expect(suggestFix(source, context, { syntax: 'css' }).appliedCount).toBe(0);
  });

  it('flags arbitrary, off-canon named xl, and [@media(...)] Tailwind width variants while allowing canonical and @container variants', () => {
    const jsx =
      '<div className="md:flex xl:grid max-xl:hidden @2xl:grid min-[48rem]:grid max-[64rem]:hidden @min-[500px]:flex [@media(min-width:48rem)]:grid [@container(min-width:500px)]:flex min-[700px]:flex max-[61.25rem]:hidden 2xl:grid max-2xl:hidden 3xl:flex max-3xl:block [@media(min-width:777px)]:flex" />';
    const result = tsx(jsx);
    expect(ids(result)).toEqual(Array(7).fill('bound/no-arbitrary-breakpoint'));
    expect(result.map((d) => d.suggestion)).toEqual([
      'sm:',
      'max-lg:',
      'xl:',
      'max-xl:',
      'xl:',
      'max-xl:',
      '48rem',
    ]);
  });
});

describe('clsx, cn, and cva AST coverage', () => {
  it('checks standalone clsx, cn, and cva calls without double-reporting or misreading variant keys', () => {
    const source = [
      "const a = clsx('ml-4', active && 'h-screen', { 'z-50': open });",
      "const b = cn('transition-all', ['font-light']);",
      "const button = cva('min-[700px]:flex', {",
      '  variants: {',
      '    align: {',
      "      'text-left': 'text-start',",
      "      end: 'text-right',",
      '    },',
      '  },',
      '  compoundVariants: [',
      "    { align: 'text-left', class: 'border-l', className: 'font-black' },",
      '  ],',
      "  defaultVariants: { align: 'text-left' },",
      '});',
      'export const View = () => <div className={clsx("z-20", cn("h-screen"))} />;',
    ].join('\n');
    const result = tsx(source);
    expect(ids(result)).toEqual([
      'bound/no-physical-direction',
      'bound/no-raw-vh',
      'bound/no-arbitrary-z-index',
      'bound/no-transition-all',
      'bound/no-off-scale-font-weight',
      'bound/no-arbitrary-breakpoint',
      'bound/no-physical-direction',
      'bound/no-physical-direction',
      'bound/no-off-scale-font-weight',
      'bound/no-arbitrary-z-index',
      'bound/no-raw-vh',
    ]);
  });

  it('supports twMerge, twJoin, cx, classnames, single-object cva/tv, and ignores unrecognized calls like t()', () => {
    const source = [
      "const a = twMerge('ml-4', active && 'h-screen');",
      "const b = twJoin('z-50');",
      "const c = cx('transition-all');",
      "const d = classnames('font-light');",
      'const card = cva({',
      "  base: 'ml-4',",
      '  slots: {',
      "    header: 'h-screen',",
      '  },',
      '  variants: {',
      '    align: {',
      "      'text-left': 'text-start',",
      "      end: 'text-right',",
      '    },',
      '  },',
      '  compoundVariants: [',
      "    { align: 'text-left', class: 'border-l', className: 'font-black' },",
      '  ],',
      "  defaultVariants: { align: 'text-left' },",
      '});',
      'const badge = tv({',
      "  base: 'z-50',",
      '  slots: {',
      "    body: 'pl-4',",
      '  },',
      '  variants: {',
      '    size: {',
      "      sm: { body: 'font-light' },",
      '    },',
      '  },',
      '});',
      'export const Safe = () => (',
      "  <div className={t('left-panel')} data-x={t('text-left')}>",
      "    <span className={t('text-left')} />",
      "    <span className={i18n.t('ml-4')} />",
      '  </div>',
      ');',
    ].join('\n');
    const result = tsx(source);
    expect(ids(result)).toEqual([
      'bound/no-physical-direction',
      'bound/no-raw-vh',
      'bound/no-arbitrary-z-index',
      'bound/no-transition-all',
      'bound/no-off-scale-font-weight',
      'bound/no-physical-direction',
      'bound/no-raw-vh',
      'bound/no-physical-direction',
      'bound/no-physical-direction',
      'bound/no-off-scale-font-weight',
      'bound/no-arbitrary-z-index',
      'bound/no-physical-direction',
      'bound/no-off-scale-font-weight',
    ]);
  });
});

describe('ruleLevels overrides across core, ESLint, and Stylelint', () => {
  it('supports off, warn, and error overrides in core context and rule options', () => {
    const custom = createLintContext(manifest, componentMap, {
      protectedTokenGlobs,
      ruleLevels: {
        'bound/no-raw-vh': 'off',
        'bound/no-arbitrary-z-index': 'error',
        'bound/no-physical-direction': 'warn',
      },
    });
    const result = lintCss(
      '.a { height: 100vh; z-index: 99; margin-left: var(--bound-space-4); }',
      custom,
    );
    expect(result.map((d) => [d.ruleId, d.severity])).toEqual([
      ['bound/no-arbitrary-z-index', 'error'],
      ['bound/no-physical-direction', 'warning'],
    ]);

    expect(
      isBoundLintRuleOptions({
        ...ruleOptions,
        ruleLevels: { 'bound/no-physical-direction': 'error' },
      }),
    ).toBe(true);
    expect(
      isBoundLintRuleOptions({
        ...ruleOptions,
        ruleLevels: { 'bound/unknown-rule': 'error' } as never,
      }),
    ).toBe(false);
  });

  it('honors rules overrides in ESLint recommendedConfig and auto-fixes exact font weights', () => {
    const config = recommendedConfig(ruleOptions, {
      'bound/no-physical-direction': 'error',
      'bound/no-arbitrary-breakpoint': 'off',
      'bound/no-raw-vh': 'warn',
    });
    const source = [
      'export const A = () => (',
      '  <div className="ml-4 h-screen min-[700px]:flex z-50 transition-all" style={{ fontWeight: 600 }} />',
      ');',
    ].join('\n');
    const linter = new Linter();
    const flatConfig: Linter.Config[] = [
      { ...config, files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } },
    ];
    const messages = linter.verify(source, flatConfig, { filename: 'apps/web/src/A.tsx' });
    expect(messages.map((m) => [m.ruleId, m.severity]).sort()).toEqual([
      ['bound/no-arbitrary-z-index', 2],
      ['bound/no-off-scale-font-weight', 2],
      ['bound/no-physical-direction', 2],
      ['bound/no-raw-vh', 1],
      ['bound/no-transition-all', 2],
    ]);

    const fixed = linter.verifyAndFix(source, flatConfig, { filename: 'apps/web/src/A.tsx' });
    expect(fixed.fixed).toBe(true);
    expect(fixed.output).toContain("fontWeight: 'var(--bound-weight-semibold)'");
    expect(fixed.output).toContain('z-50');
    expect(fixed.output).toContain('h-screen');
    expect(fixed.output).toContain('transition-all');
    expect(fixed.output).toContain('ml-4');
  });

  it('enforces all rules in Astro templates through astro-eslint-parser', () => {
    const astroSource = [
      '---',
      'const ok = true;',
      '---',
      '<div class:list={["z-50", { "h-screen": ok }]} style="font-weight: 700; transition: all 200ms"></div>',
    ].join('\n');
    const report = new Linter().verifyAndFix(
      astroSource,
      [
        {
          ...recommendedConfig(ruleOptions),
          files: ['**/*.astro'],
          languageOptions: {
            parser: astroParser,
            parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.astro'] },
          },
        },
      ],
      { filename: 'apps/web/src/pages/test.astro' },
    );
    expect(report.output).toContain('font-weight: var(--bound-weight-bold)');
    expect(report.messages.map((m) => m.ruleId).sort()).toEqual([
      'bound/no-arbitrary-motion',
      'bound/no-arbitrary-z-index',
      'bound/no-raw-vh',
      'bound/no-transition-all',
    ]);
  });

  it('enforces all 9 governance CSS rules through the Stylelint plugin', async () => {
    const code = [
      '.panel {',
      '  z-index: 999;',
      '  height: 100vh;',
      '  transition: 200ms ease;',
      '  transition-property: width;',
      '  animation: spin 700ms linear infinite;',
      '  font-weight: 800;',
      '  margin-left: var(--bound-space-4);',
      '}',
      '@media (max-width: 61.25rem) { .panel { display: block; } }',
    ].join('\n');
    const { results, errored } = await stylelint.lint({
      code,
      codeFilename: 'apps/web/src/panel.css',
      config: {
        plugins: createBoundStylelintPlugins(),
        rules: recommendedStylelintRules(ruleOptions),
      },
    });
    expect(errored).toBe(true);
    expect(results[0]?.warnings.map((w) => [w.rule, w.severity]).sort()).toEqual([
      ['bound/no-arbitrary-breakpoint', 'error'],
      ['bound/no-arbitrary-motion', 'error'],
      ['bound/no-arbitrary-motion', 'error'],
      ['bound/no-arbitrary-motion', 'error'],
      ['bound/no-arbitrary-z-index', 'error'],
      ['bound/no-layout-animation', 'error'],
      ['bound/no-off-scale-font-weight', 'error'],
      ['bound/no-physical-direction', 'error'],
      ['bound/no-raw-vh', 'error'],
      ['bound/no-transition-all', 'error'],
      ['bound/require-reduced-motion', 'error'],
    ]);

    const warnOverride = await stylelint.lint({
      code: '.panel { margin-left: var(--bound-space-4); }',
      codeFilename: 'apps/web/src/panel.css',
      config: {
        plugins: createBoundStylelintPlugins(),
        rules: recommendedStylelintRules(ruleOptions, {
          'bound/no-physical-direction': 'warn',
        }),
      },
    });
    expect(warnOverride.errored).toBe(false);
    expect(warnOverride.results[0]?.warnings.map((w) => [w.rule, w.severity])).toEqual([
      ['bound/no-physical-direction', 'warning'],
    ]);

    const optionsWithOff = {
      ...ruleOptions,
      ruleLevels: { 'bound/no-physical-direction': 'off' as const },
    };
    const reEnabledCss = await stylelint.lint({
      code: '.panel { margin-left: var(--bound-space-4); }',
      codeFilename: 'apps/web/src/panel.css',
      config: {
        plugins: createBoundStylelintPlugins(),
        rules: recommendedStylelintRules(optionsWithOff, {
          'bound/no-physical-direction': 'error',
        }),
      },
    });
    expect(reEnabledCss.errored).toBe(true);
    expect(reEnabledCss.results[0]?.warnings.map((w) => w.rule)).toEqual([
      'bound/no-physical-direction',
    ]);

    const reEnabledEslint = new Linter().verify(
      'export const A = () => <div className="ml-4" />;',
      [
        {
          ...recommendedConfig(optionsWithOff, { 'bound/no-physical-direction': 'error' }),
          files: ['**/*.tsx'],
          languageOptions: { parser: tseslint.parser },
        },
      ],
      { filename: 'apps/web/src/A.tsx' },
    );
    expect(reEnabledEslint.map((m) => m.ruleId)).toEqual(['bound/no-physical-direction']);
  });
});
