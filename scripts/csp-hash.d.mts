export function sha256Csp(content: string): string;

export function extractInlineHashes(html: string): {
  scriptHashes: Set<string>;
  styleHashes: Set<string>;
};

export function isPlaceholderOrigin(origin: string): boolean;

export function productionOriginProblem(origin: string): string | null;

export function distOriginProblems(options: {
  indexHtml: string;
  sitemapIndexXml: string;
  llmsTxt?: string;
  origin: string;
}): string[];

export function buildHtaccessContent(options: {
  scriptHashes: Iterable<string>;
  styleHashes: Iterable<string>;
  ga4Id: string;
  origin: string;
  hsts?: boolean;
  cloudflareInsights?: boolean;
  newsletterOrigin?: string;
}): string;
