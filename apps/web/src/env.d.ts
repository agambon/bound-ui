/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Optional GA4 measurement id (G-XXXXXXXXXX); empty, "off", or unset disables GA4. */
  readonly PUBLIC_GA4_ID?: string;
  /** Optional https:// POST endpoint for the footer release-notes form; unset disables the form. */
  readonly PUBLIC_NEWSLETTER_ENDPOINT?: string;
  /** List slug submitted to PUBLIC_NEWSLETTER_ENDPOINT (defaults to "releases"). */
  readonly PUBLIC_NEWSLETTER_LIST?: string;
  /** Set to "true" to enable the cookie-free ?et= engagement verification snippet. */
  readonly PUBLIC_NEWSLETTER_ENGAGE?: string;
  /** Set to "true" when served behind Cloudflare with Cloudflare Web Analytics enabled. */
  readonly PUBLIC_CLOUDFLARE_INSIGHTS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
}
