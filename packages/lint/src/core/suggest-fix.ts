import { evaluateCssRoot } from './css-rules.js';
import { compareCodeUnits, toDiagnostic } from './findings.js';
import type { LintDiagnostic, LintRuleContext, LintSourceOptions } from './index.js';
import { parseCssRoot, parseTsx, resolveSyntax, type LintSyntax } from './lint-source.js';
import { evaluateTsxAst, type AstNode } from './tsx-rules.js';
import type { FixScales, LintFinding, TextEdit } from './types.js';

export interface SuggestFixOptions extends LintSourceOptions {
  readonly fixScales?: FixScales | undefined;
}

export interface SuggestedFix {
  readonly syntax: LintSyntax;
  /** The source with every safe fix applied; equal to the input when nothing applied. */
  readonly output: string;
  /** Number of diagnostics resolved by an applied fix. */
  readonly appliedCount: number;
  /** Diagnostics for the original source. */
  readonly diagnostics: readonly LintDiagnostic[];
  /** Diagnostics that remain after fixing, so a diff view can show what still needs a human. */
  readonly remaining: readonly LintDiagnostic[];
}

/**
 * Produces deterministic suggested source for side by side diffs. Fixes come from the
 * same findings the rules report; overlapping edits are skipped rather than merged, and
 * raw control renames are skipped when the component name is already bound locally.
 */
export function suggestFix(
  source: string,
  context: LintRuleContext,
  options: SuggestFixOptions = {},
): SuggestedFix {
  const syntax = resolveSyntax(options);
  const evaluateOptions = { ...options, syntax };
  let findings: LintFinding[];
  let program: AstNode | undefined;
  if (syntax === 'css') {
    findings = evaluateCssRoot(parseCssRoot(source), context, evaluateOptions);
  } else {
    const file = parseTsx(source);
    program = file['program'] as AstNode;
    findings = evaluateTsxAst(file, context, { ...evaluateOptions, sourceText: source });
  }

  const accepted: TextEdit[] = [];
  const imports = new Map<string, Set<string>>();
  let appliedCount = 0;
  const fixable = findings
    .filter((finding) => finding.edits && finding.edits.length > 0)
    .sort((a, b) => firstStart(a) - firstStart(b));

  for (const finding of fixable) {
    const edits = finding.edits ?? [];
    if (edits.some((edit) => accepted.some((other) => overlaps(edit, other)))) continue;
    const needed = finding.requiredImport;
    if (needed && program && isNameTaken(program, needed.component, needed.importPath)) continue;
    accepted.push(...edits);
    appliedCount += 1;
    if (needed) {
      const names = imports.get(needed.importPath) ?? new Set<string>();
      names.add(needed.component);
      imports.set(needed.importPath, names);
    }
  }

  let output = applyEdits(source, accepted);
  if (imports.size > 0) output = addImports(output, imports);

  const remaining =
    appliedCount === 0
      ? findings
      : syntax === 'css'
        ? evaluateCssRoot(parseCssRoot(output), context, evaluateOptions)
        : evaluateTsxAst(parseTsx(output), context, { ...evaluateOptions, sourceText: output });

  return {
    syntax,
    output,
    appliedCount,
    diagnostics: findings.map(toDiagnostic),
    remaining: remaining.map(toDiagnostic),
  };
}

function firstStart(finding: LintFinding): number {
  return Math.min(...(finding.edits ?? []).map((edit) => edit.start));
}

function overlaps(a: TextEdit, b: TextEdit): boolean {
  return a.start < b.end && b.start < a.end;
}

function applyEdits(source: string, edits: readonly TextEdit[]): string {
  let output = source;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }
  return output;
}

function bodyOf(program: AstNode): AstNode[] {
  const body = program['body'];
  return Array.isArray(body) ? (body as AstNode[]) : [];
}

/** True when `name` is already a top-level binding that does not come from `importPath`. */
function isNameTaken(program: AstNode, name: string, importPath: string): boolean {
  for (const statement of bodyOf(program)) {
    if (statement.type === 'ImportDeclaration') {
      const from = (statement['source'] as AstNode | undefined)?.['value'];
      const specifiers = (statement['specifiers'] as AstNode[] | undefined) ?? [];
      const binds = specifiers.some((s) => (s['local'] as AstNode | undefined)?.['name'] === name);
      if (binds && from !== importPath) return true;
    } else if (declaresName(statement, name)) {
      return true;
    }
  }
  return false;
}

function declaresName(statement: AstNode, name: string): boolean {
  const target =
    statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
      ? (statement['declaration'] as AstNode | null | undefined)
      : statement;
  if (!target) return false;
  if (target.type === 'FunctionDeclaration' || target.type === 'ClassDeclaration') {
    return (target['id'] as AstNode | null | undefined)?.['name'] === name;
  }
  if (target.type === 'VariableDeclaration') {
    const declarations = (target['declarations'] as AstNode[] | undefined) ?? [];
    return declarations.some((d) => (d['id'] as AstNode | undefined)?.['name'] === name);
  }
  return false;
}

/**
 * Adds named imports, extending an existing `import { ... } from 'path'` when present
 * and otherwise inserting a new import after the last import (or leading directives).
 */
function addImports(source: string, imports: ReadonlyMap<string, ReadonlySet<string>>): string {
  const program = parseTsx(source)['program'] as AstNode;
  const body = bodyOf(program);
  const edits: TextEdit[] = [];
  const newLines: string[] = [];

  for (const [importPath, names] of [...imports].sort(([a], [b]) => compareCodeUnits(a, b))) {
    const existing = body.filter(
      (s) =>
        s.type === 'ImportDeclaration' &&
        (s['source'] as AstNode | undefined)?.['value'] === importPath &&
        s['importKind'] !== 'type',
    );
    const bound = new Set(
      existing.flatMap((s) =>
        ((s['specifiers'] as AstNode[] | undefined) ?? []).map((sp) =>
          String((sp['local'] as AstNode | undefined)?.['name']),
        ),
      ),
    );
    const missing = [...names].filter((name) => !bound.has(name)).sort();
    if (missing.length === 0) continue;

    const target = existing.find((s) =>
      ((s['specifiers'] as AstNode[] | undefined) ?? []).some(
        (sp) => sp.type === 'ImportSpecifier',
      ),
    );
    const specifiers = ((target?.['specifiers'] as AstNode[] | undefined) ?? []).filter(
      (sp) => sp.type === 'ImportSpecifier',
    );
    const last = specifiers.at(-1);
    const lastEnd = last?.range?.[1];
    if (lastEnd !== undefined) {
      edits.push({ start: lastEnd, end: lastEnd, text: `, ${missing.join(', ')}` });
    } else {
      newLines.push(`import { ${missing.join(', ')} } from '${importPath}';`);
    }
  }

  if (newLines.length > 0) {
    const anchor = [...body]
      .reverse()
      .find(
        (s) =>
          s.type === 'ImportDeclaration' ||
          (s.type === 'ExpressionStatement' && typeof s['directive'] === 'string'),
      );
    const anchorEnd = anchor?.range?.[1];
    const block = newLines.join('\n');
    edits.push(
      anchorEnd === undefined
        ? { start: 0, end: 0, text: `${block}\n` }
        : { start: anchorEnd, end: anchorEnd, text: `\n${block}` },
    );
  }
  return applyEdits(source, edits);
}
