import type { APIRoute } from 'astro';
import { absoluteUrl } from '../lib/site';

// Generated rather than static so the sitemap URL always follows SITE_CONFIG.origin.
export const GET: APIRoute = () => {
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl('/sitemap-index.xml')}\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
