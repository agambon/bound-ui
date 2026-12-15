import type { APIRoute } from 'astro';
import llms from '../../../../packages/contracts/dist/llms.txt?raw';

export const GET: APIRoute = () =>
  new Response(llms, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
