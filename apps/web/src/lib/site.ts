import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import rootPackage from '../../../../package.json';
import { SITE_CONFIG, resolveCloudflareInsights, resolveNewsletter } from '../../../../site.config';
import { CONTRACTS, type ComponentContract } from './contracts';
import { buildIconMap } from './icons';
import type { RouteKey, ShellData } from './shell';
import { TOKENS } from './tokens';

// Server only: page metadata, JSON-LD, and the serialized props every island receives.

export const NEWSLETTER = resolveNewsletter({
  endpoint: import.meta.env.PUBLIC_NEWSLETTER_ENDPOINT,
  list: import.meta.env.PUBLIC_NEWSLETTER_LIST,
  engage: import.meta.env.PUBLIC_NEWSLETTER_ENGAGE,
});

export const CLOUDFLARE_INSIGHTS = resolveCloudflareInsights(
  import.meta.env.PUBLIC_CLOUDFLARE_INSIGHTS,
);

export function absoluteUrl(pathname: string): string {
  return new URL(pathname, SITE_CONFIG.origin).href;
}

export const canonicalUrl = absoluteUrl;

const GIT_DATE_CACHE = new Map<string, string>();
let cachedRepoRoot: string | null | undefined;

function findRepoRoot(): string | null {
  if (cachedRepoRoot !== undefined) return cachedRepoRoot;
  let dir = process.cwd();
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(dir, 'site.config.ts'))) {
      cachedRepoRoot = dir;
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  cachedRepoRoot = null;
  return null;
}

function fallbackModifiedDate(): string {
  const epoch = process.env.SOURCE_DATE_EPOCH?.trim();
  if (epoch && /^\d+$/.test(epoch)) {
    return new Date(Number(epoch) * 1000).toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Last git commit date (`YYYY-MM-DD`) touching any of `repoRelativePaths` (or repository HEAD when
 * omitted). Falls back to HEAD, `SOURCE_DATE_EPOCH`, or the current UTC date if git is unavailable.
 */
export function gitModifiedDate(repoRelativePaths?: readonly string[]): string {
  const paths = (repoRelativePaths ?? []).filter((entry) => entry.length > 0);
  const key = paths.join('\0');
  const cached = GIT_DATE_CACHE.get(key);
  if (cached) return cached;

  const repoRoot = findRepoRoot();
  let date = '';
  if (repoRoot) {
    try {
      const args = ['log', '-1', '--format=%cs'];
      if (paths.length > 0) args.push('--', ...paths);
      const output = execFileSync('git', args, {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(output)) date = output;
    } catch {
      date = '';
    }
  }
  if (!date && paths.length > 0) {
    date = gitModifiedDate();
  }
  const resolved = date || fallbackModifiedDate();
  GIT_DATE_CACHE.set(key, resolved);
  return resolved;
}

export function buildShellData(route: RouteKey): ShellData {
  return {
    route,
    brand: SITE_CONFIG.displayName,
    author: SITE_CONFIG.author,
    authorUrl: SITE_CONFIG.authorUrl,
    projectsUrl: SITE_CONFIG.projectsUrl,
    repoUrl: SITE_CONFIG.repoUrl,
    newsletter: NEWSLETTER,
    commands: {
      components: CONTRACTS.map(({ id, displayName }) => ({ id, name: displayName })),
      tokens: TOKENS.filter((token) => token.category === 'color-semantic').map(
        (token) => token.name,
      ),
    },
    icons: buildIconMap(),
  };
}

function githubProfileFromRepo(repoUrl: string): string | undefined {
  try {
    const parsed = new URL(repoUrl);
    if (parsed.hostname !== 'github.com') return undefined;
    const owner = parsed.pathname.split('/').filter(Boolean)[0];
    return owner ? `https://github.com/${owner}` : undefined;
  } catch {
    return undefined;
  }
}

const SITE_ORIGIN = SITE_CONFIG.origin;
const WEBSITE_ID = `${SITE_ORIGIN}/#website`;
const AUTHOR_ID = `${SITE_ORIGIN}/#author`;
const GITHUB_PROFILE = githubProfileFromRepo(SITE_CONFIG.repoUrl);

const AUTHOR: Record<string, unknown> = {
  '@type': 'Person',
  '@id': AUTHOR_ID,
  name: SITE_CONFIG.author,
  url: SITE_CONFIG.authorUrl,
  ...(GITHUB_PROFILE ? { sameAs: [GITHUB_PROFILE] } : {}),
};

const AUTHOR_REF = { '@id': AUTHOR_ID } as const;

export function websiteJsonLd(): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: SITE_CONFIG.displayName,
    description: SITE_CONFIG.description,
    url: absoluteUrl('/'),
    inLanguage: 'en',
    author: AUTHOR,
  };
}

export function softwareJsonLd(): Record<string, unknown> {
  return {
    '@type': 'SoftwareSourceCode',
    '@id': `${SITE_ORIGIN}/#software`,
    name: SITE_CONFIG.displayName,
    description: SITE_CONFIG.description,
    url: SITE_ORIGIN,
    license: 'https://opensource.org/licenses/MIT',
    version: rootPackage.version,
    image: `${SITE_ORIGIN}/og-image.png`,
    isAccessibleForFree: true,
    programmingLanguage: ['TypeScript', 'CSS'],
    runtimePlatform: 'React 18.3 and 19',
    author: AUTHOR_REF,
    codeRepository: SITE_CONFIG.repoUrl,
    sameAs: [SITE_CONFIG.repoUrl],
  };
}

export function webApplicationGraph({
  name,
  path: pathname,
  description,
  breadcrumbName,
  imagePath = '/og-image.png',
}: {
  readonly name: string;
  readonly path: string;
  readonly description: string;
  readonly breadcrumbName?: string;
  readonly imagePath?: string;
}): Record<string, unknown>[] {
  const url = canonicalUrl(pathname);
  return [
    websiteJsonLd(),
    {
      '@type': 'WebApplication',
      '@id': `${url}#app`,
      name,
      description,
      url,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      inLanguage: 'en',
      image: absoluteUrl(imagePath),
      author: AUTHOR_REF,
      isPartOf: { '@id': WEBSITE_ID },
    },
    breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: breadcrumbName ?? name, path: pathname },
    ]),
  ];
}

export function collectionPageGraph({
  name,
  path: pathname,
  description,
  items,
  breadcrumbName,
  imagePath = '/og-image.png',
}: {
  readonly name: string;
  readonly path: string;
  readonly description: string;
  readonly items: readonly {
    readonly name: string;
    readonly path: string;
    readonly description?: string;
  }[];
  readonly breadcrumbName?: string;
  readonly imagePath?: string;
}): Record<string, unknown>[] {
  const url = canonicalUrl(pathname);
  const itemListId = `${url}#list`;
  return [
    websiteJsonLd(),
    {
      '@type': 'CollectionPage',
      '@id': `${url}#page`,
      name,
      description,
      url,
      image: absoluteUrl(imagePath),
      inLanguage: 'en',
      isPartOf: { '@id': WEBSITE_ID },
      mainEntity: { '@id': itemListId },
    },
    {
      '@type': 'ItemList',
      '@id': itemListId,
      name,
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        url: canonicalUrl(item.path),
        ...(item.description ? { description: item.description } : {}),
      })),
    },
    breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: breadcrumbName ?? name, path: pathname },
    ]),
  ];
}

/** Search results show roughly this many characters; shorter than the floor reads as a stub. */
const META_DESCRIPTION_MIN = 55;
const META_DESCRIPTION_MAX = 155;

/**
 * The plain HTML element a contract renders when it composes no Base UI primitive, plus any
 * trailing detail carried in `baseUiPrimitive` (for example `with role status or alert`).
 */
export function nativeElement(
  contract: ComponentContract,
): { readonly element: string; readonly detail: string } | undefined {
  if (contract.backing.kind !== 'native') return undefined;
  const { element } = contract.backing;
  const note = /^None \((.+)\)$/.exec(contract.baseUiPrimitive)?.[1]?.trim() ?? '';
  const withoutSemantic = note.replace(/^semantic\s+/i, '');
  let detail = '';
  if (withoutSemantic.startsWith(`${element} `)) {
    detail = withoutSemantic.slice(element.length + 1).trim();
  } else if (element === 'a' && withoutSemantic.startsWith('anchor ')) {
    detail = withoutSemantic.slice('anchor '.length).trim();
  }
  return { element, detail };
}

/**
 * A component page's meta description: as many whole sentences of the contract summary, then the
 * Base UI primitive it composes, as fit the search snippet length. Fails the build rather than
 * shipping a stub or a description that search engines would cut mid sentence.
 */
export function componentMetaDescription(contract: ComponentContract): string {
  // Only punctuation followed by a space ends a sentence, so a call like `useToast().toast()` stays whole.
  const sentences = contract.summary.trim().split(/(?<=[.!?])\s+/);
  const primitive =
    contract.backing.kind === 'native'
      ? `Renders a native ${contract.backing.element} element without Base UI.`
      : `Built on ${contract.baseUiPrimitive}.`;
  let description = '';
  for (const sentence of [...sentences, primitive]) {
    const next = description ? `${description} ${sentence}` : sentence;
    if (next.length > META_DESCRIPTION_MAX) break;
    description = next;
  }
  if (description.length < META_DESCRIPTION_MIN) {
    throw new Error(
      `${contract.id} meta description "${description}" is not ${META_DESCRIPTION_MIN} to ${META_DESCRIPTION_MAX} characters of whole sentences; edit its contract summary.`,
    );
  }
  return description;
}

export function techArticleJsonLd(
  headline: string,
  description: string,
  pathname: string,
  dateModified: string = gitModifiedDate(),
  imagePath = '/og-image.png',
): Record<string, unknown> {
  const url = canonicalUrl(pathname);
  return {
    '@type': 'TechArticle',
    headline,
    description,
    url,
    mainEntityOfPage: url,
    image: absoluteUrl(imagePath),
    dateModified,
    inLanguage: 'en',
    author: AUTHOR_REF,
    isPartOf: { '@id': WEBSITE_ID },
  };
}

export function breadcrumbJsonLd(
  trail: readonly { name: string; path: string }[],
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export { SITE_CONFIG };
