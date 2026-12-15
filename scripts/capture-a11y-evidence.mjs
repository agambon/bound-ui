/* global document, window */
// document and window are used only inside page.evaluate callbacks, which run in the browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT, 'apps', 'web', 'dist');
const PUBLIC_OUT = path.join(ROOT, 'apps', 'web', 'public', 'a11y-evidence');
const JSON_OUT = path.join(ROOT, 'apps', 'web', 'src', 'data', 'a11y-evidence', 'evidence.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://127.0.0.1');
    let rel = decodeURIComponent(u.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const full = path.resolve(DIST_DIR, `.${rel}`);
    if (!full.startsWith(DIST_DIR) || !fs.existsSync(full)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] ?? 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error(
    `capture-a11y-evidence.mjs failed: no built site at ${DIST_DIR}. Run npm run build:web first.`,
  );
  process.exit(1);
}

fs.mkdirSync(PUBLIC_OUT, { recursive: true });
const { server, baseUrl } = await startStaticServer();
const browser = await chromium.launch({ headless: true });
const browserVersion = `Chromium ${browser.version()} (emulated)`;
const now = new Date();
// Local calendar date, so an evening capture is not stamped with the next UTC day.
const capturedAt = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, '0'),
  String(now.getDate()).padStart(2, '0'),
].join('-');

const captures = [];
const width = 960;
const height = 540;

try {
  for (const palette of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width, height },
      colorScheme: palette,
      forcedColors: 'active',
    });
    const page = await context.newPage();
    // Capture the Tokens page; the Docs accessibility section displays these images.
    const response = await page.goto(`${baseUrl}/tokens/`, { waitUntil: 'networkidle' });
    if (!response?.ok()) {
      throw new Error(`GET /tokens/ returned ${response?.status() ?? 'no response'}.`);
    }
    // Astro removes the ssr attribute from an island once it has hydrated.
    await page.waitForFunction(
      () =>
        document.querySelectorAll('astro-island').length > 0 &&
        document.querySelectorAll('astro-island[ssr]').length === 0,
    );
    await page.evaluate(() => document.fonts.ready);
    const forced = await page.evaluate(() => window.matchMedia('(forced-colors: active)').matches);
    if (!forced) throw new Error(`Forced colors did not activate for the ${palette} capture.`);
    await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible' });
    // Tab to a real control so the forced-colors Highlight focus ring is captured live.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(150);

    const pngBuf = await page.screenshot({ fullPage: false });
    const fileName = `forced-colors-${palette}.webp`;
    const outPath = path.join(PUBLIC_OUT, fileName);
    await sharp(pngBuf).webp({ quality: 86 }).toFile(outPath);

    captures.push({
      palette,
      src: `/a11y-evidence/${fileName}`,
      width,
      height,
      browser: browserVersion,
      capturedAt,
    });
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

fs.writeFileSync(JSON_OUT, `${JSON.stringify({ captures }, null, 2)}\n`, 'utf8');
console.log(`Captured ${captures.length} forced-colors evidence images (${browserVersion}).`);
process.exit(0);
