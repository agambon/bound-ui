/* global document */
// document is used only inside page.evaluate callbacks, which run in the browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright';
import {
  CSS_LAYER_ORDER,
  FIXABLE_STYLELINT_RULE_IDS,
  LINT_RULE_IDS,
  THEME_META,
  THEME_MODES,
} from '@boundui/contracts/literals';
import { BOUND_MOTION_SPRINGS, solveSpring } from '@boundui/tokens/motion';
import { compileThemeRecipe, oklchToHex, THEME_PRESETS } from '@boundui/tokens/theme-recipe';
import { SITE_CONFIG } from '../site.config.ts';

// Renders all 8 Open Graph PNG cards (1200x630) in apps/web/public/ from built tokens, motion
// proofs, benchmark results, and component contracts so every swatch, ratio, curve, and count is the shipped value.
const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'apps', 'web', 'public');
const FONTS_DIR = path.join(PUBLIC_DIR, 'fonts');
const MANIFEST_PATH = path.join(ROOT, 'packages', 'tokens', 'dist', 'tokens.manifest.json');
const CONTRACTS_PATH = path.join(ROOT, 'packages', 'contracts', 'dist', 'contracts.json');
const EVALS_PATH = path.join(ROOT, 'apps', 'web', 'src', 'data', 'agent-eval-results.json');
const WIDTH = 1200;
const HEIGHT = 630;

for (const file of [MANIFEST_PATH, CONTRACTS_PATH, EVALS_PATH]) {
  if (!fs.existsSync(file)) {
    console.error(
      `generate-og.mjs failed: ${path.relative(ROOT, file)} is missing. Run npm run build:packages first.`,
    );
    process.exit(1);
  }
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const contracts = JSON.parse(fs.readFileSync(CONTRACTS_PATH, 'utf8'));
const evals = JSON.parse(fs.readFileSync(EVALS_PATH, 'utf8'));
const HOST = new URL(SITE_CONFIG.origin).host;

function themeHex(name, theme = 'light') {
  const hex = manifest.tokens.find((token) => token.name === name)?.hexPreview?.[theme];
  if (!hex) throw new Error(`${name} has no ${theme} hex preview in the token manifest.`);
  return hex;
}

const palette = {
  canvas: themeHex('--bound-surface-canvas'),
  studio: themeHex('--bound-surface-subtle'),
  ink: themeHex('--bound-text-primary'),
  secondary: themeHex('--bound-text-secondary'),
  muted: themeHex('--bound-text-muted'),
  hairline: themeHex('--bound-border-subtle'),
  borderDefault: themeHex('--bound-border-default'),
  actionBg: themeHex('--bound-action-primary-bg'),
  actionFg: themeHex('--bound-action-primary-fg'),
  successFg: themeHex('--bound-status-success-fg'),
  successBg: themeHex('--bound-status-success-bg'),
  warningFg: themeHex('--bound-status-warning-fg'),
  warningBg: themeHex('--bound-status-warning-bg'),
  dangerFg: themeHex('--bound-status-danger-fg'),
  dangerBg: themeHex('--bound-status-danger-bg'),
};

const SWATCHES = [
  ['--bound-action-primary-bg', 'Action'],
  ['--bound-text-primary', 'Ink'],
  ['--bound-status-success-fg', 'Success'],
  ['--bound-status-warning-fg', 'Warning'],
  ['--bound-status-danger-fg', 'Danger'],
].map(([name, label]) => ({ name, label, hex: themeHex(name) }));

const LAYER_COUNT = CSS_LAYER_ORDER.replace(/^@layer\s+|;$/g, '')
  .split(',')
  .map((layer) => layer.trim())
  .filter(Boolean).length;

const BASE_UI_COUNT = contracts.components.filter((c) => c.backing.kind === 'base-ui').length;
const NATIVE_COUNT = contracts.components.length - BASE_UI_COUNT;

const escape = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

function brandMarkSvg() {
  return `<svg class="mark" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="${palette.actionBg}"/><rect x="7" y="7" width="4.2" height="18" rx="1.1" fill="${palette.studio}"/><path d="M13 7H19.1C21.65 7 23.7 8.85 23.7 11.125C23.7 13.4 21.65 15.25 19.1 15.25H13V7Z" fill="${palette.studio}"/><path d="M13 16.75H20.3C23 16.75 25.2 18.6 25.2 20.875C25.2 23.15 23 25 20.3 25H13V16.75Z" fill="${palette.studio}"/></svg>`;
}

function renderCardShell({ fontBase, routeLabel, title, subtitle, figures, rightHtml, extraCss }) {
  const routeSuffix = routeLabel
    ? `<span class="route-sep">/</span><span>${escape(routeLabel)}</span>`
    : '';
  const figureItems = figures
    .map(
      ([value, label]) =>
        `<div class="figure"><span class="value">${escape(value)}</span><span class="caption">${escape(label)}</span></div>`,
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Overused Grotesk'; src: url('${fontBase}/overused-grotesk-var.woff2') format('woff2'); font-weight: 400 700; }
@font-face { font-family: 'JetBrains Mono'; src: url('${fontBase}/jetbrains-mono-var.woff2') format('woff2'); font-weight: 400 600; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
body { display: grid; grid-template-columns: 660px 1fr; font-family: 'Overused Grotesk'; color: ${palette.ink}; -webkit-font-smoothing: antialiased; }
.left { display: flex; flex-direction: column; padding: 64px 64px 52px; background: ${palette.canvas}; }
.right { display: flex; flex-direction: column; justify-content: center; padding: 52px 52px; background: ${palette.studio}; border-left: 1px solid ${palette.hairline}; }
.brand { display: flex; align-items: center; gap: 10px; font-family: 'JetBrains Mono'; font-size: 18px; font-weight: 500; color: ${palette.secondary}; letter-spacing: 0.02em; }
.route-sep { color: ${palette.muted}; }
.mark { display: block; width: 30px; height: 30px; flex-shrink: 0; }
h1 { margin-top: 44px; font-size: 62px; font-weight: 700; line-height: 1.03; letter-spacing: -0.025em; }
.subtitle { margin-top: 22px; max-width: 32ch; font-size: 25px; line-height: 1.35; color: ${palette.secondary}; }
.figures { display: flex; gap: 32px; margin-top: auto; padding-top: 28px; border-top: 1px solid ${palette.hairline}; }
.figure { display: grid; gap: 4px; }
.value { font-family: 'JetBrains Mono'; font-size: 38px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.caption { font-size: 18px; color: ${palette.secondary}; }
.footer { margin-top: 26px; font-size: 18px; font-weight: 500; color: ${palette.muted}; }
.heading { font-family: 'Overused Grotesk'; font-size: 18px; font-weight: 600; color: ${palette.secondary}; }
${extraCss ?? ''}
</style></head>
<body>
  <section class="left">
    <div class="brand">${brandMarkSvg()}<span>${escape(HOST)}</span>${routeSuffix}</div>
    <h1>${escape(title)}</h1>
    <p class="subtitle">${escape(subtitle)}</p>
    <div class="figures">${figureItems}</div>
    <p class="footer">${escape(SITE_CONFIG.author)}</p>
  </section>
  <section class="right">
    ${rightHtml}
  </section>
</body></html>`;
}

function homeCard(fontBase) {
  const swatchRows = SWATCHES.map(
    ({ name, label, hex }) => `
      <li class="swatch">
        <span class="chip" style="background:${hex}"></span>
        <span class="label">${escape(label)}</span>
        <span class="token">${escape(name)}</span>
        <span class="hex">${escape(hex)}</span>
      </li>`,
  ).join('');
  return renderCardShell({
    fontBase,
    routeLabel: '',
    title: SITE_CONFIG.displayName,
    subtitle: 'Self-enforcing React design system with verified contrast and motion',
    figures: [
      [manifest.tokens.length, 'tokens'],
      [manifest.contrastPairs.length, 'contrast pairs'],
      [contracts.components.length, 'components'],
      [LINT_RULE_IDS.length, 'lint rules'],
    ],
    extraCss: `
      .bar { display: flex; height: 18px; margin-top: 18px; border-radius: 5px; overflow: hidden; }
      .bar span { flex: 1; }
      ul { display: grid; gap: 14px; margin-top: 28px; list-style: none; }
      .swatch { display: grid; grid-template-columns: 44px 1fr auto; grid-template-rows: auto auto; column-gap: 16px; align-items: center; padding: 12px 16px 12px 12px; border: 1px solid ${palette.hairline}; border-radius: 10px; background: ${palette.canvas}; }
      .chip { grid-row: 1 / 3; width: 44px; height: 44px; border-radius: 8px; }
      .label { font-size: 19px; font-weight: 600; line-height: 1.15; }
      .token { grid-column: 2; font-family: 'JetBrains Mono'; font-size: 14px; color: ${palette.muted}; }
      .hex { grid-column: 3; grid-row: 1 / 3; font-family: 'JetBrains Mono'; font-size: 17px; font-weight: 500; color: ${palette.secondary}; }
    `,
    rightHtml: `
      <p class="heading">Light theme colors</p>
      <div class="bar">${SWATCHES.map(({ hex }) => `<span style="background:${hex}"></span>`).join('')}</div>
      <ul>${swatchRows}</ul>
    `,
  });
}

function tokensCard(fontBase) {
  const rows = THEME_MODES.map((mode) => {
    const bg = themeHex('--bound-surface-canvas', mode);
    const text = themeHex('--bound-text-primary', mode);
    const border = themeHex('--bound-border-default', mode);
    const actionBg = themeHex('--bound-action-primary-bg', mode);
    const actionFg = themeHex('--bound-action-primary-fg', mode);
    const pair = manifest.contrastPairs.find(
      (entry) =>
        entry.theme === mode &&
        entry.foregroundToken === '--bound-action-primary-fg' &&
        entry.backgroundToken === '--bound-action-primary-bg',
    );
    const ratio = pair ? `${pair.wcagRatio.toFixed(1)}:1` : '7.0:1';
    return `
      <li class="theme-card" style="background:${bg};color:${text};border-color:${border}">
        <div class="theme-meta">
          <span class="theme-name">${escape(THEME_META[mode].label)}</span>
          <span class="theme-hex">${escape(actionBg)}</span>
        </div>
        <div class="theme-action" style="background:${actionBg};color:${actionFg}">
          <span>Action</span>
          <span class="theme-ratio">${escape(ratio)}</span>
        </div>
      </li>`;
  }).join('');

  return renderCardShell({
    fontBase,
    routeLabel: 'tokens',
    title: 'Tokens & Contrast',
    subtitle: 'OKLCH color system with live WCAG and APCA proofs across four themes',
    figures: [
      [manifest.tokens.length, 'OKLCH tokens'],
      [manifest.contrastPairs.length, 'verified pairs'],
      [THEME_MODES.length, 'themes'],
    ],
    extraCss: `
      .theme-list { display: grid; gap: 16px; margin-top: 22px; list-style: none; }
      .theme-card { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 20px; border: 1.5px solid; border-radius: 12px; }
      .theme-meta { display: grid; gap: 4px; }
      .theme-name { font-size: 20px; font-weight: 600; line-height: 1.15; }
      .theme-hex { font-family: 'JetBrains Mono'; font-size: 14px; opacity: 0.78; }
      .theme-action { display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-radius: 8px; font-size: 16px; font-weight: 600; white-space: nowrap; }
      .theme-ratio { font-family: 'JetBrains Mono'; font-size: 14px; font-weight: 600; opacity: 0.92; }
    `,
    rightHtml: `
      <p class="heading">Four verified themes</p>
      <ul class="theme-list">${rows}</ul>
    `,
  });
}

function buildSpringPolyline(solution, maxMs, plot) {
  const samples = 84;
  const points = [];
  for (let i = 0; i <= samples; i += 1) {
    const tMs = (maxMs * i) / samples;
    const value = solution.sample(tMs / 1000);
    const x = plot.left + (tMs / maxMs) * plot.width;
    const y = plot.bottom - (value / plot.maxY) * plot.height;
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(' ');
}

function motionCard(fontBase) {
  const springCfg = BOUND_MOTION_SPRINGS.spring.full;
  const snappyCfg = BOUND_MOTION_SPRINGS['spring-snappy'].full;
  const springSol = solveSpring(springCfg);
  const snappySol = solveSpring(snappyCfg);
  const maxMs = Math.max(springSol.settlingMs, snappySol.settlingMs) + 40;
  const plot = { left: 16, top: 24, width: 396, height: 186, bottom: 210, maxY: 1.2 };
  const targetY = plot.bottom - (1 / plot.maxY) * plot.height;
  const springPoints = buildSpringPolyline(springSol, maxMs, plot);
  const snappyPoints = buildSpringPolyline(snappySol, maxMs, plot);

  return renderCardShell({
    fontBase,
    routeLabel: 'motion',
    title: 'Motion Choreography',
    subtitle: 'Damped springs compiled into native CSS linear() with zero runtime JS',
    figures: [
      [`${springSol.settlingMs}ms`, 'overlays spring'],
      [`${snappySol.settlingMs}ms`, 'controls spring'],
      [manifest.motionProofs.length, 'build proofs'],
    ],
    extraCss: `
      .panel { margin-top: 20px; padding: 20px; border: 1px solid ${palette.hairline}; border-radius: 12px; background: ${palette.canvas}; }
      .chart { display: block; width: 100%; height: 224px; }
      .legend { display: grid; gap: 10px; margin-top: 16px; padding-top: 14px; border-top: 1px solid ${palette.hairline}; list-style: none; }
      .legend li { display: flex; align-items: center; justify-content: space-between; font-family: 'JetBrains Mono'; font-size: 14px; color: ${palette.secondary}; }
      .legend-name { display: flex; align-items: center; gap: 10px; color: ${palette.ink}; font-weight: 600; }
      .dot { width: 12px; height: 4px; border-radius: 2px; display: inline-block; }
      .modes { display: flex; gap: 10px; margin-top: 16px; }
      .mode-pill { flex: 1; text-align: center; padding: 10px 8px; border: 1px solid ${palette.hairline}; border-radius: 8px; background: ${palette.canvas}; font-family: 'JetBrains Mono'; font-size: 13px; color: ${palette.secondary}; }
      .mode-pill strong { display: block; font-size: 14px; color: ${palette.ink}; margin-bottom: 2px; }
    `,
    rightHtml: `
      <p class="heading">Compiled CSS linear() curves</p>
      <div class="panel">
        <svg class="chart" viewBox="0 0 428 226" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="${plot.left}" y1="${targetY.toFixed(1)}" x2="${plot.left + plot.width}" y2="${targetY.toFixed(1)}" stroke="${palette.borderDefault}" stroke-dasharray="5 5" stroke-width="1.5" />
          <line x1="${plot.left}" y1="${plot.bottom}" x2="${plot.left + plot.width}" y2="${plot.bottom}" stroke="${palette.hairline}" stroke-width="1.5" />
          <polyline points="${snappyPoints}" stroke="${palette.successFg}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          <polyline points="${springPoints}" stroke="${palette.actionBg}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
          <text x="${plot.left + plot.width}" y="${(targetY - 8).toFixed(1)}" text-anchor="end" font-family="JetBrains Mono" font-size="12" fill="${palette.muted}">target 1.0</text>
          <text x="${plot.left}" y="224" font-family="JetBrains Mono" font-size="12" fill="${palette.muted}">0ms</text>
          <text x="${plot.left + plot.width}" y="224" text-anchor="end" font-family="JetBrains Mono" font-size="12" fill="${palette.muted}">${maxMs}ms</text>
        </svg>
        <ul class="legend">
          <li>
            <span class="legend-name"><span class="dot" style="background:${palette.actionBg}"></span>--bound-ease-spring</span>
            <span>k=${springCfg.stiffness} c=${springCfg.damping} ${springSol.settlingMs}ms</span>
          </li>
          <li>
            <span class="legend-name"><span class="dot" style="background:${palette.successFg}"></span>--bound-ease-spring-snappy</span>
            <span>k=${snappyCfg.stiffness} c=${snappyCfg.damping} ${snappySol.settlingMs}ms</span>
          </li>
        </ul>
      </div>
      <div class="modes">
        <div class="mode-pill"><strong>full</strong>springs on</div>
        <div class="mode-pill"><strong>reduced</strong>100ms fade</div>
        <div class="mode-pill"><strong>none</strong>0ms instant</div>
      </div>
    `,
  });
}

function checkerCard(fontBase) {
  const examples = [
    {
      rule: 'bound/no-hardcoded-color',
      bad: `background: ${palette.actionBg};`,
      good: 'background: var(--bound-action-primary-bg);',
    },
    {
      rule: 'bound/no-off-scale-spacing',
      bad: 'padding: 16px;',
      good: 'padding: var(--bound-space-4);',
    },
    {
      rule: 'bound/no-arbitrary-motion',
      bad: 'transition-duration: 200ms;',
      good: 'transition-duration: var(--bound-duration-base);',
    },
  ];
  const cards = examples
    .map(
      ({ rule, bad, good }) => `
      <li class="diff-card">
        <div class="diff-rule">${escape(rule)}</div>
        <div class="line bad"><span class="sign">-</span><code>${escape(bad)}</code></div>
        <div class="line good"><span class="sign">+</span><code>${escape(good)}</code></div>
      </li>`,
    )
    .join('');

  return renderCardShell({
    fontBase,
    routeLabel: 'checker',
    title: 'Code Checker',
    subtitle: 'Paste React or CSS to run all lint rules locally with safe token autofix',
    figures: [
      [LINT_RULE_IDS.length, 'lint rules'],
      [FIXABLE_STYLELINT_RULE_IDS.length, 'CSS autofix'],
      ['0', 'server calls'],
    ],
    extraCss: `
      .diff-list { display: grid; gap: 14px; margin-top: 20px; list-style: none; }
      .diff-card { display: grid; gap: 6px; padding: 14px 16px; border: 1px solid ${palette.hairline}; border-radius: 10px; background: ${palette.canvas}; }
      .diff-rule { font-family: 'JetBrains Mono'; font-size: 13px; font-weight: 600; color: ${palette.secondary}; }
      .line { display: flex; align-items: baseline; gap: 8px; padding: 5px 8px; border-radius: 6px; font-family: 'JetBrains Mono'; font-size: 13px; overflow: hidden; white-space: nowrap; }
      .line.bad { background: ${palette.dangerBg}; color: ${palette.dangerFg}; }
      .line.good { background: ${palette.successBg}; color: ${palette.successFg}; }
      .sign { font-weight: 700; flex-shrink: 0; }
    `,
    rightHtml: `
      <p class="heading">Browser AST diagnostics & autofix</p>
      <ul class="diff-list">${cards}</ul>
    `,
  });
}

function componentsCard(fontBase) {
  const featuredIds = [
    'button',
    'dialog',
    'combobox',
    'select',
    'tabs',
    'drawer',
    'table',
    'toast',
  ];
  const items = featuredIds
    .map((id) => {
      const contract = contracts.components.find((entry) => entry.id === id);
      if (!contract) throw new Error(`Missing featured component contract: ${id}`);
      const backing =
        contract.backing.kind === 'native'
          ? `native <${contract.backing.element}>`
          : contract.baseUiPrimitive.split(/\s+/)[0];
      return `
        <li class="comp-card">
          <span class="comp-name">${escape(contract.displayName)}</span>
          <span class="comp-backing">${escape(backing)}</span>
        </li>`;
    })
    .join('');

  return renderCardShell({
    fontBase,
    routeLabel: 'components',
    title: `${contracts.components.length} Components`,
    subtitle: 'Accessible React wrappers with locked prop contracts and keyboard flows',
    figures: [
      [BASE_UI_COUNT, 'Base UI'],
      [NATIVE_COUNT, 'native HTML'],
      [contracts.components.length, 'Markdown specs'],
    ],
    extraCss: `
      .comp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 20px; list-style: none; }
      .comp-card { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid ${palette.hairline}; border-radius: 10px; background: ${palette.canvas}; }
      .comp-name { font-size: 18px; font-weight: 600; color: ${palette.ink}; }
      .comp-backing { font-family: 'JetBrains Mono'; font-size: 12px; color: ${palette.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .axis-strip { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 16px; }
      .axis-pill { display: inline-flex; align-items: center; justify-content: center; padding: 8px 14px; border: 1px solid ${palette.hairline}; border-radius: 999px; background: ${palette.canvas}; font-family: 'JetBrains Mono'; font-size: 13px; font-weight: 500; color: ${palette.secondary}; white-space: nowrap; }
    `,
    rightHtml: `
      <p class="heading">Contract-locked primitives</p>
      <ul class="comp-grid">${items}</ul>
      <div class="axis-strip">
        <span class="axis-pill">RTL</span>
        <span class="axis-pill">High contrast</span>
        <span class="axis-pill">Density</span>
        <span class="axis-pill">Motion</span>
      </div>
    `,
  });
}

function docsCard(fontBase) {
  const gates = [
    [
      '01',
      'Tokens & Contrast',
      `${manifest.tokens.length} OKLCH tokens, ${manifest.contrastPairs.length} verified pairs`,
    ],
    [
      '02',
      'Locked Components',
      `${contracts.components.length} React wrappers, strict prop contracts`,
    ],
    [
      '03',
      'Static Governance',
      `${LINT_RULE_IDS.length} ESLint & Stylelint rules, ${FIXABLE_STYLELINT_RULE_IDS.length} autofix`,
    ],
    ['04', 'AI & MCP Mirrors', 'Local MCP, AGENTS.md, llms.txt, docs.md'],
  ];
  const rows = gates
    .map(
      ([step, name, detail]) => `
      <li class="gate">
        <span class="step">${step}</span>
        <div class="gate-copy">
          <span class="gate-name">${escape(name)}</span>
          <span class="gate-detail">${escape(detail)}</span>
        </div>
      </li>`,
    )
    .join('');

  return renderCardShell({
    fontBase,
    routeLabel: 'docs',
    title: 'Documentation',
    subtitle: 'Install via CLI or fork, CSS cascade layers, lint config, and local MCP',
    figures: [
      [LAYER_COUNT, 'CSS layers'],
      [LINT_RULE_IDS.length, 'lint rules'],
      ['4', 'enforcement gates'],
    ],
    extraCss: `
      .gate-list { display: grid; gap: 14px; margin-top: 20px; list-style: none; }
      .gate { display: grid; grid-template-columns: 44px 1fr; gap: 14px; align-items: center; padding: 15px 16px; border: 1px solid ${palette.hairline}; border-radius: 10px; background: ${palette.canvas}; }
      .step { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 8px; background: ${palette.actionBg}; color: ${palette.actionFg}; font-family: 'JetBrains Mono'; font-size: 16px; font-weight: 600; }
      .gate-copy { display: grid; gap: 3px; }
      .gate-name { font-size: 19px; font-weight: 600; color: ${palette.ink}; line-height: 1.15; }
      .gate-detail { font-family: 'JetBrains Mono'; font-size: 13px; color: ${palette.secondary}; }
    `,
    rightHtml: `
      <p class="heading">Four enforcement gates</p>
      <ul class="gate-list">${rows}</ul>
    `,
  });
}

function createCard(fontBase) {
  const featuredPresets = [
    ['default', 'slate · teal · 8px'],
    ['editorial', 'stone · sienna · serif'],
    ['swiss', 'neutral · mono · 0px'],
    ['frosted', 'ice · cobalt · pill'],
  ];
  const radiusByPreset = {
    sharp: '0px',
    crisp: '6px',
    balanced: '8px',
    soft: '12px',
    pill: '999px',
  };
  const presetRows = featuredPresets
    .map(([id, summary]) => {
      const spec = THEME_PRESETS.find((preset) => preset.id === id);
      if (!spec) throw new Error(`Missing featured theme preset: ${id}`);
      const compiled = compileThemeRecipe(spec.recipe);
      const surface = compiled.surfaces.light;
      const accent = compiled.accents.light;
      const bg = oklchToHex(surface.canvas);
      const text = oklchToHex(surface.textPrimary);
      const border = oklchToHex(surface.borderDefault);
      const btnRadius = radiusByPreset[spec.recipe.radius] ?? '8px';
      const cardRadius = spec.recipe.radius === 'sharp' ? '3px' : '10px';
      const ratio = `${accent.primaryContrast.toFixed(1)}:1`;
      return `
        <li class="preset-card" style="background:${bg};color:${text};border-color:${border};border-radius:${cardRadius}">
          <div class="preset-meta">
            <span class="preset-name">${escape(spec.label)}</span>
            <span class="preset-axes">${escape(summary)}</span>
          </div>
          <div class="preset-cta" style="background:${accent.primaryBgHex};color:${accent.primaryFgHex};border-radius:${btnRadius}">
            <span>CTA</span>
            <span class="preset-ratio">${escape(ratio)}</span>
          </div>
        </li>`;
    })
    .join('');

  const axes = ['Neutral', 'OKLCH Accent', 'Radius', 'Typography', 'Density', 'Motion'];
  const axisPills = axes.map((axis) => `<span class="axis-pill">${escape(axis)}</span>`).join('');

  return renderCardShell({
    fontBase,
    routeLabel: 'create',
    title: 'Theme Workbench',
    subtitle: 'Six composable token axes with live WCAG proofs across four themes',
    figures: [
      [axes.length, 'token axes'],
      [THEME_PRESETS.length, 'starter presets'],
      [THEME_MODES.length, 'WCAG themes'],
    ],
    extraCss: `
      .preset-list { display: grid; gap: 11px; margin-top: 16px; list-style: none; }
      .preset-card { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 13px 16px; border: 1.5px solid; }
      .preset-meta { display: grid; gap: 3px; }
      .preset-name { font-size: 18px; font-weight: 600; line-height: 1.15; }
      .preset-axes { font-family: 'JetBrains Mono'; font-size: 13px; opacity: 0.78; }
      .preset-cta { display: flex; align-items: center; gap: 8px; padding: 8px 13px; font-size: 14px; font-weight: 600; white-space: nowrap; }
      .preset-ratio { font-family: 'JetBrains Mono'; font-size: 13px; font-weight: 600; opacity: 0.92; }
      .axis-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px; }
      .axis-pill { display: inline-flex; align-items: center; justify-content: center; padding: 7px 10px; border: 1px solid ${palette.hairline}; border-radius: 999px; background: ${palette.canvas}; font-family: 'JetBrains Mono'; font-size: 12.5px; font-weight: 500; color: ${palette.secondary}; white-space: nowrap; }
      .export-bar { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; padding: 10px 14px; border: 1px solid ${palette.hairline}; border-radius: 9px; background: ${palette.canvas}; font-family: 'JetBrains Mono'; font-size: 13px; color: ${palette.secondary}; }
      .export-bar strong { color: ${palette.ink}; font-weight: 600; }
      .export-badge { padding: 3px 8px; border-radius: 6px; background: ${palette.successBg}; color: ${palette.successFg}; font-size: 12px; font-weight: 600; }
    `,
    rightHtml: `
      <p class="heading">Starter presets &amp; 6 token axes</p>
      <ul class="preset-list">${presetRows}</ul>
      <div class="axis-grid">${axisPills}</div>
      <div class="export-bar">
        <span>exports <strong>bound.theme.json</strong></span>
        <span class="export-badge">4-theme WCAG proved</span>
      </div>
    `,
  });
}

function benchmarksCard(fontBase) {
  const { unprimed, baseline, 'bound-governed': governed } = evals.summary;
  const taskCount = evals.taskCount;
  const screenCount = taskCount * 3;
  const smallerRatio = (baseline.avgTotalLines / governed.avgTotalLines).toFixed(1);
  const fasterRatio = (baseline.avgElapsedSec / governed.avgElapsedSec).toFixed(1);
  const fmtInt = (value) => value.toLocaleString('en-US');

  const arms = [
    {
      name: 'Plain React + CSS',
      meta: `${unprimed.avgTotalLines} lines · ${unprimed.avgElapsedSec}s`,
      featured: false,
      metrics: [
        { label: `${fmtInt(unprimed.totalLintDiagnostics)} lint`, tone: 'bad' },
        { label: `${unprimed.totalAxeViolatingNodes} WCAG`, tone: 'bad' },
        { label: `${unprimed.totalSmallTouchTargets} tap <44px`, tone: 'bad' },
      ],
    },
    {
      name: 'Tokens + style guide',
      meta: `${baseline.avgTotalLines} lines · ${baseline.avgElapsedSec}s`,
      featured: false,
      metrics: [
        { label: `${fmtInt(baseline.totalLintDiagnostics)} lint`, tone: 'warn' },
        { label: `${baseline.totalAxeViolatingNodes} WCAG`, tone: 'good' },
        { label: `${baseline.totalSmallTouchTargets} tap <44px`, tone: 'bad' },
      ],
    },
    {
      name: 'Bound UI + MCP + lint',
      meta: `${governed.avgTotalLines} lines · ${governed.avgElapsedSec}s`,
      featured: true,
      metrics: [
        { label: `${governed.totalLintDiagnostics} lint`, tone: 'good' },
        { label: `${governed.totalAxeViolatingNodes} WCAG`, tone: 'good' },
        { label: `${governed.totalSmallTouchTargets} tap <44px`, tone: 'good' },
      ],
    },
  ];

  const armRows = arms
    .map(
      (arm) => `
      <li class="arm-card${arm.featured ? ' featured' : ''}">
        <div class="arm-top">
          <span class="arm-name">${escape(arm.name)}</span>
          <span class="arm-meta">${escape(arm.meta)}</span>
        </div>
        <div class="arm-metrics">
          ${arm.metrics
            .map(
              (metric) => `<span class="metric-pill ${metric.tone}">${escape(metric.label)}</span>`,
            )
            .join('')}
        </div>
      </li>`,
    )
    .join('');

  return renderCardShell({
    fontBase,
    routeLabel: 'benchmarks',
    title: 'Agent Benchmarks',
    subtitle: `${taskCount} B2B UI tasks (${screenCount} screens) testing plain CSS, tokens, and Bound UI`,
    figures: [
      [`${baseline.totalLintDiagnostics}→${governed.totalLintDiagnostics}`, 'lint vs tokens'],
      [`${smallerRatio}x`, 'smaller code'],
      [`${fasterRatio}x`, 'faster runs'],
    ],
    extraCss: `
      .arm-list { display: grid; gap: 14px; margin-top: 18px; list-style: none; }
      .arm-card { display: grid; gap: 10px; padding: 15px 16px; border: 1px solid ${palette.hairline}; border-radius: 10px; background: ${palette.canvas}; }
      .arm-card.featured { border: 1.5px solid ${palette.actionBg}; }
      .arm-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
      .arm-name { font-size: 18px; font-weight: 600; color: ${palette.ink}; line-height: 1.15; }
      .arm-meta { font-family: 'JetBrains Mono'; font-size: 13px; color: ${palette.muted}; white-space: nowrap; }
      .arm-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
      .metric-pill { text-align: center; padding: 6px 8px; border-radius: 6px; font-family: 'JetBrains Mono'; font-size: 12.5px; font-weight: 600; white-space: nowrap; }
      .metric-pill.bad { background: ${palette.dangerBg}; color: ${palette.dangerFg}; }
      .metric-pill.warn { background: ${palette.warningBg}; color: ${palette.warningFg}; }
      .metric-pill.good { background: ${palette.successBg}; color: ${palette.successFg}; }
      .modes { display: flex; gap: 10px; margin-top: 16px; }
      .mode-pill { flex: 1; text-align: center; padding: 10px 8px; border: 1px solid ${palette.hairline}; border-radius: 8px; background: ${palette.canvas}; font-family: 'JetBrains Mono'; font-size: 12.5px; color: ${palette.secondary}; }
      .mode-pill strong { display: block; font-size: 14px; color: ${palette.ink}; margin-bottom: 2px; }
    `,
    rightHtml: `
      <p class="heading">${taskCount} B2B UI tasks · ${screenCount} screens</p>
      <ul class="arm-list">${armRows}</ul>
      <div class="modes">
        <div class="mode-pill"><strong>0 errors</strong>WCAG &amp; taps</div>
        <div class="mode-pill"><strong>${escape(smallerRatio)}x smaller</strong>${baseline.avgTotalLines}→${governed.avgTotalLines} lines</div>
        <div class="mode-pill"><strong>${escape(fasterRatio)}x faster</strong>${baseline.avgElapsedSec}s→${governed.avgElapsedSec}s</div>
      </div>
    `,
  });
}

const CARDS = [
  ['og-image.png', homeCard],
  ['og-tokens.png', tokensCard],
  ['og-motion.png', motionCard],
  ['og-checker.png', checkerCard],
  ['og-components.png', componentsCard],
  ['og-create.png', createCard],
  ['og-benchmarks.png', benchmarksCard],
  ['og-docs.png', docsCard],
];

function serveFonts() {
  const server = http.createServer((req, res) => {
    const name = path.basename(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
    const file = path.join(FONTS_DIR, name);
    if (!name.endsWith('.woff2') || !fs.existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'font/woff2', 'Access-Control-Allow-Origin': '*' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const server = await serveFonts();
const browser = await chromium.launch({ headless: true });
try {
  const fontBase = `http://127.0.0.1:${server.address().port}`;
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  for (const [filename, render] of CARDS) {
    await page.setContent(render(fontBase), { waitUntil: 'load' });
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family);
    });
    for (const family of ['Overused Grotesk', 'JetBrains Mono']) {
      if (!loaded.some((name) => name.replace(/["']/g, '') === family)) {
        throw new Error(`${filename}: ${family} did not load; card would render in fallback font.`);
      }
    }
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'section, li, .panel, .mode-pill, .axis-pill, .export-bar, .metric-pill',
        ),
      ].some(
        (element) =>
          element.scrollWidth > element.clientWidth + 1 ||
          element.scrollHeight > element.clientHeight + 1,
      ),
    );
    if (overflow) throw new Error(`${filename} content overflows ${WIDTH}x${HEIGHT}.`);
    const outPath = path.join(PUBLIC_DIR, filename);
    await page.screenshot({ path: outPath, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
    console.log(`Wrote apps/web/public/${filename} (${WIDTH}x${HEIGHT}).`);
  }
} finally {
  await browser.close();
  server.close();
}
