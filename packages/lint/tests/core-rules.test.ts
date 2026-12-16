import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPONENT_CONTRACTS } from '@boundui/contracts';
import { loadBoundGuardConfig } from '../src/config/index.js';
import {
  DEFAULT_COMPONENT_MAP,
  DEFAULT_FIX_SCALES,
  LABELED_COMPONENTS,
  LintParseError,
  MAX_COLOR_AUTOFIX_OKLAB_DISTANCE,
  UNGOVERNED_INPUT_TYPES,
  contextFromRuleOptions,
  createLintContext,
  lintCss,
  lintSource,
  lintTsx,
  matchesAnyGlob,
  suggestFix,
  type LintDiagnostic,
  type MinimalTokenManifest,
} from '../src/core/index.js';
import { componentMap, context, manifest, protectedTokenGlobs } from './fixtures.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const defaultRealContext = contextFromRuleOptions(loadBoundGuardConfig(repoRoot).eslintOptions);

const ids = (diagnostics: readonly LintDiagnostic[]) => diagnostics.map((d) => d.ruleId);
const css = (source: string, filePath?: string) => lintCss(source, context, { filePath });
const tsx = (source: string, filePath?: string) => lintTsx(source, context, { filePath });
const decl = (property: string, value: string) => css(`.a { ${property}: ${value}; }`);
const classes = (value: string) => tsx(`<div className="${value}" />`);

const SYSTEM_COLORS = [
  'Canvas',
  'CanvasText',
  'Highlight',
  'HighlightText',
  'ButtonText',
  'ButtonFace',
  'ButtonBorder',
  'Field',
  'FieldText',
  'SelectedItem',
  'SelectedItemText',
  'LinkText',
  'ActiveText',
  'VisitedText',
  'GrayText',
  'Mark',
  'MarkText',
  'AccentColor',
  'AccentColorText',
];

describe('bound/no-hardcoded-color in CSS', () => {
  it.each([
    '#fff',
    '#0e5c73',
    '#0e5c7380',
    'rgb(0 0 0)',
    'rgba(0, 0, 0, 0.5)',
    'hsl(200 50% 40%)',
    'hsla(200, 50%, 40%, 0.5)',
    'oklch(0.6 0.1 220)',
    'lch(50% 40 220)',
    'lab(50% 20 -30)',
    'red',
    'rebeccapurple',
    'white',
    'black',
    'SlateGray',
  ])('flags %s', (value) => {
    expect(ids(decl('color', value))).toEqual(['bound/no-hardcoded-color']);
  });

  it.each([
    'transparent',
    'currentColor',
    'inherit',
    'initial',
    'unset',
    'revert',
    'none',
    ...SYSTEM_COLORS,
    ...SYSTEM_COLORS.map((name) => name.toLowerCase()),
    'var(--bound-text-primary)',
    'color-mix(in oklch, var(--bound-action-primary-bg) 80%, transparent)',
    'oklch(from var(--bound-action-primary-bg) l c h / 50%)',
    'light-dark(var(--bound-text-primary), CanvasText)',
  ])('allows %s', (value) => {
    expect(decl('color', value)).toEqual([]);
  });

  it('flags a literal operand inside color-mix() but not the token operand', () => {
    const result = decl('background', 'color-mix(in oklch, var(--bound-surface-canvas) 80%, #fff)');
    expect(result.map((d) => d.message)).toEqual([
      'Hardcoded color "#fff" in "background"; use a --bound-* color token such as var(--bound-surface-canvas).',
    ]);
  });

  it('inspects var() fallbacks, shadows, and shorthand borders', () => {
    expect(ids(decl('color', 'var(--bound-text-primary, #000)'))).toEqual([
      'bound/no-hardcoded-color',
    ]);
    expect(ids(decl('box-shadow', '0 1px 2px rgba(0, 0, 0, 0.2)'))).toEqual([
      'bound/no-hardcoded-color',
    ]);
    expect(ids(decl('border-inline-start', '1px solid red'))).toEqual(['bound/no-hardcoded-color']);
  });

  it('reports exact positions for the literal inside the value', () => {
    const [diagnostic] = css('.card {\n  border: 1px solid red;\n}');
    expect(diagnostic).toMatchObject({ line: 2, column: 21, endLine: 2, endColumn: 24 });
  });

  it('reports exact positions inside values that span several lines', () => {
    const result = css('.a {\n  box-shadow:\n    0 0 0 1px red,\n    0 1px 2px #000;\n}');
    expect(
      result.map(({ line, column, endLine, endColumn }) => [line, column, endLine, endColumn]),
    ).toEqual([
      [3, 15, 3, 18],
      [4, 15, 4, 19],
    ]);
    const [token] = tsx('<div className={`\n  p-4\n  text-blue-600`} />');
    expect(token).toMatchObject({ line: 3, column: 3, endLine: 3, endColumn: 16 });
  });

  it('never reads non color properties', () => {
    expect(decl('font-family', 'Red Hat Display, sans-serif')).toEqual([]);
    expect(decl('content', '"red"')).toEqual([]);
    expect(decl('grid-area', 'red')).toEqual([]);
    expect(
      css('.a { animation-name: tomato; animation-duration: var(--bound-duration-fast); }'),
    ).toEqual([]);
  });

  it('exempts files matching protectedTokenGlobs', () => {
    const source = '.a { color: #fff; padding: 13px; }';
    expect(css(source, 'packages/tokens/src/protected/palette.css')).toEqual([]);
    expect(ids(css(source, 'packages/ui/src/button.css'))).toHaveLength(2);
  });

  it.each([
    ['scrollbar-color', '#000 transparent'],
    ['-webkit-text-fill-color', 'red'],
    ['filter', 'drop-shadow(0 0 2px #000)'],
  ])('flags %s: %s', (property, value) => {
    expect(ids(decl(property, value))).toEqual(['bound/no-hardcoded-color']);
  });

  it('allows filters without colors', () => {
    expect(decl('filter', 'blur(2px) grayscale(50%)')).toEqual([]);
    expect(decl('filter', 'drop-shadow(0 0 2px var(--bound-border-strong))')).toEqual([]);
  });
});

describe('custom property laundering', () => {
  it('checks colors in custom property values outside token sources', () => {
    expect(ids(decl('--brand', '#ff0000'))).toEqual(['bound/no-hardcoded-color']);
    expect(ids(decl('--card-shadow', '0 1px 2px rgba(0, 0, 0, 0.2)'))).toEqual([
      'bound/no-hardcoded-color',
    ]);
    expect(ids(decl('--font-color', 'red'))).toEqual(['bound/no-hardcoded-color']);
  });

  it('checks raw lengths in custom properties named for a governed scale', () => {
    expect(ids(decl('--gap', '13px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--card-padding-inline', '7px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--panel-radius', '6px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--heading-font-size', '22px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--bound-comp-button-gap', '13px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--bound-stack-gap', '13px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--bound-type-h1-size', '28px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--section-gap', '13px'))).toEqual(['bound/no-off-scale-spacing']);
    expect(ids(decl('--gap-compact', '13px'))).toEqual(['bound/no-off-scale-spacing']);
    const [diagnostic] = decl('--local-gap', '4px');
    expect(diagnostic?.message).toBe(
      'Off-scale length "4px" in "--local-gap"; use a --bound-space-* token such as var(--bound-space-1).',
    );
  });

  it('allows token aliases, exempt values, and lengths no scale governs', () => {
    const source = [
      '.a {',
      '  --bound-comp-button-radius: var(--bound-radius-md);',
      '  --bound-type-h1-size: var(--bound-text-4xl);',
      '  --gap: var(--bound-space-4);',
      '  --hairline-gap: 1px;',
      '  --pill-radius: 9999px;',
      '  --edge: transparent;',
      '  --ink: currentColor;',
      '  --mark: Mark;',
      '  --zero-gap: 0;',
      '  --icon-size: 24px;',
      '  --sidebar-width: 280px;',
      '  --row-offset: 12px;',
      '  --font-family: Red Hat Display, sans-serif;',
      '  --animation: tomato-spin 1s;',
      '}',
    ].join('\n');
    expect(css(source)).toEqual([]);
  });

  it('keeps protected token sources exempt', () => {
    expect(
      css('.a { --brand: #ff0000; --gap: 13px; }', 'packages/tokens/src/protected/a.css'),
    ).toEqual([]);
  });
});

describe('bound/no-hardcoded-color in TSX', () => {
  it.each([
    'bg-[#fff]',
    'text-blue-600',
    'border-red-500',
    'ring-slate-400',
    'fill-emerald-500',
    'hover:bg-blue-600',
    'dark:md:text-white',
    '!text-red-500',
    'bg-black/50',
    'text-[rgb(0,0,0)]',
    'bg-[color:#123456]',
    'shadow-[0_0_0_1px_#000]',
  ])('flags class %s', (value) => {
    expect(ids(classes(value))).toEqual(['bound/no-hardcoded-color']);
  });

  it.each([
    'bg-transparent',
    'text-current',
    'bg-[var(--bound-surface-canvas)]',
    'bg-[color:var(--bound-surface-canvas)]',
    'text-[length:var(--bound-text-sm)] text-sm font-medium',
    'border-2 ring-offset-2 shadow-lg',
    'bg-[url(/grid.svg)]',
  ])('allows class %s', (value) => {
    expect(classes(value)).toEqual([]);
  });

  it('does not flag arbitrary text font sizes as hardcoded colors', () => {
    expect(ids(classes('text-[14px]'))).toEqual(['bound/no-off-scale-spacing']);
  });

  it('reads clsx arguments, object keys, and template literals inside className', () => {
    const result = tsx(
      'const a = <div className={cn("p-4", { "bg-red-500": danger }, `text-blue-600 ${x}`)} />;',
    );
    expect(result.map((d) => d.message)).toEqual([
      'Tailwind palette class "bg-red-500" bypasses the token system; use a --bound-* color token such as bg-[var(--bound-action-danger-bg)].',
      'Tailwind palette class "text-blue-600" bypasses the token system; use a --bound-* color token such as text-[var(--bound-text-link)].',
    ]);
  });

  it('reads Astro class and class:list attributes', () => {
    expect(ids(tsx('<div class="text-blue-600" />'))).toEqual(['bound/no-hardcoded-color']);
  });

  it('flags SVG fill and stroke literals but allows none, currentColor, and url()', () => {
    expect(ids(tsx('<path fill="#123456" stroke="red" />'))).toEqual([
      'bound/no-hardcoded-color',
      'bound/no-hardcoded-color',
    ]);
    expect(tsx('<path fill="none" stroke="currentColor" />')).toEqual([]);
    expect(tsx('<rect fill="url(#grad)" />')).toEqual([]);
  });

  it('ignores unrelated attributes', () => {
    expect(tsx('<div title="red" data-color="#fff" aria-label="blue" />')).toEqual([]);
  });

  it('allows palette classes when enforceTailwindPaletteBan is false, but not literal colors', () => {
    const relaxed = createLintContext(manifest, componentMap, { enforceTailwindPaletteBan: false });
    expect(lintTsx('<div className="text-blue-600" />', relaxed)).toEqual([]);
    expect(ids(lintTsx('<div className="bg-[#fff]" />', relaxed))).toEqual([
      'bound/no-hardcoded-color',
    ]);
  });
});

describe('bound/no-off-scale-spacing', () => {
  it.each([
    ['padding', '13px'],
    ['margin-top', '1.5rem'],
    ['gap', '0.5em'],
    ['row-gap', '7px'],
    ['padding-block', '7px'],
    ['inset-inline-start', '12px'],
    ['inset', '3px'],
    ['border-radius', '6px'],
    ['border-start-start-radius', '3px'],
    ['padding', 'calc(100% - 13px)'],
  ])('flags %s: %s', (property, value) => {
    expect(ids(decl(property, value))).toEqual(['bound/no-off-scale-spacing']);
  });

  it.each([
    ['margin', '0'],
    ['margin', '0px'],
    ['padding', '0rem'],
    ['margin', '0 auto'],
    ['padding-inline-start', '50%'],
    ['margin-top', '-1px'],
    ['border-radius', '1px'],
    ['border-radius', '9999px'],
    ['padding-bottom', 'env(safe-area-inset-bottom)'],
    ['padding', 'calc(var(--bound-space-4) - 1px)'],
    ['gap', 'clamp(var(--bound-space-2), 2vw, var(--bound-space-6))'],
    ['margin', 'max(0px, var(--bound-space-4))'],
    ['padding', 'var(--bound-space-4) var(--bound-space-2)'],
  ])('allows %s: %s', (property, value) => {
    expect(decl(property, value)).toEqual([]);
  });

  it('ignores lengths on properties outside the spacing, radius, and type scales', () => {
    expect(decl('width', '300px')).toEqual([]);
    expect(decl('top', '13px')).toEqual([]);
    expect(decl('line-height', '20px')).toEqual([]);
  });

  it.each([
    ['font-size', '14px'],
    ['font-size', '0.9em'],
    ['font-size', '11pt'],
    ['font-size', '2vw'],
    ['font-size', '3ch'],
    ['padding', '1ch'],
    ['margin', '9pt'],
  ])('flags %s: %s', (property, value) => {
    expect(ids(decl(property, value))).toEqual(['bound/no-off-scale-spacing']);
  });

  it.each([
    ['font-size', '0'],
    ['font-size', '100%'],
    ['font-size', 'var(--bound-text-base)'],
    ['font-size', 'var(--bound-type-h1-size)'],
    ['font-size', 'calc(var(--bound-text-base) * 1.25)'],
    ['font-size', 'clamp(var(--bound-text-sm), 2vw, var(--bound-text-lg))'],
    ['font-size', 'larger'],
    ['padding-inline', '5vw'],
  ])('allows %s: %s', (property, value) => {
    expect(decl(property, value)).toEqual([]);
  });

  it.each([
    'p-[13px]',
    'm-[7px]',
    'gap-[11px]',
    'rounded-[9px]',
    'p-13',
    'mt-17',
    '-mt-17',
    'md:px-[3rem]',
  ])('flags class %s', (value) => {
    expect(ids(classes(value))).toEqual(['bound/no-off-scale-spacing']);
  });

  it.each([
    'p-4',
    'mx-auto',
    'p-px',
    'gap-x-2',
    'rounded-lg',
    'rounded-[9999px]',
    'm-[1px]',
    'p-[var(--bound-space-4)]',
    'pt-[env(safe-area-inset-top)]',
    'max-w-[13px] w-[300px] top-[13px]',
    'inset-x-7/12',
    '-inset-y-1/3',
    'inset-1/2',
  ])('allows class %s', (value) => {
    expect(classes(value)).toEqual([]);
  });

  it('derives the on-scale steps from the token registry', () => {
    const steps = manifest.tokens
      .map((t) => /^--bound-space-(\d+)$/.exec(t.name)?.[1])
      .filter((s): s is string => s !== undefined);
    for (const step of steps) expect(classes(`p-${step}`)).toEqual([]);
    expect(ids(classes('p-7'))).toEqual(['bound/no-off-scale-spacing']);
  });

  it.each([
    ['text-[15px]', 'text-[length:var(--bound-text-sm)]'],
    ['text-[1.1rem]', 'text-[length:var(--bound-text-lg)]'],
    ['text-[length:15px]', 'text-[length:var(--bound-text-sm)]'],
    ['text-[14px]/6', 'text-[length:var(--bound-text-sm)]/6'],
    ['text-[14px]/[20px]', 'text-[length:var(--bound-text-sm)]/[20px]'],
    ['md:text-[30px]', 'md:text-[length:var(--bound-text-3xl)]'],
    ['text-[2vw]', undefined],
  ])('flags arbitrary Tailwind font size %s', (value, expectedSuggestion) => {
    const result = classes(value);
    expect(ids(result)).toEqual(['bound/no-off-scale-spacing']);
    expect(result[0]?.suggestion).toBe(expectedSuggestion);
  });

  it.each(['text-7xl', 'text-8xl', 'text-9xl', 'text-10xl', 'text-7xl/tight'])(
    'flags off-scale Tailwind named font size %s with nearest --bound-text-* token',
    (value) => {
      const result = classes(value);
      expect(ids(result)).toEqual(['bound/no-off-scale-spacing']);
      const tail = value.includes('/') ? value.slice(value.indexOf('/')) : '';
      expect(result[0]?.suggestion).toBe(`text-[length:var(--bound-text-6xl)]${tail}`);
      const fixed = suggestFix(`<p className="${value}" />`, context, { syntax: 'tsx' });
      expect(fixed.appliedCount).toBe(0);
    },
  );

  it('flags named font sizes absent from a smaller token manifest', () => {
    const smallManifest: MinimalTokenManifest = {
      prefix: '--bound-',
      tokens: [
        { name: '--bound-text-sm', tier: 'protected' },
        { name: '--bound-text-base', tier: 'protected' },
      ],
    };
    const smallContext = createLintContext(smallManifest, componentMap);
    const result = lintTsx('<h1 className="text-2xl" />', smallContext);
    expect(ids(result)).toEqual(['bound/no-off-scale-spacing']);
    expect(result[0]?.suggestion).toBe('text-[length:var(--bound-text-base)]');
  });

  it.each([
    'text-xs',
    'text-sm',
    'text-base',
    'text-lg',
    'text-xl',
    'text-2xl',
    'text-3xl',
    'text-4xl',
    'text-5xl',
    'text-6xl',
    'text-5xl/tight',
    'text-sm/6',
    'text-[var(--bound-text-base)]',
    'text-[length:var(--bound-text-base)]',
    'text-[clamp(var(--bound-text-sm),2vw,var(--bound-text-lg))]',
    'text-[0px]',
    'text-[100%]',
    'text-current',
    'text-inherit',
    'text-transparent',
    'text-center',
    'text-justify',
    'text-start',
    'text-end',
    'text-wrap',
    'text-nowrap',
    'text-balance',
    'text-pretty',
    'text-ellipsis',
    'text-clip',
    'text-shadow-lg',
  ])('allows on-scale text size and non-size text utility %s', (value) => {
    expect(classes(value)).toEqual([]);
  });

  it.each(['text-blue-600', 'text-[#fff]', 'text-[color:#fff]', 'text-white', 'text-black'])(
    'never flags color utility %s as off-scale font size',
    (value) => {
      expect(ids(classes(value))).toEqual(['bound/no-hardcoded-color']);
    },
  );

  it('auto-fixes within-1px arbitrary Tailwind font sizes idempotently', () => {
    const first = suggestFix(
      '<p className="text-[15px] text-[1.1rem] text-[length:15px] text-[14px]/[20px]" />',
      context,
      { syntax: 'tsx' },
    );
    expect(first.output).toBe(
      '<p className="text-[length:var(--bound-text-sm)] text-[length:var(--bound-text-lg)] text-[length:var(--bound-text-sm)] text-[length:var(--bound-text-sm)]/[20px]" />',
    );
    expect(first.appliedCount).toBe(4);
    expect(first.remaining).toEqual([]);
    const second = suggestFix(first.output, context, { syntax: 'tsx' });
    expect(second.appliedCount).toBe(0);
    expect(second.output).toBe(first.output);
  });
});

describe('bound/no-unknown-token', () => {
  it('flags unknown --bound- references in CSS with a nearest match suggestion', () => {
    const [diagnostic] = decl('color', 'var(--bound-text-primay)');
    expect(diagnostic).toMatchObject({
      ruleId: 'bound/no-unknown-token',
      message:
        'Unknown token "--bound-text-primay" is not in the token registry; did you mean --bound-text-primary?',
      suggestion: '--bound-text-primary',
    });
  });

  it('flags nested fallbacks and custom property values', () => {
    expect(ids(decl('color', 'var(--bound-text-primary, var(--bound-nope))'))).toEqual([
      'bound/no-unknown-token',
    ]);
    expect(ids(decl('--bound-comp-button-gap', 'var(--bound-space-99)'))).toEqual([
      'bound/no-unknown-token',
    ]);
  });

  it('ignores custom properties outside the token prefix', () => {
    expect(decl('color', 'var(--radix-accent-9)')).toEqual([]);
    expect(decl('margin', 'var(--base-gap)')).toEqual([]);
    expect(decl('fill', 'var(--chart-1)')).toEqual([]);
  });

  it('flags string literals, template literals, JSX attributes, classes, and style values in TSX', () => {
    const source = [
      "const a = 'var(--bound-nope-a)';",
      'const b = `calc(var(--bound-nope-b) * 2)`;',
      '<div data-x="var(--bound-nope-c)" className="bg-[var(--bound-nope-d)]" style={{ color: "var(--bound-nope-e)" }} />;',
    ].join('\n');
    const result = tsx(source);
    expect(ids(result)).toEqual(Array(5).fill('bound/no-unknown-token'));
    expect(result[1]).toMatchObject({ line: 2, column: 21, endColumn: 35 });
  });

  it('accepts every registry token', () => {
    const all = manifest.tokens.map((t) => `var(${t.name})`).join(' ');
    expect(tsx(`const a = '${all}';`)).toEqual([]);
  });

  it('treats a token name completed by a template expression as dynamic, not unknown', () => {
    expect(tsx('const a = `var(--bound-space-${step})`;')).toEqual([]);
    expect(tsx('<div style={{ padding: `var(--bound-space-${step})` }} />')).toEqual([]);
    expect(tsx('<div className={`p-[var(--bound-space-${step})]`} />')).toEqual([]);
    // A complete misspelled name before an expression is still reported.
    expect(ids(tsx('const a = `var(--bound-nope) ${x}`;'))).toEqual(['bound/no-unknown-token']);
    expect(ids(tsx('const a = `${x} var(--bound-nope-${y}`;'))).toEqual([]);
  });

  it('reads Tailwind v4 custom property shorthands in classes', () => {
    const [diagnostic, ...rest] = classes('bg-(--bound-surface-canvs) text-(--bound-text-primary)');
    expect(rest).toEqual([]);
    expect(diagnostic).toMatchObject({
      ruleId: 'bound/no-unknown-token',
      message:
        'Unknown token "--bound-surface-canvs" is not in the token registry; did you mean --bound-surface-canvas?',
      column: 21,
      endColumn: 42,
    });
    expect(ids(classes('hover:text-(color:--bound-typo)'))).toEqual(['bound/no-unknown-token']);
    expect(classes('bg-(--brand) p-(--bound-space-4)')).toEqual([]);
  });
});

describe('bound/no-protected-token-override', () => {
  it('flags raw overrides and var() re-aliasing of protected tokens', () => {
    const result = css(
      ':root { --bound-action-primary-bg: #000; }\n.x { --bound-action-primary-bg: var(--custom-bg); }',
      'apps/web/src/styles/app.css',
    );
    expect(result.filter((d) => d.ruleId === 'bound/no-protected-token-override')).toHaveLength(2);
    expect(result[0]).toMatchObject({ line: 1, column: 9, endColumn: 34 });
  });

  it('allows protected declarations inside protected token sources, relative or absolute', () => {
    const source = ':root { --bound-action-primary-bg: oklch(0.45 0.09 220); }';
    expect(css(source, 'packages/tokens/src/protected/theme.css')).toEqual([]);
    expect(css(source, 'C:\\repo\\packages\\tokens\\src\\protected\\theme.css')).toEqual([]);
  });

  it('allows scoped component tokens, local aliases, and reading protected tokens', () => {
    const source =
      '.b { --bound-comp-button-radius: var(--bound-radius-md); --local-gap: var(--bound-space-1); color: var(--bound-action-primary-fg); }';
    expect(css(source)).toEqual([]);
  });

  it('flags protected tokens declared in TSX style objects', () => {
    const result = tsx(
      "<div style={{ '--bound-action-primary-bg': '#f00', '--bound-comp-button-gap': '4px' }} />",
      'apps/web/src/App.tsx',
    );
    expect(result).toEqual([
      {
        ruleId: 'bound/no-protected-token-override',
        severity: 'error',
        message:
          'Protected token "--bound-action-primary-bg" may only be declared in protected token sources; declare a scoped --bound-comp-* token instead.',
        line: 1,
        column: 16,
        endLine: 1,
        endColumn: 41,
      },
    ]);
    const source = "<div style={{ '--bound-action-primary-bg': '#f00' }} />";
    expect(tsx(source, 'packages/tokens/src/protected/Preview.tsx')).toEqual([]);
  });

  it('anchors relative paths to the repo root and keeps suffix matching for absolute paths', () => {
    const globs = protectedTokenGlobs;
    expect(matchesAnyGlob('packages/tokens/src/protected/a.css', globs)).toBe(true);
    expect(matchesAnyGlob('./packages/tokens/src/protected/a.css', globs)).toBe(true);
    expect(matchesAnyGlob('apps/web/src/vendor/packages/tokens/src/protected/a.css', globs)).toBe(
      false,
    );
    expect(matchesAnyGlob('/ci/repo/packages/tokens/src/protected/a.css', globs)).toBe(true);
    expect(matchesAnyGlob('C:\\repo\\packages\\tokens\\src\\protected\\a.css', globs)).toBe(true);
    const source = ':root { --bound-action-primary-bg: red; }';
    expect(ids(css(source, 'apps/web/src/vendor/packages/tokens/src/protected/a.css'))).toEqual([
      'bound/no-protected-token-override',
    ]);
  });
});

describe('bound/no-raw-html-controls', () => {
  it.each([
    ['button', ''],
    ['select', ' with its required label prop'],
    ['textarea', ' with its required label prop'],
    ['dialog', ''],
  ])('flags <%s>', (tag, labelHint) => {
    const [diagnostic] = tsx(`<${tag}>x</${tag}>`);
    const replacement = componentMap[tag as keyof typeof componentMap];
    expect(diagnostic).toMatchObject({
      ruleId: 'bound/no-raw-html-controls',
      message: `Use <${replacement.component}> from "@boundui/ui"${labelHint} instead of a raw <${tag}> element.`,
      line: 1,
      column: 2,
      endColumn: 2 + tag.length,
    });
  });

  it.each([
    'hidden',
    'file',
    'date',
    'color',
    'time',
    'datetime-local',
    'month',
    'week',
    'image',
    'HIDDEN',
  ])('exempts <input type="%s">', (type) => {
    expect(tsx(`<input type="${type}" />`)).toEqual([]);
    expect(tsx(`<input type={'${type}'} />`)).toEqual([]);
  });

  it.each([
    ['radio', 'RadioGroup'],
    ['range', 'Slider'],
  ])('routes <input type="%s"> to %s and never auto-renames it', (type, component) => {
    const source = `<input type="${type}" />`;
    const [diagnostic, ...rest] = tsx(source);
    expect(rest).toEqual([]);
    expect(diagnostic).toMatchObject({
      ruleId: 'bound/no-raw-html-controls',
      message: `Use <${component}> from "@boundui/ui" with its required label prop instead of a raw <input type="${type}"> element.`,
      suggestion: `<${component} label="..."> from "@boundui/ui"`,
    });
    const fixed = suggestFix(source, context, { syntax: 'tsx' });
    expect(fixed.appliedCount).toBe(0);
    expect(fixed.output).toBe(source);
  });

  it('flags governed input types including tel and dynamic types', () => {
    const inputMessage =
      'Use <Input> from "@boundui/ui" with its required label prop instead of a raw <input> element.';
    for (const source of [
      '<input type="text" />',
      '<input type="tel" />',
      '<input type={kind} />',
      '<input />',
    ]) {
      expect(tsx(source).map((d) => d.message)).toEqual([inputMessage]);
    }
  });

  it.each(['submit', 'reset', 'button'])(
    'routes <input type="%s"> to Button and never auto-renames it',
    (type) => {
      const source = `<input type="${type}" value="Save" />`;
      const [diagnostic, ...rest] = tsx(source);
      expect(rest).toEqual([]);
      expect(diagnostic).toMatchObject({
        ruleId: 'bound/no-raw-html-controls',
        message: `Use <Button> from "@boundui/ui" instead of a raw <input type="${type}"> element.`,
        suggestion: '<Button> from "@boundui/ui"',
      });
      const fixed = suggestFix(source, context, { syntax: 'tsx' });
      expect(fixed.appliedCount).toBe(0);
      expect(fixed.output).toBe(source);
    },
  );

  it('routes checkboxes to Checkbox and never rewrites them', () => {
    const source = '<input type="checkbox" checked={on} onChange={toggle} />';
    const [diagnostic, ...rest] = tsx(source);
    expect(rest).toEqual([]);
    expect(diagnostic).toMatchObject({
      ruleId: 'bound/no-raw-html-controls',
      message:
        'Use <Checkbox> from "@boundui/ui" with its required label prop instead of a raw <input type="checkbox"> element.',
      suggestion: '<Checkbox label="..."> from "@boundui/ui"',
    });
    const fixed = suggestFix('<input type="checkbox" />', context, { syntax: 'tsx' });
    expect(fixed.appliedCount).toBe(0);
    expect(fixed.output).toBe('<input type="checkbox" />');
  });

  it('ignores components, unmapped member expressions, and unmapped elements', () => {
    expect(
      tsx('<><Button /><Input /><Dialog.Trigger /><motion.div /><form><a href="/">x</a></form></>'),
    ).toEqual([]);
    const unmapped = createLintContext(manifest, {});
    expect(lintTsx('<button>x</button>', unmapped)).toEqual([]);
  });

  it('flags JSXMemberExpression raw HTML controls without auto-renaming them', () => {
    const cases: readonly [string, string][] = [
      [
        '<motion.button>Save</motion.button>',
        'Use <Button> from "@boundui/ui" instead of a raw <motion.button> element.',
      ],
      [
        '<styled.input type="text" />',
        'Use <Input> from "@boundui/ui" with its required label prop instead of a raw <styled.input> element.',
      ],
      [
        '<styled.input type="checkbox" />',
        'Use <Checkbox> from "@boundui/ui" with its required label prop instead of a raw <styled.input type="checkbox"> element.',
      ],
      [
        '<styled.input type="submit" value="Go" />',
        'Use <Button> from "@boundui/ui" instead of a raw <styled.input type="submit"> element.',
      ],
      [
        '<a.b.button>Nested</a.b.button>',
        'Use <Button> from "@boundui/ui" instead of a raw <a.b.button> element.',
      ],
    ];
    for (const [source, expectedMessage] of cases) {
      const diagnostics = tsx(source);
      expect(diagnostics.map((d) => d.ruleId)).toEqual(['bound/no-raw-html-controls']);
      expect(diagnostics[0]?.message).toBe(expectedMessage);
      const fixed = suggestFix(source, context, { syntax: 'tsx' });
      expect(fixed.appliedCount).toBe(0);
      expect(fixed.output).toBe(source);
    }
    expect(tsx('<styled.input type="hidden" />')).toEqual([]);
  });

  it('classifies every standard HTML input type as either governed or in UNGOVERNED_INPUT_TYPES', () => {
    const ALL_STANDARD_INPUT_TYPES = [
      'text',
      'search',
      'email',
      'url',
      'tel',
      'password',
      'number',
      'checkbox',
      'submit',
      'reset',
      'button',
      'hidden',
      'file',
      'radio',
      'range',
      'date',
      'color',
      'time',
      'datetime-local',
      'month',
      'week',
      'image',
    ] as const;

    const governedTypes: string[] = [];
    const ungovernedTypes: string[] = [];
    for (const type of ALL_STANDARD_INPUT_TYPES) {
      const diagnostics = tsx(`<input type="${type}" />`);
      if (UNGOVERNED_INPUT_TYPES.has(type)) {
        expect(diagnostics, `ungoverned <input type="${type}">`).toEqual([]);
        ungovernedTypes.push(type);
      } else {
        expect(ids(diagnostics), `governed <input type="${type}">`).toEqual([
          'bound/no-raw-html-controls',
        ]);
        governedTypes.push(type);
      }
    }
    expect(governedTypes.length + ungovernedTypes.length).toBe(ALL_STANDARD_INPUT_TYPES.length);
    expect([...UNGOVERNED_INPUT_TYPES].sort()).toEqual([...ungovernedTypes].sort());
  });

  it('derives LABELED_COMPONENTS and DEFAULT_COMPONENT_MAP from @boundui/contracts', () => {
    const expectedLabeled = new Set(
      COMPONENT_CONTRACTS.filter((c) => c.requiresLabel).map((c) => c.displayName),
    );
    expect([...LABELED_COMPONENTS].sort()).toEqual([...expectedLabeled].sort());

    const expectedMap = Object.fromEntries(
      COMPONENT_CONTRACTS.filter((c) => c.replaces && !c.replaces.inputTypes).map((c) => [
        c.replaces?.element,
        { component: c.displayName, importPath: c.importPath },
      ]),
    );
    expect(DEFAULT_COMPONENT_MAP).toEqual(expectedMap);
  });
});

describe('bound/no-raw-html-controls safe renames', () => {
  const rename = (source: string) => suggestFix(source, context, { syntax: 'tsx' });

  it.each([
    ['<button>Save</button>', 'Button', '<Button>Save</Button>'],
    [
      '<button type="submit" disabled>Save</button>',
      'Button',
      '<Button type="submit" disabled>Save</Button>',
    ],
    [
      '<button onClick={() => save()}>Save</button>',
      'Button',
      '<Button onClick={() => save()}>Save</Button>',
    ],
  ])('renames %s', (source, component, expected) => {
    const result = rename(source);
    expect(result.output).toBe(`import { ${component} } from '@boundui/ui';\n${expected}`);
    expect(result.remaining).toEqual([]);
  });

  it.each([
    ['<input type="email" name="email" placeholder="you@example.com" value={email} />', 'Input'],
    ['<input defaultValue="a" disabled={busy} />', 'Input'],
    ['<textarea rows={4} placeholder="Notes" value={notes} />', 'Textarea'],
  ])('asks for a label instead of renaming %s, since %s requires one', (source, component) => {
    const result = rename(source);
    expect(result.appliedCount).toBe(0);
    expect(result.output).toBe(source);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        ruleId: 'bound/no-raw-html-controls',
        message: expect.stringContaining(
          `<${component}> from "@boundui/ui" with its required label`,
        ),
        suggestion: `<${component} label="..."> from "@boundui/ui"`,
      }),
    ]);
  });

  it.each([
    '<button className="primary">Save</button>',
    '<button id="save">Save</button>',
    '<button style={{ margin: 0 }}>Save</button>',
    '<button aria-label="Save">Save</button>',
    '<button data-testid="save">Save</button>',
    '<button {...props}>Save</button>',
    '<button onClick={(event) => save(event)}>Save</button>',
    '<button onClick={handleSave}>Save</button>',
    '<button type={kind}>Save</button>',
    '<button />',
    '<button></button>',
    '<input type="checkbox" onChange={toggle} />',
    '<input onChange={(e) => setValue(e.target.value)} />',
    '<input className="field" />',
    '<input type="foo" />',
    '<input type={kind} />',
    '<input value={5} />',
    '<input placeholder />',
    '<input aria-label="Name" />',
    '<textarea onChange={update} />',
    '<textarea id="notes" />',
    '<textarea>Default text</textarea>',
    '<textarea {...rest} />',
  ])('reports %s without an unsafe rewrite', (source) => {
    const result = rename(source);
    expect(ids(result.diagnostics)).toEqual(['bound/no-raw-html-controls']);
    expect(result.appliedCount).toBe(0);
    expect(result.output).toBe(source);
  });

  it('only renames toward the governed @boundui/ui components', () => {
    const other = createLintContext(manifest, {
      button: { component: 'Button', importPath: '@acme/ui' },
    });
    const result = suggestFix('<button>Save</button>', other, { syntax: 'tsx' });
    expect(result.appliedCount).toBe(0);
    expect(result.diagnostics.map((d) => d.message)).toEqual([
      'Use <Button> from "@acme/ui" instead of a raw <button> element.',
    ]);
  });
});

describe('bound/no-inline-style-drift', () => {
  it('flags literal colors, spacing, font sizes, and radii in style objects', () => {
    const result = tsx(
      "<div style={{ color: '#fff', padding: 13, marginTop: '12px', fontSize: '14px', borderRadius: 6 }} />",
    );
    expect(ids(result)).toEqual(Array(5).fill('bound/no-inline-style-drift'));
    expect(result.map((d) => d.message)).toContain(
      'Inline style "padding" uses raw value 13; use a --bound-* token such as var(--bound-space-3).',
    );
  });

  it('allows custom properties, tokens, keywords, and runtime layout props', () => {
    const source = `<div style={{
      '--row-offset': '12px',
      '--bound-comp-drawer-width': '28rem',
      color: 'var(--bound-text-primary)',
      background: 'transparent',
      borderColor: 'currentColor',
      margin: 0,
      padding: '0',
      marginInlineStart: 'auto',
      transform: 'translateX(12px)',
      width: 320,
      height: '40px',
      minWidth: 200,
      maxWidth: '28rem',
      top: 13,
      bottom: 0,
      opacity: 0.5,
      zIndex: 1,
      flex: '1 1 240px',
      gridTemplateColumns: '200px 1fr',
      gridTemplateRows: 'repeat(3, 48px)',
    }} />`;
    expect(tsx(source)).toEqual([]);
  });

  it('emits only inline style diagnostics for style objects, never duplicates', () => {
    const result = tsx("<div style={{ color: '#ff0000', padding: 13 }} />");
    expect(ids(result)).toEqual(['bound/no-inline-style-drift', 'bound/no-inline-style-drift']);
  });

  it('skips dynamic values and spreads', () => {
    expect(tsx('<div style={{ ...base, color: tone, padding: gap * 2 }} />')).toEqual([]);
  });

  it('checks both branches of ternaries and logical operands', () => {
    const result = tsx(
      "<div style={{ color: dark ? '#fff' : '#000', padding: wide && 13, margin: gap ?? (big ? 7 : 'var(--bound-space-2)') }} />",
    );
    expect(result.map((d) => d.message)).toEqual([
      'Inline style "color" uses raw value "#fff"; use a --bound-* token such as var(--bound-text-primary).',
      'Inline style "color" uses raw value "#000"; use a --bound-* token such as var(--bound-text-primary).',
      'Inline style "padding" uses raw value 13; use a --bound-* token such as var(--bound-space-3).',
      'Inline style "margin" uses raw value 7; use a --bound-* token such as var(--bound-space-2).',
    ]);
    expect(tsx("<div style={{ color: dark ? 'var(--bound-text-primary)' : tone }} />")).toEqual([]);
  });

  it('checks vendor color properties and font sizes', () => {
    expect(ids(tsx("<p style={{ WebkitTextFillColor: 'red', fontSize: '1.3em' }} />"))).toEqual([
      'bound/no-inline-style-drift',
      'bound/no-inline-style-drift',
    ]);
  });

  it('parses string style attributes as declaration lists', () => {
    const source =
      '<div style="color: #ff0000; padding: 13px; --bound-action-primary-bg: red; margin: var(--bound-space-2)" />';
    expect(
      tsx(source).map(({ ruleId, message, column, endColumn }) => ({
        ruleId,
        message,
        column,
        endColumn,
      })),
    ).toEqual([
      {
        ruleId: 'bound/no-inline-style-drift',
        message:
          'Inline style "color" uses raw value "#ff0000"; use a --bound-* token such as var(--bound-text-primary).',
        column: 20,
        endColumn: 27,
      },
      {
        ruleId: 'bound/no-inline-style-drift',
        message:
          'Inline style "padding" uses raw value "13px"; use a --bound-* token such as var(--bound-space-3).',
        column: 38,
        endColumn: 42,
      },
      {
        ruleId: 'bound/no-protected-token-override',
        message:
          'Protected token "--bound-action-primary-bg" may only be declared in protected token sources; declare a scoped --bound-comp-* token instead.',
        column: 44,
        endColumn: 69,
      },
    ]);
    expect(tsx('<div style="color: ; {" />')).toEqual([]);
  });
});

describe('bounded length fixes', () => {
  const fixCss = (source: string) => suggestFix(source, context, { syntax: 'css' });

  it('applies a token only when it renders within 1px of the literal', () => {
    expect(fixCss('.a { padding: 13px; }').output).toBe('.a { padding: var(--bound-space-3); }');
    expect(fixCss('.a { padding: 17px; }').output).toBe('.a { padding: var(--bound-space-4); }');
    expect(fixCss('.a { border-radius: 9px; }').output).toBe(
      '.a { border-radius: var(--bound-radius-lg); }',
    );
  });

  it.each([
    ['padding', '2px', 'var(--bound-space-1)'],
    ['padding', '100px', 'var(--bound-space-16)'],
    ['margin', '-2px', 'calc(var(--bound-space-1) * -1)'],
    ['border-radius', '6px', 'var(--bound-radius-md)'],
    ['gap', '0.5em', 'var(--bound-space-2)'],
    ['font-size', '1em', 'var(--bound-text-base)'],
  ])('reports %s: %s with a hint but no edit', (property, value, hint) => {
    const source = `.a { ${property}: ${value}; }`;
    const result = fixCss(source);
    expect(result.output).toBe(source);
    expect(result.appliedCount).toBe(0);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]?.suggestion).toBe(hint);
    expect(result.diagnostics[0]?.message).toContain(`such as ${hint}.`);
  });

  it('never snaps a non-zero length to a zero token', () => {
    const [diagnostic] = tsx("<div style={{ padding: '0.5px' }} />");
    expect(diagnostic?.suggestion).toBe('var(--bound-space-1)');
    const fixed = suggestFix('<div className="p-[2px] mt-17" />', context, { syntax: 'tsx' });
    expect(fixed.output).toBe('<div className="p-[2px] mt-17" />');
    expect(fixed.diagnostics.map((d) => d.suggestion)).toEqual(['p-1', 'mt-16']);
  });

  it('keeps DEFAULT_FIX_SCALES equal to the built tokens manifest', () => {
    const built = JSON.parse(
      fs.readFileSync(new URL('../../tokens/dist/tokens.manifest.json', import.meta.url), 'utf8'),
    ) as MinimalTokenManifest & { tokens: { name: string; values: { light: string } }[] };
    const real = createLintContext(built, componentMap);
    for (const family of ['space', 'radius', 'text'] as const) {
      const head = `--bound-${family}-`;
      const fromManifest = Object.fromEntries(
        [...(real.tokenPx ?? [])]
          .filter(([name]) => name.startsWith(head))
          .map(([name, px]) => [name.slice(head.length), px]),
      );
      expect(fromManifest).toEqual(DEFAULT_FIX_SCALES[family]);
    }
    const source = '.a { padding: 13px; border-radius: 3px; font-size: 15px; margin: 22px; }';
    expect(lintCss(source, real)).toEqual(lintCss(source, context));
  });

  it('picks the nearest OKLab role token when manifest color values are present', () => {
    const built = JSON.parse(
      fs.readFileSync(new URL('../../tokens/dist/tokens.manifest.json', import.meta.url), 'utf8'),
    ) as MinimalTokenManifest & { tokens: { name: string; values: { light: string } }[] };
    const real = createLintContext(built, componentMap);

    expect(lintCss('.a { color: #2563eb; }', real)[0]?.suggestion).toBe('var(--bound-text-link)');
    expect(lintCss('.a { color: #dc2626; }', real)[0]?.suggestion).toBe(
      'var(--bound-status-danger-fg)',
    );
    expect(lintCss('.a { color: #16a34a; }', real)[0]?.suggestion).toBe(
      'var(--bound-status-success-fg)',
    );
    expect(lintCss('.a { color: #111827; }', real)[0]?.suggestion).toBe(
      'var(--bound-text-primary)',
    );
    expect(lintCss('.a { color: #ffffff; }', real)[0]?.suggestion).toBe(
      'var(--bound-text-inverse)',
    );
    expect(lintCss('.a { background: #ffffff; }', real)[0]?.suggestion).toBe(
      'var(--bound-surface-canvas)',
    );
    expect(lintCss('.a { border: 1px solid #1d4ed8; }', real)[0]?.suggestion).toBe(
      'var(--bound-selected-border)',
    );
    expect(lintTsx('<div className="bg-[#eff6ff]" />', real)[0]?.suggestion).toBe(
      'bg-[var(--bound-surface-subtle)]',
    );
    expect(lintTsx('<div className="bg-[#dcfce7]" />', real)[0]?.suggestion).toBe(
      'bg-[var(--bound-status-success-bg)]',
    );
    expect(lintTsx("<button style={{ color: '#2563eb' }}>x</button>", real)[1]?.suggestion).toBe(
      'var(--bound-text-link)',
    );
  });

  it('caps color autofixes at MAX_COLOR_AUTOFIX_OKLAB_DISTANCE and keeps distant or palette colors suggestion-only', () => {
    expect(MAX_COLOR_AUTOFIX_OKLAB_DISTANCE).toBe(0.04);

    // Near-exact palette colors autofix cleanly under the default loadBoundGuardConfig manifest.
    const nearExactCss = [
      '.ok {',
      '  color: #0f5c73;',
      '  border-color: #7b8187;',
      '  background: #f4f7f9;',
      '  caret-color: #12171b;',
      '  text-decoration-color: #105d74;',
      '}',
    ].join('\n');
    const fixedNear = suggestFix(nearExactCss, defaultRealContext, { syntax: 'css' });
    expect(fixedNear.appliedCount).toBe(5);
    expect(fixedNear.remaining).toEqual([]);
    expect(fixedNear.output).toBe(
      [
        '.ok {',
        '  color: var(--bound-text-link);',
        '  border-color: var(--bound-border-default);',
        '  background: var(--bound-surface-subtle);',
        '  caret-color: var(--bound-text-primary);',
        '  text-decoration-color: var(--bound-text-link);',
        '}',
      ].join('\n'),
    );

    // Distant colors, gradients, and translucent literals keep diagnostics + suggestions without editing.
    const distantCss = [
      '.far {',
      '  color: #ff0000;',
      '  border-color: #2563eb;',
      '  background: linear-gradient(#2563eb, #ff0000);',
      '  color: #12171b80;',
      '  background-color: rgba(244, 247, 249, 0.5);',
      '}',
    ].join('\n');
    const fixedFar = suggestFix(distantCss, defaultRealContext, { syntax: 'css' });
    expect(fixedFar.appliedCount).toBe(0);
    expect(fixedFar.output).toBe(distantCss);
    expect(fixedFar.diagnostics).toHaveLength(6);
    expect(fixedFar.diagnostics.map((d) => d.suggestion)).toEqual([
      'var(--bound-status-danger-fg)',
      'var(--bound-selected-border)',
      'var(--bound-action-primary-bg)',
      'var(--bound-action-danger-bg)',
      'var(--bound-text-primary)',
      'var(--bound-surface-canvas)',
    ]);

    // Near-exact arbitrary Tailwind classes autofix; Tailwind hue palette classes stay suggestion-only.
    const twMixed = '<div className="bg-[#f4f7f9] text-[#12171b] text-blue-600 bg-red-500" />';
    const fixedTw = suggestFix(twMixed, defaultRealContext, { syntax: 'tsx' });
    expect(fixedTw.appliedCount).toBe(2);
    expect(fixedTw.output).toBe(
      '<div className="bg-[var(--bound-surface-subtle)] text-[var(--bound-text-primary)] text-blue-600 bg-red-500" />',
    );
    expect(fixedTw.remaining.map((d) => d.suggestion)).toEqual([
      'text-[var(--bound-text-link)]',
      'bg-[var(--bound-action-danger-bg)]',
    ]);

    // Names-only manifests never auto-mutate colors (suggestion-only fallback).
    const namesOnly = suggestFix('.a { color: #12171b; background: #f4f7f9; }', context, {
      syntax: 'css',
    });
    expect(namesOnly.appliedCount).toBe(0);
    expect(namesOnly.output).toBe('.a { color: #12171b; background: #f4f7f9; }');
    expect(namesOnly.diagnostics.map((d) => d.suggestion)).toEqual([
      'var(--bound-text-primary)',
      'var(--bound-surface-canvas)',
    ]);
  });

  it('drops redundant var() fallbacks when unknown-token and fallback fixes resolve to the same token', () => {
    const source = [
      '.same {',
      '  color: var(--bound-text-primay, #12171b);',
      '  border-color: var(--bound-border-default, #7b8187);',
      '}',
      '.different {',
      '  color: var(--bound-text-primay, #0f5c73);',
      '}',
    ].join('\n');
    const fixed = suggestFix(source, defaultRealContext, { syntax: 'css' });
    expect(fixed.remaining).toEqual([]);
    expect(fixed.output).toBe(
      [
        '.same {',
        '  color: var(--bound-text-primary);',
        '  border-color: var(--bound-border-default);',
        '}',
        '.different {',
        '  color: var(--bound-text-primary, var(--bound-text-link));',
        '}',
      ].join('\n'),
    );
  });
});

describe('lintSource', () => {
  it('chooses the parser from syntax or file extension', () => {
    expect(ids(lintSource('.a { color: red; }', context, { syntax: 'css' }))).toEqual([
      'bound/no-hardcoded-color',
    ]);
    expect(ids(lintSource('<button />', context, { filePath: 'src/App.tsx' }))).toEqual([
      'bound/no-raw-html-controls',
    ]);
  });

  it('rejects astro and unknown syntax explicitly', () => {
    expect(() => lintSource('<div />', context, { filePath: 'src/pages/index.astro' })).toThrow(
      /Astro sources/,
    );
    expect(() => lintSource('<div />', context)).toThrow(/needs options\.syntax/);
  });

  it('throws LintParseError with a location for invalid input', () => {
    expect(() => lintTsx('const = ;', context)).toThrow(LintParseError);
    try {
      lintCss('.a { color: red;', context);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(LintParseError);
      expect((error as LintParseError).line).toBe(1);
    }
  });

  it('returns plain diagnostics without fix metadata', () => {
    const [diagnostic] = tsx('<button>x</button>');
    expect(Object.keys(diagnostic ?? {}).sort()).toEqual(
      [
        'column',
        'endColumn',
        'endLine',
        'line',
        'message',
        'ruleId',
        'severity',
        'suggestion',
      ].sort(),
    );
  });
});

describe('suggestFix', () => {
  it('rewrites CSS drift to tokens and keeps exempt and distant values untouched', () => {
    const result = suggestFix(
      '.card {\n  color: #13171d;\n  padding: 13px calc(var(--bound-space-4) - 1px);\n  border: 1px solid #7b8187;\n  margin: -13px;\n}\n',
      defaultRealContext,
      { syntax: 'css' },
    );
    expect(result.output).toBe(
      '.card {\n  color: var(--bound-text-primary);\n  padding: var(--bound-space-3) calc(var(--bound-space-4) - 1px);\n  border: 1px solid var(--bound-border-default);\n  margin: calc(var(--bound-space-3) * -1);\n}\n',
    );
    expect(result.appliedCount).toBe(4);
    expect(result.remaining).toEqual([]);
  });

  it('renames drop-in controls, adds the import, fixes near-exact tokens, and leaves palette classes suggestion-only', () => {
    const source = [
      "import { Badge } from '@boundui/ui';",
      'export function Toolbar() {',
      '  return (',
      '    <div className="bg-[#f4f7f9] p-[13px] text-gray-500" style={{ padding: 13, color: \'#12171b\' }}>',
      '      <button type="button">Save</button>',
      '      <select><option>a</option></select>',
      '    </div>',
      '  );',
      '}',
    ].join('\n');
    const result = suggestFix(source, defaultRealContext, { filePath: 'src/Toolbar.tsx' });
    expect(result.output).toBe(
      [
        "import { Badge, Button } from '@boundui/ui';",
        'export function Toolbar() {',
        '  return (',
        "    <div className=\"bg-[var(--bound-surface-subtle)] p-3 text-gray-500\" style={{ padding: 'var(--bound-space-3)', color: 'var(--bound-text-primary)' }}>",
        '      <Button type="button">Save</Button>',
        '      <select><option>a</option></select>',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    );
    expect(ids(result.remaining)).toEqual([
      'bound/no-hardcoded-color',
      'bound/no-raw-html-controls',
    ]);
  });

  it('inserts a new import after existing imports when none targets @boundui/ui', () => {
    const result = suggestFix("import x from 'y';\nconst a = <button>Go</button>;\n", context, {
      syntax: 'tsx',
    });
    expect(result.output).toBe(
      "import x from 'y';\nimport { Button } from '@boundui/ui';\nconst a = <Button>Go</Button>;\n",
    );
  });

  it('leaves controls alone when the component name is already bound locally', () => {
    const source = 'function Button() { return null; }\nconst a = <button>x</button>;\n';
    const result = suggestFix(source, context, { syntax: 'tsx' });
    expect(result.output).toBe(source);
    expect(result.appliedCount).toBe(0);
  });

  it('reports but does not rewrite multi value arbitrary classes', () => {
    const source = '<div className="p-[13px_7px]" />';
    const result = suggestFix(source, context, { syntax: 'tsx' });
    expect(result.output).toBe(source);
    expect(ids(result.remaining)).toEqual(['bound/no-off-scale-spacing']);
  });

  it('is idempotent on its own output', () => {
    const first = suggestFix(
      '<div className="bg-[#f4f7f9] p-[13px] text-blue-600 mt-17" />',
      defaultRealContext,
      {
        syntax: 'tsx',
      },
    );
    expect(first.appliedCount).toBe(2);
    const second = suggestFix(first.output, defaultRealContext, { syntax: 'tsx' });
    expect(second.appliedCount).toBe(0);
    expect(second.output).toBe(first.output);
  });
});
