export type SuppressionKind = 'blanket-disable' | 'missing-reason' | 'guard-bypass';

export type SuppressionTool = 'eslint' | 'stylelint';

export interface BoundSuppressionFinding {
  readonly kind: SuppressionKind;
  readonly tool: SuppressionTool;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly directive: string;
  readonly rules: readonly string[];
  readonly message: string;
}

export interface BoundWaiverRecord {
  readonly tool: SuppressionTool;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly directive: string;
  readonly rules: readonly string[];
  readonly reason: string;
}

export interface SuppressionAuditResult {
  readonly findings: readonly BoundSuppressionFinding[];
  readonly waivers: readonly BoundWaiverRecord[];
}

export interface CommentSlice {
  readonly value: string;
  readonly line: number;
  readonly column: number;
}

const DIRECTIVE_RE =
  /^\s*(eslint-disable(?:-next-line|-line)?|stylelint-disable(?:-next-line|-line)?)(?:\s+([\s\S]*))?$/;

const GUARD_RULE_ID = 'bound-meta/require-suppression-reason';

function isBoundRule(rule: string): boolean {
  return rule.startsWith('bound/') || rule.startsWith('@boundui/lint/') || rule === GUARD_RULE_ID;
}

function parseRuleList(rawRules: string): string[] {
  return rawRules
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Evaluates a single JS/TS/CSS comment body for blanket disables or unexplained bound/* waivers.
 * Standard ESLint and Stylelint reason syntax (`-- <reason>`) is honored for targeted bound/* rules.
 */
export function auditBoundSuppressionComment(
  comment: CommentSlice,
  file = '<input>',
): {
  readonly finding?: BoundSuppressionFinding;
  readonly waiver?: BoundWaiverRecord;
} {
  const trimmed = comment.value.trim();
  const match = DIRECTIVE_RE.exec(trimmed);
  if (!match) return {};

  const directive = match[1]!;
  const tool: SuppressionTool = directive.startsWith('stylelint') ? 'stylelint' : 'eslint';
  const remainder = (match[2] ?? '').trim();

  // Split directive body from optional `-- reason` explanation (standard ESLint/Stylelint convention).
  const dashSplit = /(?:^|\s)--(?:\s+(.*))?$/s.exec(remainder);
  const rawRuleSection = dashSplit ? remainder.slice(0, dashSplit.index).trim() : remainder;
  const reason = (dashSplit?.[1] ?? '').trim();
  const rules = parseRuleList(rawRuleSection);

  if (rules.length === 0) {
    return {
      finding: {
        kind: 'blanket-disable',
        tool,
        file,
        line: comment.line,
        column: comment.column,
        directive,
        rules: [],
        message: `Blanket "${directive}" silences all bound/* governance rules. Name the specific rule and explain why with "-- <reason>".`,
      },
    };
  }

  if (rules.includes(GUARD_RULE_ID)) {
    return {
      finding: {
        kind: 'guard-bypass',
        tool,
        file,
        line: comment.line,
        column: comment.column,
        directive,
        rules,
        message: `Do not suppress "${GUARD_RULE_ID}". Fix the underlying drift or document the specific bound/* rule with "-- <reason>".`,
      },
    };
  }

  const boundRules = rules.filter(isBoundRule);
  if (boundRules.length === 0) return {};

  if (reason.length === 0) {
    return {
      finding: {
        kind: 'missing-reason',
        tool,
        file,
        line: comment.line,
        column: comment.column,
        directive,
        rules: boundRules,
        message: `Suppression "${directive} ${boundRules.join(', ')}" requires an explanation after "-- " (for example, "-- third-party canvas palette").`,
      },
    };
  }

  return {
    waiver: {
      tool,
      file,
      line: comment.line,
      column: comment.column,
      directive,
      rules: boundRules,
      reason,
    },
  };
}

/**
 * Extracts block and line comments from JS/TS/CSS source while skipping quoted strings and
 * template literals so documentation strings never trigger false positives.
 */
function extractComments(source: string, allowLineComments: boolean): CommentSlice[] {
  const comments: CommentSlice[] = [];
  let line = 1;
  let column = 1;
  let index = 0;

  const advance = (count = 1) => {
    for (let step = 0; step < count; step += 1) {
      if (source[index] === '\n') {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
      index += 1;
    }
  };

  while (index < source.length) {
    const ch = source[index]!;
    const next = source[index + 1];

    if (ch === "'" || ch === '"' || (allowLineComments && ch === '`')) {
      const quote = ch;
      advance();
      while (index < source.length) {
        const cur = source[index]!;
        if (cur === '\\') {
          advance(Math.min(2, source.length - index));
          continue;
        }
        advance();
        if (cur === quote) break;
      }
      continue;
    }

    if (allowLineComments && ch === '/' && next === '/') {
      const startLine = line;
      const startCol = column;
      advance(2);
      const start = index;
      while (index < source.length && source[index] !== '\n') advance();
      comments.push({
        value: source.slice(start, index),
        line: startLine,
        column: startCol,
      });
      continue;
    }

    if (ch === '/' && next === '*') {
      const startLine = line;
      const startCol = column;
      advance(2);
      const start = index;
      while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) {
        advance();
      }
      comments.push({
        value: source.slice(start, index),
        line: startLine,
        column: startCol,
      });
      if (index < source.length) advance(2);
      continue;
    }

    advance();
  }

  return comments;
}

/**
 * Audits a JS, TS, TSX, Astro, or CSS file for blanket disables and unexplained bound/* waivers,
 * returning both blocking findings and explained waivers for periodic design-system review.
 */
export function auditBoundSuppressions(source: string, file = '<input>'): SuppressionAuditResult {
  const allowLineComments = !/\.css$/i.test(file);
  const findings: BoundSuppressionFinding[] = [];
  const waivers: BoundWaiverRecord[] = [];
  for (const comment of extractComments(source, allowLineComments)) {
    const result = auditBoundSuppressionComment(comment, file);
    if (result.finding) findings.push(result.finding);
    if (result.waiver) waivers.push(result.waiver);
  }
  return { findings, waivers };
}

/** Convenience wrapper returning only blocking findings (blanket disables and unexplained waivers). */
export function findUnexplainedSuppressions(
  source: string,
  file = '<input>',
): readonly BoundSuppressionFinding[] {
  return auditBoundSuppressions(source, file).findings;
}
