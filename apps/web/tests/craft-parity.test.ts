import fs from 'node:fs';
import path from 'node:path';
import { createElement, type ReactNode } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as prettier from 'prettier';
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_MODES } from '@boundui/contracts/literals';
import { BRAND_TOKEN_NAMES } from '@boundui/tokens/brand-accent';
import { proveMotionTokens } from '@boundui/tokens/motion-proof';
import {
  contrastRatioFromOklch,
  isInSrgbGamut,
  parseOklchString,
} from '@boundui/tokens/oklch-math';
import {
  ACCENT_STOPS,
  DEFAULT_THEME_RECIPE,
  NEUTRAL_BASES,
  THEME_PRESETS,
  compileThemeRecipe,
  decodeThemePreset,
  encodeThemePreset,
} from '@boundui/tokens/theme-recipe';
import { ThemeProvider, ToastProvider } from '@boundui/ui';
import { IconProvider } from '../src/components/Icon';
import { WorkspacePreview } from '../src/components/WorkspacePreview';
import { MOTION_TOKEN_COUNT, buildStudioDtcgExport } from '../src/components/motion/motion-exports';
import {
  evaluateStudioGuardrails,
  remediateMotionConfig,
} from '../src/components/motion/motion-guardrails';
import {
  AMBIENT_RANGE,
  BASE_RANGE,
  DAMPING_RANGE,
  DEFAULT_MOTION_CONFIG,
  DISTANCE_MD_RANGE,
  DISTANCE_SM_RANGE,
  FAST_RANGE,
  MASS_RANGE,
  MOTION_FEEL_PROFILES,
  SLOW_RANGE,
  SPINNER_RANGE,
  STAGGER_RANGE,
  STIFFNESS_RANGE,
  configsEqual,
  readMotionConfigFromSearch,
  type MotionStudioConfig,
  type SliderRange,
} from '../src/components/motion/motion-presets';
import { buildIconMap } from '../src/lib/icons';
import { MANIFEST } from '../src/lib/tokens';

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

afterEach(cleanup);

describe('Motion Studio vs build proof parity and remediation fuzz', () => {
  it('matches packages/tokens/src/protected/motion.tokens.json verbatim at defaults and passes Prettier', async () => {
    const sourcePath = path.join(ROOT, 'packages/tokens/src/protected/motion.tokens.json');
    const sourceText = fs.readFileSync(sourcePath, 'utf8').replace(/\r\n/g, '\n');
    const defaultExport = `${buildStudioDtcgExport(DEFAULT_MOTION_CONFIG)}\n`;

    expect(MOTION_TOKEN_COUNT).toBe(19);
    expect(defaultExport).toBe(sourceText);

    const prettierConfig = (await prettier.resolveConfig(sourcePath)) ?? {};
    const customExport = `${buildStudioDtcgExport({
      ...DEFAULT_MOTION_CONFIG,
      overlays: { stiffness: 420, damping: 28, mass: 1 },
      controls: { stiffness: 560, damping: 32, mass: 1 },
      spinnerMs: 650,
    })}\n`;
    const formattedCustom = await prettier.format(customExport, {
      ...prettierConfig,
      filepath: sourcePath,
    });
    expect(formattedCustom).toBe(customExport);
  });

  it('catches loader calm floors and distance ordering and minimally fixes slow Controls', () => {
    const cases: readonly MotionStudioConfig[] = [
      { ...DEFAULT_MOTION_CONFIG, spinnerMs: 300 },
      { ...DEFAULT_MOTION_CONFIG, ambientMs: 600 },
      { ...DEFAULT_MOTION_CONFIG, distanceSmPx: 6, distanceMdPx: 4 },
      { ...DEFAULT_MOTION_CONFIG, distanceSmPx: 4, distanceMdPx: 0 },
    ];

    for (const cfg of cases) {
      const studioReport = evaluateStudioGuardrails(cfg);
      const buildProofs = proveMotionTokens(JSON.parse(buildStudioDtcgExport(cfg)));
      expect(studioReport.passed).toBe(false);
      expect(buildProofs.proofs.every((p) => p.passed)).toBe(false);

      const fixed = remediateMotionConfig(cfg);
      expect(fixed.report.passed).toBe(true);
      const fixedProofs = proveMotionTokens(JSON.parse(buildStudioDtcgExport(fixed.config)));
      expect(fixedProofs.proofs.filter((p) => !p.passed)).toEqual([]);
      expect(configsEqual(remediateMotionConfig(fixed.config).config, fixed.config)).toBe(true);
    }

    // Minimal fix: slow Controls leaves compliant Overlays spring and stagger untouched.
    const slowControls: MotionStudioConfig = {
      ...DEFAULT_MOTION_CONFIG,
      controls: { stiffness: 150, damping: 20, mass: 1 },
    };
    const fixedControls = remediateMotionConfig(slowControls);
    expect(fixedControls.report.passed).toBe(true);
    expect(fixedControls.config.overlays).toEqual(DEFAULT_MOTION_CONFIG.overlays);
    expect(fixedControls.config.staggerMs).toBe(DEFAULT_MOTION_CONFIG.staggerMs);
  });

  it('maintains 100% studio/build parity, convergence, and idempotency across 300 seeded configs', () => {
    let seed = 20261214;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pick = (range: SliderRange) => {
      const steps = Math.round((range.max - range.min) / range.step);
      const value = range.min + Math.round(rand() * steps) * range.step;
      return Number(value.toFixed(4));
    };

    for (let i = 0; i < 300; i += 1) {
      const cfg: MotionStudioConfig = {
        overlays: {
          stiffness: pick(STIFFNESS_RANGE),
          damping: pick(DAMPING_RANGE),
          mass: pick(MASS_RANGE),
        },
        controls: {
          stiffness: pick(STIFFNESS_RANGE),
          damping: pick(DAMPING_RANGE),
          mass: pick(MASS_RANGE),
        },
        fastMs: pick(FAST_RANGE),
        baseMs: pick(BASE_RANGE),
        slowMs: pick(SLOW_RANGE),
        staggerMs: pick(STAGGER_RANGE),
        distanceSmPx: pick(DISTANCE_SM_RANGE),
        distanceMdPx: pick(DISTANCE_MD_RANGE),
        spinnerMs: pick(SPINNER_RANGE),
        ambientMs: pick(AMBIENT_RANGE),
      };

      const report = evaluateStudioGuardrails(cfg);
      const buildResult = proveMotionTokens(JSON.parse(buildStudioDtcgExport(cfg)));
      expect(report.passed).toBe(buildResult.proofs.every((p) => p.passed));

      const fixed = remediateMotionConfig(cfg);
      expect(fixed.report.passed).toBe(true);
      const fixedBuild = proveMotionTokens(JSON.parse(buildStudioDtcgExport(fixed.config)));
      expect(fixedBuild.proofs.filter((p) => !p.passed)).toEqual([]);
      expect(configsEqual(remediateMotionConfig(fixed.config).config, fixed.config)).toBe(true);
    }
  });
});

describe('Composable 6-axis Theme Recipe parity and 360-degree OKLCH sweep', () => {
  it('covers every brand-hued manifest token and verifies all curated stops across neutral bases', () => {
    expect(isInSrgbGamut(1, 0, 0)).toBe(true);

    const brandSet = new Set<string>(BRAND_TOKEN_NAMES);
    const uncoveredBrandTokens = MANIFEST.tokens
      .filter(
        (t) =>
          t.category === 'color-semantic' &&
          !t.name.includes('-status-') &&
          !t.name.includes('-chart-'),
      )
      .filter((t) => {
        const match = /oklch\(\s*[\d.]+\s+([\d.]+)\s+([\d.]+)\s*\)/.exec(t.values.light);
        if (!match) return false;
        const c = Number(match[1]);
        const h = Number(match[2]);
        return c >= 0.02 && h >= 208 && h <= 224;
      })
      .map((t) => t.name)
      .filter((name) => !brandSet.has(name));
    expect(uncoveredBrandTokens).toEqual([]);

    for (const neutral of NEUTRAL_BASES) {
      for (const stop of ACCENT_STOPS) {
        const compiled = compileThemeRecipe({
          ...DEFAULT_THEME_RECIPE,
          neutral: neutral.id,
          accent: stop.accent,
        });
        expect(compiled.allThemesPassContrast, `${neutral.id} + ${stop.id}`).toBe(true);
      }
    }
  });

  it('passes WCAG and sRGB gamut across a 360-degree hue sweep and round-trips preset URL codes', () => {
    const chromas = [0.06, 0.12, 0.18] as const;
    for (let hue = 0; hue < 360; hue += 12) {
      for (const chroma of chromas) {
        const compiled = compileThemeRecipe({
          ...DEFAULT_THEME_RECIPE,
          accent: { mode: 'color', hue, chroma },
        });
        expect(compiled.allThemesPassContrast, `hue=${hue} chroma=${chroma}`).toBe(true);
      }
    }

    for (const preset of THEME_PRESETS) {
      const encoded = encodeThemePreset(preset.recipe);
      const decoded = decodeThemePreset(encoded);
      expect(decoded, preset.id).toEqual(preset.recipe);
    }
  });
});

describe('WorkspacePreview interactive member flows', () => {
  it('validates invites, edits roles, preserves Invited on pause/undo, and restores focus on remove', async () => {
    const user = userEvent.setup();
    renderWithProviders(createElement(WorkspacePreview));

    // Invite validation (invalid + duplicate) and valid invite.
    await user.click(screen.getByRole('button', { name: 'Invite member' }));
    const inviteDialog = await screen.findByRole('dialog', { name: 'Invite member' });
    const emailInput = within(inviteDialog).getByRole('textbox', { name: /Work email/ });
    await user.type(emailInput, 'not-an-email');
    await user.click(within(inviteDialog).getByRole('button', { name: 'Send invite' }));
    expect(
      await within(inviteDialog).findByText(
        'Enter a valid work email address, such as jordan@northstar.dev.',
      ),
    ).toBeInTheDocument();

    await user.clear(emailInput);
    await user.type(emailInput, 'maya.lin@northstar.dev');
    await user.click(within(inviteDialog).getByRole('button', { name: 'Send invite' }));
    expect(
      await within(inviteDialog).findByText('That email already has a seat in this workspace.'),
    ).toBeInTheDocument();

    await user.clear(emailInput);
    await user.type(emailInput, 'sam.patel@northstar.dev');
    await user.click(within(inviteDialog).getByRole('button', { name: 'Send invite' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Invite member' })).not.toBeInTheDocument(),
    );
    expect(screen.getByText('5 of 10 seats')).toBeInTheDocument();

    // Pause an Invited member (Priya Nair) and Undo returns Invited.
    const priyaRow = screen.getByText('Priya Nair').closest('tr')!;
    expect(within(priyaRow).getByText('Invited')).toBeInTheDocument();
    await user.click(within(priyaRow).getByRole('button', { name: /^Manage/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Pause access' }));
    expect(within(priyaRow).getByText('Paused')).toBeInTheDocument();

    const undoBtn = await screen.findByRole('button', { name: 'Undo' });
    await user.click(undoBtn);
    await waitFor(() => expect(within(priyaRow).getByText('Invited')).toBeInTheDocument());

    // Edit member role in Drawer.
    const mayaRow = screen.getByText('Maya Lin').closest('tr')!;
    await user.click(within(mayaRow).getByRole('button', { name: /^Manage/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit role' }));
    const drawer = await screen.findByRole('dialog', { name: /Edit Maya Lin/ });
    await user.click(within(drawer).getByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: 'Viewer' }));
    await user.click(within(drawer).getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Edit Maya Lin/ })).not.toBeInTheDocument(),
    );
    expect(within(mayaRow).getByText('Viewer')).toBeInTheDocument();

    // Active only filter hides Invited rows, and removing a member returns focus to Workspace members heading.
    await user.click(screen.getByRole('switch', { name: 'Active only' }));
    expect(screen.queryByText('Priya Nair')).toBeNull();

    await user.click(within(mayaRow).getByRole('button', { name: /^Manage/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove member' }));
    const confirmDialog = await screen.findByRole('alertdialog', { name: /Remove Maya Lin/ });
    await user.click(within(confirmDialog).getByRole('button', { name: 'Remove member' }));
    await waitFor(() => expect(screen.queryByText('Maya Lin')).toBeNull());
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Workspace members' })).toHaveFocus();
    });
  }, 15_000);

  it('proves WCAG contrast and sRGB gamut across all nine starter presets and all four themes', () => {
    const customPresets = THEME_PRESETS.filter((preset) => preset.id !== 'default');
    expect(customPresets.map((b) => b.id)).toEqual([
      'editorial',
      'swiss',
      'industrial',
      'frosted',
      'clinical',
      'carbon-lime',
      'eucalyptus',
      'violet',
    ]);

    for (const preset of customPresets) {
      const compiled = compileThemeRecipe(preset.recipe);
      expect(compiled.allThemesPassContrast, preset.id).toBe(true);
      for (const theme of THEME_MODES) {
        const vars = compiled.varsForTheme(theme);
        const isHighContrast = theme === 'light-contrast' || theme === 'dark-contrast';
        const textFloor = isHighContrast ? 7 : 4.5;
        const uiFloor = isHighContrast ? 4.5 : 3;

        const colorOf = (name: string) => {
          const raw = vars[name];
          expect(raw, `${preset.id} ${theme} ${name}`).toBeDefined();
          const parsed = parseOklchString(raw!);
          expect(parsed, `${preset.id} ${theme} ${name} parse`).toBeDefined();
          expect(
            isInSrgbGamut(parsed!.l, parsed!.c, parsed!.h),
            `${preset.id} ${theme} ${name} sRGB`,
          ).toBe(true);
          return parsed!;
        };

        const surfaces = [
          '--bound-surface-canvas',
          '--bound-surface-subtle',
          '--bound-surface-elevated',
        ] as const;

        for (const surface of surfaces) {
          const bg = colorOf(surface);
          for (const fgToken of [
            '--bound-text-primary',
            '--bound-text-secondary',
            '--bound-text-muted',
          ] as const) {
            expect(
              contrastRatioFromOklch(colorOf(fgToken), bg),
              `${preset.id} ${theme} ${fgToken} on ${surface}`,
            ).toBeGreaterThanOrEqual(textFloor);
          }
          expect(
            contrastRatioFromOklch(colorOf('--bound-border-default'), bg),
            `${preset.id} ${theme} border-default on ${surface}`,
          ).toBeGreaterThanOrEqual(uiFloor);
          expect(
            contrastRatioFromOklch(colorOf('--bound-focus-ring'), bg),
            `${preset.id} ${theme} focus-ring on ${surface}`,
          ).toBeGreaterThanOrEqual(uiFloor);
        }

        const primaryFg = colorOf('--bound-action-primary-fg');
        for (const primaryBg of [
          '--bound-action-primary-bg',
          '--bound-action-primary-hover',
          '--bound-action-primary-active',
        ] as const) {
          expect(
            contrastRatioFromOklch(primaryFg, colorOf(primaryBg)),
            `${preset.id} ${theme} primary-fg on ${primaryBg}`,
          ).toBeGreaterThanOrEqual(textFloor);
        }

        const secondaryFg = colorOf('--bound-action-secondary-fg');
        expect(
          contrastRatioFromOklch(secondaryFg, colorOf('--bound-action-secondary-bg')),
          `${preset.id} ${theme} secondary`,
        ).toBeGreaterThanOrEqual(textFloor);
        expect(
          contrastRatioFromOklch(secondaryFg, colorOf('--bound-action-secondary-hover')),
          `${preset.id} ${theme} secondary-hover`,
        ).toBeGreaterThanOrEqual(textFloor);

        expect(
          contrastRatioFromOklch(colorOf('--bound-selected-fg'), colorOf('--bound-selected-bg')),
          `${preset.id} ${theme} selected`,
        ).toBeGreaterThanOrEqual(textFloor);
      }
    }
  });

  it('switches starter presets and composable axes live on /create/ and clears overrides on Bound default', async () => {
    const user = userEvent.setup();
    renderWithProviders(createElement(WorkspacePreview));

    const scope = screen.getByTestId('workspace-brand-scope');
    expect(scope).toHaveAttribute('data-brand-example', 'default');
    expect(scope.style.getPropertyValue('--bound-radius-md')).toBe('');

    const presetGroup = screen.getByRole('group', { name: 'Starter presets' });
    await user.click(within(presetGroup).getByRole('button', { name: 'Swiss Mono' }));
    expect(scope).toHaveAttribute('data-brand-example', 'swiss');
    expect(scope.style.getPropertyValue('--bound-radius-md')).toBe('0px');

    await user.click(within(presetGroup).getByRole('button', { name: 'Editorial' }));
    expect(scope).toHaveAttribute('data-brand-example', 'editorial');
    expect(scope.style.getPropertyValue('--bound-font-display')).toContain('Bound Humanist Serif');
    expect(scope.style.getPropertyValue('--bound-font-sans')).toContain('Bound Humanist Sans');
    expect(scope.style.getPropertyValue('--bound-font-mono')).toContain('Bound Humanist Mono');
    expect(screen.getByRole('link', { name: 'Tune in Motion' })).toHaveAttribute(
      'href',
      '/motion/?preset=calm',
    );
    const livelyProfile = MOTION_FEEL_PROFILES.find((p) => p.id === 'lively')!;
    expect(readMotionConfigFromSearch('?preset=lively')).toEqual(livelyProfile.config);

    await user.click(screen.getByRole('button', { name: 'Export theme' }));
    const tokenDialog = screen.getByRole('dialog', { name: 'Export Editorial theme' });
    expect(tokenDialog).toBeInTheDocument();
    expect(within(tokenDialog).getByRole('link', { name: 'Tune in Motion' })).toHaveAttribute(
      'href',
      '/motion/?preset=calm',
    );
    expect(
      within(tokenDialog).getByRole('button', { name: 'Download bound.theme.json' }),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(within(presetGroup).getByRole('button', { name: 'Industrial' }));
    expect(scope).toHaveAttribute('data-brand-example', 'industrial');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('0.875rem');

    await user.click(within(presetGroup).getByRole('button', { name: 'Frosted' }));
    expect(scope).toHaveAttribute('data-brand-example', 'frosted');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('1.25rem');

    await user.click(within(presetGroup).getByRole('button', { name: 'Clinical' }));
    expect(scope).toHaveAttribute('data-brand-example', 'clinical');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('0.5rem');

    await user.click(within(presetGroup).getByRole('button', { name: 'Carbon Lime' }));
    expect(scope).toHaveAttribute('data-brand-example', 'carbon-lime');
    expect(scope.style.getPropertyValue('--bound-font-display')).toContain('Bound Mono');

    await user.click(within(presetGroup).getByRole('button', { name: 'Eucalyptus' }));
    expect(scope).toHaveAttribute('data-brand-example', 'eucalyptus');
    expect(scope.style.getPropertyValue('--bound-weight-bold')).toBe('500');

    await user.click(within(presetGroup).getByRole('button', { name: 'Violet' }));
    expect(scope).toHaveAttribute('data-brand-example', 'violet');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('0.875rem');

    // Customizing via #hex brand input, switching canvas showcase tabs, and Reset work cleanly.
    const hexInput = screen.getByRole('textbox', { name: 'Brand hex' });
    await user.clear(hexInput);
    await user.type(hexInput, '#6E56CF');
    expect(scope).toHaveAttribute('data-brand-example', 'custom');

    const viewGroup = screen.getByRole('group', { name: 'Preview view' });
    await user.click(within(viewGroup).getByRole('button', { name: 'Forms & Controls' }));
    expect(screen.getByRole('heading', { name: 'Release configuration' })).toBeInTheDocument();

    await user.click(within(viewGroup).getByRole('button', { name: 'Charts & Alerts' }));
    expect(screen.getByRole('heading', { name: 'Governed chart palette' })).toBeInTheDocument();

    await user.click(within(viewGroup).getByRole('button', { name: 'Workspace' }));
    expect(screen.getByRole('heading', { name: 'Workspace members' })).toBeInTheDocument();

    const neutralGroup = screen.getByRole('group', { name: 'Neutral base palette' });
    await user.click(within(neutralGroup).getByRole('button', { name: 'Stone' }));
    expect(scope).toHaveAttribute('data-brand-example', 'custom');

    await user.click(screen.getByRole('combobox', { name: '4. Typography' }));
    await user.click(await screen.findByRole('option', { name: 'Humanist (Bound Humanist Sans)' }));
    expect(scope.style.getPropertyValue('--bound-font-display')).toContain('Bound Humanist Sans');
    expect(scope.style.getPropertyValue('--bound-font-sans')).toContain('Bound Humanist Sans');
    expect(scope.style.getPropertyValue('--bound-font-mono')).toContain('Bound Humanist Mono');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(scope).toHaveAttribute('data-brand-example', 'default');
    expect(scope.style.getPropertyValue('--bound-radius-md')).toBe('');
    expect(scope.style.getPropertyValue('--bound-font-mono')).toBe('');
  });
});
