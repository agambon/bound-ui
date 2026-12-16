export interface NewsletterConfig {
  /** POST endpoint receiving { email, list, website, startedAt }. */
  readonly endpoint: string;
  /** List slug passed to the endpoint. */
  readonly list: string;
  /** Strip and verify ?et= newsletter click tokens via the same origin's /engage endpoint. */
  readonly engage?: boolean;
}

export interface SiteConfig {
  readonly displayName: string;
  readonly description: string;
  readonly author: string;
  readonly authorUrl: string;
  readonly projectsUrl: string;
  readonly origin: string;
  readonly repoUrl: string;
  /** Optional footer release-notes signup; defaults to null so forks never ship email collection. */
  readonly newsletter: NewsletterConfig | null;
  /** Emit Strict-Transport-Security only after HTTPS certs verify on apex and www. */
  readonly hsts: boolean;
  /** Allow the Cloudflare Web Analytics beacon in the CSP; defaults to false for forks. */
  readonly cloudflareInsights: boolean;
}

// Standalone constants so the browser analytics chunk never bundles SITE_CONFIG.
export const PRODUCTION_HOST = 'boundui.com';
/** Default GA4 measurement id; empty by default so forks ship zero analytics unless configured. */
export const GA4_DEFAULT_ID = '';
const OFF_VALUES = new Set(['', 'off', 'none']);
const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on']);
const FALSE_VALUES = new Set(['', '0', 'false', 'no', 'off']);
const GA4_ID_PATTERN = /^G-[A-Z0-9]{6,}$/;

export const SITE_CONFIG: SiteConfig = {
  displayName: 'Bound UI',
  description:
    'A self-enforcing React 18.3 and 19 design system built on Base UI with verified OKLCH contrast, CSS linear() motion governance, locked component contracts, lint plugins, and a local MCP server.',
  author: 'Alexander Gambon',
  authorUrl: 'https://alexandergambon.com',
  projectsUrl: 'https://alexandergambon.com/projects',
  origin: `https://${PRODUCTION_HOST}`,
  repoUrl: 'https://github.com/agambon/bound-ui',
  newsletter: null,
  hsts: false,
  cloudflareInsights: false,
};

function parseBooleanFlag(envValue: string | undefined, name: string, fallback: boolean): boolean {
  if (envValue === undefined) return fallback;
  const normalized = envValue.trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) return true;
  if (FALSE_VALUES.has(normalized)) return false;
  throw new Error(`Invalid ${name} value "${envValue}". Expected "true" or "false".`);
}

/**
 * The GA4 measurement id a build ships. A defined PUBLIC_GA4_ID wins over the default, and an empty
 * string, "off", or "none" disables analytics safely across every shell. Invalid ids fail the build.
 * The web app and scripts/build-htaccess.mjs both resolve through here so bundle and CSP stay synced.
 */
export function resolveGa4Id(envValue: string | undefined): string {
  const value = (envValue ?? GA4_DEFAULT_ID).trim();
  if (OFF_VALUES.has(value.toLowerCase())) return '';
  if (!GA4_ID_PATTERN.test(value)) {
    throw new Error(
      `Invalid GA4 measurement id "${value}". Expected a G-XXXXXXXXXX id, "", "off", or "none".`,
    );
  }
  return value;
}

export interface NewsletterEnv {
  readonly endpoint?: string | undefined;
  readonly list?: string | undefined;
  readonly engage?: string | undefined;
}

/**
 * Resolves optional footer newsletter settings from PUBLIC_NEWSLETTER_* env vars (falling back to
 * SITE_CONFIG.newsletter, which defaults to null). Validates https:// endpoints so bundle and CSP
 * always agree.
 */
export function resolveNewsletter(env: NewsletterEnv = {}): NewsletterConfig | null {
  if (env.endpoint === undefined) return SITE_CONFIG.newsletter;
  const endpoint = env.endpoint.trim();
  if (OFF_VALUES.has(endpoint.toLowerCase())) return null;
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error(
      `Invalid PUBLIC_NEWSLETTER_ENDPOINT "${endpoint}". Expected an https:// URL, "", "off", or "none".`,
    );
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid PUBLIC_NEWSLETTER_ENDPOINT "${endpoint}". Newsletter endpoints must use https://.`,
    );
  }
  const list = (env.list ?? 'releases').trim();
  if (!list) {
    throw new Error('Invalid PUBLIC_NEWSLETTER_LIST. Expected a non-empty list slug.');
  }
  const engage = parseBooleanFlag(env.engage, 'PUBLIC_NEWSLETTER_ENGAGE', false);
  return { endpoint: parsed.href, list, engage };
}

/** Resolves whether Cloudflare Web Analytics is permitted in the CSP and disclosed on /privacy/. */
export function resolveCloudflareInsights(envValue: string | undefined): boolean {
  return parseBooleanFlag(envValue, 'PUBLIC_CLOUDFLARE_INSIGHTS', SITE_CONFIG.cloudflareInsights);
}
