import { parentPort } from 'node:worker_threads';
import {
  LintParseError,
  suggestFix,
  type LintDiagnostic,
  type LintRuleContext,
} from '@boundui/lint/core';
import { boundedErrorMessage } from './errors.js';
import type { SnippetSyntax } from './limits.js';

export interface ValidateWorkerInput {
  readonly code: string;
  readonly syntax: SnippetSyntax;
  readonly filePath?: string | undefined;
  readonly context: LintRuleContext;
}

/**
 * Worker to parent protocol: `ready` once the lint engine has loaded, then exactly one
 * `result` or `failure` for the input the parent posts in reply.
 */
export type ValidateWorkerMessage =
  | { readonly type: 'ready' }
  | {
      readonly type: 'result';
      readonly diagnostics: readonly LintDiagnostic[];
      /** The snippet with every safe fix applied; equal to the input when none applied. */
      readonly fixedCode: string;
      readonly appliedCount: number;
      readonly remaining: readonly LintDiagnostic[];
    }
  | { readonly type: 'failure'; readonly kind: 'parse' | 'lint'; readonly message: string };

function run(input: ValidateWorkerInput): ValidateWorkerMessage {
  try {
    const fix = suggestFix(input.code, input.context, {
      syntax: input.syntax,
      filePath: input.filePath,
    });
    return {
      type: 'result',
      diagnostics: fix.diagnostics,
      fixedCode: fix.output,
      appliedCount: fix.appliedCount,
      remaining: fix.remaining,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown lint failure.';
    return {
      type: 'failure',
      kind: error instanceof LintParseError ? 'parse' : 'lint',
      message: boundedErrorMessage(message),
    };
  }
}

const port = parentPort;
if (!port) {
  throw new Error('validate-worker must run inside a worker thread.');
}
port.once('message', (input: ValidateWorkerInput) => {
  port.postMessage(run(input));
});
// Static imports resolve before this module body runs, so `ready` marks the end of the
// cold start and the parent's lint timer measures linting alone.
port.postMessage({ type: 'ready' } satisfies ValidateWorkerMessage);
