import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import dotenv from 'dotenv';
import {
  SITE_CONFIG,
  resolveCloudflareInsights,
  resolveGa4Id,
  resolveNewsletter,
} from '../site.config.ts';
import {
  buildHtaccessContent,
  distOriginProblems,
  extractEngageUrl,
  extractInlineHashes,
  productionOriginProblem,
} from './csp-hash.mjs';

// Anchor every path to the repository root so running from another cwd never silently fails.
const ROOT = path.resolve(import.meta.dirname, '..');
const WEB_DIR = path.join(ROOT, 'apps', 'web');
const DIST_DIR = path.join(WEB_DIR, 'dist');
const ASSETS_DIR = path.join(DIST_DIR, '_astro');
const HTACCESS_OUT = path.join(DIST_DIR, '.htaccess');
const GA4_LOADER_HOST = 'googletagmanager.com';

function fail(message) {
  console.error(`build-htaccess.mjs failed: ${message}`);
  process.exit(1);
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// Release builds must point at the real domain; local builds keep the placeholder origin.
const requireProductionOrigin =
  process.env.REQUIRE_PRODUCTION_ORIGIN === '1' ||
  (process.env.CI === 'true' && process.env.ALLOW_PLACEHOLDER_ORIGIN !== '1');
const originProblem = requireProductionOrigin && productionOriginProblem(SITE_CONFIG.origin);
if (originProblem) {
  fail(
    `SITE_CONFIG.origin ${originProblem}. Set the production origin in site.config.ts, or set ALLOW_PLACEHOLDER_ORIGIN=1 for a CI dry run.`,
  );
}

// Load .env files in Astro/Vite production precedence (later files override earlier ones).
const loadedEnv = {};
for (const envName of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  const full = path.join(WEB_DIR, envName);
  if (fs.existsSync(full)) Object.assign(loadedEnv, dotenv.parse(fs.readFileSync(full, 'utf8')));
}
// Same resolution the web build uses, so the CSP opens external hosts exactly when the bundle uses them.
const envValue = (name) => process.env[name] ?? loadedEnv[name];
const GA4_ID = resolveGa4Id(envValue('PUBLIC_GA4_ID'));
const NEWSLETTER = resolveNewsletter({
  endpoint: envValue('PUBLIC_NEWSLETTER_ENDPOINT'),
  list: envValue('PUBLIC_NEWSLETTER_LIST'),
  engage: envValue('PUBLIC_NEWSLETTER_ENGAGE'),
});
const CLOUDFLARE_INSIGHTS = resolveCloudflareInsights(envValue('PUBLIC_CLOUDFLARE_INSIGHTS'));

const INDEX_HTML = path.join(DIST_DIR, 'index.html');
const SITEMAP_INDEX = path.join(DIST_DIR, 'sitemap-index.xml');
const LLMS_TXT = path.join(DIST_DIR, 'llms.txt');
for (const file of [INDEX_HTML, SITEMAP_INDEX, LLMS_TXT]) {
  if (!fs.existsSync(file)) fail(`${file} is missing. Run npm run build:web first.`);
}

// The redirects below are written for SITE_CONFIG.origin, so the HTML, sitemap, and llms.txt must
// have been built for it.
const parityProblems = distOriginProblems({
  indexHtml: fs.readFileSync(INDEX_HTML, 'utf8'),
  sitemapIndexXml: fs.readFileSync(SITEMAP_INDEX, 'utf8'),
  llmsTxt: fs.readFileSync(LLMS_TXT, 'utf8'),
  origin: SITE_CONFIG.origin,
  allowedExternalUrls: [SITE_CONFIG.repoUrl],
});
if (parityProblems.length > 0) {
  fail(`${parityProblems.join('; ')}. Rebuild the site after changing SITE_CONFIG.origin.`);
}

/**
 * Adds every /_astro/ chunk a page references, plus the chunks those import, to `loaded`. Astro
 * emits a chunk for each component <script> even when the page never renders it, so a chunk on
 * disk proves nothing; only a referenced one runs.
 */
function collectLoadedChunks(html, loaded) {
  const queue = [...html.matchAll(/="\/_astro\/([\w.-]+\.js)"/g)].map((match) => match[1]);
  while (queue.length > 0) {
    const name = queue.pop();
    const file = path.join(ASSETS_DIR, name);
    if (loaded.has(name) || !fs.existsSync(file)) continue;
    loaded.add(name);
    for (const match of fs
      .readFileSync(file, 'utf8')
      .matchAll(/["'`](?:\.\/|\/_astro\/)([\w.-]+\.js)["'`]/g)) {
      queue.push(match[1]);
    }
  }
}

const distFiles = walk(DIST_DIR);
const htmlFiles = distFiles.filter((file) => file.endsWith('.html'));
const scriptHashes = new Set();
const styleHashes = new Set();
const loadedChunks = new Set();
let htmlLoadsGa4 = false;
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const hashes = extractInlineHashes(html);
  for (const hash of hashes.scriptHashes) scriptHashes.add(hash);
  for (const hash of hashes.styleHashes) styleHashes.add(hash);
  htmlLoadsGa4 ||= html.includes(GA4_LOADER_HOST);
  collectLoadedChunks(html, loadedChunks);
}

// The CSP must allow exactly what the pages load: a stale env or a stale dist would otherwise
// block analytics silently, or open Google hosts for a build that never calls them.
const loadedChunkBodies = [...loadedChunks].map((name) =>
  fs.readFileSync(path.join(ASSETS_DIR, name), 'utf8'),
);
const bundleLoadsGa4 =
  htmlLoadsGa4 || loadedChunkBodies.some((body) => body.includes(GA4_LOADER_HOST));
if (bundleLoadsGa4 !== Boolean(GA4_ID)) {
  fail(
    bundleLoadsGa4
      ? `the built bundle loads ${GA4_LOADER_HOST} but GA4 resolves to off (PUBLIC_GA4_ID is empty or off). Rebuild the site with the same environment.`
      : `GA4 resolves to ${GA4_ID} but the built bundle never loads ${GA4_LOADER_HOST}. Rebuild the site with the same environment.`,
  );
}
if (GA4_ID && !loadedChunkBodies.some((body) => body.includes(GA4_ID))) {
  fail(
    `GA4 resolves to ${GA4_ID}, but none of the loaded chunks contain that measurement id. Rebuild the site with the same environment.`,
  );
}

const enableHsts = SITE_CONFIG.hsts || process.env.ENABLE_HSTS === '1';
const newsletterOrigin = NEWSLETTER ? new URL(NEWSLETTER.endpoint).origin : '';
const builtEngageUrl = extractEngageUrl(fs.readFileSync(INDEX_HTML, 'utf8'));
if (NEWSLETTER?.engage) {
  if (!builtEngageUrl) {
    fail(
      'PUBLIC_NEWSLETTER_ENGAGE is enabled, but apps/web/dist/index.html has no inline https://.../engage script. Rebuild the site with the same environment.',
    );
  }
  const engageOrigin = new URL(builtEngageUrl).origin;
  if (engageOrigin !== newsletterOrigin) {
    fail(
      `Built engage script posts to ${engageOrigin} while newsletter endpoint is on ${newsletterOrigin}. Rebuild the site with the same environment.`,
    );
  }
} else if (builtEngageUrl) {
  fail(
    `apps/web/dist/index.html contains an engage script (${builtEngageUrl}) while PUBLIC_NEWSLETTER_ENGAGE is off. Rebuild the site with the same environment.`,
  );
}
fs.writeFileSync(
  HTACCESS_OUT,
  buildHtaccessContent({
    scriptHashes,
    styleHashes,
    ga4Id: GA4_ID,
    origin: SITE_CONFIG.origin,
    hsts: enableHsts,
    cloudflareInsights: CLOUDFLARE_INSIGHTS,
    newsletterOrigin,
  }),
  'utf8',
);
console.log(
  `Wrote apps/web/dist/.htaccess (${htmlFiles.length} HTML files, ${scriptHashes.size} script hashes, ${styleHashes.size} style hashes, GA4 ${GA4_ID ? `on (${GA4_ID})` : 'off'}, HSTS ${enableHsts ? 'on' : 'off'}, Cloudflare Web Analytics ${CLOUDFLARE_INSIGHTS ? 'on' : 'off'}, newsletter ${newsletterOrigin ? `on (${newsletterOrigin})` : 'off'}).`,
);
