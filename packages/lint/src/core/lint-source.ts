import { parse as parseJs } from '@babel/parser';
import { CssSyntaxError, parse as parseCss, type Root } from 'postcss';
import { evaluateCssRoot } from './css-rules.js';
import { toDiagnostic } from './findings.js';
import type {
  CssLinterFn,
  LintDiagnostic,
  LintRuleContext,
  LintSourceOptions,
  TsxLinterFn,
} from './index.js';
import { evaluateTsxAst, type AstNode } from './tsx-rules.js';
import type { EvaluateOptions, LintFinding } from './types.js';

/** Thrown when a snippet cannot be parsed; carries a one-based location and no source text. */
export class LintParseError extends Error {
  readonly line: number;
  readonly column: number;

  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = 'LintParseError';
    this.line = line;
    this.column = column;
  }
}

/**
 * Parses TSX into ESTree. The estree plugin makes Babel emit Literal, Property, and
 * TemplateElement nodes shaped like ESLint's, and `ranges` adds the `range` tuples
 * ESLint nodes carry, so evaluateTsxAst sees the same tree on both paths.
 */
export function parseTsx(source: string): AstNode {
  try {
    const file = parseJs(source, {
      sourceType: 'module',
      ranges: true,
      plugins: ['typescript', 'jsx', 'estree'],
    });
    return file as unknown as AstNode;
  } catch (error) {
    throw toParseError(error, 'TSX');
  }
}

export function parseCssRoot(source: string): Root {
  try {
    return parseCss(source, { from: undefined });
  } catch (error) {
    if (error instanceof CssSyntaxError) {
      const line = error.line ?? 1;
      const column = error.column ?? 1;
      throw new LintParseError(
        `Unable to parse CSS: ${error.reason} (${line}:${column})`,
        line,
        column,
      );
    }
    throw error;
  }
}

function toParseError(error: unknown, language: string): unknown {
  if (!(error instanceof SyntaxError)) return error;
  const loc = (error as SyntaxError & { loc?: { line: number; column: number } }).loc;
  const line = loc?.line ?? 1;
  const column = (loc?.column ?? 0) + 1;
  return new LintParseError(`Unable to parse ${language}: ${error.message}`, line, column);
}

export function tsxFindings(
  source: string,
  context: LintRuleContext,
  options?: EvaluateOptions,
): LintFinding[] {
  return evaluateTsxAst(parseTsx(source), context, { ...options, sourceText: source });
}

export function cssFindings(
  source: string,
  context: LintRuleContext,
  options?: EvaluateOptions,
): LintFinding[] {
  return evaluateCssRoot(parseCssRoot(source), context, options);
}

export const lintTsx: TsxLinterFn = (source, context, options) =>
  tsxFindings(source, context, options).map(toDiagnostic);

export const lintCss: CssLinterFn = (source, context, options) =>
  cssFindings(source, context, options).map(toDiagnostic);

export type LintSyntax = 'tsx' | 'css';

/**
 * Chooses the parser from `options.syntax`, falling back to the file extension.
 * Astro files are linted by the ESLint plugin through astro-eslint-parser and by
 * Stylelint through postcss-html, so the string entrypoint rejects them explicitly
 * instead of silently linting only part of the file.
 */
export function resolveSyntax(options: LintSourceOptions | undefined): LintSyntax {
  const extension = /\.([a-z]+)$/i.exec(options?.filePath ?? '')?.[1]?.toLowerCase();
  const syntax =
    options?.syntax ??
    (extension === 'css'
      ? 'css'
      : extension && ['tsx', 'jsx', 'ts', 'js', 'mjs', 'cjs', 'mts', 'cts'].includes(extension)
        ? 'tsx'
        : extension === 'astro'
          ? 'astro'
          : undefined);
  if (syntax === 'astro') {
    throw new Error(
      'Astro sources are linted by the @boundui/lint ESLint and Stylelint plugins; lintSource accepts tsx and css.',
    );
  }
  if (syntax === undefined) {
    throw new Error('lintSource needs options.syntax ("tsx" or "css") or a recognizable filePath.');
  }
  return syntax;
}

export function lintSource(
  source: string,
  context: LintRuleContext,
  options?: LintSourceOptions,
): readonly LintDiagnostic[] {
  return resolveSyntax(options) === 'css'
    ? lintCss(source, context, options)
    : lintTsx(source, context, options);
}
