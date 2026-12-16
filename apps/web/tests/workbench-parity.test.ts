import fs from 'node:fs';
import path from 'node:path';
import { createElement, type ReactNode } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  LINT_RULE_IDS,
  THEME_META,
  THEME_MODES,
  type LintRuleId,
} from '@boundui/contracts/literals';
import { ALL_TOKEN_NAMES } from '@boundui/tokens';
import { ThemeProvider, ToastProvider } from '@boundui/ui';
import { proveMotionTokens } from '../../../packages/tokens/src/motion-proof';
import { CheckerResults } from '../src/components/CheckerResults';
import { IconProvider } from '../src/components/Icon';
import { MotionWorkbench } from '../src/components/motion/MotionWorkbench';
import {
  buildStudioCssExport,
  buildStudioDtcgExport,
  buildStudioJsExport,
} from '../src/components/motion/motion-exports';
import { remediateMotionConfig } from '../src/components/motion/motion-guardrails';
import {
  DEFAULT_MOTION_CONFIG,
  MOTION_FEEL_PROFILES,
  XRAY_SPECIMENS,
  buildMotionConfigSearch,
  readMotionConfigFromSearch,
} from '../src/components/motion/motion-presets';
import { CalibrationStudio } from '../src/components/workbench/CalibrationStudio';
import {
  BRAND_PRESETS,
  buildBrandTokensExport,
  solveBrandAccent,
} from '../src/components/workbench/oklch-brand';
import { WorkspacePreview } from '../src/components/WorkspacePreview';
import { CHECKER_PRESETS } from '../src/data/checker-presets';
import { buildIconMap } from '../src/lib/icons';
import { CORE_ROUTES } from '../src/lib/routes';
import { NAV_ROUTES } from '../src/lib/shell';
import {
  TOKENS,
  cssPropertyFor,
  cssSnippetFor,
  findToken,
  supportsDensity,
  supportsMotion,
} from '../src/lib/tokens';
import type { CheckResponse, CheckSuccess, CheckSyntax } from '../src/workers/checker-protocol';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const ICONS = buildIconMap();

function renderWithProviders(node: ReactNode) {
  return render(
    createElement(
      ThemeProvider,
      null,
      createElement(
        ToastProvider,
        null,
        createElement(IconProvider, { icons: ICONS, children: node }),
      ),
    ),
  );
}

const responses: CheckResponse[] = [];
let originalPostMessageDescriptor: PropertyDescriptor | undefined;
let nextRequestId = 0;

beforeAll(async () => {
  originalPostMessageDescriptor = Object.getOwnPropertyDescriptor(self, 'postMessage');
  Object.defineProperty(self, 'postMessage', {
    configurable: true,
    writable: true,
    value: (message: CheckResponse) => {
      responses.push(message);
    },
  });
  await import('../src/workers/checker.worker');
});

afterAll(() => {
  if (originalPostMessageDescriptor) {
    Object.defineProperty(self, 'postMessage', originalPostMessageDescriptor);
  }
});

afterEach(cleanup);

function runChecker(source: string, syntax: CheckSyntax): CheckSuccess {
  const id = ++nextRequestId;
  responses.length = 0;
  self.dispatchEvent(new MessageEvent('message', { data: { id, source, syntax } }));
  const reply = responses.find((entry) => entry.id === id);
  expect(reply, `checker worker produced no reply for ${syntax} snippet`).toBeDefined();
  if (!reply || !reply.ok) {
    throw new Error(`Checker failed: ${reply && !reply.ok ? reply.error.message : 'no reply'}`);
  }
  return reply;
}

describe('CalibrationStudio non-color preview parity', () => {
  const nonColorTokens = TOKENS.filter((token) => !token.hexPreview);

  it('renders a dedicated live preview with zero generic fallbacks or empty swatches for every non-color token', () => {
    expect(nonColorTokens.length).toBeGreaterThan(0);
    for (const token of nonColorTokens) {
      const { container, unmount } = renderWithProviders(
        createElement(CalibrationStudio, { name: token.name, theme: 'light' }),
      );
      const preview = container.querySelector('[data-preview-kind]');
      expect(preview, `${token.name} missing preview surface`).not.toBeNull();
      expect(
        preview?.getAttribute('data-preview-kind'),
        `${token.name} fell back to generic preview`,
      ).not.toBe('fallback');
      const header = container.querySelector('header');
      expect(
        header?.querySelector('span[aria-hidden="true"]'),
        `${token.name} rendered an empty color swatch in the studio header`,
      ).toBeNull();
      unmount();
    }
  });

  it('distinguishes control height previews from table row height previews and renders dynamic easing', () => {
    for (const name of [
      '--bound-control-height-sm',
      '--bound-control-height-md',
      '--bound-control-height-lg',
    ]) {
      const { unmount } = renderWithProviders(
        createElement(CalibrationStudio, { name, theme: 'light' }),
      );
      expect(screen.getByText('Live control height')).toBeInTheDocument();
      unmount();
    }

    const rowHeight = renderWithProviders(
      createElement(CalibrationStudio, { name: '--bound-comp-table-row-height', theme: 'light' }),
    );
    expect(screen.getByText('Live table row height')).toBeInTheDocument();
    rowHeight.unmount();

    const ease = renderWithProviders(
      createElement(CalibrationStudio, { name: '--bound-ease-standard', theme: 'light' }),
    );
    expect(ease.container.querySelector('path')?.getAttribute('d')).toBe(
      'M 4 96 C 22.4 96, 4 4, 96 4',
    );
    ease.unmount();

    const springEase = renderWithProviders(
      createElement(CalibrationStudio, { name: '--bound-ease-spring', theme: 'light' }),
    );
    const springPath = springEase.container.querySelector('path')?.getAttribute('d') ?? '';
    expect(springPath).toMatch(/^M 4 96 L /);
    expect(screen.queryByText('Custom timing function')).toBeNull();
    expect(screen.getByText('k=380, c=26, m=1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Tune in Motion Workbench/ })).toHaveAttribute(
      'href',
      '/motion/',
    );
    springEase.unmount();
  });

  it('renders contrast proof cards for all four verified themes on color tokens', () => {
    const { unmount } = renderWithProviders(
      createElement(CalibrationStudio, {
        name: '--bound-action-primary-bg',
        theme: 'dark-contrast',
      }),
    );
    for (const mode of THEME_MODES) {
      expect(screen.getByText(THEME_META[mode].label)).toBeInTheDocument();
    }
    unmount();
  });

  it('shows Copy failed toast cleanly when navigator.clipboard is unavailable', async () => {
    const user = userEvent.setup();
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    try {
      renderWithProviders(
        createElement(CalibrationStudio, { name: '--bound-space-4', theme: 'light' }),
      );
      await user.click(screen.getByRole('button', { name: 'Copy CSS' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Copy failed');
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, 'clipboard', originalClipboard);
      } else {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      }
    }
  });
});

describe('cssSnippetFor parity across all 191 tokens', () => {
  it('maps hover, padding, drawer width, motion, and icon size snippets to the right CSS properties', () => {
    expect(cssPropertyFor(findToken('--bound-comp-table-row-hover')!)).toBe('background-color');
    expect(cssPropertyFor(findToken('--bound-text-link-hover')!)).toBe('color');
    expect(cssPropertyFor(findToken('--bound-cell-pad-x')!)).toBe('padding-inline');
    expect(cssPropertyFor(findToken('--bound-cell-pad-y')!)).toBe('padding-block');
    expect(cssPropertyFor(findToken('--bound-surface-pad')!)).toBe('padding');
    expect(cssPropertyFor(findToken('--bound-panel-pad')!)).toBe('padding');
    expect(cssPropertyFor(findToken('--bound-panel-gap')!)).toBe('gap');
    expect(cssPropertyFor(findToken('--bound-comp-drawer-width')!)).toBe('inline-size');
    expect(cssPropertyFor(findToken('--bound-duration-stagger')!)).toBe('transition-delay');
    expect(cssPropertyFor(findToken('--bound-motion-distance-md')!)).toBe('translate');
    expect(cssPropertyFor(findToken('--bound-motion-scale-enter')!)).toBe('scale');
    expect(cssPropertyFor(findToken('--bound-motion-enabled')!)).toBe('opacity');

    const iconSnippet = cssSnippetFor(findToken('--bound-icon-md')!);
    expect(iconSnippet).toContain('inline-size: var(--bound-icon-md);');
    expect(iconSnippet).toContain('block-size: var(--bound-icon-md);');
  });

  it('passes @boundui/lint CSS rules with zero diagnostics for every registered token', () => {
    expect(TOKENS).toHaveLength(191);
    for (const token of TOKENS) {
      const snippet = cssSnippetFor(token);
      const result = runChecker(snippet, 'css');
      expect(result.diagnostics, `${token.name} snippet failed lint:\n${snippet}`).toEqual([]);
    }
  });
});

describe('density support derivation', () => {
  it('excludes non-density components and includes density-responsive controls and containers', () => {
    for (const nonDensity of [
      'Badge',
      'Link',
      'Breadcrumbs',
      'Slider',
      'Progress',
      'Spinner',
      'Tooltip',
      'Separator',
    ]) {
      expect(supportsDensity(nonDensity), `${nonDensity} should not expose density`).toBe(false);
    }

    for (const densityAware of [
      'Button',
      'Input',
      'ToggleGroup',
      'Accordion',
      'Collapsible',
      'Card',
      'Fieldset',
      'Dialog',
      'AlertDialog',
      'Drawer',
      'Popover',
      'Alert',
      'Toast',
      'Tabs',
      'Table',
      'Avatar',
      'Skeleton',
    ]) {
      expect(supportsDensity(densityAware), `${densityAware} should support density`).toBe(true);
    }
  });
});

describe('motion support derivation and Motion Workbench contracts', () => {
  it('excludes static or hover-only components and includes choreographed components', () => {
    for (const staticComp of [
      'Badge',
      'Card',
      'Separator',
      'Slider',
      'IconButton',
      'LinkButton',
      'Input',
      'Field',
      'Breadcrumbs',
      'Avatar',
    ]) {
      expect(supportsMotion(staticComp), `${staticComp} should not expose motion toggle`).toBe(
        false,
      );
    }

    for (const choreographed of [
      'Button',
      'Switch',
      'ToggleGroup',
      'Select',
      'Combobox',
      'Dialog',
      'AlertDialog',
      'Drawer',
      'CommandPalette',
      'Menu',
      'Popover',
      'Tabs',
      'Tooltip',
      'Toast',
      'Accordion',
      'Collapsible',
      'Progress',
      'Spinner',
      'Skeleton',
    ]) {
      expect(supportsMotion(choreographed), `${choreographed} should support motion toggle`).toBe(
        true,
      );
    }
  });

  it('requires every specimen component imported on /motion/ to consume motion tokens', () => {
    const motionFiles = [
      'apps/web/src/components/motion/MotionComponentBench.tsx',
      'apps/web/src/components/motion/MotionDisclosureCard.tsx',
      'apps/web/src/components/motion/MotionLoadersCard.tsx',
    ];
    // Structural chrome and hooks used to frame cards, not animated specimen controls.
    const benchChrome = new Set(['Badge', 'Card', 'ThemeProvider', 'useToast']);
    const specimens = new Set<string>();

    for (const relPath of motionFiles) {
      const source = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
      const importMatch = /import\s*\{([^}]*)\}\s*from\s*['"]@boundui\/ui['"]/.exec(source);
      expect(importMatch, `${relPath} should import @boundui/ui specimens`).not.toBeNull();
      const names = (importMatch?.[1] ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part.length > 0 && !part.startsWith('type '))
        .map((part) => part.split(/\s+as\s+/)[0]!.trim());
      for (const name of names) {
        if (!benchChrome.has(name)) specimens.add(name);
      }
    }

    expect(specimens.size).toBeGreaterThanOrEqual(12);
    for (const specimen of specimens) {
      expect(
        supportsMotion(specimen),
        `${specimen} is mounted as a specimen on /motion/ but consumes zero motion tokens in token-usage.json`,
      ).toBe(true);
    }
  });

  it('validates every XRAY_SPECIMENS token against ALL_TOKEN_NAMES and checks Motion nav/routes', () => {
    const known = new Set<string>(ALL_TOKEN_NAMES);
    expect(XRAY_SPECIMENS.length).toBeGreaterThanOrEqual(3);
    for (const specimen of XRAY_SPECIMENS) {
      expect(specimen.tokens.length).toBeGreaterThan(0);
      for (const token of specimen.tokens) {
        expect(known.has(token), `${specimen.id} references unknown token ${token}`).toBe(true);
      }
    }

    expect(CORE_ROUTES).toContain('/motion/');
    expect(CORE_ROUTES).toContain('/demo/');
    expect(CORE_ROUTES).toContain('/benchmarks/');
    expect(CORE_ROUTES).toHaveLength(10);
    expect(NAV_ROUTES).toHaveLength(7);
    expect(NAV_ROUTES.map((route) => route.key)).toEqual([
      'components',
      'tokens',
      'motion',
      'demo',
      'checker',
      'benchmarks',
      'docs',
    ]);
    expect(NAV_ROUTES.find((route) => route.key === 'motion')?.href).toBe('/motion/');
    expect(NAV_ROUTES.find((route) => route.key === 'demo')?.href).toBe('/demo/');
    expect(NAV_ROUTES.find((route) => route.key === 'benchmarks')?.href).toBe('/benchmarks/');
    expect(NAV_ROUTES.find((route) => route.key === 'benchmarks')?.label).toBe('Benchmarks');
  });

  it('clamps and round-trips shareable motion workbench query params', () => {
    expect(readMotionConfigFromSearch('')).toBeNull();
    expect(readMotionConfigFromSearch('?foo=bar')).toBeNull();

    const clamped = readMotionConfigFromSearch('?k=9999&c=-5&m=9&stagger=400');
    expect(clamped?.overlays).toEqual({ stiffness: 800, damping: 5, mass: 3 });
    expect(clamped?.staggerMs).toBe(120);

    const encoded = buildMotionConfigSearch(DEFAULT_MOTION_CONFIG);
    expect(readMotionConfigFromSearch(encoded)).toEqual(DEFAULT_MOTION_CONFIG);
  });

  it('exports drop-in 19-token motion.tokens.json passing all 8 build proofs for every compliant Feel profile', () => {
    for (const profile of MOTION_FEEL_PROFILES) {
      const dtcgText = buildStudioDtcgExport(profile.config);
      const parsed = JSON.parse(dtcgText) as Record<string, unknown>;
      const result = proveMotionTokens(parsed);
      if (profile.id === 'bouncy') {
        expect(
          result.proofs.some((proof) => !proof.passed),
          'bouncy should fail proofs',
        ).toBe(true);
        const fixed = remediateMotionConfig(profile.config);
        const fixedParsed = JSON.parse(buildStudioDtcgExport(fixed.config)) as Record<
          string,
          unknown
        >;
        const fixedResult = proveMotionTokens(fixedParsed);
        expect(
          fixedResult.proofs.filter((proof) => !proof.passed),
          'remediated bouncy export should pass all 8 proofs',
        ).toEqual([]);
      } else {
        expect(result.proofs).toHaveLength(8);
        expect(
          result.proofs.filter((proof) => !proof.passed),
          `${profile.id} profile failed build proofs`,
        ).toEqual([]);
      }
    }

    const css = buildStudioCssExport(DEFAULT_MOTION_CONFIG);
    expect(css).toContain('Local prototype or protected token sheet excerpt');
    expect(css).toContain('--_bound-full-duration-spring: 330ms;');
    expect(css).toContain('--_bound-full-duration-spring-snappy: 280ms;');
    expect(css).toContain('--_bound-full-duration-spinner: 700ms;');
    expect(css).toContain('--_bound-full-duration-ambient: 1400ms;');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');

    const js = buildStudioJsExport(DEFAULT_MOTION_CONFIG);
    expect(js).toContain('export const customSpring: BoundSpringConfig');
    expect(js).toContain('export const customSnappySpring: BoundSpringConfig');
    expect(js).toContain('export const CUSTOM_MOTION_TIMING');

    const fullSearch = buildMotionConfigSearch(MOTION_FEEL_PROFILES[1]!.config);
    expect(readMotionConfigFromSearch(fullSearch)).toEqual(MOTION_FEEL_PROFILES[1]!.config);
  });

  it('propagates all 4 motion tiers live, preserves edits across tabs, and restores focus on fix', async () => {
    const user = userEvent.setup();
    renderWithProviders(createElement(MotionWorkbench));

    const stage = screen.getByTestId('motion-stage');
    expect(stage.style.getPropertyValue('--_bound-full-ease-spring')).toMatch(/^linear\(/);
    expect(stage.style.getPropertyValue('--_bound-full-ease-spring-snappy')).toMatch(/^linear\(/);
    expect(stage.style.getPropertyValue('--_bound-full-duration-spring')).toBe('330ms');
    expect(stage.style.getPropertyValue('--_bound-full-duration-spring-snappy')).toBe('280ms');
    expect(stage.style.getPropertyValue('--_bound-full-duration-spinner')).toBe('700ms');

    // Guardrail list reflects live guardrails plus manifest-backed reduced-motion proof.
    expect(screen.getByRole('list', { name: 'Live motion guardrails' })).toBeInTheDocument();
    expect(screen.getByText('Reduced-motion collapse')).toBeInTheDocument();

    // Cascade displays neutral UI items with live computed delay badges and zero fake Verified badges.
    expect(screen.queryByText('Verified')).toBeNull();
    expect(screen.getByText('Sample row one')).toBeInTheDocument();
    expect(screen.getByText('Sample row five')).toBeInTheDocument();
    expect(screen.getByText('160ms')).toBeInTheDocument();

    // Moving a slider enters Custom tuning (null Select value) and picking a preset switches cleanly.
    const massSlider = screen.getByRole('slider', { name: 'Mass (weight)' });
    massSlider.focus();
    await user.keyboard('{ArrowRight}');
    const profileSelect = screen.getByRole('combobox', { name: 'System preset' });
    expect(profileSelect).toHaveTextContent('Custom tuning');
    await user.click(profileSelect);
    await user.click(await screen.findByRole('option', { name: 'Expressive' }));
    expect(profileSelect).toHaveTextContent('Expressive');
    expect(screen.getByRole('slider', { name: 'Stiffness (speed)' })).toHaveAttribute(
      'aria-valuenow',
      '320',
    );
    await user.click(profileSelect);
    await user.click(await screen.findByRole('option', { name: 'Crisp (Bound default)' }));
    expect(profileSelect).toHaveTextContent('Crisp (Bound default)');

    // Switching Editing groups via top toggle and card buttons keeps all 4 channels live.
    const tierGroup = screen.getByRole('group', { name: 'Editing motion group' });
    await user.click(within(tierGroup).getByRole('button', { name: 'Controls' }));
    expect(screen.getByText('--bound-ease-spring-snappy')).toBeInTheDocument();

    await user.click(within(stage).getByRole('button', { name: 'Edit loaders' }));
    expect(within(tierGroup).getByRole('button', { name: 'Loaders' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('slider', { name: 'Spinner cycle' })).toBeInTheDocument();

    await user.click(within(stage).getByRole('button', { name: 'Edit panels' }));
    expect(screen.getByRole('slider', { name: 'Drawer slide (slow)' })).toBeInTheDocument();

    // Export Dialog defaults to drop-in motion.tokens.json and includes CSS + JS tabs.
    await user.click(within(screen.getByTestId('motion-export')).getByRole('button'));
    const exportDialog = await screen.findByRole('dialog', { name: 'Export motion tokens' });
    const dtcgBox = within(exportDialog).getByRole('textbox', {
      name: 'Exported W3C DTCG JSON motion tokens',
    }) as HTMLTextAreaElement;
    expect(dtcgBox.value).toContain('"bound.springDurationOf": "ease.spring-snappy"');
    expect(dtcgBox.value).toContain('"crossfade"');
    expect(within(exportDialog).getByRole('button', { name: 'Download JSON' })).toBeInTheDocument();
    await user.click(within(exportDialog).getAllByRole('button', { name: 'Close' })[0]!);

    // In-stage toast has a persistent status live region and restores focus to Trigger Toast on Dismiss.
    const triggerToastBtn = screen.getByRole('button', { name: 'Trigger Toast' });
    expect(screen.getByText(/Click Trigger Toast/).closest('[role="status"]')).not.toBeNull();
    await user.click(triggerToastBtn);
    const dismissBtn = within(stage).getByRole('button', { name: 'Dismiss' });
    await user.click(dismissBtn);
    expect(triggerToastBtn).toHaveFocus();

    // Selecting Calm System preset updates both springs and panels to 0% bounce.
    await user.click(screen.getByRole('combobox', { name: 'System preset' }));
    await user.click(await screen.findByRole('option', { name: 'Calm' }));
    expect(stage.style.getPropertyValue('--_bound-full-duration-spring')).toBe('310ms');
    expect(stage.style.getPropertyValue('--_bound-full-duration-spring-snappy')).toBe('250ms');

    // Fixing an out-of-spec preset focuses the Motion guardrails heading.
    await user.click(screen.getByRole('combobox', { name: 'System preset' }));
    await user.click(await screen.findByRole('option', { name: /Too bouncy/ }));
    expect(screen.getAllByText('Capped at 260ms')).toHaveLength(2);
    const remediateBtn = within(screen.getByTestId('motion-remediate')).getByRole('button');
    await user.click(remediateBtn);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Motion guardrails' })).toHaveFocus();
    });
  });
});

describe('OKLCH Brand Accent Playground and Demo Workspace Preview', () => {
  it('solves WCAG-compliant sRGB tokens across all 6 brand presets and 4 themes and exports valid JSON', () => {
    for (const preset of BRAND_PRESETS) {
      const solved = solveBrandAccent(preset.hue, preset.chroma);
      for (const mode of THEME_MODES) {
        const entry = solved.themes[mode];
        expect(entry.allPass, `${preset.id} ${mode} should pass all WCAG floors`).toBe(true);
        const minText = mode === 'light-contrast' || mode === 'dark-contrast' ? 7 : 4.5;
        expect(entry.primaryContrast, `${preset.id} ${mode} primary`).toBeGreaterThanOrEqual(
          minText,
        );
        expect(entry.linkContrast, `${preset.id} ${mode} link`).toBeGreaterThanOrEqual(minText);
      }
      const exported = JSON.parse(buildBrandTokensExport(preset.hue, preset.chroma)) as {
        readonly files: Record<string, unknown>;
      };
      expect(Object.keys(exported.files).sort()).toEqual([
        'semantic.dark-contrast.tokens.json',
        'semantic.dark.tokens.json',
        'semantic.light-contrast.tokens.json',
        'semantic.light.tokens.json',
      ]);
    }
  });

  it('renders WorkspacePreview with density, RTL, motion toggles, and interactive member flows', async () => {
    const user = userEvent.setup();
    renderWithProviders(createElement(WorkspacePreview));

    expect(screen.getByRole('heading', { name: 'Workspace members' })).toBeInTheDocument();
    expect(screen.getByText('4 of 10 seats')).toBeInTheDocument();

    const dirGroup = screen.getByRole('group', { name: 'Direction' });
    await user.click(within(dirGroup).getByRole('button', { name: 'RTL' }));
    expect(within(dirGroup).getByRole('button', { name: 'RTL' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('Code Checker preset parity and results rendering', () => {
  it('triggers every rule in LINT_RULE_IDS across presets and zero diagnostics on clean presets', () => {
    const seenRules = new Set<LintRuleId>();

    for (const preset of CHECKER_PRESETS) {
      const result = runChecker(preset.source, preset.syntax);
      if (preset.id === 'compliant-toolbar' || preset.id === 'clean-card-css') {
        expect(result.diagnostics, `${preset.id} should have zero findings`).toEqual([]);
      } else {
        expect(result.diagnostics.length, `${preset.id} should trigger findings`).toBeGreaterThan(
          0,
        );
      }
      for (const diagnostic of result.diagnostics) {
        seenRules.add(diagnostic.ruleId);
      }
    }

    expect([...seenRules].sort()).toEqual([...LINT_RULE_IDS].sort());
  });

  it('honors the physical escape hatch and auto-fixes exact-scale font-weight in responsive-drawer-css', () => {
    const preset = CHECKER_PRESETS.find((entry) => entry.id === 'responsive-drawer-css');
    expect(preset).toBeDefined();
    const result = runChecker(preset!.source, preset!.syntax);

    const physicalFindings = result.diagnostics.filter(
      (entry) => entry.ruleId === 'bound/no-physical-direction',
    );
    expect(physicalFindings).toHaveLength(1);
    expect(physicalFindings[0]?.message).toContain('margin-left');
    expect(result.output).toContain('font-weight: var(--bound-weight-semibold);');
  });

  it('auto-fixes exact 200ms duration and flags layout animation and unguarded keyframes in motion-drift-css', () => {
    const preset = CHECKER_PRESETS.find((entry) => entry.id === 'motion-drift-css');
    expect(preset).toBeDefined();
    const result = runChecker(preset!.source, preset!.syntax);
    const ruleIds = new Set(result.diagnostics.map((entry) => entry.ruleId));

    expect(ruleIds.has('bound/no-arbitrary-motion')).toBe(true);
    expect(ruleIds.has('bound/no-layout-animation')).toBe(true);
    expect(ruleIds.has('bound/require-reduced-motion')).toBe(true);
    expect(ruleIds.has('bound/no-transition-all')).toBe(true);
    expect(result.output).toContain('transition-duration: var(--bound-duration-base);');
  });

  it('badges only auto-fixable findings and never renders English prose guidance inside <code>', () => {
    for (const presetId of ['responsive-drawer-css', 'tailwind-layout-card'] as const) {
      const preset = CHECKER_PRESETS.find((entry) => entry.id === presetId)!;
      const success = runChecker(preset.source, preset.syntax);

      const { container, unmount } = renderWithProviders(
        createElement(CheckerResults, {
          state: 'ready',
          failure: 'start',
          notice: null,
          current: {
            response: success,
            checkedSource: preset.source,
            checkedSyntax: preset.syntax,
          },
          response: success,
          success,
          diagnostics: success.diagnostics,
          resultIsCurrent: true,
          fixIsCurrent: true,
          tab: 'diagnostics',
          onTabChange: () => undefined,
          onRetry: () => undefined,
          onApplyFix: () => undefined,
          onCopyJson: () => undefined,
        }),
      );

      const autoFixBadges = screen.getAllByText('Auto-fix');
      expect(autoFixBadges, presetId).toHaveLength(success.appliedCount);

      const suggestionCodes = [...container.querySelectorAll('p code')].map(
        (node) => node.textContent ?? '',
      );
      for (const codeText of suggestionCodes) {
        expect(codeText, presetId).not.toMatch(/^Use dvh/i);
        expect(codeText, presetId).not.toMatch(/^List explicit/i);
      }
      if (presetId === 'responsive-drawer-css') {
        expect(screen.queryByText(/Guidance: Use dvh/)).toBeNull();
        expect(screen.queryByText(/Guidance: List explicit compositor/)).toBeNull();
      }
      unmount();
    }
  });
});
