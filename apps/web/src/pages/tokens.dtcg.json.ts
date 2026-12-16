import type { APIRoute } from 'astro';
import dtcgJson from '@boundui/tokens/dtcg';

const BODY = `${JSON.stringify(dtcgJson, null, 2)}\n`;

export const GET: APIRoute = () =>
  new Response(BODY, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
