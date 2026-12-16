import crypto from 'node:crypto';

const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const STYLE_RE = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
// The lookbehind keeps attributes such as data-src="..." from counting as an external script.
const EXTERNAL_SRC_RE = /(?<![\w-])src\s*=/i;
const JSON_LD_RE = /type\s*=\s*["']application\/ld\+json["']/i;

/** CSP source expression for one inline element body. */
export function sha256Csp(content) {
  // Browsers normalize CRLF to LF before hashing inline script and style bodies.
  const normalized = content.replace(/\r\n/g, '\n');
  const digest = crypto.createHash('sha256').update(normalized, 'utf8').digest('base64');
  return `'sha256-${digest}'`;
}

/**
 * Hashes every inline script and style body in one HTML document. External scripts and JSON-LD
 * data blocks are skipped because CSP never executes them as inline script.
 */
export function extractInlineHashes(html) {
  const scriptHashes = new Set();
  const styleHashes = new Set();
  for (const [, attrs = '', body = ''] of html.matchAll(SCRIPT_RE)) {
    if (EXTERNAL_SRC_RE.test(attrs) || JSON_LD_RE.test(attrs) || !body.trim()) continue;
    scriptHashes.add(sha256Csp(body));
  }
  for (const [, , body = ''] of html.matchAll(STYLE_RE)) {
    if (body.trim()) styleHashes.add(sha256Csp(body));
  }
  return { scriptHashes, styleHashes };
}

/** Extracts the https://.../engage endpoint URL inside an inline <script> block, or null. */
export function extractEngageUrl(source) {
  for (const [, attrs = '', body = ''] of source.matchAll(SCRIPT_RE)) {
    if (EXTERNAL_SRC_RE.test(attrs) || JSON_LD_RE.test(attrs)) continue;
    const match = /https:\/\/[^"'\s`)]+\/engage\b/.exec(body);
    if (match) return match[0];
  }
  return null;
}

// Cloudflare injects its Web Analytics beacon at the edge, so the page never references it.
const CLOUDFLARE_INSIGHTS_SCRIPT = ['https://static.cloudflareinsights.com'];
const CLOUDFLARE_INSIGHTS_BEACONS = ['https://cloudflareinsights.com'];
const GA4_SCRIPT = ['https://www.googletagmanager.com'];
const GA4_BEACONS = [
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
  'https://*.googletagmanager.com',
];
const GA4_IMAGES = [
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
  'https://www.googletagmanager.com',
];
const COMPRESSED_MIME_TYPES = [
  'text/html',
  'text/plain',
  'text/css',
  'text/javascript',
  'application/javascript',
  'application/json',
  'application/manifest+json',
  'application/xml',
  'text/xml',
  'image/svg+xml',
  'text/markdown',
].join(' ');

const PLACEHOLDER_SUFFIXES = ['.invalid', '.example', '.test', '.localhost'];

/** True for origins that can never be the live site: localhost and the reserved test TLDs. */
export function isPlaceholderOrigin(origin) {
  const { hostname } = new URL(origin);
  return (
    hostname === 'localhost' || PLACEHOLDER_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  );
}

// RFC 2606 documentation domains: real TLDs, so isPlaceholderOrigin lets them through for local use.
const DOCUMENTATION_DOMAINS = ['example.com', 'example.org', 'example.net'];
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** Why `origin` cannot be the live site a release points at, or null when it can. */
export function productionOriginProblem(origin) {
  const { protocol, hostname } = new URL(origin);
  if (isPlaceholderOrigin(origin)) return `${origin} is a placeholder origin`;
  if (protocol !== 'https:') return `${origin} is not an https: origin`;
  if (
    DOCUMENTATION_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))
  ) {
    return `${origin} is a reserved documentation domain`;
  }
  // URL keeps IPv6 hosts in brackets, so any bracketed hostname is a raw address.
  if (IPV4_RE.test(hostname) || hostname.startsWith('[')) return `${origin} is a raw IP address`;
  return null;
}

/**
 * Every way the built HTML, sitemap, and llms.txt disagree with `origin`. The Apache redirects are
 * generated from the origin at .htaccess time, so a dist built for another origin would redirect
 * visitors to one host while the canonical tags, sitemap, and agent index advertise a different one.
 * `llmsTxt` is optional so callers without the agent index still get the HTML and sitemap checks.
 */
export function distOriginProblems({
  indexHtml,
  sitemapIndexXml,
  llmsTxt,
  origin,
  allowedExternalUrls = [],
}) {
  const problems = [];
  const prefix = `${new URL(origin).origin}/`;
  const allowedExternal = new Set(allowedExternalUrls.filter(Boolean));
  const canonicalTag = /<link\b[^>]*\brel=["']?canonical\b[^>]*>/i.exec(indexHtml)?.[0];
  const canonical = canonicalTag && /\bhref=["']?([^"'\s>]+)/i.exec(canonicalTag)?.[1];
  if (!canonical) problems.push('apps/web/dist/index.html has no canonical link');
  else if (!canonical.startsWith(prefix)) {
    problems.push(`apps/web/dist/index.html canonical ${canonical} does not start with ${prefix}`);
  }
  const locs = [...sitemapIndexXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] ?? '');
  if (locs.length === 0) problems.push('apps/web/dist/sitemap-index.xml lists no sitemaps');
  for (const loc of locs.filter((url) => !url.startsWith(prefix))) {
    problems.push(`apps/web/dist/sitemap-index.xml entry ${loc} does not start with ${prefix}`);
  }
  if (llmsTxt !== undefined) {
    // Every Markdown link in the agent index is a site route, a machine mirror, or an explicitly allowed external URL (such as the repo).
    const links = [...llmsTxt.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)].map(
      (match) => match[1] ?? '',
    );
    if (links.length === 0) problems.push('apps/web/dist/llms.txt links to no routes');
    for (const link of links.filter(
      (url) => !url.startsWith(prefix) && !allowedExternal.has(url),
    )) {
      problems.push(`apps/web/dist/llms.txt link ${link} does not start with ${prefix}`);
    }
  }
  return problems;
}

/**
 * Canonical URL redirects for a real HTTPS origin. Behind a TLS-terminating proxy such as
 * Cloudflare, Apache can see plain HTTP for a visitor's HTTPS request, so the HTTPS check also
 * requires the forwarded protocol to be non-HTTPS; an `[OR]` there would redirect forever. ACME
 * challenges under /.well-known/ stay reachable over HTTP. Every redirect names the https origin directly, so the trailing slash rule
 * also stops mod_dir's DirectorySlash from issuing an http:// hop.
 */
function rewriteBlock(origin) {
  const { host, hostname, protocol } = new URL(origin);
  if (protocol !== 'https:' || isPlaceholderOrigin(origin)) return '';
  const target = `https://${host}`;
  const escapedHost = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const apex = !hostname.startsWith('www.') && hostname.split('.').length === 2;
  const lines = [
    '<IfModule mod_rewrite.c>',
    '  RewriteEngine On',
    '',
    '  RewriteCond %{HTTPS} !=on',
    '  RewriteCond %{HTTP:X-Forwarded-Proto} !https',
    String.raw`  RewriteCond %{REQUEST_URI} !^/\.well-known/`,
    String.raw`  RewriteCond %{THE_REQUEST} !\s+/\.well-known/`,
    `  RewriteRule ^ ${target}%{REQUEST_URI} [R=301,L]`,
    ...(apex
      ? [
          '',
          String.raw`  RewriteCond %{HTTP_HOST} ^www\.${escapedHost}$ [NC]`,
          String.raw`  RewriteCond %{REQUEST_URI} !^/\.well-known/`,
          String.raw`  RewriteCond %{THE_REQUEST} !\s+/\.well-known/`,
          `  RewriteRule ^ ${target}%{REQUEST_URI} [R=301,L]`,
        ]
      : []),
    '',
    String.raw`  RewriteCond %{THE_REQUEST} \s/+(.*/)?index\.html[\s?]`,
    String.raw`  RewriteRule ^(.*/)?index\.html$ ${target}/$1 [R=301,L]`,
    '',
    String.raw`  RewriteRule ^demo/?$ ${target}/create/ [R=301,L]`,
    '',
    '  RewriteCond %{REQUEST_FILENAME} -d',
    '  RewriteCond %{REQUEST_URI} !/$',
    `  RewriteRule ^(.*[^/])$ ${target}/$1/ [R=301,L]`,
    '</IfModule>',
    '',
    '',
  ];
  return lines.join('\n');
}

/**
 * The complete Apache config for the static build. Google hosts appear only when ga4Id is set,
 * Cloudflare Web Analytics hosts only when cloudflareInsights is on, the newsletter endpoint origin
 * only when newsletterOrigin is set, HSTS only when hsts is enabled (after apex and www certs
 * verify), and canonical redirects only for a real https origin so local previews never bounce to
 * production.
 */
export function buildHtaccessContent({
  scriptHashes,
  styleHashes,
  ga4Id,
  origin,
  hsts = false,
  cloudflareInsights = false,
  newsletterOrigin = '',
}) {
  const ga4 = Boolean(ga4Id);
  const scriptSrc = [
    "'self'",
    ...[...scriptHashes].sort(),
    ...(cloudflareInsights ? CLOUDFLARE_INSIGHTS_SCRIPT : []),
    ...(ga4 ? GA4_SCRIPT : []),
  ];
  const styleSrc = ["'self'", ...[...styleHashes].sort()];
  const imgSrc = ["'self'", ...(ga4 ? GA4_IMAGES : [])];
  const connectSrc = [
    "'self'",
    ...(cloudflareInsights ? CLOUDFLARE_INSIGHTS_BEACONS : []),
    ...(ga4 ? GA4_BEACONS : []),
    ...(newsletterOrigin ? [newsletterOrigin] : []),
  ];

  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "worker-src 'self'",
    `style-src ${styleSrc.join(' ')}`,
    "style-src-attr 'unsafe-inline'",
    `img-src ${imgSrc.join(' ')}`,
    "font-src 'self'",
    `connect-src ${connectSrc.join(' ')}`,
    // gtag.js reports through fetch and image beacons and never opens a frame.
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
  const hstsLine = hsts ? '  Header always set Strict-Transport-Security "max-age=31536000"\n' : '';

  return `# Generated by scripts/build-htaccess.mjs for ${origin}
Options -Indexes
ErrorDocument 404 /404.html

${rewriteBlock(origin)}<IfModule mod_mime.c>
  AddType application/javascript .js
  AddType text/css .css
  AddType application/json .json
  AddType application/manifest+json .webmanifest
  AddType image/svg+xml .svg
  AddType image/webp .webp
  AddType font/woff2 .woff2
  AddType "text/markdown; charset=utf-8" .md
  AddType "text/plain; charset=utf-8" .txt
</IfModule>

<IfModule mod_brotli.c>
  AddOutputFilterByType BROTLI_COMPRESS ${COMPRESSED_MIME_TYPES}
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE ${COMPRESSED_MIME_TYPES}
</IfModule>

<IfModule mod_headers.c>
  # Only Astro's content-hashed chunks are immutable. Fonts keep stable names, so they get a week.
  SetEnvIf Request_URI "^/_astro/.*\\.(js|css)$" IMMUTABLE_ASSET=1

  <FilesMatch "\\.(html|js|css)$">
    Header set Cache-Control "no-cache, must-revalidate" env=!IMMUTABLE_ASSET
  </FilesMatch>

  <FilesMatch "\\.(md|txt|xml|webmanifest|json)$">
    Header set Cache-Control "public, max-age=3600"
  </FilesMatch>

  <FilesMatch "\\.(png|jpg|jpeg|webp|avif|gif|svg|ico|woff2)$">
    Header set Cache-Control "public, max-age=604800"
  </FilesMatch>

  Header set Cache-Control "public, max-age=31536000, immutable" env=IMMUTABLE_ASSET

${hstsLine}  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
  Header always set Content-Security-Policy "${csp}"
</IfModule>

<Files ".ftp-deploy-sync-state.json">
  Require all denied
</Files>
`;
}
