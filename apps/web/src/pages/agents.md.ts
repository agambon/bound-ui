import type { APIRoute } from 'astro';
import agents from '../../../../examples/AGENTS.md?raw';

// The starter instructions file from examples/, served raw so agents and curl can fetch it directly.
export const GET: APIRoute = () =>
  new Response(agents, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
