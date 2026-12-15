import path from 'node:path';

function isWindowsDrivePath(value: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(value);
}

function isAbsoluteAny(value: string): boolean {
  return value.startsWith('/') || value.startsWith('\\') || isWindowsDrivePath(value);
}

/**
 * Resolves `filename` relative to `rootDir` (falling back to `fallbackCwd` when no config
 * root is provided) in normalized POSIX form. When anchored to an explicit `rootDir`, a
 * file outside that root (including another Windows drive) keeps a `../` prefix so
 * `matchesAnyGlob` stays anchored instead of falling back to suffix matching.
 */
export function resolveRepoRelative(
  filename: string,
  rootDir: string | undefined,
  fallbackCwd: string,
): string {
  const anchor = rootDir ?? fallbackCwd;
  const useWin32 = isWindowsDrivePath(anchor) || isWindowsDrivePath(filename);
  const pathApi = useWin32 ? path.win32 : path.posix;
  const normalizedAnchor = useWin32 ? anchor.replace(/\//g, '\\') : anchor.replace(/\\/g, '/');
  const resolvedAnchor = pathApi.resolve(normalizedAnchor);
  let resolvedFile: string;
  if (isAbsoluteAny(filename)) {
    resolvedFile = pathApi.normalize(
      useWin32 ? filename.replace(/\//g, '\\') : filename.replace(/\\/g, '/'),
    );
  } else {
    const fallbackMatchesStyle = isWindowsDrivePath(fallbackCwd) === useWin32;
    const base = fallbackMatchesStyle
      ? useWin32
        ? fallbackCwd.replace(/\//g, '\\')
        : fallbackCwd.replace(/\\/g, '/')
      : resolvedAnchor;
    resolvedFile = pathApi.resolve(base, filename);
  }
  const relative = pathApi.relative(resolvedAnchor, resolvedFile);
  if (relative === '') return '.';
  const outside = relative === '..' || relative.startsWith(`..${pathApi.sep}`);
  if (!outside && !isAbsoluteAny(relative)) {
    return relative.replace(/\\/g, '/');
  }
  if (rootDir !== undefined) {
    return `../${resolvedFile.replace(/\\/g, '/').replace(/^\/+/, '')}`;
  }
  return filename.replace(/\\/g, '/');
}
