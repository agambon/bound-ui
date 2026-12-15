import type { APIRoute, GetStaticPaths } from 'astro';
import { contractById } from '../../lib/contracts';
import { tokensConsumedBy } from '../../lib/tokens';

// Raw imports bundle each generated contract mirror at build time; no filesystem paths at runtime.
const MIRRORS = import.meta.glob<string>('../../../../../packages/contracts/dist/markdown/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const FOOTER_RE = /\n\n(\[Full index \(llms\.txt\)\]\([^)]+\)\r?\n?)$/;

function withTokensSection(id: string, markdown: string): string {
  const contract = contractById(id);
  const consumed = tokensConsumedBy(contract.displayName);
  const body =
    consumed.length > 0
      ? `${consumed.length} design tokens used by ${contract.displayName}:\n\n${consumed
          .map((token) => `- \`${token}\``)
          .join('\n')}`
      : `${contract.displayName} styles itself through its children and uses no tokens of its own.`;
  const section = `## Tokens used\n\n${body}`;
  if (FOOTER_RE.test(markdown)) {
    return markdown.replace(FOOTER_RE, `\n\n${section}\n\n$1`);
  }
  return `${markdown.trimEnd()}\n\n${section}\n`;
}

const byId = new Map(
  Object.entries(MIRRORS).map(([file, markdown]) => {
    const id = file.replace(/^.*\/([^/]+)\.md$/, '$1');
    return [id, withTokensSection(id, markdown)];
  }),
);

export const getStaticPaths: GetStaticPaths = () =>
  [...byId.keys()].map((id) => ({ params: { id } }));

export const GET: APIRoute = ({ params }) => {
  const markdown = params.id ? byId.get(params.id) : undefined;
  if (markdown === undefined) return new Response('Not found', { status: 404 });
  return new Response(markdown, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
