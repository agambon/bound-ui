/** Longest error message an MCP client ever receives. */
export const MAX_ERROR_LENGTH = 300;

const PATH_CHAR = String.raw`[^\s"'\x60]`;
const QUOTED_CHAR = String.raw`[^"'\x60\r\n]`;
/** A `scheme://` prefix. Schemes are two or more characters, so `C://x` stays a drive. */
const URL_SCHEME = String.raw`[A-Za-z][A-Za-z0-9+.-]+:\/\/`;
const URL_PREFIX = new RegExp(`^${URL_SCHEME}`);

/**
 * One pass over every absolute location, alternatives tried left to right at each index:
 *
 * 1. Any `scheme://` URL. Web URLs are kept and file URLs redacted; matching the whole
 *    URL first stops its `//host/path` tail from reading as a POSIX path.
 * 2. A Windows, UNC, or POSIX path inside matching quotes, redacted whole, so a space
 *    in `"D:\Work Projects\repo"` cannot leak the tail after it.
 * 3. Bare Windows drive paths. The letter must not follow another letter, so a scheme
 *    such as `http:/x` is never read as the drive `p:`.
 * 4. Bare UNC paths.
 * 5. Bare POSIX paths with at least two segments. A slash after a word character
 *    (`and/or`, `packages/tokens`) belongs to a relative path or prose and is kept.
 */
const ABSOLUTE_PATH_RE = new RegExp(
  [
    String.raw`\b${URL_SCHEME}${PATH_CHAR}*`,
    String.raw`(?<quote>["'\x60])(?:[A-Za-z]:[\\/]|\\\\|\/(?!\/))${QUOTED_CHAR}*\k<quote>`,
    String.raw`(?<![A-Za-z])[A-Za-z]:[\\/]${PATH_CHAR}*`,
    String.raw`\\\\${PATH_CHAR}+`,
    String.raw`(?<![\w.])\/(?:[^\s"'\x60/]+\/)+${PATH_CHAR}*`,
  ].join('|'),
  'g',
);

function redactMatch(match: string): string {
  if (URL_PREFIX.test(match)) return /^file:/i.test(match) ? '<path>' : match;
  const quote = match[0];
  if (quote === '"' || quote === "'" || quote === '`') return `${quote}<path>${quote}`;
  return '<path>';
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches each known root in both slash styles, plus the rest of the path after it.
 * Matching ignores case because Windows paths are case insensitive; on POSIX that can
 * only redact more, never less. Filesystem roots such as `/` or `C:\` are skipped,
 * since redacting them would swallow every path and much of the prose around them.
 */
function knownRootPattern(knownRoots: readonly string[]): RegExp | undefined {
  const variants = new Set<string>();
  for (const root of knownRoots) {
    const trimmed = root.replace(/[\\/]+$/, '');
    if (!/[\\/]/.test(trimmed)) continue;
    variants.add(trimmed.replace(/\//g, '\\'));
    variants.add(trimmed.replace(/\\/g, '/'));
  }
  if (variants.size === 0) return undefined;
  const alternatives = [...variants]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  return new RegExp(String.raw`(?:${alternatives})${PATH_CHAR}*`, 'gi');
}

/**
 * Makes an error message safe to return to a client: paths under `knownRoots` (the
 * workspace, home directory, and working directory), then any other absolute local
 * path, become `<path>` so the server never reveals where the workspace lives. Known
 * roots go first because a bare path with spaces has no reliable end, while a known
 * root is matched exactly. Whitespace is then collapsed and the result capped at
 * MAX_ERROR_LENGTH characters.
 */
export function boundedErrorMessage(message: string, knownRoots: readonly string[] = []): string {
  const rootPattern = knownRootPattern(knownRoots);
  const withoutRoots = rootPattern ? message.replace(rootPattern, '<path>') : message;
  const cleaned = withoutRoots.replace(ABSOLUTE_PATH_RE, redactMatch).replace(/\s+/g, ' ').trim();
  return cleaned.length > MAX_ERROR_LENGTH ? cleaned.slice(0, MAX_ERROR_LENGTH) : cleaned;
}
