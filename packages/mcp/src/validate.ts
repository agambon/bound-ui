import { Buffer } from 'node:buffer';
import { Worker } from 'node:worker_threads';
import { z } from 'zod';
import { LintDiagnosticSchema } from '@boundui/contracts/schemas';
import type { LintDiagnostic } from '@boundui/lint/core';
import { boundedErrorMessage } from './errors.js';
import {
  DEFAULT_MCP_VALIDATION_LIMITS,
  type SnippetSyntax,
  type ValidationLimits,
} from './limits.js';
import type { ValidateWorkerInput } from './validate-worker.js';

export type SnippetInput = ValidateWorkerInput;

export interface SnippetValidationResult {
  readonly syntax: SnippetSyntax;
  /** Diagnostics for the snippet as submitted. */
  readonly diagnostics: readonly LintDiagnostic[];
  /** The snippet with every safe fix applied; equal to the input when none applied. */
  readonly fixedCode: string;
  /** Number of diagnostics resolved in `fixedCode`. */
  readonly appliedCount: number;
  /** Diagnostics still present in `fixedCode`, which need a human or agent decision. */
  readonly remaining: readonly LintDiagnostic[];
}

export type SnippetValidationErrorKind = 'too_large' | 'timeout' | 'parse' | 'lint' | 'worker';

export class SnippetValidationError extends Error {
  readonly kind: SnippetValidationErrorKind;

  constructor(kind: SnippetValidationErrorKind, message: string) {
    super(message);
    this.name = 'SnippetValidationError';
    this.kind = kind;
  }
}

// Resolves next to the compiled module in dist/, which is where the server always runs.
const WORKER_URL = new URL('./validate-worker.js', import.meta.url);

/** Mirrors ValidateWorkerMessage; replies cross a thread boundary, so they are checked. */
const WorkerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({
    type: z.literal('result'),
    diagnostics: LintDiagnosticSchema.array(),
    fixedCode: z.string(),
    appliedCount: z.number().int().min(0),
    remaining: LintDiagnosticSchema.array(),
  }),
  z.object({
    type: z.literal('failure'),
    kind: z.enum(['parse', 'lint']),
    message: z.string(),
  }),
]);

/**
 * Lints an untrusted snippet in a disposable worker thread and returns its diagnostics
 * plus the safely fixed source. The byte limit is checked before any worker starts, the
 * worker gets a capped heap, and two timers terminate it: one for startup and one for
 * linting, which starts only when the worker reports `ready`. Worker stdout is captured
 * and discarded because the parent's stdout carries the MCP protocol.
 *
 * `workerUrl` is not reachable from any MCP tool; tests pass stand in workers through it
 * to prove each timer terminates a worker that is busy, not just one still starting.
 */
export function validateSnippetInWorker(
  input: SnippetInput,
  limits: ValidationLimits = DEFAULT_MCP_VALIDATION_LIMITS,
  workerUrl: URL = WORKER_URL,
): Promise<SnippetValidationResult> {
  const bytes = Buffer.byteLength(input.code, 'utf8');
  if (bytes > limits.maxBytes) {
    return Promise.reject(
      new SnippetValidationError(
        'too_large',
        `Snippet is ${bytes} bytes; the limit is ${limits.maxBytes} bytes.`,
      ),
    );
  }

  return new Promise((resolve, reject) => {
    const workerInput: ValidateWorkerInput = {
      code: input.code,
      syntax: input.syntax,
      filePath: input.filePath,
      context: input.context,
    };
    const worker = new Worker(workerUrl, {
      // Clear inherited parent CLI flags (such as --input-type=module) so file workers always boot cleanly.
      execArgv: [],
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 32 },
    });
    worker.stdout.resume();
    worker.stderr.resume();

    let settled = false;
    let lintTimer: NodeJS.Timeout | undefined;
    const settle = (outcome: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimer);
      clearTimeout(lintTimer);
      // Listeners stay attached so a late 'error' during teardown is absorbed, not thrown.
      void worker.terminate().finally(outcome);
    };
    const fail = (kind: SnippetValidationErrorKind, message: string): void => {
      settle(() => reject(new SnippetValidationError(kind, message)));
    };

    const startupTimer = setTimeout(() => {
      fail('worker', `Validation worker did not start within ${limits.startupTimeoutMs} ms.`);
    }, limits.startupTimeoutMs);

    worker.on('message', (raw: unknown) => {
      const parsed = WorkerMessageSchema.safeParse(raw);
      if (!parsed.success) {
        fail('worker', 'Validation worker sent a malformed message.');
        return;
      }
      const message = parsed.data;
      if (message.type === 'ready') {
        if (lintTimer !== undefined) return;
        clearTimeout(startupTimer);
        lintTimer = setTimeout(() => {
          fail('timeout', `Validation exceeded ${limits.timeoutMs} ms and was stopped.`);
        }, limits.timeoutMs);
        worker.postMessage(workerInput);
        return;
      }
      if (message.type === 'failure') {
        fail(message.kind, message.message);
        return;
      }
      const { diagnostics, fixedCode, appliedCount, remaining } = message;
      settle(() =>
        resolve({ syntax: input.syntax, diagnostics, fixedCode, appliedCount, remaining }),
      );
    });
    worker.on('error', (error: unknown) => {
      const detail = error instanceof Error ? error.message : String(error);
      fail('worker', boundedErrorMessage(`Validation worker failed: ${detail}`));
    });
    worker.on('exit', (code) => {
      fail('worker', `Validation worker exited early with code ${code}.`);
    });
  });
}
