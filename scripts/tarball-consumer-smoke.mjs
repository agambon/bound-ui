import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { gzipSync } from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGES = [
  { key: 'tokens', dir: 'packages/tokens' },
  { key: 'contracts', dir: 'packages/contracts' },
  { key: 'ui', dir: 'packages/ui' },
  { key: 'lint', dir: 'packages/lint' },
  { key: 'mcp', dir: 'packages/mcp' },
  { key: 'cli', dir: 'packages/cli' },
];

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(cmd, args, cwd, extraEnv = {}) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32' && cmd.endsWith('.cmd'),
    env: { ...process.env, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(`Tarball smoke assertion failed: ${message}`);
}

async function runMcpRoundTrip(mcpBin, workspaceRoot, expectedLocalId) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [mcpBin, '--root', workspaceRoot], {
      cwd: workspaceRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let buffer = '';
    let stderr = '';
    const responses = new Map();
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`MCP round trip timed out. stderr: ${stderr}`));
    }, 15_000);

    const send = (msg) => {
      child.stdin.write(`${JSON.stringify(msg)}\n`);
    };

    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });

    child.stdout.on('data', (chunk) => {
      buffer += String(chunk);
      for (;;) {
        const idx = buffer.indexOf('\n');
        if (idx === -1) break;
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.id !== undefined) responses.set(msg.id, msg);
        if (msg.id === 1) {
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          send({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: { name: 'list_components', arguments: {} },
          });
          send({
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: {
              name: 'validate_snippet',
              arguments: {
                code: '<button>Click</button>',
                syntax: 'tsx',
                filePath: 'src/App.tsx',
              },
            },
          });
        }
        if (responses.has(2) && responses.has(3)) {
          clearTimeout(timer);
          child.kill();
          const listPayload = JSON.parse(responses.get(2).result.content[0].text);
          const validatePayload = JSON.parse(responses.get(3).result.content[0].text);
          if (expectedLocalId) {
            const hasLocal = listPayload.components.some((c) => c.id === expectedLocalId);
            if (!hasLocal) {
              reject(new Error(`MCP list_components missing local component "${expectedLocalId}"`));
              return;
            }
          }
          if (
            !Array.isArray(validatePayload.diagnostics) ||
            validatePayload.diagnostics.length === 0
          ) {
            reject(new Error('MCP validate_snippet failed to report raw <button> drift.'));
            return;
          }
          resolve({
            componentCount: listPayload.count,
            validateFindings: validatePayload.diagnostics.length,
          });
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'tarball-smoke', version: '1.0.0' },
      },
    });
  });
}

async function main() {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'boundui-tarball-smoke-'));
  const tarDir = path.join(scratch, 'tarballs');
  fs.mkdirSync(tarDir, { recursive: true });

  try {
    console.log('1. Packing all 6 @boundui/* tarballs...');
    const tarballs = {};
    for (const pkg of PACKAGES) {
      const out = run(
        npmCmd,
        ['pack', '--pack-destination', tarDir, '--json'],
        path.join(ROOT, pkg.dir),
      );
      const parsed = JSON.parse(out);
      tarballs[pkg.key] = path.join(tarDir, parsed[0].filename);
    }

    // --- Scenario A: Production runtime install check (ZERO build-time tools) ---
    console.log('2. Verifying featherweight runtime install (@boundui/ui + @boundui/tokens)...');
    const runtimeApp = path.join(scratch, 'runtime-app');
    fs.mkdirSync(path.join(runtimeApp, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(runtimeApp, 'package.json'),
      JSON.stringify(
        {
          name: 'runtime-smoke',
          private: true,
          type: 'module',
          dependencies: {
            react: '19.3.1',
            'react-dom': '19.3.1',
            '@boundui/tokens': `file:${tarballs.tokens}`,
            '@boundui/contracts': `file:${tarballs.contracts}`,
            '@boundui/ui': `file:${tarballs.ui}`,
          },
          devDependencies: {
            vite: '8.4.2',
            '@vitejs/plugin-react': '6.3.1',
          },
          overrides: {
            '@boundui/tokens': `file:${tarballs.tokens}`,
            '@boundui/contracts': `file:${tarballs.contracts}`,
            '@boundui/ui': `file:${tarballs.ui}`,
          },
        },
        null,
        2,
      ),
    );
    run(npmCmd, ['install', '--no-audit', '--no-fund'], runtimeApp);

    for (const forbidden of ['style-dictionary', 'colorjs.io', 'zod']) {
      assert(
        !fs.existsSync(path.join(runtimeApp, 'node_modules', forbidden)),
        `Runtime UI install must not pull ${forbidden} into node_modules`,
      );
    }

    // Verify Next.js App Router 'use client' boundaries across @boundui/ui dist.
    const uiDist = path.join(runtimeApp, 'node_modules/@boundui/ui/dist');
    const buttonJs = fs.readFileSync(path.join(uiDist, 'components/button/Button.js'), 'utf8');
    const themeScriptJs = fs.readFileSync(path.join(uiDist, 'theme-script.js'), 'utf8');
    assert(/^['"]use client['"];/.test(buttonJs), 'Client UI modules must start with use client');
    assert(!themeScriptJs.includes('use client'), 'theme-script must remain server-safe');

    // Measure real per-route shipped gzip sizes INCLUDING @base-ui/react!
    fs.writeFileSync(
      path.join(runtimeApp, 'vite.config.mjs'),
      `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\nexport default defineConfig({ plugins: [react()] });\n`,
    );
    fs.writeFileSync(
      path.join(runtimeApp, 'index.html'),
      `<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>`,
    );
    fs.writeFileSync(
      path.join(runtimeApp, 'src/main.jsx'),
      [
        `import { createRoot } from 'react-dom/client';`,
        `import '@boundui/tokens/tokens.css';`,
        `import '@boundui/ui/base.css';`,
        `import '@boundui/ui/styles.css';`,
        `import { Button, ThemeProvider } from '@boundui/ui';`,
        `createRoot(document.getElementById('root')).render(<ThemeProvider><Button variant="primary">Save</Button></ThemeProvider>);`,
      ].join('\n'),
    );
    run(npmCmd, ['exec', 'vite', 'build'], runtimeApp);
    const assetsDir = path.join(runtimeApp, 'dist/assets');
    const buttonRouteGzip = fs
      .readdirSync(assetsDir)
      .filter((f) => f.endsWith('.js'))
      .reduce(
        (sum, f) => sum + gzipSync(fs.readFileSync(path.join(assetsDir, f)), { level: 9 }).length,
        0,
      );

    // 10-component form + overlay route including @base-ui/react + React
    fs.writeFileSync(
      path.join(runtimeApp, 'src/main.jsx'),
      [
        `import { createRoot } from 'react-dom/client';`,
        `import '@boundui/tokens/tokens.css';`,
        `import '@boundui/ui/base.css';`,
        `import '@boundui/ui/styles.css';`,
        `import { Alert, Badge, Button, Card, Checkbox, Dialog, Field, Input, Select, Switch, ThemeProvider } from '@boundui/ui';`,
        `function App() { return <ThemeProvider><Card><Alert tone="info" title="Ready">Ok</Alert><Badge>Live</Badge><Field required><Input label="Email" /></Field><Select label="Role" options={[{ value: 'a', label: 'A' }]} /><Checkbox label="Agree" /><Switch label="Alerts" /><Dialog title="Edit" trigger="Open"><Button variant="primary">Save</Button></Dialog></Card></ThemeProvider>; }`,
        `createRoot(document.getElementById('root')).render(<App />);`,
      ].join('\n'),
    );
    run(npmCmd, ['exec', 'vite', 'build'], runtimeApp);
    const tenCompRouteGzip = fs
      .readdirSync(assetsDir)
      .filter((f) => f.endsWith('.js'))
      .reduce(
        (sum, f) => sum + gzipSync(fs.readFileSync(path.join(assetsDir, f)), { level: 9 }).length,
        0,
      );
    console.log(
      `   Measured Vite shipped JS gzip (including React + @base-ui/react): Button route = ${buttonRouteGzip} B, 10-component route = ${tenCompRouteGzip} B`,
    );

    // --- Scenario B: Full governance + CLI + hoisted workspace subfolder ---
    console.log(
      '3. Testing hoisted workspace, CLI init/tokens/scaffold, hook, and MCP round trip...',
    );
    const workspaceRoot = path.join(scratch, 'hoisted-workspace');
    const appDir = path.join(workspaceRoot, 'apps/dashboard');
    fs.mkdirSync(path.join(appDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(workspaceRoot, 'package.json'),
      JSON.stringify(
        {
          name: 'hoisted-root',
          private: true,
          type: 'module',
          workspaces: ['apps/*'],
          devDependencies: {
            '@boundui/tokens': `file:${tarballs.tokens}`,
            '@boundui/contracts': `file:${tarballs.contracts}`,
            '@boundui/ui': `file:${tarballs.ui}`,
            '@boundui/lint': `file:${tarballs.lint}`,
            '@boundui/mcp': `file:${tarballs.mcp}`,
            '@boundui/cli': `file:${tarballs.cli}`,
            eslint: '10.17.0',
            'typescript-eslint': '8.58.2',
            stylelint: '18.2.0',
            react: '19.3.1',
            'react-dom': '19.3.1',
          },
          overrides: {
            '@boundui/tokens': `file:${tarballs.tokens}`,
            '@boundui/contracts': `file:${tarballs.contracts}`,
            '@boundui/ui': `file:${tarballs.ui}`,
            '@boundui/lint': `file:${tarballs.lint}`,
            '@boundui/mcp': `file:${tarballs.mcp}`,
            '@boundui/cli': `file:${tarballs.cli}`,
          },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(appDir, 'package.json'),
      JSON.stringify({ name: 'dashboard', private: true, type: 'module' }, null, 2),
    );
    run(npmCmd, ['install', '--no-audit', '--no-fund'], workspaceRoot);

    const cliBin = path.join(workspaceRoot, 'node_modules/@boundui/cli/dist/bin.js');

    // Run init --write, tokens build, and scaffold inside the hoisted subfolder app!
    run(process.execPath, [cliBin, 'init', '--write'], appDir);
    run(process.execPath, [cliBin, 'tokens', 'build', '--out', 'src/styles/bound-tokens'], appDir);
    run(process.execPath, [cliBin, 'scaffold', 'StatusBanner'], appDir);
    assert(
      fs.existsSync(path.join(appDir, 'src/styles/bound-tokens/tokens.tailwind.css')),
      'CLI tokens build must emit tokens.tailwind.css',
    );
    const updatedGuard = JSON.parse(
      fs.readFileSync(path.join(appDir, 'bound-guard.config.json'), 'utf8'),
    );
    assert(
      updatedGuard.tokensManifest === './src/styles/bound-tokens/tokens.manifest.json',
      `CLI tokens build must update tokensManifest, got ${String(updatedGuard.tokensManifest)}`,
    );

    // Parse and execute the ACTUAL written .mcp.json and .claude/settings.json commands from appDir!
    const writtenMcp = JSON.parse(fs.readFileSync(path.join(appDir, '.mcp.json'), 'utf8'));
    const writtenMcpBin = path.resolve(appDir, writtenMcp.mcpServers.bound.args[0]);
    assert(
      fs.existsSync(writtenMcpBin),
      `Written .mcp.json binary does not exist: ${writtenMcp.mcpServers.bound.args[0]}`,
    );
    const mcpResult = await runMcpRoundTrip(writtenMcpBin, appDir, 'status-banner');
    console.log(
      `   Hoisted MCP round trip (via written .mcp.json) passed: ${mcpResult.componentCount} components (including local status-banner), ${mcpResult.validateFindings} drift finding(s).`,
    );

    const writtenClaude = JSON.parse(
      fs.readFileSync(path.join(appDir, '.claude/settings.json'), 'utf8'),
    );
    const writtenHookCmd = String(writtenClaude.hooks.PostToolUse[0].hooks[0].command);
    const hookScriptRel = writtenHookCmd.replace(/^node\s+/, '').trim();
    const writtenHookBin = path.resolve(appDir, hookScriptRel);
    assert(
      fs.existsSync(writtenHookBin),
      `Written .claude/settings.json hook binary does not exist: ${hookScriptRel}`,
    );

    // Verify Stylelint hook (bad CSS fails with exit 2; scaffolded StatusBanner.module.css passes with exit 0).
    fs.writeFileSync(
      path.join(appDir, 'stylelint.config.mjs'),
      [
        `import { loadBoundGuardConfig } from '@boundui/lint/config';`,
        `import { createBoundStylelintPlugins, recommendedStylelintRules } from '@boundui/lint/stylelint';`,
        `const { stylelintOptions, rules } = loadBoundGuardConfig(import.meta.dirname);`,
        `export default { plugins: createBoundStylelintPlugins(), rules: recommendedStylelintRules(stylelintOptions, rules) };`,
      ].join('\n'),
    );
    const scaffoldCss = path.join(
      appDir,
      'src/components/governed/status-banner/StatusBanner.module.css',
    );
    execFileSync(process.execPath, [writtenHookBin], {
      cwd: appDir,
      input: JSON.stringify({ tool_input: { file_path: scaffoldCss } }),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const badCss = path.join(appDir, 'src/bad.css');
    fs.writeFileSync(badCss, '.bad { color: #12ab34; }\n');
    let hookExited = 0;
    try {
      execFileSync(process.execPath, [writtenHookBin], {
        cwd: appDir,
        input: JSON.stringify({ tool_input: { file_path: badCss } }),
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      hookExited = err.status;
      assert(
        String(err.stderr).includes('bound/no-hardcoded-color'),
        'Hook stderr must carry Stylelint diagnostic',
      );
    }
    assert(hookExited === 2, `Expected Stylelint hook exit code 2, got ${hookExited}`);

    // Verify ESLint branch of the written hook on a raw <button> TSX edit!
    fs.writeFileSync(
      path.join(appDir, 'eslint.config.mjs'),
      [
        `import tseslint from 'typescript-eslint';`,
        `import { loadBoundGuardConfig } from '@boundui/lint/config';`,
        `import { recommendedConfig } from '@boundui/lint/eslint';`,
        `const loaded = loadBoundGuardConfig(import.meta.dirname);`,
        `export default tseslint.config(`,
        `  ...tseslint.configs.recommended,`,
        `  { ...recommendedConfig(loaded.eslintOptions, loaded.rules), files: loaded.config.governedAppGlobs },`,
        `);`,
      ].join('\n'),
    );
    const badTsx = path.join(appDir, 'src/BadButton.tsx');
    fs.writeFileSync(badTsx, 'export const BadButton = () => <button type="button">Go</button>;\n');
    let eslintHookExited = 0;
    try {
      execFileSync(process.execPath, [writtenHookBin], {
        cwd: appDir,
        input: JSON.stringify({ tool_input: { file_path: badTsx } }),
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      eslintHookExited = err.status;
      assert(
        String(err.stderr).includes('bound/no-raw-html-controls'),
        `ESLint hook stderr must carry bound/no-raw-html-controls, got: ${err.stderr}`,
      );
    }
    assert(eslintHookExited === 2, `Expected ESLint hook exit code 2, got ${eslintHookExited}`);
    console.log(
      '   Written .claude/settings.json hook passed: scaffold CSS exit 0, bad CSS exit 2, raw <button> TSX exit 2.',
    );

    // --- Scenario C: Real React 18.3.1 render & forwardRef compatibility ---
    console.log('4. Verifying real React 18.3.1 compatibility...');
    const react18App = path.join(scratch, 'react18-app');
    fs.mkdirSync(react18App, { recursive: true });
    fs.writeFileSync(
      path.join(react18App, 'package.json'),
      JSON.stringify(
        {
          name: 'react18-smoke',
          private: true,
          type: 'module',
          dependencies: {
            react: '18.3.1',
            'react-dom': '18.3.1',
            '@boundui/tokens': `file:${tarballs.tokens}`,
            '@boundui/contracts': `file:${tarballs.contracts}`,
            '@boundui/ui': `file:${tarballs.ui}`,
          },
          overrides: {
            '@boundui/tokens': `file:${tarballs.tokens}`,
            '@boundui/contracts': `file:${tarballs.contracts}`,
            '@boundui/ui': `file:${tarballs.ui}`,
          },
        },
        null,
        2,
      ),
    );
    run(npmCmd, ['install', '--no-audit', '--no-fund'], react18App);
    fs.writeFileSync(
      path.join(react18App, 'check-react18.mjs'),
      [
        `import React from 'react';`,
        `import { renderToString } from 'react-dom/server';`,
        `import { Button, Checkbox, Field, IconButton, Input, Select, Switch, Textarea, ThemeProvider } from '@boundui/ui';`,
        `if (!React.version.startsWith('18.3.')) throw new Error('Expected React 18.3.x, got ' + React.version);`,
        `const btnRef = React.createRef();`,
        `const html = renderToString(`,
        `  React.createElement(ThemeProvider, { theme: 'dark', dir: 'rtl' },`,
        `    React.createElement(Field, { description: 'Work address', required: true },`,
        `      React.createElement(Input, { label: 'Email', name: 'email' }),`,
        `    ),`,
        `    React.createElement(Textarea, { label: 'Bio', name: 'bio' }),`,
        `    React.createElement(Checkbox, { label: 'Subscribe' }),`,
        `    React.createElement(Switch, { label: 'Alerts' }),`,
        `    React.createElement(Select, { label: 'Role', options: [{ value: 'a', label: 'Admin' }] }),`,
        `    React.createElement(Button, { ref: btnRef, variant: 'primary', type: 'submit', name: 'intent', value: 'save' }, 'Save'),`,
        `    React.createElement(IconButton, { label: 'Close', icon: React.createElement('span', { 'aria-hidden': true }, 'x') }),`,
        `  ),`,
        `);`,
        `if (!html.includes('name="intent"') || !html.includes('value="save"')) throw new Error('Button name/value missing in React 18 SSR output');`,
        `console.log('   React ' + React.version + ' SSR + Context.Provider (8 components) passed (' + html.length + ' chars).');`,
      ].join('\n'),
    );
    const r18Out = run(process.execPath, ['check-react18.mjs'], react18App);
    process.stdout.write(r18Out);

    // --- Scenario D: Standalone Multi-Page Reference SaaS App from packed tarballs ---
    console.log('5. Verifying standalone Reference SaaS app from packed tarballs...');
    const saasDir = path.join(scratch, 'reference-saas');
    fs.cpSync(path.join(ROOT, 'examples/reference-saas'), saasDir, {
      recursive: true,
      filter: (src) => !src.includes('node_modules') && !src.includes(`${path.sep}dist`),
    });
    const saasPkgPath = path.join(saasDir, 'package.json');
    const saasPkg = JSON.parse(fs.readFileSync(saasPkgPath, 'utf8'));
    saasPkg.dependencies['@boundui/tokens'] = `file:${tarballs.tokens}`;
    saasPkg.dependencies['@boundui/ui'] = `file:${tarballs.ui}`;
    saasPkg.devDependencies['@boundui/cli'] = `file:${tarballs.cli}`;
    saasPkg.devDependencies['@boundui/contracts'] = `file:${tarballs.contracts}`;
    saasPkg.devDependencies['@boundui/lint'] = `file:${tarballs.lint}`;
    saasPkg.overrides = {
      '@boundui/tokens': `file:${tarballs.tokens}`,
      '@boundui/contracts': `file:${tarballs.contracts}`,
      '@boundui/ui': `file:${tarballs.ui}`,
      '@boundui/lint': `file:${tarballs.lint}`,
      '@boundui/mcp': `file:${tarballs.mcp}`,
      '@boundui/cli': `file:${tarballs.cli}`,
    };
    fs.writeFileSync(saasPkgPath, `${JSON.stringify(saasPkg, null, 2)}\n`, 'utf8');
    run(npmCmd, ['install', '--no-audit', '--no-fund'], saasDir);
    run(npmCmd, ['run', 'typecheck'], saasDir);
    run(npmCmd, ['run', 'lint'], saasDir);
    run(npmCmd, ['run', 'build'], saasDir);

    const saasAssetsDir = path.join(saasDir, 'dist/assets');
    const saasFiles = fs.readdirSync(saasAssetsDir);
    const saasJsGzip = saasFiles
      .filter((f) => f.endsWith('.js'))
      .reduce(
        (sum, f) =>
          sum + gzipSync(fs.readFileSync(path.join(saasAssetsDir, f)), { level: 9 }).length,
        0,
      );
    const saasCssGzip = saasFiles
      .filter((f) => f.endsWith('.css'))
      .reduce(
        (sum, f) =>
          sum + gzipSync(fs.readFileSync(path.join(saasAssetsDir, f)), { level: 9 }).length,
        0,
      );
    console.log(
      `   Reference SaaS passed tsc + ESLint + Stylelint + Vite build: shipped JS gzip = ${saasJsGzip} B (incl. React + Base UI + RHF + Zod + DatePicker), CSS gzip = ${saasCssGzip} B.`,
    );

    console.log('\nAll tarball consumer smoke tests PASSED.');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
