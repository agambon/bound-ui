/// <reference lib="webworker" />
import { LintParseError, suggestFix } from '@boundui/lint/core';
import type { CheckRequest, CheckResponse } from './checker-protocol';
import { getWebLintContext } from './lint-context';

// Runs the same lint core as the ESLint and Stylelint plugins. Living in a worker keeps @babel/parser
// and postcss out of every page bundle; only /checker/ ever loads this chunk.
const scope = self as unknown as DedicatedWorkerGlobalScope;
const context = getWebLintContext();

function respond(response: CheckResponse): void {
  scope.postMessage(response);
}

scope.addEventListener('message', (event: MessageEvent<CheckRequest>) => {
  const { id, source, syntax } = event.data;
  try {
    const fix = suggestFix(source, context, { syntax });
    respond({
      id,
      ok: true,
      diagnostics: fix.diagnostics,
      output: fix.output,
      appliedCount: fix.appliedCount,
      remaining: fix.remaining,
    });
  } catch (error) {
    if (error instanceof LintParseError) {
      respond({
        id,
        ok: false,
        error: { message: error.message, line: error.line, column: error.column },
      });
      return;
    }
    const message = error instanceof Error ? error.message : 'The checker failed on this input.';
    respond({ id, ok: false, error: { message, line: 1, column: 1 } });
  }
});
