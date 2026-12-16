import type { LintDiagnostic } from '@boundui/contracts/literals';

// Message contract between the /checker/ page and checker.worker.ts.
export type CheckSyntax = 'tsx' | 'css';

export interface CheckRequest {
  readonly id: number;
  readonly source: string;
  readonly syntax: CheckSyntax;
}

export interface CheckSuccess {
  readonly id: number;
  readonly ok: true;
  readonly diagnostics: readonly LintDiagnostic[];
  /** Source with every safe automatic fix applied; equal to the input when none applied. */
  readonly output: string;
  readonly appliedCount: number;
  readonly remaining: readonly LintDiagnostic[];
}

export interface CheckFailure {
  readonly id: number;
  readonly ok: false;
  readonly error: { readonly message: string; readonly line: number; readonly column: number };
}

export type CheckResponse = CheckSuccess | CheckFailure;
