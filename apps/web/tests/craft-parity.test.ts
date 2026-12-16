import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement, type ReactNode } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as prettier from 'prettier';
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_MODES } from '@boundui/contracts/literals';
import { BRAND_THEME_FILES } from '@boundui/tokens/brand-accent';
import { proveMotionTokens } from '@boundui/tokens/motion-proof';
import { ThemeProvider, ToastProvider } from '@boundui/ui';
import { IconProvider } from '../src/components/Icon';
import { WorkspacePreview } from '../src/components/WorkspacePreview';
import { EXAMPLE_BRANDS, resolveExampleBrandVars } from '../src/components/workspace-brand-skins';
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
  SLOW_RANGE,
  SPINNER_RANGE,
  STAGGER_RANGE,
  STIFFNESS_RANGE,
  configsEqual,
  type MotionStudioConfig,
  type SliderRange,
} from '../src/components/motion/motion-presets';
import { BrandAccentPlayground } from '../src/components/workbench/BrandAccentPlayground';
import {
  BRAND_PRESETS,
  BRAND_TOKEN_NAMES,
  DEFAULT_BRAND_PRESET,
  buildBrandTokensExport,
  contrastRatioFromOklch,
  isInSrgbGamut,
  parseOklchString,
  solveBrandAccent,
} from '../src/components/workbench/oklch-brand';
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

describe('OKLCH Brand Accent Playground parity, sweep, and apply script', () => {
  it('matches shipped default Teal across all 4 themes and covers every brand-hued manifest token', () => {
    expect(isInSrgbGamut(1, 0, 0)).toBe(true);
    const shipped = solveBrandAccent(DEFAULT_BRAND_PRESET.hue, DEFAULT_BRAND_PRESET.chroma);

    expect(shipped.themes.light.primaryBgHex).toBe('#0f5c73');
    expect(shipped.themes.light.primaryContrast).toBe(7.52);
    expect(shipped.themes.dark.primaryBgHex).toBe('#51c3d6');
    expect(shipped.themes.dark.primaryContrast).toBe(9.35);
    expect(shipped.themes['light-contrast'].primaryBgHex).toBe('#03313c');
    expect(shipped.themes['light-contrast'].primaryContrast).toBe(13.91);
    expect(shipped.themes['dark-contrast'].primaryBgHex).toBe('#6ddeee');
    expect(shipped.themes['dark-contrast'].primaryContrast).toBe(13.17);

    // Every semantic token with a light OKLCH hue in Bound's teal accent range (208..224)
    // outside syntax/status roles is governed by BRAND_TOKEN_NAMES.
    const brandSet = new Set<string>(BRAND_TOKEN_NAMES);
    const uncoveredBrandTokens = MANIFEST.tokens
      .filter((t) => t.category === 'color-semantic' && !t.name.includes('-status-'))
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

    // Light High Contrast caps high chroma for contrast without falsely claiming sRGB gamut clamp.
    const highChromaIndigo = solveBrandAccent(265, 0.18);
    expect(highChromaIndigo.themes['light-contrast'].cappedForContrast).toBe(true);
    expect(highChromaIndigo.themes['light-contrast'].gamutClamped).toBe(false);
  });

  it('passes WCAG, sRGB gamut, and all brand checks across presets and 360-degree hue sweep', () => {
    const chromas = [0.06, 0.12, 0.18] as const;
    for (const preset of BRAND_PRESETS) {
      const solved = solveBrandAccent(preset.hue, preset.chroma);
      for (const theme of THEME_MODES) {
        expect(solved.themes[theme].allPass, `${preset.id} ${theme}`).toBe(true);
      }
    }
    for (let hue = 0; hue < 360; hue += 6) {
      for (const chroma of chromas) {
        const solved = solveBrandAccent(hue, chroma);
        for (const theme of THEME_MODES) {
          expect(solved.themes[theme].allPass, `hue=${hue} chroma=${chroma} theme=${theme}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('keeps preview Discard isolated from Hue/Chroma sliders and supports apply-brand-accent dry-run', async () => {
    const user = userEvent.setup();
    renderWithProviders(createElement(BrandAccentPlayground));

    const indigoBtn = screen.getByRole('button', { name: 'Indigo' });
    await user.click(indigoBtn);
    expect(indigoBtn).toHaveAttribute('aria-pressed', 'true');

    const nameInput = screen.getByLabelText('Sample input');
    await user.clear(nameInput);
    await user.type(nameInput, 'Renamed preview');
    await user.click(screen.getByRole('button', { name: 'Secondary' }));

    expect(nameInput).toHaveValue('Focus or select text to preview accent tokens');
    expect(indigoBtn).toHaveAttribute('aria-pressed', 'true');

    // Verify scripts/apply-brand-accent.mjs dry-run accepts real export and rejects traversal.
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-brand-'));
    try {
      const bundlePath = path.join(tmpDir, 'brand-accent.json');
      fs.writeFileSync(bundlePath, buildBrandTokensExport(265, 0.14), 'utf8');
      const output = execFileSync(
        process.execPath,
        [path.join(ROOT, 'scripts/apply-brand-accent.mjs'), bundlePath, '--dry-run'],
        { encoding: 'utf8' },
      );
      expect(output).toContain('semantic.light.tokens.json');
      expect(output).toContain('12 tokens');

      const badBundle = path.join(tmpDir, 'bad.json');
      fs.writeFileSync(
        badBundle,
        JSON.stringify({ files: { '../primitives.tokens.json': {} } }),
        'utf8',
      );
      expect(() =>
        execFileSync(
          process.execPath,
          [path.join(ROOT, 'scripts/apply-brand-accent.mjs'), badBundle, '--dry-run'],
          { stdio: 'pipe' },
        ),
      ).toThrow();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('writes all 6 BrandAccentPlayground presets through apply-brand-accent.mjs with Prettier parity', async () => {
    const srcProtected = path.join(ROOT, 'packages/tokens/src/protected');
    const prettierConfig =
      (await prettier.resolveConfig(path.join(srcProtected, BRAND_THEME_FILES.light))) ?? {};

    for (const preset of BRAND_PRESETS) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `bound-preset-${preset.id}-`));
      try {
        const copyProtected = path.join(tmpDir, 'protected');
        fs.cpSync(srcProtected, copyProtected, { recursive: true });
        const bundlePath = path.join(tmpDir, 'brand-accent.json');
        fs.writeFileSync(bundlePath, buildBrandTokensExport(preset.hue, preset.chroma), 'utf8');

        const stdout = execFileSync(
          process.execPath,
          [
            path.join(ROOT, 'scripts/apply-brand-accent.mjs'),
            bundlePath,
            '--protected-dir',
            copyProtected,
          ],
          { encoding: 'utf8' },
        );

        for (const theme of THEME_MODES) {
          const filename = BRAND_THEME_FILES[theme];
          expect(stdout).toContain(`Patched 12 tokens`);
          expect(stdout).toContain(filename);
          const written = fs.readFileSync(path.join(copyProtected, filename), 'utf8');
          const formatted = await prettier.format(written, {
            ...prettierConfig,
            filepath: path.join(srcProtected, filename),
          });
          expect(written, `${preset.id} ${filename} Prettier formatting`).toBe(formatted);
        }
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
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
  });

  it('proves WCAG contrast and sRGB gamut across all example brand skins and all four themes', () => {
    const customBrands = EXAMPLE_BRANDS.filter((brand) => brand.id !== 'default');
    expect(customBrands.map((b) => b.id)).toEqual([
      'editorial',
      'swiss',
      'industrial',
      'frosted',
      'clinical',
      'carbon-lime',
      'eucalyptus',
      'violet',
    ]);

    for (const brand of customBrands) {
      for (const theme of THEME_MODES) {
        const vars = resolveExampleBrandVars(brand.id, theme);
        const isHighContrast = theme === 'light-contrast' || theme === 'dark-contrast';
        const textFloor = isHighContrast ? 7 : 4.5;
        const uiFloor = isHighContrast ? 4.5 : 3;

        const colorOf = (name: string) => {
          const raw = vars[name];
          expect(raw, `${brand.id} ${theme} ${name}`).toBeDefined();
          const parsed = parseOklchString(raw!);
          expect(parsed, `${brand.id} ${theme} ${name} parse`).toBeDefined();
          expect(
            isInSrgbGamut(parsed!.l, parsed!.c, parsed!.h),
            `${brand.id} ${theme} ${name} sRGB`,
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
              `${brand.id} ${theme} ${fgToken} on ${surface}`,
            ).toBeGreaterThanOrEqual(textFloor);
          }
          expect(
            contrastRatioFromOklch(colorOf('--bound-border-default'), bg),
            `${brand.id} ${theme} border-default on ${surface}`,
          ).toBeGreaterThanOrEqual(uiFloor);
          expect(
            contrastRatioFromOklch(colorOf('--bound-focus-ring'), bg),
            `${brand.id} ${theme} focus-ring on ${surface}`,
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
            `${brand.id} ${theme} primary-fg on ${primaryBg}`,
          ).toBeGreaterThanOrEqual(textFloor);
        }

        const secondaryFg = colorOf('--bound-action-secondary-fg');
        expect(
          contrastRatioFromOklch(secondaryFg, colorOf('--bound-action-secondary-bg')),
          `${brand.id} ${theme} secondary`,
        ).toBeGreaterThanOrEqual(textFloor);
        expect(
          contrastRatioFromOklch(secondaryFg, colorOf('--bound-action-secondary-hover')),
          `${brand.id} ${theme} secondary-hover`,
        ).toBeGreaterThanOrEqual(textFloor);

        expect(
          contrastRatioFromOklch(colorOf('--bound-selected-fg'), colorOf('--bound-selected-bg')),
          `${brand.id} ${theme} selected`,
        ).toBeGreaterThanOrEqual(textFloor);
      }
    }
  });

  it('switches example brand tokens live on Demo workspace and clears overrides on Bound default', async () => {
    const user = userEvent.setup();
    renderWithProviders(createElement(WorkspacePreview));

    const scope = screen.getByTestId('workspace-brand-scope');
    expect(scope).toHaveAttribute('data-brand-example', 'default');
    expect(scope.style.getPropertyValue('--bound-radius-md')).toBe('');

    const brandGroup = screen.getByRole('group', { name: 'Example brand' });
    await user.click(within(brandGroup).getByRole('button', { name: 'Swiss Mono' }));
    expect(scope).toHaveAttribute('data-brand-example', 'swiss');
    expect(scope.style.getPropertyValue('--bound-radius-md')).toBe('0px');

    await user.click(within(brandGroup).getByRole('button', { name: 'Editorial' }));
    expect(scope).toHaveAttribute('data-brand-example', 'editorial');
    expect(scope.style.getPropertyValue('--bound-font-display')).toContain('Newsreader');

    await user.click(screen.getByRole('button', { name: 'Inspect brand tokens' }));
    const tokenDialog = screen.getByRole('dialog', { name: 'Editorial token overrides' });
    expect(tokenDialog).toBeInTheDocument();
    expect(within(tokenDialog).getByText(/--bound-font-display/)).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(within(brandGroup).getByRole('button', { name: 'Industrial' }));
    expect(scope).toHaveAttribute('data-brand-example', 'industrial');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('1.125rem');

    await user.click(within(brandGroup).getByRole('button', { name: 'Frosted' }));
    expect(scope).toHaveAttribute('data-brand-example', 'frosted');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('1.25rem');

    await user.click(within(brandGroup).getByRole('button', { name: 'Clinical' }));
    expect(scope).toHaveAttribute('data-brand-example', 'clinical');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('0.75rem');

    await user.click(within(brandGroup).getByRole('button', { name: 'Carbon Lime' }));
    expect(scope).toHaveAttribute('data-brand-example', 'carbon-lime');
    expect(scope.style.getPropertyValue('--bound-font-display')).toContain('JetBrains Mono');

    await user.click(within(brandGroup).getByRole('button', { name: 'Eucalyptus' }));
    expect(scope).toHaveAttribute('data-brand-example', 'eucalyptus');
    expect(scope.style.getPropertyValue('--bound-weight-bold')).toBe('500');

    await user.click(within(brandGroup).getByRole('button', { name: 'Violet' }));
    expect(scope).toHaveAttribute('data-brand-example', 'violet');
    expect(scope.style.getPropertyValue('--bound-radius-lg')).toBe('1rem');

    await user.click(within(brandGroup).getByRole('button', { name: 'Bound default' }));
    expect(scope).toHaveAttribute('data-brand-example', 'default');
    expect(scope.style.getPropertyValue('--bound-radius-md')).toBe('');
  });
});
