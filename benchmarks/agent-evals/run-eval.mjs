import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawn, spawnSync } from 'node:child_process';
import { contextFromRuleOptions, lintCss, lintTsx } from '@boundui/lint/core';
import { loadBoundGuardConfig } from '@boundui/lint/config';
import { EVAL_TASKS } from './tasks.mjs';

const BENCH_DIR = import.meta.dirname;
const REPO_ROOT = path.resolve(BENCH_DIR, '../..');
const OUTPUTS_DIR = path.join(BENCH_DIR, 'outputs');
const HARNESS_DIR = path.join(BENCH_DIR, 'harness');
const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const MAX_REPAIR_PASSES = 2;

function parseArgs(argv) {
  const args = {
    tasks: EVAL_TASKS.map((t) => t.id),
    arms: ['unprimed', 'baseline', 'bound-pass1', 'bound-governed'],
    concurrency: 3,
    resume: false,
    model: process.env.EVAL_MODEL || '',
    effort: process.env.EVAL_EFFORT || 'medium',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--tasks' && argv[i + 1]) {
      args.tasks = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (token === '--arms' && argv[i + 1]) {
      args.arms = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (token === '--concurrency' && argv[i + 1]) {
      args.concurrency = Math.max(1, Number(argv[++i]) || 1);
    } else if (token === '--model' && argv[i + 1]) {
      args.model = argv[++i];
    } else if (token === '--effort' && argv[i + 1]) {
      args.effort = argv[++i];
    } else if (token === '--resume') {
      args.resume = true;
    }
  }
  return args;
}

function buildLintContext() {
  const { eslintOptions } = loadBoundGuardConfig(REPO_ROOT);
  return contextFromRuleOptions(eslintOptions);
}

function cleanChildEnv() {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue;
    if (key.startsWith('ANTHROPIC_') || key.startsWith('ANTIGRAVITY_')) continue;
    env[key] = value;
  }
  return env;
}

function runClaude({
  prompt,
  mcpConfigPath,
  allowedTools,
  disallowedTools,
  model,
  effort = 'medium',
  cwd = REPO_ROOT,
  timeoutMs = 240000,
}) {
  return new Promise((resolve, reject) => {
    const cliArgs = [
      '-p',
      '--output-format',
      'stream-json',
      '--verbose',
      '--effort',
      effort,
      '--strict-mcp-config',
      '--mcp-config',
      mcpConfigPath,
      '--disable-slash-commands',
      '--no-chrome',
      '--tools',
      '',
      '--permission-mode',
      'dontAsk',
      '--no-session-persistence',
    ];
    if (model) {
      cliArgs.push('--model', model);
    }
    if (allowedTools && allowedTools.length > 0) {
      cliArgs.push('--allowedTools', allowedTools.join(','));
    }
    if (disallowedTools && disallowedTools.length > 0) {
      cliArgs.push('--disallowedTools', disallowedTools.join(','));
    }

    const child = spawn(CLAUDE_BIN, cliArgs, {
      cwd,
      env: cleanChildEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    child.stdin.write(`${prompt}\n`, 'utf8');
    child.stdin.end();

    let stdoutBuf = '';
    let stderr = '';
    let finalEvent = null;
    let initModel = 'unknown';
    const mcpCalls = {};
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`Claude CLI timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    const processLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) return;
      try {
        const ev = JSON.parse(trimmed);
        if (ev.type === 'system' && ev.subtype === 'init' && ev.model) {
          initModel = ev.model;
        } else if (ev.type === 'assistant' && Array.isArray(ev.message?.content)) {
          for (const block of ev.message.content) {
            if (block.type === 'tool_use' && typeof block.name === 'string') {
              mcpCalls[block.name] = (mcpCalls[block.name] ?? 0) + 1;
            }
          }
        } else if (ev.type === 'result') {
          finalEvent = ev;
        }
      } catch {
        // ignore non-json fragments
      }
    };

    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      let nl;
      while ((nl = stdoutBuf.indexOf('\n')) !== -1) {
        processLine(stdoutBuf.slice(0, nl));
        stdoutBuf = stdoutBuf.slice(nl + 1);
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (stdoutBuf.trim()) processLine(stdoutBuf);
      if (code !== 0 || !finalEvent) {
        reject(
          new Error(
            `Claude CLI exited ${code} (finalEvent=${Boolean(finalEvent)}): ${stderr.slice(0, 400)}`,
          ),
        );
        return;
      }
      const models = Object.keys(finalEvent.modelUsage ?? {});
      resolve({
        result: String(finalEvent.result ?? ''),
        model: models[0] ?? initModel,
        durationMs: Number(finalEvent.duration_ms ?? 0),
        numTurns: Number(finalEvent.num_turns ?? 1),
        mcpCalls,
      });
    });
  });
}

function extractCodeBlocks(markdown) {
  const blocks = [];
  const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    blocks.push({ lang: (match[1] ?? '').toLowerCase(), code: (match[2] ?? '').trim() });
  }
  const tsxBlock =
    blocks.find((b) => ['tsx', 'typescript', 'ts', 'jsx'].includes(b.lang)) ?? blocks[0];
  const cssBlock = blocks.find((b) => b.lang === 'css');
  if (!tsxBlock) {
    throw new Error(`No TSX fenced code block found in model output:\n${markdown.slice(0, 500)}`);
  }
  return {
    tsx: `${tsxBlock.code}\n`,
    css: cssBlock ? `${cssBlock.code}\n` : '',
  };
}

function checkTypeScriptFile(tsxPath) {
  const tmpConfig = path.join(path.dirname(tsxPath), `.tsconfig.check.json`);
  const relCssDts = path
    .relative(path.dirname(tsxPath), path.join(HARNESS_DIR, 'css.d.ts'))
    .replace(/\\/g, '/');
  const relBase = path
    .relative(path.dirname(tsxPath), path.join(REPO_ROOT, 'tsconfig.base.json'))
    .replace(/\\/g, '/');
  fs.writeFileSync(
    tmpConfig,
    JSON.stringify(
      {
        extends: relBase,
        compilerOptions: {
          jsx: 'react-jsx',
          lib: ['ES2023', 'DOM', 'DOM.Iterable'],
          noEmit: true,
          moduleResolution: 'bundler',
          skipLibCheck: true,
        },
        files: [relCssDts, './Component.tsx'],
      },
      null,
      2,
    ),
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

function checkBoundLint(tsx, css, lintCtx) {
  const tsxDiags = lintTsx(tsx, lintCtx, { filePath: 'Component.tsx' });
  const cssDiags = css.trim() ? lintCss(css, lintCtx, { filePath: 'Component.module.css' }) : [];
  return [...tsxDiags, ...cssDiags];
}

function formatDiagnostics(tsErrors, lintDiags) {
  const lines = [];
  for (const err of tsErrors) {
    lines.push(`[TypeScript] ${err}`);
  }
  for (const diag of lintDiags) {
    const file = diag.filePath ?? 'file';
    lines.push(`[${diag.ruleId}] ${file}:${diag.line}:${diag.column} ${diag.message}`);
  }
  return lines.join('\n');
}

function writeTaskFiles(arm, taskId, tsx, css, meta) {
  const dir = path.join(OUTPUTS_DIR, arm, taskId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'Component.tsx'), tsx, 'utf8');
  fs.writeFileSync(path.join(dir, 'Component.module.css'), css, 'utf8');
  fs.writeFileSync(path.join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
}

function buildBaselinePrompt(task, guidelines) {
  return [
    'You are building a production React 19 UI component in TypeScript and CSS Modules.',
    'Follow the written Design System Guidelines below carefully.',
    '',
    guidelines,
    '',
    '## Task Specification',
    `Task: ${task.title}`,
    task.prompt,
    '',
    '## Output Contract (Strict)',
    '- Export a zero-prop default React component (`export default function Component()`).',
    '- Use only React (`react`) and `./Component.module.css` (do NOT import `@boundui/ui` or any third-party UI/icon packages; use crisp inline `<svg aria-hidden="true">` icons where needed).',
    '- Make all interactive states (filters, dialogs, drawers, tabs, forms, validation, toasts, menus) genuinely functional in local React state.',
    '- Reply with ONLY two fenced code blocks: first a ```tsx block for `Component.tsx`, then a ```css block for `Component.module.css`. No prose outside the code blocks.',
  ].join('\n');
}

function buildBoundPass1Prompt(task, agentsMd) {
  return [
    'You are building a production React 19 UI component using the Bound UI design system (`@boundui/ui` and `@boundui/tokens`).',
    'You have the live `bound` MCP server connected (`list_components`, `get_component_contract`, `search_tokens`).',
    'IMPORTANT: Call `list_components`, `get_component_contract` for each `@boundui/ui` component you plan to use, and `search_tokens` for any CSS tokens before writing code so every prop name, type, and token matches the real contract.',
    '',
    agentsMd,
    '',
    '## Task Specification',
    `Task: ${task.title}`,
    task.prompt,
    '',
    '## Output Contract (Strict)',
    '- Export a zero-prop default React component (`export default function Component()`).',
    '- Import UI primitives from `@boundui/ui` (the harness already wraps your component in `<ThemeProvider>` and `<ToastProvider>`, so you can call `useToast()` directly).',
    '- Put layout CSS in `./Component.module.css` wrapped in `@layer bound.app { ... }` using ONLY valid `--bound-*` tokens and logical CSS properties.',
    '- Do NOT import third-party icon packages; use crisp inline `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">` icons where needed.',
    '- Make every interactive state (filters, dialogs, drawers, tabs, forms, validation, toasts, menus) genuinely functional in local React state.',
    '- Reply with ONLY two fenced code blocks: first a ```tsx block for `Component.tsx`, then a ```css block for `Component.module.css` (leave CSS block minimal or empty if no layout CSS is needed). No prose outside the code blocks.',
  ].join('\n');
}

function buildRepairPrompt({ task, tsx, css, diagnosticsText, useBound }) {
  const modeLine = useBound
    ? 'Fix EVERY TypeScript and `@boundui/lint` diagnostic listed below. Call `get_component_contract`, `search_tokens`, and `validate_snippet` via the `bound` MCP server to verify zero diagnostics remain before outputting your final code. Never add `eslint-disable` or `stylelint-disable` comments.'
    : 'Fix ONLY the TypeScript compilation errors listed below so `Component.tsx` compiles cleanly under strict TypeScript, keeping the existing React + CSS Module design intact.';
  return [
    `Task: ${task.title}`,
    modeLine,
    '',
    '## Diagnostics to Resolve',
    '```text',
    diagnosticsText,
    '```',
    '',
    '## Current Component.tsx',
    '```tsx',
    tsx.trim(),
    '```',
    '',
    '## Current Component.module.css',
    '```css',
    css.trim(),
    '```',
    '',
    'Reply with ONLY two fenced code blocks: updated ```tsx for `Component.tsx` and updated ```css for `Component.module.css`. No prose outside the code blocks.',
  ].join('\n');
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const selectedTasks = EVAL_TASKS.filter((t) => args.tasks.includes(t.id));
  if (selectedTasks.length === 0) {
    throw new Error(`No matching tasks for: ${args.tasks.join(', ')}`);
  }

  const unprimedGuidelines = fs.readFileSync(
    path.join(BENCH_DIR, 'unprimed-guidelines.md'),
    'utf8',
  );
  const guidelines = fs.readFileSync(path.join(BENCH_DIR, 'baseline-guidelines.md'), 'utf8');
  const agentsMd = fs.readFileSync(path.join(REPO_ROOT, 'examples/AGENTS.md'), 'utf8');
  const lintCtx = buildLintContext();

  const mcpCfgPath = path.join(BENCH_DIR, '.mcp-eval.tmp.json');
  const emptyMcpCfgPath = path.join(BENCH_DIR, '.mcp-empty.tmp.json');
  fs.writeFileSync(
    mcpCfgPath,
    JSON.stringify({
      mcpServers: {
        bound: {
          command: 'node',
          args: [path.join(REPO_ROOT, 'packages/mcp/dist/bin.js')],
          cwd: REPO_ROOT,
        },
      },
    }),
    'utf8',
  );
  fs.writeFileSync(emptyMcpCfgPath, JSON.stringify({ mcpServers: {} }), 'utf8');

  const readOnlyMcpTools = [
    'mcp__bound__list_components',
    'mcp__bound__get_component_contract',
    'mcp__bound__search_tokens',
  ];
  const fullMcpTools = [...readOnlyMcpTools, 'mcp__bound__validate_snippet'];

  const isolatedBaselineCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bound-eval-baseline-'));
  console.log(
    `Running Bound UI Agent Eval: ${selectedTasks.length} tasks | arms=${args.arms.join(',')} | effort=${args.effort} | concurrency=${args.concurrency}`,
  );

  try {
    if (args.arms.includes('unprimed')) {
      console.log('\n=== ARM 0: Unprimed Prose Spec (Plain React + CSS, No Token Sheet) ===');
      await runPool(selectedTasks, args.concurrency, async (task) => {
        const metaPath = path.join(OUTPUTS_DIR, 'unprimed', task.id, 'meta.json');
        if (args.resume && fs.existsSync(metaPath)) {
          console.log(`[unprimed] skip (cached): ${task.id}`);
          return;
        }
        const start = Date.now();
        const res = await runClaude({
          prompt: buildBaselinePrompt(task, unprimedGuidelines),
          mcpConfigPath: emptyMcpCfgPath,
          allowedTools: [],
          model: args.model,
          effort: args.effort,
          cwd: isolatedBaselineCwd,
        });
        let { tsx, css } = extractCodeBlocks(res.result);
        writeTaskFiles('unprimed', task.id, tsx, css, { status: 'checking' });

        let tsErrors = checkTypeScriptFile(
          path.join(OUTPUTS_DIR, 'unprimed', task.id, 'Component.tsx'),
        );
        let compileRepairs = 0;
        let totalTurns = res.numTurns;
        if (tsErrors.length > 0) {
          compileRepairs = 1;
          const fix = await runClaude({
            prompt: buildRepairPrompt({
              task,
              tsx,
              css,
              diagnosticsText: formatDiagnostics(tsErrors, []),
              useBound: false,
            }),
            mcpConfigPath: emptyMcpCfgPath,
            allowedTools: [],
            model: args.model,
            effort: args.effort,
            cwd: isolatedBaselineCwd,
          });
          totalTurns += fix.numTurns;
          ({ tsx, css } = extractCodeBlocks(fix.result));
          writeTaskFiles('unprimed', task.id, tsx, css, { status: 'checking' });
          tsErrors = checkTypeScriptFile(
            path.join(OUTPUTS_DIR, 'unprimed', task.id, 'Component.tsx'),
          );
        }

        const lintDiags = checkBoundLint(tsx, css, lintCtx);
        writeTaskFiles('unprimed', task.id, tsx, css, {
          arm: 'unprimed',
          taskId: task.id,
          model: res.model,
          effort: args.effort,
          timestamp: new Date().toISOString(),
          elapsedMs: Date.now() - start,
          numTurns: totalTurns,
          compileRepairs,
          mcpCalls: {},
          tsErrorCount: tsErrors.length,
          lintDiagnosticCount: lintDiags.length,
        });
        console.log(
          `[unprimed] ${task.id}: model=${res.model} tsErr=${tsErrors.length} lint=${lintDiags.length} (${((Date.now() - start) / 1000).toFixed(1)}s)`,
        );
      });
    }

    if (args.arms.includes('baseline')) {
      console.log('\n=== ARM 1: Baseline (Prose Guidelines + React/CSS) ===');
      await runPool(selectedTasks, args.concurrency, async (task) => {
        const metaPath = path.join(OUTPUTS_DIR, 'baseline', task.id, 'meta.json');
        if (args.resume && fs.existsSync(metaPath)) {
          console.log(`[baseline] skip (cached): ${task.id}`);
          return;
        }
        const start = Date.now();
        const res = await runClaude({
          prompt: buildBaselinePrompt(task, guidelines),
          mcpConfigPath: emptyMcpCfgPath,
          allowedTools: [],
          model: args.model,
          effort: args.effort,
          cwd: isolatedBaselineCwd,
        });
        let { tsx, css } = extractCodeBlocks(res.result);
        writeTaskFiles('baseline', task.id, tsx, css, { status: 'checking' });

        let tsErrors = checkTypeScriptFile(
          path.join(OUTPUTS_DIR, 'baseline', task.id, 'Component.tsx'),
        );
        let compileRepairs = 0;
        let totalTurns = res.numTurns;
        if (tsErrors.length > 0) {
          compileRepairs = 1;
          const fix = await runClaude({
            prompt: buildRepairPrompt({
              task,
              tsx,
              css,
              diagnosticsText: formatDiagnostics(tsErrors, []),
              useBound: false,
            }),
            mcpConfigPath: emptyMcpCfgPath,
            allowedTools: [],
            model: args.model,
            effort: args.effort,
            cwd: isolatedBaselineCwd,
          });
          totalTurns += fix.numTurns;
          ({ tsx, css } = extractCodeBlocks(fix.result));
          writeTaskFiles('baseline', task.id, tsx, css, { status: 'checking' });
          tsErrors = checkTypeScriptFile(
            path.join(OUTPUTS_DIR, 'baseline', task.id, 'Component.tsx'),
          );
        }

        const lintDiags = checkBoundLint(tsx, css, lintCtx);
        writeTaskFiles('baseline', task.id, tsx, css, {
          arm: 'baseline',
          taskId: task.id,
          model: res.model,
          effort: args.effort,
          timestamp: new Date().toISOString(),
          elapsedMs: Date.now() - start,
          numTurns: totalTurns,
          compileRepairs,
          mcpCalls: {},
          tsErrorCount: tsErrors.length,
          lintDiagnosticCount: lintDiags.length,
        });
        console.log(
          `[baseline] ${task.id}: model=${res.model} tsErr=${tsErrors.length} lint=${lintDiags.length} (${((Date.now() - start) / 1000).toFixed(1)}s)`,
        );
      });
    }

    if (args.arms.includes('bound-pass1')) {
      console.log('\n=== ARM 2: Bound UI Pass 1 (Locked Primitives + Read-Only MCP) ===');
      await runPool(selectedTasks, args.concurrency, async (task) => {
        const metaPath = path.join(OUTPUTS_DIR, 'bound-pass1', task.id, 'meta.json');
        if (args.resume && fs.existsSync(metaPath)) {
          console.log(`[bound-pass1] skip (cached): ${task.id}`);
          return;
        }
        const start = Date.now();
        const res = await runClaude({
          prompt: buildBoundPass1Prompt(task, agentsMd),
          mcpConfigPath: mcpCfgPath,
          allowedTools: readOnlyMcpTools,
          disallowedTools: ['mcp__bound__validate_snippet'],
          model: args.model,
          effort: args.effort,
          cwd: REPO_ROOT,
          timeoutMs: 240000,
        });
        const { tsx, css } = extractCodeBlocks(res.result);
        writeTaskFiles('bound-pass1', task.id, tsx, css, { status: 'checking' });
        const tsErrors = checkTypeScriptFile(
          path.join(OUTPUTS_DIR, 'bound-pass1', task.id, 'Component.tsx'),
        );
        const lintDiags = checkBoundLint(tsx, css, lintCtx);
        writeTaskFiles('bound-pass1', task.id, tsx, css, {
          arm: 'bound-pass1',
          taskId: task.id,
          model: res.model,
          effort: args.effort,
          timestamp: new Date().toISOString(),
          elapsedMs: Date.now() - start,
          numTurns: res.numTurns,
          mcpCalls: res.mcpCalls,
          tsErrorCount: tsErrors.length,
          lintDiagnosticCount: lintDiags.length,
        });
        const totalMcp = Object.values(res.mcpCalls).reduce((a, b) => a + b, 0);
        console.log(
          `[bound-pass1] ${task.id}: model=${res.model} turns=${res.numTurns} mcp=${totalMcp} tsErr=${tsErrors.length} lint=${lintDiags.length} (${((Date.now() - start) / 1000).toFixed(1)}s)`,
        );
      });
    }

    if (args.arms.includes('bound-governed')) {
      console.log('\n=== ARM 3: Bound UI Governed Loop (MCP + Lint/TS Gate, <= 2 Repairs) ===');
      await runPool(selectedTasks, args.concurrency, async (task) => {
        const metaPath = path.join(OUTPUTS_DIR, 'bound-governed', task.id, 'meta.json');
        if (args.resume && fs.existsSync(metaPath)) {
          console.log(`[bound-governed] skip (cached): ${task.id}`);
          return;
        }
        const pass1Dir = path.join(OUTPUTS_DIR, 'bound-pass1', task.id);
        if (!fs.existsSync(path.join(pass1Dir, 'Component.tsx'))) {
          throw new Error(`Missing bound-pass1 output for ${task.id}. Run bound-pass1 first.`);
        }
        const start = Date.now();
        let tsx = fs.readFileSync(path.join(pass1Dir, 'Component.tsx'), 'utf8');
        let css = fs.existsSync(path.join(pass1Dir, 'Component.module.css'))
          ? fs.readFileSync(path.join(pass1Dir, 'Component.module.css'), 'utf8')
          : '';
        const pass1Meta = JSON.parse(fs.readFileSync(path.join(pass1Dir, 'meta.json'), 'utf8'));

        writeTaskFiles('bound-governed', task.id, tsx, css, { status: 'checking' });
        let tsErrors = checkTypeScriptFile(
          path.join(OUTPUTS_DIR, 'bound-governed', task.id, 'Component.tsx'),
        );
        let lintDiags = checkBoundLint(tsx, css, lintCtx);
        const initialTsErrors = tsErrors.length;
        const initialLintErrors = lintDiags.length;

        let repairPasses = 0;
        let totalTurns = pass1Meta.numTurns ?? 1;
        let model = pass1Meta.model ?? 'unknown';
        const mergedMcp = { ...(pass1Meta.mcpCalls ?? {}) };

        while ((tsErrors.length > 0 || lintDiags.length > 0) && repairPasses < MAX_REPAIR_PASSES) {
          repairPasses += 1;
          const fix = await runClaude({
            prompt: buildRepairPrompt({
              task,
              tsx,
              css,
              diagnosticsText: formatDiagnostics(tsErrors, lintDiags),
              useBound: true,
            }),
            mcpConfigPath: mcpCfgPath,
            allowedTools: fullMcpTools,
            model: args.model,
            effort: args.effort,
            cwd: REPO_ROOT,
            timeoutMs: 240000,
          });
          model = fix.model;
          totalTurns += fix.numTurns;
          for (const [k, v] of Object.entries(fix.mcpCalls)) {
            mergedMcp[k] = (mergedMcp[k] ?? 0) + v;
          }
          ({ tsx, css } = extractCodeBlocks(fix.result));
          writeTaskFiles('bound-governed', task.id, tsx, css, { status: 'checking' });
          tsErrors = checkTypeScriptFile(
            path.join(OUTPUTS_DIR, 'bound-governed', task.id, 'Component.tsx'),
          );
          lintDiags = checkBoundLint(tsx, css, lintCtx);
        }

        writeTaskFiles('bound-governed', task.id, tsx, css, {
          arm: 'bound-governed',
          taskId: task.id,
          model,
          effort: args.effort,
          timestamp: new Date().toISOString(),
          elapsedMs: (pass1Meta.elapsedMs ?? 0) + (Date.now() - start),
          repairElapsedMs: Date.now() - start,
          numTurns: totalTurns,
          repairPasses,
          mcpCalls: mergedMcp,
          initialTsErrors,
          initialLintErrors,
          tsErrorCount: tsErrors.length,
          lintDiagnosticCount: lintDiags.length,
        });
        console.log(
          `[bound-governed] ${task.id}: repairs=${repairPasses} tsErr=${initialTsErrors}->${tsErrors.length} lint=${initialLintErrors}->${lintDiags.length} (${((Date.now() - start) / 1000).toFixed(1)}s)`,
        );
      });
    }
  } finally {
    try {
      fs.rmSync(isolatedBaselineCwd, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
    for (const tmp of [mcpCfgPath, emptyMcpCfgPath]) {
      try {
        fs.unlinkSync(tmp);
      } catch {
        // ignore cleanup error
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
