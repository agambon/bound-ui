import { checkUnknownTokens, reportUnknownToken } from './css-rules.js';
import { FindingCollector, type TextSpan } from './findings.js';
import type { LintRuleContext } from './index.js';
import { matchesAnyGlob } from './positions.js';
import { findVarShorthands } from './tailwind.js';
import {
  attributeName,
  collectEscapeFlags,
  extractComments,
  isNode,
  nodeArray,
  nodeRange,
  staticStringSpan,
  stringSpan,
  walk,
  type AstNode,
  type EscapeFlags,
  type RunState,
} from './tsx-ast.js';
import { collectClassHelperCallSpans, collectStringSpans } from './tsx-class-spans.js';
import { checkClassSpan, checkSvgColor } from './tsx-classes.js';
import { checkRawControl } from './tsx-controls.js';
import { checkPrimitiveDuplication } from './tsx-duplication.js';
import { checkMotionCallExpression, checkMotionJsxOpeningElement } from './tsx-motion.js';
import { checkInlineStyle } from './tsx-styles.js';
import type { EvaluateOptions, LintFinding } from './types.js';

export type { AstNode };

const CLASS_ATTRIBUTES: ReadonlySet<string> = new Set(['className', 'class', 'class:list']);
const SVG_COLOR_ATTRIBUTES: ReadonlySet<string> = new Set([
  'fill',
  'stroke',
  'stopColor',
  'stop-color',
  'floodColor',
  'flood-color',
  'lightingColor',
  'lighting-color',
]);

export function evaluateTsxAst(
  ast: AstNode,
  context: LintRuleContext,
  options: EvaluateOptions = {},
): LintFinding[] {
  const collector = new FindingCollector(options.rules, context.ruleLevels);
  const program = ast.type === 'File' && isNode(ast['program']) ? ast['program'] : ast;
  const run: RunState = {
    collector,
    context,
    options,
    inProtectedSource: matchesAnyGlob(options.filePath, context.protectedTokenGlobs),
    comments: extractComments(ast, program),
    sourceText: options.sourceText,
  };
  const seenClassNodes = new Set<AstNode>();
  const guardCache = new Map<AstNode, boolean>();

  walk(program, (node, ancestors) => {
    switch (node.type) {
      case 'JSXElement':
        checkRawControl(run, node);
        checkPrimitiveDuplication(run, node);
        break;
      case 'JSXOpeningElement':
        checkAttributes(run, node, seenClassNodes);
        checkMotionJsxOpeningElement(run, node, ancestors);
        break;
      case 'CallExpression': {
        checkMotionCallExpression(run, node, ancestors, guardCache);
        const callEscapes = collectEscapeFlags(run, node);
        const spans = collectClassHelperCallSpans(node, seenClassNodes);
        for (const entry of spans) {
          const escapes = collectEscapeFlags(run, entry.node, callEscapes);
          checkCollectedClassSpan(run, entry.span, escapes);
        }
        break;
      }
      case 'Literal':
      case 'TemplateElement': {
        const span = stringSpan(node);
        const continuesIntoExpression = node.type === 'TemplateElement' && node['tail'] !== true;
        if (span) checkUnknownTokens(collector, span, context, { continuesIntoExpression });
        break;
      }
    }
  });
  return collector.sorted();
}

function checkCollectedClassSpan(run: RunState, span: TextSpan, escapes: EscapeFlags): void {
  for (const ref of findVarShorthands(span.text)) {
    if (run.collector.wants('bound/no-unknown-token')) {
      reportUnknownToken(run.collector, span, ref, run.context);
    }
  }
  if (!run.inProtectedSource) {
    checkClassSpan(run, span, { skipPhysicalDirection: escapes.physical, escapes });
  }
}

function checkAttributes(run: RunState, opening: AstNode, seenClassNodes: Set<AstNode>): void {
  let prevAttrEnd = isNode(opening['name']) ? nodeRange(opening['name'])?.[1] : undefined;
  for (const attribute of nodeArray(opening['attributes'])) {
    const attrRange = nodeRange(attribute);
    const attrEscapes = collectEscapeFlags(run, attribute, undefined, prevAttrEnd);
    prevAttrEnd = attrRange?.[1] ?? prevAttrEnd;

    const name = attributeName(attribute);
    const value = attribute['value'];
    if (name === undefined || !isNode(value)) continue;
    if (CLASS_ATTRIBUTES.has(name)) {
      const exprEscapes =
        value.type === 'JSXExpressionContainer' && isNode(value['expression'])
          ? collectEscapeFlags(run, value['expression'], attrEscapes, nodeRange(value)?.[0])
          : attrEscapes;
      for (const entry of collectStringSpans(value, seenClassNodes)) {
        const escapes = collectEscapeFlags(run, entry.node, exprEscapes);
        checkCollectedClassSpan(run, entry.span, escapes);
      }
    } else if (SVG_COLOR_ATTRIBUTES.has(name)) {
      if (run.inProtectedSource) continue;
      const span = staticStringSpan(value);
      if (span) checkSvgColor(run, span, name);
    } else if (name === 'style') {
      checkInlineStyle(run, value, attrEscapes);
    }
  }
}
