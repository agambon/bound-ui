import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import react from '@vitejs/plugin-react';
import postcss from 'postcss';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { build, type Plugin } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BREAKPOINTS, CSS_LAYER_ORDER } from '@boundui/contracts/literals';
import {
  BOUND_MOTION_DURATIONS,
  BOUND_MOTION_EASINGS,
  BOUND_MOTION_SPRINGS,
  evaluateMotionGuardrails as motionEvaluateMotionGuardrails,
  remediateSpring as motionRemediateSpring,
  resolveMotionForElement as motionResolveMotionForElement,
  selectMotionTransition as motionSelectMotionTransition,
  solveSpring as motionSolveSpring,
} from '@boundui/tokens/motion';
import {
  evaluateMotionGuardrails,
  remediateSpring,
  resolveMotionForElement,
  selectMotionTransition,
  solveSpring,
} from '@boundui/tokens/motion-solver';
import {
  Field,
  Input,
  LinkButton,
  ThemeProvider,
  setContrastPreference as uiSetContrastPreference,
  setMotionPreference as uiSetMotionPreference,
  setThemePreference as uiSetThemePreference,
  useContrastPreference as uiUseContrastPreference,
  useMotionPreference as uiUseMotionPreference,
  useResolvedColorScheme as uiUseResolvedColorScheme,
  useResolvedContrast as uiUseResolvedContrast,
  useResolvedMotion as uiUseResolvedMotion,
  useResolvedTheme as uiUseResolvedTheme,
  useThemePreference as uiUseThemePreference,
  type BoundLinkRenderProps,
} from '@boundui/ui';
import {
  setContrastPreference,
  setDensity,
  setMotionPreference,
  setThemePreference,
  useContrastPreference,
  useDensity,
  useMotionPreference,
  useResolvedColorScheme,
  useResolvedContrast,
  useResolvedMotion,
  useResolvedTheme,
  useThemePreference,
} from '@boundui/ui/theme';
import {
  CONTRAST_STORAGE_KEY,
  DENSITY_STORAGE_KEY,
  MOTION_STORAGE_KEY,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
} from '@boundui/ui/theme-script';
import { extractInlineHashes, sha256Csp } from './csp-hash.mjs';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const TOKENS_PKG_DIR = path.join(REPO_ROOT, 'packages', 'tokens');
const UI_PKG_DIR = path.join(REPO_ROOT, 'packages', 'ui');
const EXAMPLES_DIR = path.join(REPO_ROOT, 'examples');
const CANONICAL_BREAKPOINTS = Object.values(BREAKPOINTS);
const EXPECTED_LAYER_ORDER = CSS_LAYER_ORDER.replace(/^@layer\s+|;$/g, '')
  .split(',')
  .map((layer) => layer.trim());
const PINNED_THEME_INIT_CSP_HASH = "'sha256-lH+w9zezmoyeM3geMjqxaTM+ULJRARWsTao3QHtnRmY='";

interface ThemeColorHexes {
  readonly light: string;
  readonly dark: string;
  readonly 'light-contrast': string;
  readonly 'dark-contrast': string;
}

function readSurfaceSubtleHexes(): ThemeColorHexes {
  const manifestPath = path.join(TOKENS_PKG_DIR, 'dist', 'tokens.manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    tokens: { name: string; hexPreview?: ThemeColorHexes }[];
  };
  const subtle = manifest.tokens.find((token) => token.name === '--bound-surface-subtle');
  if (!subtle?.hexPreview) {
    throw new Error('Expected --bound-surface-subtle hexPreview in tokens.manifest.json.');
  }
  return subtle.hexPreview;
}

const THEME_COLOR_HEXES = readSurfaceSubtleHexes();

/** Computes CSS Cascade Level 5 first-seen layer order across statements and layer blocks. */
function effectiveLayerOrder(root: postcss.Root): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const node of root.nodes) {
    if (node.type !== 'atrule' || node.name.toLowerCase() !== 'layer') continue;
    const names = node.nodes
      ? [node.params.trim()]
      : node.params.split(',').map((part) => part.trim());
    for (const name of names) {
      if (name && !seen.has(name)) {
        seen.add(name);
        order.push(name);
      }
    }
  }
  return order;
}

function collectExportTargets(entry: unknown, out: string[] = []): string[] {
  if (typeof entry === 'string') {
    out.push(entry);
    return out;
  }
  if (entry && typeof entry === 'object') {
    for (const value of Object.values(entry)) {
      collectExportTargets(value, out);
    }
  }
  return out;
}

function readPackageExports(pkgDir: string): Record<string, unknown> {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')) as {
    exports?: Record<string, unknown>;
  };
  if (!pkgJson.exports || typeof pkgJson.exports !== 'object') {
    throw new Error(`Expected package.json exports map in ${pkgDir}.`);
  }
  return pkgJson.exports;
}

function isBareSpecifier(id: string): boolean {
  if (
    id.startsWith('.') ||
    id.startsWith('/') ||
    id.startsWith('\\') ||
    id.startsWith('\0') ||
    id.startsWith('virtual:') ||
    id.startsWith('node:') ||
    /^[A-Za-z]:[\\/]/.test(id)
  ) {
    return false;
  }
  return true;
}

function normalizePathForCompare(target: string): string {
  let resolved = path.resolve(target);
  try {
    resolved = fs.realpathSync.native(resolved);
  } catch {
    // Non-existent virtual or unsaved paths keep their resolved form.
  }
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isInsideDir(dir: string, filePath: string): boolean {
  const cleanPath = filePath.split('?')[0] ?? filePath;
  const rel = path.relative(normalizePathForCompare(dir), normalizePathForCompare(cleanPath));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Resolves bare imports originating in the temporary external consumer directory against the
 * workspace root so Vite uses real package.json export maps without symlinking node_modules.
 */
function resolveWorkspacePackagesPlugin(consumerDir: string): Plugin {
  const workspaceAnchor = path.join(REPO_ROOT, 'package.json');
  return {
    name: 'resolve-workspace-packages',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !isBareSpecifier(source) || !isInsideDir(consumerDir, importer)) {
        return null;
      }
      return this.resolve(source, workspaceAnchor, { ...options, skipSelf: true });
    },
  };
}

function injectBoundThemeHeadPlugin(): Plugin {
  return {
    name: 'inject-bound-theme-head',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: {
            name: 'theme-color',
            content: THEME_COLOR_HEXES.light,
            'data-light': THEME_COLOR_HEXES.light,
            'data-dark': THEME_COLOR_HEXES.dark,
            'data-light-contrast': THEME_COLOR_HEXES['light-contrast'],
            'data-dark-contrast': THEME_COLOR_HEXES['dark-contrast'],
          },
          injectTo: 'head-prepend',
        },
        {
          tag: 'script',
          children: THEME_INIT_SCRIPT,
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

const CONSUMER_INDEX_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Bound Consumer Smoke</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

const CONSUMER_STYLES_CSS = `@import '@boundui/tokens/tokens.css';
@import '@boundui/ui/base.css';
@import '@boundui/ui/styles.css';

@layer bound.app {
  .consumer-shell {
    max-inline-size: var(--bound-measure-page);
    margin-inline: auto;
    padding-inline: var(--bound-space-4);
    padding-block: var(--bound-space-6);
    display: grid;
    gap: var(--bound-stack-gap);
  }

  @media (width < 64rem) {
    .consumer-shell {
      padding-inline: var(--bound-space-3);
    }
  }
}
`;

const CONSUMER_APP_TSX = `import {
  BOUND_MOTION_SPRINGS,
  resolveMotionForElement,
  selectMotionTransition,
} from '@boundui/tokens/motion';
import {
  Button,
  Dialog,
  Drawer,
  Field,
  Input,
  LinkButton,
  ThemeProvider,
  type BoundLinkRenderProps,
} from '@boundui/ui';
import {
  setContrastPreference,
  setDensity,
  setMotionPreference,
  setThemePreference,
  useContrastPreference,
  useDensity,
  useMotionPreference,
  useResolvedColorScheme,
  useResolvedContrast,
  useResolvedMotion,
  useResolvedTheme,
  useThemePreference,
} from '@boundui/ui/theme';

function RouterLink({
  href,
  className,
  target,
  rel,
  'aria-current': ariaCurrent,
  'aria-label': ariaLabel,
  children,
}: BoundLinkRenderProps) {
  return (
    <a
      href={href}
      className={className}
      target={target}
      rel={rel}
      aria-current={ariaCurrent}
      aria-label={ariaLabel}
      data-router-link="consumer"
    >
      {children}
    </a>
  );
}

function Controls() {
  const preference = useThemePreference();
  const contrastPref = useContrastPreference();
  const motionPref = useMotionPreference();
  const scheme = useResolvedColorScheme();
  const contrast = useResolvedContrast();
  const resolved = useResolvedTheme();
  const density = useDensity();
  const motion = useResolvedMotion();
  const motionConfig = resolveMotionForElement();
  const springTransition = selectMotionTransition(BOUND_MOTION_SPRINGS.spring);

  return (
    <main
      className="consumer-shell bound-prose"
      data-pref={preference}
      data-contrast-pref={contrastPref}
      data-motion-pref={motionPref}
      data-resolved={resolved}
      data-motion-source={motionConfig.source}
      data-spring-ms={springTransition.waapi.duration}
    >
      <h1>Consumer smoke</h1>
      <p>
        Active preference: {preference}, contrast: {contrast}, resolved: {resolved}, density:{' '}
        {density}, motion: {motion}.
      </p>
      <div>
        <Button
          variant="primary"
          onClick={() => setThemePreference(scheme === 'dark' ? 'light' : 'dark')}
        >
          Toggle theme
        </Button>
        <Button
          variant={contrast === 'high' ? 'primary' : 'secondary'}
          ariaPressed={contrast === 'high'}
          onClick={() => setContrastPreference(contrast === 'high' ? 'standard' : 'high')}
        >
          High contrast
        </Button>
        <Button
          variant="secondary"
          onClick={() => setDensity(density === 'compact' ? 'comfortable' : 'compact')}
        >
          Toggle density
        </Button>
        <Button
          variant="secondary"
          onClick={() => setMotionPreference(motion === 'reduced' ? 'full' : 'reduced')}
        >
          Toggle motion
        </Button>
      </div>
      <LinkButton href="/settings">Settings</LinkButton>
      <LinkButton href="https://example.com" external>
        Docs
      </LinkButton>
      <Field required>
        <Input label="Work email" type="email" />
      </Field>
      <Drawer side="end" title="Navigation" trigger="Open drawer">
        <p>Drawer body</p>
      </Drawer>
      <Dialog title="Confirm changes" description="Review before saving." trigger="Open dialog">
        <p>Dialog body</p>
      </Dialog>
    </main>
  );
}

export function App() {
  return (
    <ThemeProvider dir="rtl" linkComponent={RouterLink}>
      <Controls />
    </ThemeProvider>
  );
}
`;

const CONSUMER_MAIN_TSX = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
`;

function writeConsumerApp(dir: string): void {
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), CONSUMER_INDEX_HTML, 'utf8');
  fs.writeFileSync(path.join(dir, 'src', 'styles.css'), CONSUMER_STYLES_CSS, 'utf8');
  fs.writeFileSync(path.join(dir, 'src', 'App.tsx'), CONSUMER_APP_TSX, 'utf8');
  fs.writeFileSync(path.join(dir, 'src', 'main.tsx'), CONSUMER_MAIN_TSX, 'utf8');
}

function readAssetsByExt(assetsDir: string, ext: string): string[] {
  if (!fs.existsSync(assetsDir)) return [];
  return fs
    .readdirSync(assetsDir)
    .filter((name) => name.endsWith(ext))
    .sort()
    .map((name) => fs.readFileSync(path.join(assetsDir, name), 'utf8'));
}

function CustomSsrLink({
  href,
  className,
  target,
  rel,
  'aria-current': ariaCurrent,
  'aria-label': ariaLabel,
  children,
}: BoundLinkRenderProps) {
  return createElement(
    'a',
    {
      href,
      className,
      target,
      rel,
      'aria-current': ariaCurrent,
      'aria-label': ariaLabel,
      'data-router-link': 'ssr-custom',
    },
    children,
  );
}

function ThemeSsrProbe() {
  const preference = useThemePreference();
  const contrastPreference = useContrastPreference();
  const motionPreference = useMotionPreference();
  const scheme = useResolvedColorScheme();
  const contrast = useResolvedContrast();
  const resolved = useResolvedTheme();
  const density = useDensity();
  const motion = useResolvedMotion();
  return createElement('span', {
    'data-theme-pref': preference,
    'data-contrast-pref': contrastPreference,
    'data-motion-pref': motionPreference,
    'data-color-scheme': scheme,
    'data-contrast-resolved': contrast,
    'data-theme-resolved': resolved,
    'data-theme-density': density,
    'data-motion-resolved': motion,
  });
}

describe('package export map integrity', () => {
  it('resolves every declared export target in @boundui/tokens and @boundui/ui on disk', () => {
    const tokensExports = readPackageExports(TOKENS_PKG_DIR);
    const uiExports = readPackageExports(UI_PKG_DIR);

    for (const key of [
      '.',
      './motion',
      './motion-solver',
      './tokens.css',
      './tokens.unlayered.css',
      './manifest',
      './dtcg',
      './token-usage',
    ]) {
      expect(Object.hasOwn(tokensExports, key), `@boundui/tokens exports ${key}`).toBe(true);
    }

    for (const key of [
      '.',
      './theme',
      './theme-script',
      './styles.css',
      './styles.unlayered.css',
      './base.css',
      './base.unlayered.css',
    ]) {
      expect(Object.hasOwn(uiExports, key), `@boundui/ui exports ${key}`).toBe(true);
    }

    for (const [pkgName, pkgDir, exportsMap] of [
      ['@boundui/tokens', TOKENS_PKG_DIR, tokensExports],
      ['@boundui/ui', UI_PKG_DIR, uiExports],
    ] as const) {
      for (const [subpath, entry] of Object.entries(exportsMap)) {
        const targets = collectExportTargets(entry);
        expect(targets.length, `${pkgName} ${subpath} targets`).toBeGreaterThan(0);
        for (const target of targets) {
          const full = path.resolve(pkgDir, target);
          expect(
            fs.existsSync(full),
            `Missing export target ${pkgName} ${subpath} -> ${target}`,
          ).toBe(true);
          expect(
            fs.statSync(full).size,
            `Empty export target ${pkgName} ${subpath}`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps @boundui/ui/theme-script server-safe and shares one theme store across @boundui/ui and @boundui/ui/theme', () => {
    const requireFromWorkspace = createRequire(path.join(REPO_ROOT, 'package.json'));
    const resolvedThemeScript = fs.realpathSync(
      requireFromWorkspace.resolve('@boundui/ui/theme-script'),
    );
    expect(resolvedThemeScript).toBe(
      fs.realpathSync(path.join(UI_PKG_DIR, 'dist', 'theme-script.js')),
    );

    const themeScriptSource = fs.readFileSync(resolvedThemeScript, 'utf8');
    expect(themeScriptSource).not.toMatch(/['"]use client['"]/);
    expect(themeScriptSource).not.toMatch(/\breact\b/i);
    expect(themeScriptSource).not.toMatch(/^\s*import\s/m);
    expect(THEME_INIT_SCRIPT).not.toContain('\n');
    expect(THEME_STORAGE_KEY).toBe('bound-theme');
    expect(CONTRAST_STORAGE_KEY).toBe('bound-contrast');
    expect(DENSITY_STORAGE_KEY).toBe('bound-density');
    expect(MOTION_STORAGE_KEY).toBe('bound-motion');
    expect(THEME_INIT_SCRIPT).toContain(CONTRAST_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain(MOTION_STORAGE_KEY);

    const themeEntry = fs.readFileSync(path.join(UI_PKG_DIR, 'dist', 'theme.js'), 'utf8');
    const uiEntry = fs.readFileSync(path.join(UI_PKG_DIR, 'dist', 'index.js'), 'utf8');
    expect(themeEntry).toMatch(/^['"]use client['"];/);
    expect(uiEntry).toMatch(/^['"]use client['"];/);

    expect(uiUseThemePreference).toBe(useThemePreference);
    expect(uiSetThemePreference).toBe(setThemePreference);
    expect(uiUseContrastPreference).toBe(useContrastPreference);
    expect(uiSetContrastPreference).toBe(setContrastPreference);
    expect(uiUseMotionPreference).toBe(useMotionPreference);
    expect(uiSetMotionPreference).toBe(setMotionPreference);
    expect(uiUseResolvedColorScheme).toBe(useResolvedColorScheme);
    expect(uiUseResolvedContrast).toBe(useResolvedContrast);
    expect(uiUseResolvedMotion).toBe(useResolvedMotion);
    expect(uiUseResolvedTheme).toBe(useResolvedTheme);
  });

  it('resolves @boundui/tokens/motion and @boundui/tokens/motion-solver with solver, guardrails, and generated specs', () => {
    const requireFromWorkspace = createRequire(path.join(REPO_ROOT, 'package.json'));
    expect(fs.realpathSync(requireFromWorkspace.resolve('@boundui/tokens/motion'))).toBe(
      fs.realpathSync(path.join(TOKENS_PKG_DIR, 'dist', 'motion.js')),
    );
    expect(fs.realpathSync(requireFromWorkspace.resolve('@boundui/tokens/motion-solver'))).toBe(
      fs.realpathSync(path.join(TOKENS_PKG_DIR, 'dist', 'motion-solver.js')),
    );

    expect(motionSolveSpring).toBe(solveSpring);
    expect(motionEvaluateMotionGuardrails).toBe(evaluateMotionGuardrails);
    expect(motionRemediateSpring).toBe(remediateSpring);
    expect(motionResolveMotionForElement).toBe(resolveMotionForElement);
    expect(motionSelectMotionTransition).toBe(selectMotionTransition);

    expect(BOUND_MOTION_SPRINGS.spring.full.settlingMs).toBe(330);
    expect(BOUND_MOTION_SPRINGS['spring-snappy'].full.settlingMs).toBe(280);
    expect(BOUND_MOTION_SPRINGS.spring.reduced.durationMs).toBe(0);
    expect(BOUND_MOTION_DURATIONS.crossfade).toMatchObject({
      fullMs: 120,
      reducedMs: 100,
      noneMs: 0,
    });
    expect(BOUND_MOTION_DURATIONS.spinner).toMatchObject({
      fullMs: 700,
      reducedMs: 2000,
      noneMs: 0,
    });
    expect(BOUND_MOTION_EASINGS.exit.full).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
    expect(BOUND_MOTION_EASINGS.spring.full).toMatch(/^linear\(0, .+, 1\)$/);

    const report = evaluateMotionGuardrails(
      {
        stiffness: BOUND_MOTION_SPRINGS.spring.full.stiffness,
        damping: BOUND_MOTION_SPRINGS.spring.full.damping,
        mass: BOUND_MOTION_SPRINGS.spring.full.mass,
      },
      BOUND_MOTION_DURATIONS.stagger.fullMs,
    );
    expect(report.passed).toBe(true);

    const remediated = remediateSpring({ stiffness: 420, damping: 11, mass: 1 }, 120);
    expect(remediated.changed).toBe(true);
    expect(evaluateMotionGuardrails(remediated.params, remediated.staggerMs).passed).toBe(true);

    expect(resolveMotionForElement()).toEqual({
      mode: 'full',
      enabled: true,
      reduced: false,
      source: 'default',
    });
    expect(selectMotionTransition(BOUND_MOTION_SPRINGS.spring).waapi.duration).toBe(330);
  });

  it('parses all unlayered CSS exports cleanly with zero @layer at-rules', () => {
    const unlayeredFiles = [
      path.join(TOKENS_PKG_DIR, 'dist', 'tokens.unlayered.css'),
      path.join(UI_PKG_DIR, 'dist', 'base.unlayered.css'),
      path.join(UI_PKG_DIR, 'dist', 'styles.unlayered.css'),
    ];
    for (const file of unlayeredFiles) {
      const css = fs.readFileSync(file, 'utf8');
      const root = postcss.parse(css, { from: file });
      const layerAtRules: string[] = [];
      root.walkAtRules('layer', (rule) => {
        layerAtRules.push(rule.params);
      });
      expect(layerAtRules, `${path.basename(file)} should have no @layer rules`).toEqual([]);
    }
  });
});

describe('workspace-resolved Vite 8 + React 19 consumer build', () => {
  let consumerDir = '';
  let distDir = '';

  beforeAll(async () => {
    consumerDir = fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), 'bound-consumer-smoke-')),
    );
    distDir = path.join(consumerDir, 'dist');
    writeConsumerApp(consumerDir);

    const requireFromWorkspace = createRequire(path.join(REPO_ROOT, 'package.json'));

    await build({
      root: consumerDir,
      configFile: false,
      logLevel: 'silent',
      resolve: {
        alias: [
          {
            // Vite's postcss-import resolver skips Rollup plugin resolveId hooks, so map @boundui CSS
            // specifiers through Node's real package.json exports resolver anchored at repo root.
            find: /^@boundui\/.+\.css$/,
            replacement: '$&',
            customResolver(source) {
              return requireFromWorkspace.resolve(source);
            },
          },
        ],
      },
      plugins: [resolveWorkspacePackagesPlugin(consumerDir), react(), injectBoundThemeHeadPlugin()],
      build: {
        outDir: distDir,
        emptyOutDir: true,
      },
    });
  }, 60_000);

  afterAll(() => {
    if (consumerDir) {
      fs.rmSync(consumerDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('injects theme-color meta before THEME_INIT_SCRIPT with an exact SHA-256 CSP hash match', () => {
    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    const metaMatch = /<meta\b[^>]*name="theme-color"[^>]*>/i.exec(html);
    expect(metaMatch).not.toBeNull();
    const metaTag = metaMatch?.[0] ?? '';
    expect(metaTag).toContain(`content="${THEME_COLOR_HEXES.light}"`);
    expect(metaTag).toContain(`data-light="${THEME_COLOR_HEXES.light}"`);
    expect(metaTag).toContain(`data-dark="${THEME_COLOR_HEXES.dark}"`);
    expect(metaTag).toContain(`data-light-contrast="${THEME_COLOR_HEXES['light-contrast']}"`);
    expect(metaTag).toContain(`data-dark-contrast="${THEME_COLOR_HEXES['dark-contrast']}"`);

    const inlineScripts = [
      ...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi),
    ];
    expect(inlineScripts.length).toBeGreaterThanOrEqual(1);

    const themeScriptMatch = inlineScripts.find((match) =>
      (match[1] ?? '').includes(THEME_STORAGE_KEY),
    );
    expect(themeScriptMatch).toBeDefined();

    const metaIndex = metaMatch?.index ?? -1;
    const scriptIndex = themeScriptMatch?.index ?? -1;
    expect(metaIndex).toBeGreaterThanOrEqual(0);
    expect(scriptIndex).toBeGreaterThan(metaIndex);

    const injectedBody = themeScriptMatch?.[1] ?? '';
    expect(injectedBody).toBe(THEME_INIT_SCRIPT);

    expect(sha256Csp(THEME_INIT_SCRIPT)).toBe(PINNED_THEME_INIT_CSP_HASH);
    expect(sha256Csp(injectedBody)).toBe(PINNED_THEME_INIT_CSP_HASH);

    const { scriptHashes } = extractInlineHashes(html);
    expect(scriptHashes.has(PINNED_THEME_INIT_CSP_HASH)).toBe(true);
  });

  it('preserves cascade layers, base typography, app tokens, and [dir=rtl] without :lang() downleveling', () => {
    const cssChunks = readAssetsByExt(path.join(distDir, 'assets'), '.css');
    expect(cssChunks.length).toBeGreaterThanOrEqual(1);
    const builtCss = cssChunks.join('\n');

    const root = postcss.parse(builtCss);
    // Vite 8's LightningCSS minifier collapses redundant forward @layer statements when the
    // subsequent layer blocks already appear in order, so verify the spec first-seen layer order.
    expect(effectiveLayerOrder(root)).toEqual(EXPECTED_LAYER_ORDER);
    const unlayeredRules: string[] = [];
    root.walkRules((rule) => {
      let current: postcss.Node | undefined = rule.parent;
      let hasLayerAncestor = false;
      while (current) {
        if (
          current.type === 'atrule' &&
          (current as postcss.AtRule).name.toLowerCase() === 'layer'
        ) {
          hasLayerAncestor = true;
          break;
        }
        current = current.parent;
      }
      if (!hasLayerAncestor) unlayeredRules.push(rule.selector);
    });
    expect(unlayeredRules).toEqual([]);

    expect(builtCss).toContain('.bound-prose');
    expect(builtCss).toContain('--bound-type-h1-size');
    expect(builtCss).toContain('--bound-stack-gap');
    expect(builtCss).toContain('--bound-measure-page');
    expect(builtCss).toContain('.consumer-shell');
    expect(builtCss).toMatch(/@media\s*\([^)]*64rem[^)]*\)/);
    expect(builtCss).toMatch(/\[dir=(?:["'])?rtl(?:["'])?\]/);
    expect(builtCss).toContain('data-contrast');
    expect(builtCss).toMatch(/prefers-contrast:\s*more/);
    expect(builtCss).toContain('data-motion');
    expect(builtCss).toMatch(/prefers-reduced-motion:\s*reduce/);
    expect(builtCss).toContain('--bound-ease-spring');
    expect(builtCss).toContain('--bound-motion-enabled');
    expect(builtCss).toContain('--_bound-dir-sign');
    expect(builtCss).not.toMatch(/:lang\(/i);
  });

  it('bundles the consumer app without leaking zod, @babel/parser, or postcss into browser JS', () => {
    const jsChunks = readAssetsByExt(path.join(distDir, 'assets'), '.js');
    expect(jsChunks.length).toBeGreaterThanOrEqual(1);
    const builtJs = jsChunks.join('\n');

    expect(builtJs).toContain('data-router-link');
    expect(builtJs).toContain('Work email');
    expect(builtJs).not.toContain('$ZodError');
    expect(builtJs).not.toContain('ZodError');
    expect(builtJs).not.toContain('@babel/parser');
    expect(builtJs).not.toContain('CssSyntaxError');
  });
});

describe('multi-route Vite 8 tree-shaking across preserved @boundui/ui modules', () => {
  let multiDir = '';
  let multiDistDir = '';

  function traceHtmlJsClosure(htmlFile: string): { files: string[]; code: string; bytes: number } {
    const html = fs.readFileSync(path.join(multiDistDir, htmlFile), 'utf8');
    const assetsDir = path.join(multiDistDir, 'assets');
    const queue = [...html.matchAll(/\/assets\/([A-Za-z0-9._-]+\.js)/g)].map((m) => m[1] ?? '');
    const visited = new Set<string>();
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next || visited.has(next)) continue;
      const fullPath = path.join(assetsDir, next);
      if (!fs.existsSync(fullPath)) continue;
      visited.add(next);
      const code = fs.readFileSync(fullPath, 'utf8');
      for (const match of code.matchAll(/(?:from|import)\s*["']\.\/([A-Za-z0-9._-]+\.js)["']/g)) {
        const dep = match[1];
        if (dep && !visited.has(dep)) queue.push(dep);
      }
    }
    const files = [...visited].sort();
    const parts = files.map((file) => fs.readFileSync(path.join(assetsDir, file), 'utf8'));
    const code = parts.join('\n');
    return { files, code, bytes: Buffer.byteLength(code, 'utf8') };
  }

  beforeAll(async () => {
    multiDir = fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), 'bound-multi-route-smoke-')),
    );
    multiDistDir = path.join(multiDir, 'dist');
    fs.mkdirSync(path.join(multiDir, 'src'), { recursive: true });

    fs.writeFileSync(
      path.join(multiDir, 'docs.html'),
      '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/docs.tsx"></script></body></html>',
      'utf8',
    );
    fs.writeFileSync(
      path.join(multiDir, 'studio.html'),
      '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/studio.tsx"></script></body></html>',
      'utf8',
    );
    fs.writeFileSync(
      path.join(multiDir, 'src', 'docs.tsx'),
      `import { createRoot } from 'react-dom/client';
import { Button, ThemeProvider } from '@boundui/ui';

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <Button variant="primary">Read docs</Button>
  </ThemeProvider>,
);
`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(multiDir, 'src', 'studio.tsx'),
      `import { createRoot } from 'react-dom/client';
import {
  Accordion,
  Button,
  CheckboxGroup,
  Collapsible,
  Combobox,
  Menu,
  NumberField,
  RadioGroup,
  Select,
  Slider,
  ThemeProvider,
} from '@boundui/ui';

const OPTIONS = [{ value: 'a', label: 'Alpha' }];

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <Button>Run</Button>
    <Combobox label="Filter" options={OPTIONS} />
    <Select label="Mode" options={OPTIONS} />
    <Slider label="Spring" defaultValue={50} />
    <NumberField label="Count" defaultValue={1} />
    <Accordion items={[{ value: 'one', trigger: 'One', content: 'Body' }]} />
    <Collapsible trigger="Details">Body</Collapsible>
    <RadioGroup legend="Choice" options={OPTIONS} />
    <CheckboxGroup legend="Flags" options={OPTIONS} />
    <Menu trigger="Actions" items={[{ id: 'run', label: 'Run', onSelect: () => {} }]} />
  </ThemeProvider>,
);
`,
      'utf8',
    );

    await build({
      root: multiDir,
      configFile: false,
      logLevel: 'silent',
      plugins: [resolveWorkspacePackagesPlugin(multiDir), react()],
      build: {
        outDir: multiDistDir,
        emptyOutDir: true,
        rollupOptions: {
          input: {
            docs: path.join(multiDir, 'docs.html'),
            studio: path.join(multiDir, 'studio.html'),
          },
        },
      },
    });
  }, 60_000);

  afterAll(() => {
    if (multiDir) {
      fs.rmSync(multiDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });

  it('keeps heavy sibling-route primitives out of the lean docs route bundle', () => {
    const docs = traceHtmlJsClosure('docs.html');
    const studio = traceHtmlJsClosure('studio.html');

    expect(docs.files.length).toBeGreaterThan(0);
    expect(docs.code).toContain('Read docs');
    expect(studio.code).toContain('Actions');

    // Heavy studio-only components and their Base UI primitives must never leak into docs chunks.
    // Check component-specific markers (avoiding bare "combobox", which Base UI 1.10 checks as an
    // ARIA role inside shared focus-visibility helpers) and prove studio.html actually emits them.
    for (const studioOnlyMarker of ['comboboxroot', 'no matches']) {
      expect(
        studio.code.toLowerCase(),
        `studio.html JS closure should contain "${studioOnlyMarker}"`,
      ).toContain(studioOnlyMarker);
      expect(
        docs.code.toLowerCase(),
        `docs.html JS closure should not contain "${studioOnlyMarker}"`,
      ).not.toContain(studioOnlyMarker);
    }

    for (const leakedMarker of [
      'data-combobox',
      'number-field',
      'slider',
      'accordion',
      'collapsible',
      'checkbox-group',
      'radio-group',
    ]) {
      expect(
        docs.code.toLowerCase(),
        `docs.html JS closure should not contain "${leakedMarker}"`,
      ).not.toContain(leakedMarker);
    }

    expect(studio.bytes - docs.bytes).toBeGreaterThan(100_000);
  });
});

describe('Node SSR smoke check (react-dom/server)', () => {
  it('renders RTL ThemeProvider, custom router links, external native anchors, and Field/Input without browser globals', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');

    expect(() => {
      setThemePreference('dark');
      setContrastPreference('high');
      setDensity('compact');
      setMotionPreference('reduced');
    }).not.toThrow();

    const html = renderToString(
      createElement(ThemeProvider, {
        theme: 'dark',
        contrast: 'high',
        motion: 'reduced',
        dir: 'rtl',
        linkComponent: CustomSsrLink,
        children: createElement(
          'main',
          { className: 'bound-prose' },
          createElement(ThemeSsrProbe),
          createElement(LinkButton, { href: '/settings', children: 'Settings' }),
          createElement(LinkButton, {
            href: 'https://example.com',
            external: true,
            children: 'Docs',
          }),
          createElement(Field, {
            required: true,
            children: createElement(Input, { label: 'Work email' }),
          }),
        ),
      }),
    );

    expect(html).toContain('data-theme="dark"');
    expect(html).toContain('data-contrast="high"');
    expect(html).toContain('data-motion="reduced"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('class="bound-prose"');
    expect(html).toContain('data-theme-pref="system"');
    expect(html).toContain('data-contrast-pref="system"');
    expect(html).toContain('data-motion-pref="system"');
    expect(html).toContain('data-color-scheme="light"');
    expect(html).toContain('data-contrast-resolved="standard"');
    expect(html).toContain('data-theme-resolved="light"');
    expect(html).toContain('data-theme-density="comfortable"');
    expect(html).toContain('data-motion-resolved="full"');

    const anchors = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? [];
    const internalAnchor = anchors.find((tag) => tag.includes('href="/settings"'));
    const externalAnchor = anchors.find((tag) => tag.includes('href="https://example.com"'));

    expect(internalAnchor).toBeDefined();
    expect(internalAnchor).toContain('data-router-link="ssr-custom"');
    expect(internalAnchor).toContain('Settings');

    expect(externalAnchor).toBeDefined();
    expect(externalAnchor).not.toContain('data-router-link');
    expect(externalAnchor).toContain('Docs');

    expect(html).toContain('Work email');
    expect(html).toMatch(/<input\b[^>]*required/);
  });
});

describe('CSS starter examples', () => {
  const appCssPath = path.join(EXAMPLES_DIR, 'app.css');
  const tailwindCssPath = path.join(EXAMPLES_DIR, 'tailwind-v4.css');

  it('parses examples/app.css cleanly with the cascade layer order, imports, and canonical breakpoint', () => {
    expect(fs.existsSync(appCssPath), 'examples/app.css should exist').toBe(true);
    const css = fs.readFileSync(appCssPath, 'utf8');
    const root = postcss.parse(css, { from: appCssPath });

    let hasLayerOrderStatement = false;
    let hasAppLayerBlock = false;
    root.walkAtRules('layer', (rule) => {
      if (!rule.nodes) hasLayerOrderStatement = true;
      else if (rule.params.trim() === 'bound.app') hasAppLayerBlock = true;
    });

    expect(hasLayerOrderStatement).toBe(true);
    expect(effectiveLayerOrder(root)).toEqual(EXPECTED_LAYER_ORDER);
    expect(hasAppLayerBlock).toBe(true);
    expect(css).toContain('@boundui/tokens/tokens.css');
    expect(css).toContain('@boundui/ui/base.css');
    expect(css).toContain('@boundui/ui/styles.css');

    const widthTokens: string[] = [];
    root.walkAtRules('media', (rule) => {
      for (const match of rule.params.matchAll(/\b\d+(?:\.\d+)?(?:rem|px|em)\b/g)) {
        widthTokens.push(match[0]);
      }
    });
    expect(widthTokens.length).toBeGreaterThanOrEqual(1);
    for (const token of widthTokens) {
      expect(CANONICAL_BREAKPOINTS).toContain(token);
    }
  });

  it('parses examples/tailwind-v4.css cleanly with the Tailwind v4 layer declaration and canonical breakpoints', () => {
    expect(fs.existsSync(tailwindCssPath), 'examples/tailwind-v4.css should exist').toBe(true);
    const css = fs.readFileSync(tailwindCssPath, 'utf8');
    const root = postcss.parse(css, { from: tailwindCssPath });

    const layerOrders: string[] = [];
    root.walkAtRules('layer', (rule) => {
      if (!rule.nodes) layerOrders.push(rule.params);
    });

    expect(layerOrders.length).toBeGreaterThanOrEqual(1);
    expect(layerOrders.some((params) => /\butilities\b/.test(params))).toBe(true);
    expect(css).toContain('@boundui/tokens/tokens.css');
    expect(css).toContain('@boundui/ui/base.css');
    expect(css).toContain('@boundui/ui/styles.css');
    for (const breakpoint of CANONICAL_BREAKPOINTS) {
      expect(css, `examples/tailwind-v4.css should include ${breakpoint}`).toContain(breakpoint);
    }
    expect(css).toContain('--breakpoint-2xl: initial');
    expect(css).toContain('@theme inline');
    expect(css).toContain('--ease-spring: var(--bound-ease-spring)');
    expect(css).toContain('--default-transition-duration: var(--bound-duration-fast)');
  });
});
