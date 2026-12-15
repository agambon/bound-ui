import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { SITE_CONFIG } from '../site.config.ts';
import { distOriginProblems, productionOriginProblem } from './csp-hash.mjs';

// Builds the site for its production origin and proves the output is deployable: the HTML, the
// sitemap, llms.txt, and the Apache config all name the same origin, and the full static check
// suite passes.
// Usage: npm run release

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT, 'apps', 'web', 'dist');

function fail(message) {
  console.error(`release.mjs failed: ${message}`);
  process.exit(1);
}

/** Runs one npm script from the repository root, stopping the release if it fails. */
function npmRun(script, env) {
  console.log(`\n> npm run ${script}`);
  // npm is a .cmd shim on Windows, which Node only spawns through a shell. The command is a fixed
  // string, so the shell sees no outside input.
  const result = spawnSync(`npm run ${script}`, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    shell: true,
    stdio: 'inherit',
  });
  if (result.error) fail(`npm run ${script} could not start: ${result.error.message}`);
  if (result.status !== 0) fail(`npm run ${script} exited with ${result.status}.`);
}

function readDist(relative) {
  const file = path.join(DIST_DIR, relative);
  if (!fs.existsSync(file)) fail(`apps/web/dist/${relative} is missing after the build.`);
  return fs.readFileSync(file, 'utf8');
}

// Checked before building so a placeholder origin fails in a second, not after a full build.
const originProblem = productionOriginProblem(SITE_CONFIG.origin);
if (originProblem) {
  fail(`SITE_CONFIG.origin ${originProblem}. Set the production origin in site.config.ts.`);
}

npmRun('build', { REQUIRE_PRODUCTION_ORIGIN: '1' });

const parityProblems = distOriginProblems({
  indexHtml: readDist('index.html'),
  sitemapIndexXml: readDist('sitemap-index.xml'),
  llmsTxt: readDist('llms.txt'),
  origin: SITE_CONFIG.origin,
  allowedExternalUrls: [SITE_CONFIG.repoUrl],
});
if (parityProblems.length > 0) fail(parityProblems.join('; '));

const htaccess = readDist('.htaccess');
for (const required of ['Content-Security-Policy', '<IfModule mod_rewrite.c>']) {
  if (!htaccess.includes(required)) fail(`apps/web/dist/.htaccess has no ${required}.`);
}

npmRun('ci:check', { REQUIRE_DIST: '1' });

console.log(
  `\nRelease build for ${SITE_CONFIG.origin} is ready in apps/web/dist. After uploading it, run: node scripts/smoke-live.mjs ${SITE_CONFIG.origin}`,
);
