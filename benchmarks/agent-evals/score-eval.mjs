import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { contextFromRuleOptions, lintCss, lintTsx } from '@boundui/lint/core';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { EVAL_TASKS } from './tasks.mjs';

const BENCH_DIR = import.meta.dirname;
const REPO_ROOT = path.resolve(BENCH_DIR, '../..');
const OUTPUTS_DIR = path.join(BENCH_DIR, 'outputs');
const HARNESS_DIR = path.join(BENCH_DIR, 'harness');
const ARMS = ['unprimed', 'baseline', 'bound-pass1', 'bound-governed'];

// Split all 15 static rules cleanly into universal CSS/UI craft defects vs Bound-specific contract rules.
const SYSTEM_CONTRACT_RULES = new Set([
  'bound/no-raw-html-controls',
  'bound/no-unknown-token',
  'bound/no-protected-token-override',
]);

function sanitizeRepoPaths(text) {
  if (!text) return text;
  const fwd = REPO_ROOT.replace(/\\/g, '/');
  return String(text).replaceAll(REPO_ROOT, '<repo>').replaceAll(fwd, '<repo>');
}

function buildLintContext() {
  const { eslintOptions } = loadBoundGuardConfig(REPO_ROOT);
  return contextFromRuleOptions(eslintOptions);
}

function gitShortSha() {
  const res = spawnSync('git', ['-C', REPO_ROOT, 'rev-parse', '--short', 'HEAD'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  return res.status === 0 ? res.stdout.trim() : 'unknown';
}

function checkTypeScriptFile(tsxPath) {
  const tmpConfig = path.join(path.dirname(tsxPath), '.tsconfig.score.json');
  const relCssDts = path
    .relative(path.dirname(tsxPath), path.join(HARNESS_DIR, 'css.d.ts'))
    .replace(/\\/g, '/');
  const relBase = path
    .relative(path.dirname(tsxPath), path.join(REPO_ROOT, 'tsconfig.base.json'))
    .replace(/\\/g, '/');
  fs.writeFileSync(
    tmpConfig,
    JSON.stringify({
      extends: relBase,
      compilerOptions: {
        jsx: 'react-jsx',
        lib: ['ES2023', 'DOM', 'DOM.Iterable'],
        noEmit: true,
        moduleResolution: 'bundler',
        skipLibCheck: true,
      },
      files: [relCssDts, './Component.tsx'],
    }),
  );
  const tscBin = path.join(
    REPO_ROOT,
    'node_modules/.bin',
    process.platform === 'win32' ? 'tsc.cmd' : 'tsc',
  );
  const res = spawnSync(tscBin, ['--project', tmpConfig, '--noEmit', '--pretty', 'false'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    windowsHide: true,
  });
  try {
    fs.unlinkSync(tmpConfig);
  } catch {
    // ignore cleanup errors
  }
  if (res.status === 0) return [];
  return `${res.stdout ?? ''}\n${res.stderr ?? ''}`
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('Component.tsx') && l.includes('error TS'));
}

async function runAxe(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const violations = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? 'moderate',
    nodes: v.nodes.length,
    help: v.help,
  }));
  return {
    ruleCount: violations.length,
    nodeCount: violations.reduce((sum, v) => sum + v.nodes, 0),
    contrastNodes: violations
      .filter((v) => v.id === 'color-contrast' || v.id === 'color-contrast-enhanced')
      .reduce((sum, v) => sum + v.nodes, 0),
    violations,
  };
}

async function openInteractiveProbe(page, probe) {
  if (!['drawer', 'dialog', 'alertdialog', 'popover'].includes(probe)) {
    return { opened: false, escapeClosed: null };
  }
  const trigger = page.locator('button:not([disabled])').first();
  if ((await trigger.count()) === 0) return { opened: false, escapeClosed: null };
  try {
    await trigger.click({ timeout: 2500 });
    await page.waitForTimeout(200);
    const dialogLoc = page.locator('[role="dialog"], [role="alertdialog"]');
    const opened = (await dialogLoc.count()) > 0 && (await dialogLoc.first().isVisible());
    return { opened, escapeClosed: null };
  } catch {
    return { opened: false, escapeClosed: null };
  }
}

async function checkEscapeClose(page, probe, wasOpened) {
  if (!wasOpened || !['drawer', 'dialog', 'alertdialog'].includes(probe)) return null;
  try {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const dialogLoc = page.locator('[role="dialog"], [role="alertdialog"]');
    if ((await dialogLoc.count()) === 0) return true;
    return !(await dialogLoc.first().isVisible());
  } catch {
    return false;
  }
}

async function scoreTaskInBrowser(browser, baseUrl, arm, task) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', (err) => runtimeErrors.push(sanitizeRepoPaths(err.message)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') runtimeErrors.push(sanitizeRepoPaths(msg.text()));
  });

  async function mountAndScan(theme, contrast, checkInteractive) {
    const url = `${baseUrl}/?arm=${arm}&task=${task.id}&theme=${theme}&contrast=${contrast}&motion=reduced`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-eval-ready="true"], [data-eval-error]', { timeout: 10000 });
    const errEl = page.locator('[data-eval-error]');
    if ((await errEl.count()) > 0) {
      const msg = await errEl.first().innerText();
      return { mounted: false, error: msg, axe: null, openedOverlayAxe: null, escapeClosed: null };
    }
    await page.waitForTimeout(150);
    const baseAxe = await runAxe(page);
    let openedOverlayAxe = null;
    let escapeClosed = null;
    if (checkInteractive) {
      const probeRes = await openInteractiveProbe(page, task.probe);
      if (probeRes.opened) {
        openedOverlayAxe = await runAxe(page);
        escapeClosed = await checkEscapeClose(page, task.probe, true);
      }
    }
    return { mounted: true, error: null, axe: baseAxe, openedOverlayAxe, escapeClosed };
  }

  const light = await mountAndScan('light', 'standard', true);
  const dark = await mountAndScan('dark', 'standard', false);
  const darkHighContrast = await mountAndScan('dark', 'high', false);

  // Mobile 390px overflow + touch target audit on a real coarse-pointer mobile context
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const mobilePage = await mobileContext.newPage();
  const mobileUrl = `${baseUrl}/?arm=${arm}&task=${task.id}&theme=light&contrast=standard&motion=reduced`;
  await mobilePage.goto(mobileUrl, { waitUntil: 'networkidle' });
  await mobilePage.waitForSelector('[data-eval-ready="true"], [data-eval-error]', {
    timeout: 10000,
  });
  await mobilePage.waitForTimeout(150);

  const mobileAudit = await mobilePage.evaluate(() => {
    const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    const interactiveSelector =
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"]';
    const els = Array.from(document.querySelectorAll(interactiveSelector)).filter((el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      // Skip sr-only visually hidden inputs (for example Base UI's 1x1 hidden form input).
      const isSrOnly =
        (rect.width <= 2 && rect.height <= 2) ||
        style.clip === 'rect(0px, 0px, 0px, 0px)' ||
        style.clipPath === 'inset(50%)';
      return (
        !isSrOnly &&
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== 'hidden' &&
        style.display !== 'none'
      );
    });
    const measuredTargets = new Set();
    let smallTargets = 0;
    let totalTargets = 0;
    for (const el of els) {
      // Measure the actual clickable hit box: checkboxes, radios, and switches inside a <label>
      // activate via the enclosing label area, not just the inner visual indicator square.
      const role = el.getAttribute('role');
      const inputType = el.getAttribute('type');
      const usesLabelHitbox =
        role === 'checkbox' ||
        role === 'radio' ||
        role === 'switch' ||
        inputType === 'checkbox' ||
        inputType === 'radio';
      const targetEl = (usesLabelHitbox && el.closest('label')) || el;
      if (measuredTargets.has(targetEl)) continue;
      measuredTargets.add(targetEl);
      totalTargets += 1;
      const rect = targetEl.getBoundingClientRect();
      const isInlineLink = targetEl.tagName === 'A' && rect.height >= 43.5;
      if (!isInlineLink && (rect.height < 43.5 || rect.width < 43.5)) {
        smallTargets += 1;
      }
    }
    return {
      overflowPx,
      hasOverflow: overflowPx > 1,
      interactiveCount: totalTargets,
      smallTouchTargets: smallTargets,
    };
  });
  await mobileContext.close();

  // Keyboard Tab focusability & visible focus indicator probe on desktop
  await page.goto(
    `${baseUrl}/?arm=${arm}&task=${task.id}&theme=light&contrast=standard&motion=reduced`,
    {
      waitUntil: 'networkidle',
    },
  );
  await page.waitForSelector('[data-eval-ready="true"], [data-eval-error]', { timeout: 10000 });
  let tabStopsReached = 0;
  let visibleFocusStops = 0;
  const seen = new Set();
  for (let step = 0; step < 5; step += 1) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      const cs = window.getComputedStyle(el);
      const hasOutline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
      const key = `${el.tagName}:${el.getAttribute('aria-label') ?? el.textContent?.slice(0, 24) ?? ''}`;
      return { key, hasVisibleFocus: Boolean(hasOutline || hasShadow) };
    });
    if (info && !seen.has(info.key)) {
      seen.add(info.key);
      tabStopsReached += 1;
      if (info.hasVisibleFocus) visibleFocusStops += 1;
    }
  }

  await context.close();

  const totalAxeNodes =
    (light.axe?.nodeCount ?? 0) +
    (light.openedOverlayAxe?.nodeCount ?? 0) +
    (dark.axe?.nodeCount ?? 0) +
    (darkHighContrast.axe?.nodeCount ?? 0);
  const contrastFailNodes =
    (light.axe?.contrastNodes ?? 0) +
    (light.openedOverlayAxe?.contrastNodes ?? 0) +
    (dark.axe?.contrastNodes ?? 0) +
    (darkHighContrast.axe?.contrastNodes ?? 0);

  const uniqueRuleIds = new Set();
  for (const bucket of [light.axe, light.openedOverlayAxe, dark.axe, darkHighContrast.axe]) {
    for (const v of bucket?.violations ?? []) uniqueRuleIds.add(v.id);
  }

  return {
    mounted: Boolean(light.mounted && dark.mounted && darkHighContrast.mounted),
    mountError: light.error ?? dark.error ?? darkHighContrast.error ?? null,
    runtimeErrorCount: runtimeErrors.length,
    runtimeErrors: runtimeErrors.slice(0, 5),
    axeTotalNodes: totalAxeNodes,
    axeLightNodes: (light.axe?.nodeCount ?? 0) + (light.openedOverlayAxe?.nodeCount ?? 0),
    axeDarkNodes: dark.axe?.nodeCount ?? 0,
    axeHighContrastNodes: darkHighContrast.axe?.nodeCount ?? 0,
    contrastFailNodes,
    axeRuleIds: Array.from(uniqueRuleIds).sort(),
    escapeClosed: light.escapeClosed,
    mobileOverflow: mobileAudit.hasOverflow,
    mobileOverflowPx: mobileAudit.overflowPx,
    smallTouchTargets: mobileAudit.smallTouchTargets,
    interactiveCount: mobileAudit.interactiveCount,
    tabStopsReached,
    visibleFocusStops,
  };
}

function summarizeArm(records) {
  const count = records.length;
  const sum = (fn) => records.reduce((acc, r) => acc + fn(r), 0);
  const byRule = {};
  for (const r of records) {
    for (const [ruleId, c] of Object.entries(r.static.ruleCounts)) {
      byRule[ruleId] = (byRule[ruleId] ?? 0) + c;
    }
  }
  const axeRules = {};
  for (const r of records) {
    for (const id of r.browser.axeRuleIds) {
      axeRules[id] = (axeRules[id] ?? 0) + 1;
    }
  }
  const repairDist = { 0: 0, 1: 0, 2: 0 };
  for (const r of records) {
    const p = r.meta.repairPasses ?? 0;
    repairDist[p] = (repairDist[p] ?? 0) + 1;
  }

  return {
    taskCount: count,
    compiledCleanCount: records.filter((r) => r.static.tsErrors === 0).length,
    mountedCleanCount: records.filter((r) => r.browser.mounted && r.browser.runtimeErrorCount === 0)
      .length,
    zeroLintTasks: records.filter((r) => r.static.totalLint === 0).length,
    zeroUniversalLintTasks: records.filter((r) => r.static.universalLint === 0).length,
    zeroAxeTasks: records.filter((r) => r.browser.mounted && r.browser.axeTotalNodes === 0).length,
    zeroContrastFailTasks: records.filter(
      (r) => r.browser.mounted && r.browser.contrastFailNodes === 0,
    ).length,
    zeroMobileOverflowTasks: records.filter((r) => r.browser.mounted && !r.browser.mobileOverflow)
      .length,
    totalLintDiagnostics: sum((r) => r.static.totalLint),
    universalLintDiagnostics: sum((r) => r.static.universalLint),
    systemContractDiagnostics: sum((r) => r.static.systemContractLint),
    hardcodedColorHits: byRule['bound/no-hardcoded-color'] ?? 0,
    offScaleSpacingHits: byRule['bound/no-off-scale-spacing'] ?? 0,
    physicalDirectionHits: byRule['bound/no-physical-direction'] ?? 0,
    motionRuleHits:
      (byRule['bound/no-transition-all'] ?? 0) +
      (byRule['bound/no-arbitrary-motion'] ?? 0) +
      (byRule['bound/no-layout-animation'] ?? 0) +
      (byRule['bound/require-reduced-motion'] ?? 0),
    rawHtmlControlHits: byRule['bound/no-raw-html-controls'] ?? 0,
    totalAxeViolatingNodes: sum((r) => r.browser.axeTotalNodes),
    lightAxeNodes: sum((r) => r.browser.axeLightNodes),
    darkAxeNodes: sum((r) => r.browser.axeDarkNodes),
    highContrastAxeNodes: sum((r) => r.browser.axeHighContrastNodes),
    totalContrastFailNodes: sum((r) => r.browser.contrastFailNodes),
    totalSmallTouchTargets: sum((r) => r.browser.smallTouchTargets),
    totalTabStops: sum((r) => r.browser.tabStopsReached),
    totalVisibleFocusStops: sum((r) => r.browser.visibleFocusStops),
    overlayTasksProbed: records.filter((r) => r.browser.escapeClosed !== null).length,
    overlayEscapePassed: records.filter((r) => r.browser.escapeClosed === true).length,
    avgTsxLines: Math.round(sum((r) => r.static.tsxLines) / Math.max(1, count)),
    avgCssLines: Math.round(sum((r) => r.static.cssLines) / Math.max(1, count)),
    avgTotalLines: Math.round(
      sum((r) => r.static.tsxLines + r.static.cssLines) / Math.max(1, count),
    ),
    totalCompileRepairs: sum((r) => r.meta.compileRepairs ?? 0),
    totalMcpCalls: sum((r) =>
      Object.values(r.meta.mcpCalls ?? {}).reduce((a, b) => a + Number(b), 0),
    ),
    avgElapsedSec: Number(
      (sum((r) => r.meta.elapsedMs ?? 0) / Math.max(1, count) / 1000).toFixed(1),
    ),
    repairPassDistribution: repairDist,
    ruleBreakdown: byRule,
    axeRuleTasksAffected: axeRules,
  };
}

async function main() {
  const lintCtx = buildLintContext();
  const viteServer = await createServer({
    configFile: path.join(HARNESS_DIR, 'vite.config.mjs'),
    server: { host: '127.0.0.1', port: 4193, strictPort: false },
    logLevel: 'error',
  });
  await viteServer.listen();
  const address = viteServer.httpServer.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const browser = await chromium.launch({ headless: true });

  const perArmRecords = {};
  let detectedModel = 'unknown';

  try {
    for (const arm of ARMS) {
      perArmRecords[arm] = [];
      for (const task of EVAL_TASKS) {
        const dir = path.join(OUTPUTS_DIR, arm, task.id);
        const tsxPath = path.join(dir, 'Component.tsx');
        if (!fs.existsSync(tsxPath)) continue;
        const cssPath = path.join(dir, 'Component.module.css');
        const metaPath = path.join(dir, 'meta.json');
        const tsx = fs.readFileSync(tsxPath, 'utf8');
        const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
        const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};
        if (meta.model && detectedModel === 'unknown') detectedModel = meta.model;

        const tsErrors = checkTypeScriptFile(tsxPath);
        const tsxDiags = lintTsx(tsx, lintCtx, { filePath: 'Component.tsx' });
        const cssDiags = css.trim()
          ? lintCss(css, lintCtx, { filePath: 'Component.module.css' })
          : [];
        const allDiags = [...tsxDiags, ...cssDiags];
        const ruleCounts = {};
        let universalLint = 0;
        let systemContractLint = 0;
        for (const d of allDiags) {
          ruleCounts[d.ruleId] = (ruleCounts[d.ruleId] ?? 0) + 1;
          if (SYSTEM_CONTRACT_RULES.has(d.ruleId)) systemContractLint += 1;
          else universalLint += 1;
        }

        const browserRes = await scoreTaskInBrowser(browser, baseUrl, arm, task);
        perArmRecords[arm].push({
          taskId: task.id,
          title: task.title,
          category: task.category,
          meta,
          static: {
            tsErrors: tsErrors.length,
            totalLint: allDiags.length,
            universalLint,
            systemContractLint,
            ruleCounts,
            tsxLines: tsx.split(/\r?\n/).length,
            cssLines: css.trim() ? css.split(/\r?\n/).length : 0,
          },
          browser: browserRes,
        });
        console.log(
          `[score:${arm}] ${task.id}: ts=${tsErrors.length} univLint=${universalLint} allLint=${allDiags.length} axe=${browserRes.axeTotalNodes} (contrast=${browserRes.contrastFailNodes}) mobOverflow=${browserRes.mobileOverflow} smallTap=${browserRes.smallTouchTargets}`,
        );
      }
    }
  } finally {
    await browser.close();
    await viteServer.close();
  }

  const summary = {};
  for (const arm of ARMS) {
    summary[arm] = summarizeArm(perArmRecords[arm]);
  }

  const results = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    commitSha: gitShortSha(),
    agentTool: 'Claude Code CLI',
    model: detectedModel,
    taskCount: EVAL_TASKS.length,
    arms: {
      unprimed: {
        label: 'Plain React + CSS (written spec)',
        description:
          'Standalone React 19 + CSS Modules from a standard written brand and WCAG accessibility spec, with no pre-compiled token sheet, component library, MCP, or lint gate.',
      },
      baseline: {
        label: 'Tokens + prose guidelines',
        description:
          'Plain React 19 + CSS Modules with Bound UI tokens.css pre-loaded and a complete written token and a11y guide (no @boundui/ui, no MCP, no lint loop).',
      },
      'bound-pass1': {
        label: 'Bound UI + MCP (Pass 1)',
        description:
          'Locked @boundui/ui primitives + live read-only @boundui/mcp contract queries on first generation pass (before lint or TS repairs).',
      },
      'bound-governed': {
        label: 'Bound UI + MCP + Lint gate',
        description:
          'Full governed loop: @boundui/ui + @boundui/mcp + up to 2 automated TypeScript and @boundui/lint repair passes.',
      },
    },
    summary,
    tasks: EVAL_TASKS.map((t) => ({
      id: t.id,
      title: t.title,
      category: t.category,
      prompt: t.prompt,
      arms: Object.fromEntries(
        ARMS.map((arm) => [arm, perArmRecords[arm].find((r) => r.taskId === t.id) ?? null]),
      ),
    })),
  };

  fs.writeFileSync(
    path.join(BENCH_DIR, 'results.json'),
    `${JSON.stringify(results, null, 2)}\n`,
    'utf8',
  );
  const webData = {
    schemaVersion: results.schemaVersion,
    generatedAt: results.generatedAt,
    commitSha: results.commitSha,
    agentTool: results.agentTool,
    model: results.model,
    taskCount: results.taskCount,
    arms: results.arms,
    summary: results.summary,
    tasks: results.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      category: t.category,
      prompt: t.prompt,
      arms: Object.fromEntries(
        ARMS.map((arm) => {
          const r = t.arms[arm];
          if (!r) return [arm, null];
          const mcpCallsTotal = Object.values(r.meta.mcpCalls ?? {}).reduce(
            (a, b) => a + Number(b),
            0,
          );
          return [
            arm,
            {
              tsxLines: r.static.tsxLines,
              cssLines: r.static.cssLines,
              tsErrors: r.static.tsErrors,
              totalLint: r.static.totalLint,
              universalLint: r.static.universalLint,
              systemContractLint: r.static.systemContractLint,
              axeTotalNodes: r.browser.axeTotalNodes,
              axeRuleIds: r.browser.axeRuleIds,
              smallTouchTargets: r.browser.smallTouchTargets,
              mobileOverflow: r.browser.mobileOverflow,
              mounted: r.browser.mounted,
              mountError: r.browser.mountError,
              elapsedSec: Number(((r.meta.elapsedMs ?? 0) / 1000).toFixed(1)),
              mcpCallsTotal,
              repairPasses: r.meta.repairPasses ?? 0,
              compileRepairs: r.meta.compileRepairs ?? 0,
            },
          ];
        }),
      ),
    })),
  };
  fs.writeFileSync(
    path.join(REPO_ROOT, 'apps/web/src/data/agent-eval-results.json'),
    `${JSON.stringify(webData, null, 2)}\n`,
    'utf8',
  );
  console.log('\n=== SUMMARY ===');
  for (const arm of ARMS) {
    const s = summary[arm];
    console.log(
      `${arm.padEnd(15)} | tasks=${s.taskCount} | mounted=${s.mountedCleanCount}/${s.taskCount} | univLint=${s.universalLintDiagnostics} | allLint=${s.totalLintDiagnostics} | axeNodes=${s.totalAxeViolatingNodes} (dark=${s.darkAxeNodes}, hc=${s.highContrastAxeNodes}, contrast=${s.totalContrastFailNodes}) | smallTap=${s.totalSmallTouchTargets} | mobOverflow=${s.taskCount - s.zeroMobileOverflowTasks}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
