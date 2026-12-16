import { suggestFix, type LintSyntax } from '@boundui/lint/core';
import type { CheckSuccess } from './checker-protocol';
import { getWebLintContext } from './lint-context';

/** Runs the lint engine at build time to populate SSR initial results for /checker/. */
export function buildInitialCheckerResult(preset: {
  readonly source: string;
  readonly syntax: LintSyntax;
}): CheckSuccess {
  const fix = suggestFix(preset.source, getWebLintContext(), { syntax: preset.syntax });
  return {
    id: 0,
    ok: true,
    diagnostics: fix.diagnostics,
    output: fix.output,
    appliedCount: fix.appliedCount,
    remaining: fix.remaining,
  };
}

/**
 * Runs the real @boundui/lint/core engine against a Code Checker preset at build time so the
 * homepage diff preview always matches what /checker/ actually outputs. Lives inside workers/ so
 * @boundui/lint stays behind the single web-worker boundary and never ships to non-checker bundles.
 */
export function buildCheckerPreview(preset: {
  readonly source: string;
  readonly syntax: LintSyntax;
}): { readonly before: string; readonly after: string } {
  const fixed = suggestFix(preset.source, getWebLintContext(), { syntax: preset.syntax });
  const beforeLines = preset.source.split('\n').map((line) => line.trim());
  const afterLines = fixed.output.split('\n').map((line) => line.trim());

  if (preset.syntax === 'css') {
    for (let i = 0; i < Math.min(beforeLines.length, afterLines.length); i += 1) {
      const before = beforeLines[i];
      const after = afterLines[i];
      if (
        before &&
        after &&
        before !== after &&
        before.includes(':') &&
        before.endsWith(';') &&
        after.includes('var(--')
      ) {
        return { before, after };
      }
    }
  } else {
    const beforeSet = new Set(beforeLines);
    const afterSet = new Set(afterLines);
    const before = beforeLines.find((line) => line && !afterSet.has(line));
    const after = afterLines.find(
      (line) =>
        line && !beforeSet.has(line) && !line.startsWith('import ') && !line.startsWith('style={{'),
    );
    if (before && after) {
      return { before, after };
    }
  }

  throw new Error('Could not extract a clean token diff preview from the Code Checker preset.');
}
