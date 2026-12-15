import type { SourcePosition } from './types.js';

/** Moves a one-based position forward across `text`, following line breaks. */
export function advance(start: SourcePosition, text: string): SourcePosition {
  let line = start.line;
  let column = start.column;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 10) {
      line += 1;
      column = 1;
    } else if (ch === 13 && text.charCodeAt(i + 1) !== 10) {
      // A lone CR is a line break in both Babel and PostCSS; CRLF counts once via the LF.
      line += 1;
      column = 1;
    } else if (ch !== 13) {
      column += 1;
    }
  }
  return { line, column };
}

/**
 * Glob matcher for protected token paths, compared in POSIX form. Repo relative paths
 * must match the glob from their first segment, so a vendored copy such as
 * `apps/web/src/vendor/packages/tokens/src/protected/a.css` never counts as a token
 * source. Absolute paths have no known repo root, so for them the glob may match any
 * suffix that starts at a directory boundary.
 */
export function matchesAnyGlob(filePath: string | undefined, globs: readonly string[]): boolean {
  if (!filePath || globs.length === 0) return false;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  const absolute = /^(?:\/|[A-Za-z]:\/)/.test(normalized);
  return globs.some((glob) => globToRegExp(glob, absolute).test(normalized));
}

const globCache = new Map<string, RegExp>();

function globToRegExp(glob: string, suffixMatch: boolean): RegExp {
  const cacheKey = `${suffixMatch ? 'suffix' : 'anchored'}:${glob}`;
  const cached = globCache.get(cacheKey);
  if (cached) return cached;
  const source = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  let pattern = '';
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i] as string;
    if (ch === '*') {
      if (source[i + 1] === '*') {
        const followedBySlash = source[i + 2] === '/';
        pattern += followedBySlash ? '(?:.*/)?' : '.*';
        i += followedBySlash ? 2 : 1;
      } else {
        pattern += '[^/]*';
      }
    } else if (ch === '?') {
      pattern += '[^/]';
    } else if (ch === '{') {
      const close = source.indexOf('}', i);
      if (close === -1) {
        pattern += '\\{';
      } else {
        const options = source
          .slice(i + 1, close)
          .split(',')
          .map(escapeRegExp);
        pattern += `(?:${options.join('|')})`;
        i = close;
      }
    } else {
      pattern += escapeRegExp(ch);
    }
  }
  const regex = new RegExp(`${suffixMatch ? '(?:^|/)' : '^'}${pattern}$`);
  globCache.set(cacheKey, regex);
  return regex;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}
