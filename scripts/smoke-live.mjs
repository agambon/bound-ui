import process from 'node:process';
import { SITE_CONFIG } from '../site.config.ts';

// Read-only checks against a deployed site: canonical redirects, status codes, content types, and
// security headers. Sends only GET requests and never follows a redirect, so each hop is checked.
// Usage: node scripts/smoke-live.mjs https://your.domain

const USAGE = 'Usage: node scripts/smoke-live.mjs https://<domain>';
const TIMEOUT_MS = 15_000;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const PERMANENT_REDIRECTS = new Set([301, 308]);
const NOT_FOUND_TEXT = 'Page not found';
const REQUIRE_HSTS = SITE_CONFIG.hsts || process.env.REQUIRE_HSTS === '1';

function parseOrigin(arg) {
  if (!arg) return null;
  try {
    const url = new URL(arg);
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

const originUrl = parseOrigin(process.argv[2]);
if (!originUrl) {
  console.error(USAGE);
  process.exit(1);
}
const origin = originUrl.origin;
const { host, hostname } = originUrl;
// Matches the www rule scripts/csp-hash.mjs writes: only a two label apex gets a www redirect.
const isApex = !hostname.startsWith('www.') && hostname.split('.').length === 2;

let failures = 0;

function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n      ${detail}`}`);
}

async function get(url) {
  return fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': 'release-smoke-check' },
  });
}

/** Runs one check; a network error or timeout counts as a failure instead of stopping the run. */
async function check(label, url, assert) {
  try {
    const response = await get(url);
    const problem = await assert(response);
    report(!problem, label, problem);
  } catch (error) {
    report(false, label, `${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function redirectsTo(expected) {
  return (response) => {
    const location = response.headers.get('location');
    if (!PERMANENT_REDIRECTS.has(response.status)) {
      return `expected a 301 or 308 to ${expected}, got ${response.status}${location ? ` to ${location}` : ''}`;
    }
    return location === expected ? null : `redirects to ${location}, expected ${expected}`;
  };
}

function okWithType(type) {
  return (response) => {
    if (response.status !== 200) return `expected 200, got ${response.status}`;
    if (!type) return null;
    const contentType = response.headers.get('content-type') ?? '';
    return contentType.startsWith(type) ? null : `expected ${type}, got "${contentType}"`;
  };
}

function securityHeaderProblems(response) {
  const problems = [];
  if (!response.headers.get('content-security-policy')) problems.push('no Content-Security-Policy');
  if (
    REQUIRE_HSTS &&
    !/max-age=\d+/.test(response.headers.get('strict-transport-security') ?? '')
  ) {
    problems.push('no Strict-Transport-Security max-age');
  }
  if (response.headers.get('x-content-type-options')?.toLowerCase() !== 'nosniff') {
    problems.push('X-Content-Type-Options is not nosniff');
  }
  return problems;
}

console.log(`Smoke checking ${origin}\n`);

await check('HTTP redirects to HTTPS', `http://${host}/`, redirectsTo(`${origin}/`));
if (isApex) {
  await check(
    'www redirects to the apex host',
    `https://www.${host}/docs/`,
    redirectsTo(`${origin}/docs/`),
  );
}
await check('/index.html redirects to /', `${origin}/index.html`, redirectsTo(`${origin}/`));
await check(
  '/components/index.html redirects to /components/',
  `${origin}/components/index.html`,
  redirectsTo(`${origin}/components/`),
);
await check(
  '/components redirects to /components/',
  `${origin}/components`,
  redirectsTo(`${origin}/components/`),
);

await check('/ serves HTML with security headers', `${origin}/`, (response) => {
  const problems = securityHeaderProblems(response);
  if (response.status !== 200) problems.unshift(`expected 200, got ${response.status}`);
  return problems.length ? problems.join('; ') : null;
});
await check(
  'An unknown page returns the custom 404 with security headers',
  `${origin}/no-such-page/`,
  async (response) => {
    const problems = securityHeaderProblems(response);
    if (response.status !== 404) problems.unshift(`expected 404, got ${response.status}`);
    const body = await response.text();
    if (!body.includes(NOT_FOUND_TEXT)) problems.push(`body does not contain "${NOT_FOUND_TEXT}"`);
    return problems.length ? problems.join('; ') : null;
  },
);
await check(
  'ACME challenges stay reachable over HTTP',
  `http://${host}/.well-known/acme-challenge/probe`,
  (response) =>
    REDIRECT_STATUSES.has(response.status)
      ? `redirected with ${response.status} to ${response.headers.get('location')}`
      : null,
);

for (const [file, type] of [
  ['/favicon.ico', ''],
  ['/robots.txt', 'text/plain'],
  ['/llms.txt', 'text/plain'],
  ['/agents.md', 'text/markdown'],
  ['/contracts/button.md', 'text/markdown'],
  ['/sitemap-index.xml', ''],
  ['/site.webmanifest', 'application/manifest+json'],
  ['/og-image.png', 'image/png'],
  ['/og-tokens.png', 'image/png'],
  ['/og-motion.png', 'image/png'],
  ['/og-checker.png', 'image/png'],
  ['/og-components.png', 'image/png'],
  ['/og-create.png', 'image/png'],
  ['/og-benchmarks.png', 'image/png'],
  ['/og-docs.png', 'image/png'],
]) {
  await check(
    `${file} returns 200${type ? ` as ${type}` : ''}`,
    `${origin}${file}`,
    okWithType(type),
  );
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
