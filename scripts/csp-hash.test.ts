import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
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
  isPlaceholderOrigin,
  productionOriginProblem,
  sha256Csp,
} from './csp-hash.mjs';

// The built-site checks read apps/web/dist, which `npm run build` produces. Locally they skip when
// dist is absent; CI and REQUIRE_DIST=1 make a missing build fail instead.
const DIST = path.resolve(import.meta.dirname, '..', 'apps', 'web', 'dist');
const HAS_DIST = fs.existsSync(path.join(DIST, 'index.html'));
const REQUIRE_DIST = Boolean(process.env.CI) || process.env.REQUIRE_DIST === '1';
const GOOGLE_HOSTS = ['googletagmanager.com', 'google-analytics.com', 'analytics.google.com'];

function cspOf(htaccess: string): string {
  const lines = htaccess.split('\n').filter((line) => line.includes('Content-Security-Policy'));
  expect(lines).toHaveLength(1);
  const value = /Content-Security-Policy "([^"]+)"/.exec(lines[0] ?? '')?.[1];
  if (!value) throw new Error('Content-Security-Policy header has no quoted value.');
  return value;
}

function directive(csp: string, name: string): string[] {
  return (new RegExp(`(?:^|; )${name} ([^;]+)`).exec(csp)?.[1] ?? '').split(' ');
}

function htmlPages(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) htmlPages(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

describe('extractInlineHashes', () => {
  it('hashes inline scripts and styles, normalizing CRLF, and skips external and JSON-LD scripts', () => {
    const html = [
      '<script>a()\r\n</script>',
      '<script data-src="x">b()</script>',
      '<script src="/x.js"></script>',
      '<script type="application/ld+json">{"@type":"WebSite"}</script>',
      '<script>  </script>',
      '<style>.c{}</style>',
    ].join('');
    const { scriptHashes, styleHashes } = extractInlineHashes(html);
    expect([...scriptHashes]).toEqual([sha256Csp('a()\n'), sha256Csp('b()')]);
    expect([...styleHashes]).toEqual([sha256Csp('.c{}')]);
  });
});

describe('buildHtaccessContent', () => {
  const base = {
    scriptHashes: new Set(["'sha256-b'", "'sha256-a'"]),
    styleHashes: new Set(["'sha256-s'"]),
    origin: 'https://example.invalid',
  };

  it('opens no Google host when GA4 is off', () => {
    const htaccess = buildHtaccessContent({ ...base, ga4Id: '' });
    for (const host of GOOGLE_HOSTS) expect(htaccess).not.toContain(host);
  });

  it('allows the GA4 loader and beacons when a measurement id is set, but no frames', () => {
    const csp = cspOf(buildHtaccessContent({ ...base, ga4Id: 'G-TEST123' }));
    expect(directive(csp, 'script-src')).toContain('https://www.googletagmanager.com');
    expect(directive(csp, 'connect-src')).toContain('https://*.google-analytics.com');
    expect(directive(csp, 'img-src')).toContain('https://*.google-analytics.com');
    expect(directive(csp, 'frame-src')).toEqual(["'self'"]);
  });

  it('opens the Cloudflare Web Analytics hosts only while cloudflareInsights is on', () => {
    const off = buildHtaccessContent({ ...base, ga4Id: '' });
    expect(off).not.toContain('cloudflareinsights.com');
    const csp = cspOf(buildHtaccessContent({ ...base, ga4Id: '', cloudflareInsights: true }));
    expect(directive(csp, 'script-src')).toContain('https://static.cloudflareinsights.com');
    expect(directive(csp, 'connect-src')).toContain('https://cloudflareinsights.com');
  });

  it('adds the newsletter origin to connect-src only when configured', () => {
    const off = buildHtaccessContent({ ...base, ga4Id: '' });
    expect(off).not.toContain('subscribe.example.com');
    const csp = cspOf(
      buildHtaccessContent({
        ...base,
        ga4Id: '',
        newsletterOrigin: 'https://subscribe.example.com',
      }),
    );
    expect(directive(csp, 'connect-src')).toContain('https://subscribe.example.com');
    expect(directive(csp, 'script-src')).not.toContain('https://subscribe.example.com');
  });

  it('sorts hashes, gates HSTS on the hsts flag, and marks only hashed Astro chunks immutable', () => {
    const htaccess = buildHtaccessContent({ ...base, ga4Id: '' });
    const csp = cspOf(htaccess);
    expect(directive(csp, 'script-src').slice(0, 3)).toEqual([
      "'self'",
      "'sha256-a'",
      "'sha256-b'",
    ]);
    expect(directive(csp, 'style-src')).toEqual(["'self'", "'sha256-s'"]);
    expect(htaccess).not.toContain('Strict-Transport-Security');
    const withHsts = buildHtaccessContent({ ...base, ga4Id: '', hsts: true });
    expect(withHsts).toContain('Header always set Strict-Transport-Security "max-age=31536000"');
    const immutableRules = htaccess
      .split('\n')
      .filter((line) => line.includes('IMMUTABLE_ASSET=1'))
      .map((line) => line.trim());
    expect(immutableRules).toEqual([
      'SetEnvIf Request_URI "^/_astro/.*\\.(js|css)$" IMMUTABLE_ASSET=1',
    ]);
    expect(htaccess).toMatch(/\|woff2\)\$">\n\s+Header set Cache-Control "public, max-age=604800"/);
    expect(htaccess).toMatch(
      /\(md\|txt\|xml\|webmanifest\|json\)\$">\n\s+Header set Cache-Control "public, max-age=3600"/,
    );
  });
});

describe('resolveGa4Id', () => {
  it('defaults to off when unset, disables on empty/off/none, and rejects malformed ids', () => {
    expect(resolveGa4Id(undefined)).toBe('');
    expect(resolveGa4Id('')).toBe('');
    expect(resolveGa4Id('   ')).toBe('');
    expect(resolveGa4Id('off')).toBe('');
    expect(resolveGa4Id('NONE')).toBe('');
    expect(resolveGa4Id(' G-ABCDEF1234 ')).toBe('G-ABCDEF1234');
    for (const invalid of ['false', '0', 'UA-123456-1', 'GTM-ABCDEF', 'G-123']) {
      expect(() => resolveGa4Id(invalid), invalid).toThrow();
    }
  });
});

describe('resolveNewsletter and resolveCloudflareInsights', () => {
  it('defaults both to off so forks ship zero external tracking or endpoints', () => {
    expect(SITE_CONFIG.newsletter).toBeNull();
    expect(SITE_CONFIG.cloudflareInsights).toBe(false);
    expect(resolveNewsletter()).toBeNull();
    expect(resolveNewsletter({ endpoint: 'off' })).toBeNull();
    expect(resolveCloudflareInsights(undefined)).toBe(false);
  });

  it('parses valid opt-in newsletter and Cloudflare env flags and rejects invalid values', () => {
    expect(
      resolveNewsletter({
        endpoint: 'https://subscribe.example.com/subscribe',
        list: 'updates',
        engage: 'true',
      }),
    ).toEqual({
      endpoint: 'https://subscribe.example.com/subscribe',
      list: 'updates',
      engage: true,
    });
    expect(resolveCloudflareInsights('true')).toBe(true);
    expect(resolveCloudflareInsights('false')).toBe(false);
    expect(() => resolveNewsletter({ endpoint: 'http://insecure.example.com/sub' })).toThrow();
    expect(() => resolveNewsletter({ endpoint: 'not-a-url' })).toThrow();
    expect(() => resolveCloudflareInsights('maybe')).toThrow();
  });
});

describe('isPlaceholderOrigin', () => {
  it('flags localhost and reserved test TLDs but not real domains', () => {
    for (const origin of [
      'http://localhost:4321',
      'https://example.invalid',
      'https://site.example',
      'https://site.test',
      'https://app.localhost',
    ]) {
      expect(isPlaceholderOrigin(origin), origin).toBe(true);
    }
    for (const origin of ['https://boundui.com', 'https://docs.boundui.com']) {
      expect(isPlaceholderOrigin(origin), origin).toBe(false);
    }
  });
});

describe('productionOriginProblem', () => {
  it('rejects placeholders, plain http, documentation domains, and raw IP addresses', () => {
    for (const origin of [
      'https://example.invalid',
      'http://boundui.com',
      'https://example.com',
      'https://www.example.org',
      'https://example.net',
      'https://203.0.113.7',
      'https://[2001:db8::1]',
    ]) {
      expect(productionOriginProblem(origin), origin).not.toBeNull();
    }
    for (const origin of ['https://boundui.com', 'https://docs.boundui.com']) {
      expect(productionOriginProblem(origin), origin).toBeNull();
    }
  });
});

describe('distOriginProblems', () => {
  const sitemap = (origin: string) =>
    `<sitemapindex><sitemap><loc>${origin}/sitemap-0.xml</loc></sitemap></sitemapindex>`;
  const index = (origin: string) => `<head><link rel="canonical" href="${origin}/"></head>`;

  it('passes when the canonical link and every sitemap entry use the origin', () => {
    const origin = 'https://boundui.com';
    expect(
      distOriginProblems({ indexHtml: index(origin), sitemapIndexXml: sitemap(origin), origin }),
    ).toEqual([]);
  });

  it('reports HTML or a sitemap built for another origin, and a missing canonical link', () => {
    const origin = 'https://boundui.com';
    const stale = 'https://example.invalid';
    expect(
      distOriginProblems({ indexHtml: index(stale), sitemapIndexXml: sitemap(stale), origin }),
    ).toHaveLength(2);
    // A shared prefix is not the same host.
    expect(
      distOriginProblems({
        indexHtml: index(`${origin}.evil`),
        sitemapIndexXml: sitemap(origin),
        origin,
      }),
    ).toHaveLength(1);
    expect(
      distOriginProblems({ indexHtml: '<head></head>', sitemapIndexXml: sitemap(origin), origin }),
    ).toEqual(['apps/web/dist/index.html has no canonical link']);
  });

  it('checks every llms.txt link against the origin when the agent index is passed', () => {
    const origin = 'https://boundui.com';
    const built = { indexHtml: index(origin), sitemapIndexXml: sitemap(origin), origin };
    const llms = (host: string) =>
      `- [Tokens](${host}/tokens/): tokens\n- [Button](${origin}/contracts/button.md): button\n`;
    expect(distOriginProblems({ ...built, llmsTxt: llms(origin) })).toEqual([]);
    expect(
      distOriginProblems({
        ...built,
        llmsTxt: `${llms(origin)}Repository: [https://github.com/agambon/bound-ui](https://github.com/agambon/bound-ui)\n`,
        allowedExternalUrls: ['https://github.com/agambon/bound-ui'],
      }),
    ).toEqual([]);
    expect(distOriginProblems({ ...built, llmsTxt: llms('https://example.invalid') })).toEqual([
      'apps/web/dist/llms.txt link https://example.invalid/tokens/ does not start with https://boundui.com/',
    ]);
    expect(distOriginProblems({ ...built, llmsTxt: '# Bound UI\n' })).toEqual([
      'apps/web/dist/llms.txt links to no routes',
    ]);
  });
});

describe('buildHtaccessContent canonical redirects', () => {
  const hashes = { scriptHashes: new Set<string>(), styleHashes: new Set<string>(), ga4Id: '' };
  const build = (origin: string) => buildHtaccessContent({ ...hashes, origin });
  const ruleLines = (htaccess: string) =>
    htaccess
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('Rewrite'));

  const HTTPS_RULE = [
    'RewriteCond %{HTTPS} !=on',
    'RewriteCond %{HTTP:X-Forwarded-Proto} !https',
    String.raw`RewriteCond %{REQUEST_URI} !^/\.well-known/`,
    String.raw`RewriteCond %{THE_REQUEST} !\s+/\.well-known/`,
  ];
  const INDEX_RULE = String.raw`RewriteCond %{THE_REQUEST} \s/+(.*/)?index\.html[\s?]`;

  it('omits every redirect for a placeholder origin so local previews stay put', () => {
    const htaccess = build('https://example.invalid');
    expect(htaccess).not.toContain('<IfModule mod_rewrite.c>');
    expect(htaccess).not.toContain('Rewrite');
  });

  it('emits HTTPS, www to apex, index.html, and trailing slash redirects for an apex origin', () => {
    const rules = ruleLines(build('https://boundui.com'));
    expect(rules).toEqual([
      'RewriteEngine On',
      ...HTTPS_RULE,
      'RewriteRule ^ https://boundui.com%{REQUEST_URI} [R=301,L]',
      String.raw`RewriteCond %{HTTP_HOST} ^www\.boundui\.com$ [NC]`,
      String.raw`RewriteCond %{REQUEST_URI} !^/\.well-known/`,
      String.raw`RewriteCond %{THE_REQUEST} !\s+/\.well-known/`,
      'RewriteRule ^ https://boundui.com%{REQUEST_URI} [R=301,L]',
      INDEX_RULE,
      String.raw`RewriteRule ^(.*/)?index\.html$ https://boundui.com/$1 [R=301,L]`,
      String.raw`RewriteRule ^demo/?$ https://boundui.com/create/ [R=301,L]`,
      'RewriteCond %{REQUEST_FILENAME} -d',
      'RewriteCond %{REQUEST_URI} !/$',
      'RewriteRule ^(.*[^/])$ https://boundui.com/$1/ [R=301,L]',
    ]);
    // ANDed conditions: an [OR] would redirect forever behind a TLS-terminating proxy.
    expect(rules.join('\n')).not.toContain('[OR]');
  });

  it('skips the www rule for a subdomain origin but keeps the other redirects', () => {
    const rules = ruleLines(build('https://docs.boundui.com'));
    expect(rules.some((line) => line.includes('HTTP_HOST'))).toBe(false);
    expect(rules).toEqual([
      'RewriteEngine On',
      ...HTTPS_RULE,
      'RewriteRule ^ https://docs.boundui.com%{REQUEST_URI} [R=301,L]',
      INDEX_RULE,
      String.raw`RewriteRule ^(.*/)?index\.html$ https://docs.boundui.com/$1 [R=301,L]`,
      String.raw`RewriteRule ^demo/?$ https://docs.boundui.com/create/ [R=301,L]`,
      'RewriteCond %{REQUEST_FILENAME} -d',
      'RewriteCond %{REQUEST_URI} !/$',
      'RewriteRule ^(.*[^/])$ https://docs.boundui.com/$1/ [R=301,L]',
    ]);
  });
});

describe('EmailEngage.astro origin parity', () => {
  it('extracts https://.../engage URLs only from inline scripts', () => {
    expect(
      extractEngageUrl('<script is:inline>var g="https://news.example.com/engage";</script>'),
    ).toBe('https://news.example.com/engage');
    expect(extractEngageUrl('<!-- https://news.example.com/engage -->')).toBeNull();
    expect(extractEngageUrl('<script src="/engage.js"></script>')).toBeNull();
  });

  it('never hardcodes a personal engage endpoint in tracked source', () => {
    const engagePath = path.resolve(
      import.meta.dirname,
      '..',
      'apps',
      'web',
      'src',
      'components',
      'static',
      'EmailEngage.astro',
    );
    expect(extractEngageUrl(fs.readFileSync(engagePath, 'utf8'))).toBeNull();
  });
});

describe('apps/web dist presence', () => {
  it.runIf(REQUIRE_DIST)('exists when CI or REQUIRE_DIST=1 asks for the built site', () => {
    expect(HAS_DIST, `${DIST} is missing. Run npm run build first.`).toBe(true);
  });
});

describe.skipIf(!HAS_DIST)('built apps/web/dist/.htaccess', () => {
  const read = () => fs.readFileSync(path.join(DIST, '.htaccess'), 'utf8');

  it('ships one hash based policy with no eval and no unsafe-inline in script-src or style-src; style attributes use style-src-attr', () => {
    const csp = cspOf(read());
    expect(directive(csp, 'script-src').some((source) => source.startsWith("'sha256-"))).toBe(true);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(directive(csp, 'script-src')).not.toContain("'unsafe-inline'");
    expect(directive(csp, 'style-src')).not.toContain("'unsafe-inline'");
    expect(directive(csp, 'style-src-attr')).toEqual(["'unsafe-inline'"]);
    expect(directive(csp, 'worker-src')).toEqual(["'self'"]);
    expect(directive(csp, 'frame-src')).toEqual(["'self'"]);
  });

  it('allows every inline script and style on every built page by hash', () => {
    const csp = cspOf(read());
    const scriptSrc = directive(csp, 'script-src');
    const styleSrc = directive(csp, 'style-src');
    const pages = htmlPages(DIST);
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      const where = path.relative(DIST, page);
      const { scriptHashes, styleHashes } = extractInlineHashes(fs.readFileSync(page, 'utf8'));
      for (const hash of scriptHashes) expect(scriptSrc, `${where} inline script`).toContain(hash);
      for (const hash of styleHashes) expect(styleSrc, `${where} inline style`).toContain(hash);
    }
  });
});
