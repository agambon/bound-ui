import { createHash } from 'node:crypto';
import { compareCodeUnits } from '../core/findings.js';

/** One Stylelint violation, as read from a Stylelint result. */
export {
  auditBoundSuppressionComment,
  auditBoundSuppressions,
  findUnexplainedSuppressions,
  type BoundSuppressionFinding,
  type BoundWaiverRecord,
  type CommentSlice,
  type SuppressionAuditResult,
  type SuppressionKind,
  type SuppressionTool,
} from './suppressions.js';

export interface StylelintBaselineEntry {
  readonly file: string;
  readonly ruleId: string;
  readonly message: string;
  /** Optional selector or declaration context; folded into the fingerprint when present. */
  readonly selector?: string | undefined;
}

export interface StylelintBaselineRecord {
  readonly fingerprint: string;
  readonly file: string;
  readonly ruleId: string;
  readonly message: string;
  /** Present when the entry had one, so the fingerprint can be recomputed on parse. */
  readonly selector?: string | undefined;
  readonly count: number;
}

export interface StylelintBaseline {
  readonly version: 1;
  readonly entries: readonly StylelintBaselineRecord[];
}

export interface BaselineDiff {
  /** Violations beyond what the baseline allows; these fail the ratchet. */
  readonly newViolations: readonly StylelintBaselineEntry[];
  /** Baselined violations that no longer occur. */
  readonly resolvedCount: number;
  /** Baselined violations that still occur. */
  readonly remainingBaselineCount: number;
}

/**
 * Converts a file path to a repo relative POSIX path so baselines written on Windows
 * match runs on Linux CI. Windows drive paths compare case insensitively.
 */
export function normalizeRepoPath(filePath: string, rootDir: string): string {
  const file = toPosix(filePath);
  const root = toPosix(rootDir).replace(/\/+$/, '');
  let relative = file;
  if (root) {
    const caseInsensitive = /^[a-z]:\//i.test(root);
    const fileKey = caseInsensitive ? file.toLowerCase() : file;
    const rootKey = caseInsensitive ? root.toLowerCase() : root;
    if (fileKey.startsWith(`${rootKey}/`)) relative = file.slice(root.length + 1);
  }
  while (relative.startsWith('./')) relative = relative.slice(2);
  return relative;
}

function toPosix(value: string): string {
  return value.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
}

/**
 * Line endings, runs of whitespace, and Stylelint's trailing `(rule-name)` suffix are
 * removed so the same violation fingerprints identically across platforms and runs.
 */
function normalizeText(text: string, ruleId: string): string {
  const suffix = ` (${ruleId})`;
  const collapsed = text.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
  return collapsed.endsWith(suffix) ? collapsed.slice(0, -suffix.length) : collapsed;
}

function normalizeEntry(entry: StylelintBaselineEntry, rootDir: string): StylelintBaselineEntry {
  return {
    file: normalizeRepoPath(entry.file, rootDir),
    ruleId: entry.ruleId,
    message: normalizeText(entry.message, entry.ruleId),
    selector:
      entry.selector === undefined ? undefined : normalizeText(entry.selector, entry.ruleId),
  };
}

/**
 * Stable key over path, rule, message, and selector. Line numbers are excluded on
 * purpose so unrelated edits that shift code do not churn the baseline.
 * Pass entries whose file is already repo relative, or use createBaseline/diffAgainstBaseline.
 */
export function fingerprintEntry(entry: StylelintBaselineEntry): string {
  const normalized = normalizeEntry(entry, '');
  const key = [
    normalized.file,
    normalized.ruleId,
    normalized.message,
    normalized.selector ?? '',
  ].join('\u0000');
  return createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 16);
}

export function createBaseline(
  entries: readonly StylelintBaselineEntry[],
  rootDir: string,
): StylelintBaseline {
  const records = new Map<string, StylelintBaselineRecord>();
  for (const raw of entries) {
    const entry = normalizeEntry(raw, rootDir);
    const fingerprint = fingerprintEntry(entry);
    const existing = records.get(fingerprint);
    records.set(fingerprint, {
      fingerprint,
      file: entry.file,
      ruleId: entry.ruleId,
      message: entry.message,
      ...(entry.selector === undefined ? {} : { selector: entry.selector }),
      count: (existing?.count ?? 0) + 1,
    });
  }
  return { version: 1, entries: sortRecords([...records.values()]) };
}

export function diffAgainstBaseline(
  currentEntries: readonly StylelintBaselineEntry[],
  baseline: StylelintBaseline,
  rootDir: string,
): BaselineDiff {
  const allowance = new Map(baseline.entries.map((record) => [record.fingerprint, record.count]));
  const seen = new Map<string, number>();
  const newViolations: StylelintBaselineEntry[] = [];
  for (const raw of currentEntries) {
    const entry = normalizeEntry(raw, rootDir);
    const fingerprint = fingerprintEntry(entry);
    const count = (seen.get(fingerprint) ?? 0) + 1;
    seen.set(fingerprint, count);
    if (count > (allowance.get(fingerprint) ?? 0)) newViolations.push(entry);
  }
  let resolvedCount = 0;
  let remainingBaselineCount = 0;
  for (const record of baseline.entries) {
    const current = seen.get(record.fingerprint) ?? 0;
    remainingBaselineCount += Math.min(current, record.count);
    resolvedCount += Math.max(0, record.count - current);
  }
  return { newViolations, resolvedCount, remainingBaselineCount };
}

function sortRecords(records: StylelintBaselineRecord[]): StylelintBaselineRecord[] {
  return records.sort(
    (a, b) =>
      compareCodeUnits(a.file, b.file) ||
      compareCodeUnits(a.ruleId, b.ruleId) ||
      compareCodeUnits(a.message, b.message) ||
      compareCodeUnits(a.fingerprint, b.fingerprint),
  );
}

/** Deterministic JSON with LF endings and a trailing newline, so diffs stay reviewable. */
export function serializeBaseline(baseline: StylelintBaseline): string {
  const ordered: StylelintBaseline = {
    version: 1,
    entries: sortRecords([...baseline.entries]).map((record) => ({
      fingerprint: record.fingerprint,
      file: record.file,
      ruleId: record.ruleId,
      message: record.message,
      ...(record.selector === undefined ? {} : { selector: record.selector }),
      count: record.count,
    })),
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/**
 * Parses a baseline file, accepting CRLF and a BOM. Each fingerprint is recomputed from
 * its record, so a hand edited entry (a renamed file, a reworded message, a pasted
 * fingerprint) or a duplicated fingerprint is rejected instead of silently allowing
 * violations it does not describe.
 */
export function parseBaseline(text: string): StylelintBaseline {
  const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (typeof data !== 'object' || data === null) throw new Error('Baseline must be a JSON object.');
  const { version, entries } = data as { version?: unknown; entries?: unknown };
  if (version !== 1 || !Array.isArray(entries)) {
    throw new Error('Baseline must have version 1 and an entries array.');
  }
  const seen = new Set<string>();
  return {
    version: 1,
    entries: entries.map((record: unknown, index) => {
      const r = record as Partial<StylelintBaselineRecord> | null;
      if (
        !r ||
        typeof r.fingerprint !== 'string' ||
        typeof r.file !== 'string' ||
        typeof r.ruleId !== 'string' ||
        typeof r.message !== 'string' ||
        (r.selector !== undefined && typeof r.selector !== 'string') ||
        typeof r.count !== 'number' ||
        !Number.isInteger(r.count) ||
        r.count < 1
      ) {
        throw new Error(`Baseline entry ${index} is malformed.`);
      }
      const parsed: StylelintBaselineRecord = {
        fingerprint: r.fingerprint,
        file: r.file,
        ruleId: r.ruleId,
        message: r.message,
        ...(r.selector === undefined ? {} : { selector: r.selector }),
        count: r.count,
      };
      if (fingerprintEntry(parsed) !== parsed.fingerprint) {
        throw new Error(
          `Baseline entry ${index} has a fingerprint that does not match its file, rule, and message.`,
        );
      }
      if (seen.has(parsed.fingerprint)) {
        throw new Error(`Baseline entry ${index} repeats fingerprint ${parsed.fingerprint}.`);
      }
      seen.add(parsed.fingerprint);
      return parsed;
    }),
  };
}

/**
 * Guards baseline regeneration: throws when `next` allows any violation that `previous`
 * did not, either a new fingerprint or a higher count. A ratchet baseline may only shrink.
 */
export function assertBaselineShrinks(previous: StylelintBaseline, next: StylelintBaseline): void {
  const allowed = new Map(previous.entries.map((record) => [record.fingerprint, record.count]));
  const grown = next.entries.filter(
    (record) => record.count > (allowed.get(record.fingerprint) ?? 0),
  );
  if (grown.length === 0) return;
  const shown = grown
    .slice(0, 5)
    .map(
      (record) =>
        `${record.file} ${record.ruleId} "${record.message}" (from ${allowed.get(record.fingerprint) ?? 0} to ${record.count})`,
    );
  const more = grown.length > shown.length ? `; and ${grown.length - shown.length} more` : '';
  throw new Error(
    `Regenerated baseline grows ${grown.length} ${grown.length === 1 ? 'entry' : 'entries'}: ${shown.join('; ')}${more}.`,
  );
}

/** Flattens Stylelint `lint()` results into baseline entries. */
export function entriesFromStylelintResults(
  results: readonly {
    readonly source?: string | undefined;
    readonly warnings: readonly { readonly rule: string; readonly text: string }[];
  }[],
): StylelintBaselineEntry[] {
  return results.flatMap((result) =>
    result.warnings.map((warning) => ({
      file: result.source ?? '<input>',
      ruleId: warning.rule,
      message: warning.text,
    })),
  );
}
