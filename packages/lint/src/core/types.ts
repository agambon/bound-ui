import type { LintRuleId } from '@boundui/contracts/literals';
import type { ComponentReplacement, LintDiagnostic, LintSourceOptions } from './index.js';

/** One-based line and column, matching LintDiagnostic positions. */
export interface SourcePosition {
  readonly line: number;
  readonly column: number;
}

/** Replacement over absolute source offsets (start inclusive, end exclusive). */
export interface TextEdit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /** Expected source slice at `[start, end)` when the edit was constructed. */
  readonly original?: string | undefined;
}

/**
 * A diagnostic plus the machine-applicable edits behind suggestFix. Plugins and
 * workers strip the extra fields before reporting so public output stays a plain LintDiagnostic.
 */
export interface LintFinding extends LintDiagnostic {
  readonly edits?: readonly TextEdit[] | undefined;
  readonly requiredImport?: ComponentReplacement | undefined;
}

/**
 * Pixel values used to pick the nearest token when suggesting fixes. Keys are token
 * suffixes after the family name (`space-4` uses key `4`). Rules never read these;
 * they only steer suggestFix output.
 */
export interface FixScales {
  readonly space?: Readonly<Record<string, number>> | undefined;
  readonly radius?: Readonly<Record<string, number>> | undefined;
  readonly text?: Readonly<Record<string, number>> | undefined;
}

export interface EvaluateOptions extends LintSourceOptions {
  /** Restricts evaluation to these rules; every rule runs when omitted. */
  readonly rules?: readonly LintRuleId[] | undefined;
  readonly fixScales?: FixScales | undefined;
  /** Optional full source text, used to check adjacent comment escape hatches accurately. */
  readonly sourceText?: string | undefined;
}
