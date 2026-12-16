/**
 * The routes every browser engine audits for accessibility; Chromium also audits every other built
 * page. The docs coverage table and the end to end suite both read this list, so the published
 * count and the tested set cannot drift apart.
 */
export const CORE_ROUTES = [
  '/',
  '/tokens/',
  '/motion/',
  '/checker/',
  '/components/',
  '/components/dialog/',
  '/create/',
  '/benchmarks/',
  '/docs/',
  '/privacy/',
] as const;
