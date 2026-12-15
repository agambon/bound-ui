import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { DIST_DIR, productionHeaders } from './helpers';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/** Serves apps/web/dist the way the production Apache config does, headers and 404 page included. */
export default async function globalSetup(): Promise<() => Promise<void>> {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error(`${DIST_DIR}/index.html is missing. Run npm run build before Playwright.`);
  }
  const securityHeaders = productionHeaders();
  if (!securityHeaders['Content-Security-Policy']) {
    throw new Error(
      'apps/web/dist/.htaccess has no Content-Security-Policy. Run npm run build:htaccess.',
    );
  }
  const notFoundPage = path.join(DIST_DIR, '404.html');

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath.endsWith('/')) relPath += 'index.html';
    const fullPath = path.resolve(DIST_DIR, `.${relPath}`);
    const found =
      fullPath.startsWith(DIST_DIR + path.sep) &&
      fs.existsSync(fullPath) &&
      fs.statSync(fullPath).isFile();
    const file = found ? fullPath : notFoundPage;
    res.writeHead(found ? 200 : 404, {
      ...securityHeaders,
      'Content-Type': MIME_TYPES[path.extname(file)] ?? 'application/octet-stream',
    });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  process.env.TEST_BASE_URL = `http://127.0.0.1:${addr.port}`;

  return async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  };
}
