import type { Declaration, Root } from 'postcss';
import valueParser from 'postcss-value-parser';
import type { TextEdit } from '../core/index.js';

interface RelativeEdit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly original?: string | undefined;
}

interface AppliedEdit {
  readonly start: number;
  readonly end: number;
  readonly delta: number;
}

/**
 * Minimal Root view that exposes one Declaration to evaluateCssRoot while preserving its
 * real parent chain (needed for @font-face and @property exemptions).
 */
export function singleDeclRoot(decl: Declaration): Root {
  return {
    walkDecls(callback: (node: Declaration) => void) {
      callback(decl);
    },
    walkAtRules() {
      // Fixable CSS rules inspect declarations only.
    },
  } as unknown as Root;
}

function stripCommentNodes(nodes: readonly valueParser.Node[]): valueParser.Node[] {
  const out: valueParser.Node[] = [];
  for (const node of nodes) {
    if (node.type === 'comment') continue;
    if (node.type === 'function') {
      out.push({ ...node, nodes: stripCommentNodes(node.nodes) });
    } else {
      out.push(node);
    }
  }
  return out;
}

/**
 * Reads the exact declaration value text that evaluateCssRoot inspected, matching PostCSS's
 * own condition: only trust `raws.value.raw` when `raws.value.value === decl.value`.
 */
export function readDeclValue(decl: Declaration): string {
  return decl.raws.value && decl.raws.value.value === decl.value ? decl.raws.value.raw : decl.value;
}

/**
 * Writes an edited declaration value while keeping !important and inline comments intact.
 * Synchronizing both decl.value and raws.value lets PostCSS emit the raw value with comments
 * preserved and lets subsequent rules in the same Stylelint pass read the updated value.
 */
function writeDeclValue(decl: Declaration, nextRaw: string): void {
  if (decl.raws.value && decl.raws.value.value === decl.value) {
    const cleaned = valueParser.stringify(stripCommentNodes(valueParser(nextRaw).nodes)).trim();
    decl.value = cleaned;
    decl.raws.value = { ...decl.raws.value, value: cleaned, raw: nextRaw };
  } else {
    decl.value = nextRaw;
    delete decl.raws.value;
  }
}

/**
 * Tracks applied edits for one declaration value snapshot within a single rule pass.
 * Offsets returned by evaluateCssRoot are relative to the snapshot captured before any fix
 * in this rule ran; tracking applied deltas shifts later fixes cleanly onto the mutated value.
 */
export class DeclEditTracker {
  private readonly decl: Declaration;
  private readonly valStart: number | undefined;
  private readonly snapshot: string;
  private readonly applied: AppliedEdit[] = [];

  constructor(decl: Declaration) {
    this.decl = decl;
    const startOffset = decl.source?.start?.offset;
    const between = decl.raws.between ?? ':';
    this.valStart =
      startOffset === undefined ? undefined : startOffset + decl.prop.length + between.length;
    this.snapshot = readDeclValue(decl);
  }

  /**
   * Builds a Stylelint FixObject when every edit maps safely and non-overlappingly onto
   * the current declaration value; returns undefined to fall back to report-only.
   */
  prepareFix(
    edits: readonly TextEdit[] | undefined,
  ): { node: Declaration; apply: () => void } | undefined {
    if (!edits || edits.length === 0 || this.valStart === undefined) return undefined;
    const valStart = this.valStart;
    const relative: RelativeEdit[] = [];
    for (const edit of edits) {
      const start = edit.start - valStart;
      const end = edit.end - valStart;
      if (start < 0 || end <= start || end > this.snapshot.length) return undefined;
      if (edit.original !== undefined && this.snapshot.slice(start, end) !== edit.original) {
        return undefined;
      }
      relative.push({ start, end, text: edit.text, original: edit.original });
    }
    relative.sort((a, b) => a.start - b.start || a.end - b.end);
    for (let i = 1; i < relative.length; i += 1) {
      const prev = relative[i - 1] as RelativeEdit;
      const cur = relative[i] as RelativeEdit;
      if (cur.start < prev.end) return undefined;
    }
    if (!this.canApply(relative)) return undefined;
    return {
      node: this.decl,
      apply: () => {
        this.apply(relative);
      },
    };
  }

  private shiftFor(relStart: number): number {
    let shift = 0;
    for (const prev of this.applied) {
      if (prev.end <= relStart) shift += prev.delta;
    }
    return shift;
  }

  private overlapsApplied(edit: RelativeEdit): boolean {
    return this.applied.some((prev) => edit.start < prev.end && prev.start < edit.end);
  }

  private canApply(relative: readonly RelativeEdit[]): boolean {
    const current = readDeclValue(this.decl);
    for (const edit of relative) {
      if (this.overlapsApplied(edit)) return false;
      const shift = this.shiftFor(edit.start);
      const curStart = edit.start + shift;
      const curEnd = edit.end + shift;
      if (curStart < 0 || curEnd > current.length) return false;
      const expected = edit.original ?? this.snapshot.slice(edit.start, edit.end);
      if (current.slice(curStart, curEnd) !== expected) {
        return false;
      }
    }
    return true;
  }

  private apply(relative: readonly RelativeEdit[]): void {
    if (!this.canApply(relative)) return;
    let current = readDeclValue(this.decl);
    for (let i = relative.length - 1; i >= 0; i -= 1) {
      const edit = relative[i] as RelativeEdit;
      const shift = this.shiftFor(edit.start);
      const curStart = edit.start + shift;
      const curEnd = edit.end + shift;
      current = current.slice(0, curStart) + edit.text + current.slice(curEnd);
    }
    writeDeclValue(this.decl, current);
    for (const edit of relative) {
      this.applied.push({
        start: edit.start,
        end: edit.end,
        delta: edit.text.length - (edit.end - edit.start),
      });
    }
  }
}
