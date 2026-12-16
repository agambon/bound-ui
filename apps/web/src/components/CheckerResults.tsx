import { useMemo } from 'react';
import { createTwoFilesPatch } from 'diff';
import { Alert, Badge, Button, Tabs } from '@boundui/ui';
import type { LintDiagnostic } from '@boundui/contracts/literals';
import type { CheckResponse, CheckSyntax } from '../workers/checker-protocol';
import { Icon } from './Icon';
import styles from './DriftChecker.module.css';

export type WorkerState = 'starting' | 'ready' | 'failed';

/** Largest UTF-8 source the worker accepts; bigger pastes are refused before parsing. */
export const MAX_CHECKER_KB = 64;
export const MAX_CHECKER_BYTES = MAX_CHECKER_KB * 1024;
/** Largest UTF-8 source label shown in notices and status text. */
export const MAX_SOURCE_LABEL = `${MAX_CHECKER_KB} KB`;

/** A worker response together with the exact input it answers. */
export interface CheckedResult {
  readonly response: CheckResponse;
  readonly checkedSource: string;
  readonly checkedSyntax: CheckSyntax;
}

/** Why the shown result cannot describe the editor text; a timeout names the budget it exceeded. */
export type CheckNotice = { kind: 'too-large' } | { kind: 'timed-out'; seconds: number } | null;

/** Whether the worker never loaded, or loaded and then died mid check. */
export type WorkerFailure = 'start' | 'run';

export const FAILURE_COPY: Readonly<Record<WorkerFailure, { title: string; body: string }>> = {
  start: {
    title: 'The checker could not start in this browser.',
    body: 'The background script that runs the checker did not load. Restart it, or reload the page in a current version of Chrome, Edge, Firefox, or Safari.',
  },
  run: {
    title: 'The checker stopped while running the check.',
    body: 'The checker stopped before it finished. Restart it to check this code again.',
  },
};

/** Present tense "need" agreeing with a count, for "1 issue needs" and "2 issues need". */
export function needs(count: number): string {
  return count === 1 ? 'needs' : 'need';
}

export function plural(count: number, noun: string, pluralNoun = `${noun}s`): string {
  return `${count} ${count === 1 ? noun : pluralNoun}`;
}

export function summarize(diagnostics: readonly LintDiagnostic[]): string {
  if (diagnostics.length === 0) return 'No issues found';
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.length - errors;
  const parts = [
    errors ? plural(errors, 'error') : '',
    warnings ? plural(warnings, 'warning') : '',
  ];
  return `${plural(diagnostics.length, 'issue')}: ${parts.filter(Boolean).join(' and ')}`;
}

type DiffLineKind = 'add' | 'remove' | 'hunk' | 'meta' | 'context';

function classifyDiffLine(line: string): DiffLineKind {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('===')) return 'meta';
  if (line.startsWith('@@')) return 'hunk';
  if (line.startsWith('+')) return 'add';
  if (line.startsWith('-')) return 'remove';
  return 'context';
}

export type CheckSuccess = Extract<CheckResponse, { ok: true }>;

const COMPONENT_IMPORT_SUGGESTION_RE = /^<[A-Z][\w.]*(?:\s+[^>]*)?>\s+from\s+"[^"]+"$/;

function classifySuggestion(
  suggestion: string | undefined,
  message: string,
): { readonly kind: 'code' | 'guidance'; readonly text: string } | null {
  if (!suggestion) return null;
  const trimmed = suggestion.trim();
  if (!trimmed) return null;
  if (!/\s/.test(trimmed) || COMPONENT_IMPORT_SUGGESTION_RE.test(trimmed)) {
    return { kind: 'code', text: trimmed };
  }
  if (message.toLowerCase().includes(trimmed.toLowerCase())) {
    return null;
  }
  return { kind: 'guidance', text: trimmed };
}

function exactDiagnosticKey(d: LintDiagnostic): string {
  return `${d.ruleId}\0${d.line}\0${d.column}\0${d.message}`;
}

function contentDiagnosticKey(d: LintDiagnostic): string {
  return `${d.ruleId}\0${d.message}`;
}

/**
 * Returns indices into `diagnostics` that `Apply fixes` resolves. Matches `success.remaining`
 * by exact (ruleId, line, column, message) multiset first, then falls back to (ruleId, message)
 * for remaining entries whose line or column shifted after earlier edits or inserted imports.
 */
function computeAutoFixIndices(
  diagnostics: readonly LintDiagnostic[],
  success: CheckSuccess | null,
): ReadonlySet<number> {
  if (!success || success.appliedCount === 0 || diagnostics.length === 0) {
    return new Set();
  }
  const matchedDiag = new Set<number>();
  const unmatchedRemaining: LintDiagnostic[] = [];

  const exactBuckets = new Map<string, number[]>();
  diagnostics.forEach((diag, index) => {
    const key = exactDiagnosticKey(diag);
    const bucket = exactBuckets.get(key);
    if (bucket) bucket.push(index);
    else exactBuckets.set(key, [index]);
  });

  for (const rem of success.remaining) {
    const bucket = exactBuckets.get(exactDiagnosticKey(rem));
    const index = bucket?.shift();
    if (index !== undefined) matchedDiag.add(index);
    else unmatchedRemaining.push(rem);
  }

  for (const rem of unmatchedRemaining) {
    const key = contentDiagnosticKey(rem);
    let bestIndex: number | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < diagnostics.length; i += 1) {
      if (matchedDiag.has(i)) continue;
      const diag = diagnostics[i] as LintDiagnostic;
      if (contentDiagnosticKey(diag) !== key) continue;
      const distance = Math.abs(rem.line - diag.line) * 1000 + Math.abs(rem.column - diag.column);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    if (bestIndex !== undefined) matchedDiag.add(bestIndex);
  }

  const autoFixable = new Set<number>();
  for (let i = 0; i < diagnostics.length; i += 1) {
    if (!matchedDiag.has(i)) autoFixable.add(i);
  }
  return autoFixable;
}

export interface CheckerResultsProps {
  readonly state: WorkerState;
  readonly failure: WorkerFailure;
  readonly notice: CheckNotice;
  readonly current: CheckedResult | null;
  readonly response: CheckResponse | null;
  readonly success: CheckSuccess | null;
  readonly diagnostics: readonly LintDiagnostic[];
  readonly resultIsCurrent: boolean;
  readonly fixIsCurrent: boolean;
  readonly tab: string;
  readonly syntax: CheckSyntax;
  readonly onTabChange: (tab: string) => void;
  readonly onRetry: () => void;
  readonly onApplyFix: () => void;
  readonly onCopyJson: (json: string) => void;
  readonly onCheckInOtherSyntax: () => void;
}

export function CheckerResults({
  state,
  failure,
  notice,
  current,
  response,
  success,
  diagnostics,
  resultIsCurrent,
  fixIsCurrent,
  tab,
  syntax,
  onTabChange,
  onRetry,
  onApplyFix,
  onCopyJson,
  onCheckInOtherSyntax,
}: CheckerResultsProps) {
  const patch = useMemo(() => {
    if (!current || !success || success.appliedCount === 0) return '';
    return createTwoFilesPatch(
      `original.${current.checkedSyntax}`,
      `suggested.${current.checkedSyntax}`,
      current.checkedSource,
      success.output,
      '',
      '',
      { context: 2 },
    );
  }, [current, success]);
  const json = useMemo(() => JSON.stringify(diagnostics, null, 2), [diagnostics]);
  const autoFixIndices = useMemo(
    () => computeAutoFixIndices(diagnostics, success),
    [diagnostics, success],
  );

  // Shown on every tab, in place of that tab's content, whenever no result describes the editor.
  const blockingAlert =
    state === 'failed' ? (
      <div className={styles.failure}>
        <Alert tone="danger" title={FAILURE_COPY[failure].title}>
          {FAILURE_COPY[failure].body}
        </Alert>
        <Button size="sm" onClick={onRetry}>
          Restart checker
        </Button>
      </div>
    ) : notice?.kind === 'too-large' ? (
      <Alert tone="warning" title={`Code is over the ${MAX_SOURCE_LABEL} limit`}>
        The browser checker handles up to {MAX_SOURCE_LABEL} at once. Check one component or
        stylesheet at a time.
      </Alert>
    ) : notice?.kind === 'timed-out' ? (
      <Alert tone="warning" title="The check timed out and the checker restarted.">
        The checker took longer than {plural(notice.seconds, 'second')}, so it was restarted.
        Shorten the code or run the check again.
      </Alert>
    ) : null;

  const diagnosticsPanel = (
    <div className={styles.panel}>
      {blockingAlert ??
        (response && !response.ok ? (
          <div className={styles.failure}>
            <Alert tone="danger" title="Could not read this code">
              {response.error.message}
            </Alert>
            <Button size="sm" onClick={onCheckInOtherSyntax}>
              Check as {syntax === 'tsx' ? 'CSS' : 'React (TSX)'}
            </Button>
          </div>
        ) : success && diagnostics.length === 0 ? (
          <Alert tone="success" title="No issues found">
            Every control uses @boundui/ui and every style value matches a registered --bound-*
            token.
          </Alert>
        ) : null)}
      {diagnostics.length > 0 ? (
        <ol className={styles.findings}>
          {diagnostics.map((diagnostic, index) => {
            const suggestion = classifySuggestion(diagnostic.suggestion, diagnostic.message);
            return (
              <li
                key={`${diagnostic.ruleId}-${diagnostic.line}-${diagnostic.column}-${index}`}
                className={styles.finding}
              >
                <div className={styles.findingHead}>
                  <Badge tone={diagnostic.severity === 'error' ? 'danger' : 'warning'}>
                    {diagnostic.severity === 'error' ? 'Error' : 'Warning'}
                  </Badge>
                  {autoFixIndices.has(index) ? <Badge tone="info">Auto-fix</Badge> : null}
                  <code className={styles.rule}>{diagnostic.ruleId}</code>
                  <span className={styles.location}>
                    Line {diagnostic.line}, column {diagnostic.column}
                  </span>
                </div>
                <p className={styles.message}>{diagnostic.message}</p>
                {suggestion ? (
                  <p className={styles.suggestion}>
                    {suggestion.kind === 'code' ? (
                      <>
                        Suggested replacement: <code>{suggestion.text}</code>
                      </>
                    ) : (
                      <>Guidance: {suggestion.text}</>
                    )}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );

  const diffPanel = (
    <div className={styles.panel}>
      {blockingAlert ? (
        blockingAlert
      ) : !success ? (
        <p className={styles.note}>Run a check to see suggested fixes.</p>
      ) : success.appliedCount === 0 ? (
        <p className={styles.note}>
          {diagnostics.length === 0
            ? 'Nothing to fix.'
            : `No automatic fix is safe for ${diagnostics.length === 1 ? 'this issue' : 'these issues'}; ${plural(diagnostics.length, 'issue')} ${needs(diagnostics.length)} a manual change.`}
        </p>
      ) : (
        <>
          <div className={styles.diffHead}>
            <p className={styles.note}>
              {plural(success.appliedCount, 'issue')} fixed automatically
              {success.remaining.length
                ? `; ${plural(success.remaining.length, 'issue')} still ${needs(success.remaining.length)} a manual change.`
                : '.'}
            </p>
            <Button variant="primary" size="sm" disabled={!fixIsCurrent} onClick={onApplyFix}>
              <Icon name="wand" />
              Apply suggested fix
            </Button>
          </div>
          <pre className={styles.diff}>
            <code>
              {patch
                .split('\n')
                .filter((line, index, lines) => !(index === lines.length - 1 && line === ''))
                .map((line, index) => (
                  <span key={index} className={styles[classifyDiffLine(line)]}>
                    {line || ' '}
                    {'\n'}
                  </span>
                ))}
            </code>
          </pre>
        </>
      )}
    </div>
  );

  const jsonPanel = (
    <div className={styles.panel}>
      <div className={styles.diffHead}>
        <p className={styles.note}>
          Structured JSON output matching the CI lint plugins and the MCP server.
        </p>
        <Button size="sm" disabled={!resultIsCurrent} onClick={() => onCopyJson(json)}>
          <Icon name="copy" />
          Copy JSON
        </Button>
      </div>
      {blockingAlert ?? (
        <pre className={styles.json}>
          <code>{json}</code>
        </pre>
      )}
    </div>
  );

  return (
    <section className={styles.resultsPane} aria-labelledby="checker-results-heading">
      <div className={styles.resultsHead}>
        <h2 id="checker-results-heading" className={styles.paneTitle}>
          Results
        </h2>
        {success && success.appliedCount > 0 ? (
          <div className={styles.fixBanner}>
            <span className={styles.fixSummary}>
              {success.appliedCount} of {diagnostics.length} auto-fixable
            </span>
            <Button variant="primary" size="sm" disabled={!fixIsCurrent} onClick={onApplyFix}>
              <Icon name="wand" />
              Apply {plural(success.appliedCount, 'fix', 'fixes')}
            </Button>
          </div>
        ) : null}
      </div>
      <Tabs
        value={tab}
        onValueChange={onTabChange}
        items={[
          {
            value: 'diagnostics',
            label: resultIsCurrent ? `Issues (${diagnostics.length})` : 'Issues',
            content: diagnosticsPanel,
          },
          { value: 'diff', label: 'Suggested fix', content: diffPanel },
          { value: 'json', label: 'JSON', content: jsonPanel },
        ]}
      />
    </section>
  );
}
