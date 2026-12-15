import { LAYOUT_ANIMATION_PROPERTIES, layoutAnimationSuggestion } from './css-layout-animation.js';
import { parseDurationMs } from './css-motion-governance.js';
import { messages } from './findings.js';
import { camelToKebab } from './properties.js';
import {
  attributeName,
  collectCallEscapeFlags,
  collectEscapeFlags,
  collectEscapeFlagsInRange,
  collectJsxElementEscapes,
  endOf,
  isNode,
  memberPropertyName,
  nodeArray,
  nodeRange,
  numericLiteral,
  startOf,
  staticStringSpan,
  unwrap,
  type AstNode,
  type EscapeFlags,
  type RunState,
} from './tsx-ast.js';
import {
  collectWaapiKeyframeNodes,
  forEachObjectProperty,
  hasEnclosingReducedMotionGuard,
  hasWaapiOptionKey,
  isZeroDurationOption,
} from './tsx-motion-guards.js';

const SVG_SMIL_TAGS = new Set(['animate', 'animateTransform', 'animateMotion']);
const MOTION_TARGET_PROPS = new Set([
  'animate',
  'initial',
  'exit',
  'whileHover',
  'whileTap',
  'whileInView',
  'whileFocus',
]);
const SMOOTH_SCROLL_METHODS = new Set(['scrollIntoView', 'scrollTo', 'scrollBy', 'scroll']);

const MOTION_REACT_SUGGESTION =
  'selectMotionTransition(BOUND_MOTION_SPRINGS.spring, el).motionReact';
const WAAPI_SUGGESTION = 'selectMotionTransition(BOUND_MOTION_SPRINGS.spring, el).waapi';

function wantsMotionRules({ collector }: RunState): boolean {
  return (
    collector.wants('bound/no-arbitrary-motion') ||
    collector.wants('bound/no-layout-animation') ||
    collector.wants('bound/require-reduced-motion')
  );
}

/** Evaluates SVG SMIL tags and `<motion.*>` JSX props on one JSXOpeningElement. */
export function checkMotionJsxOpeningElement(
  run: RunState,
  opening: AstNode,
  ancestors: readonly AstNode[],
): void {
  if (run.inProtectedSource || !wantsMotionRules(run)) return;
  const nameNode = opening['name'];
  if (!isNode(nameNode)) return;

  if (nameNode.type === 'JSXIdentifier') {
    const tag = nameNode['name'];
    if (typeof tag !== 'string' || !SVG_SMIL_TAGS.has(tag)) return;
    if (!run.collector.wants('bound/require-reduced-motion')) return;
    let escapes = collectJsxElementEscapes(run, opening, ancestors);
    const nr = nodeRange(nameNode);
    const or = nodeRange(opening);
    if (nr && or) escapes = collectEscapeFlagsInRange(run, nr[1], or[1], escapes);
    if (!escapes.reducedMotion) {
      run.collector.add(
        'bound/require-reduced-motion',
        messages.requireReducedMotionSmil(tag, run.context.tokenPrefix),
        startOf(nameNode),
        endOf(nameNode),
      );
    }
    return;
  }

  if (nameNode.type !== 'JSXMemberExpression') return;
  const obj = nameNode['object'];
  if (!isNode(obj) || obj.type !== 'JSXIdentifier' || obj['name'] !== 'motion') return;
  const propNode = nameNode['property'];
  const tag =
    isNode(propNode) && propNode.type === 'JSXIdentifier' && typeof propNode['name'] === 'string'
      ? `motion.${propNode['name']}`
      : 'motion';

  const elementEscapes = collectJsxElementEscapes(run, opening, ancestors);
  const attributes = nodeArray(opening['attributes']);
  const zeroDuration = hasZeroDurationMotionTransition(attributes);
  let prevAttrEnd = nodeRange(nameNode)?.[1];

  for (const attr of attributes) {
    const attrRange = nodeRange(attr);
    const attrEscapes = collectEscapeFlags(run, attr, elementEscapes, prevAttrEnd);
    prevAttrEnd = attrRange?.[1] ?? prevAttrEnd;
    const name = attributeName(attr);
    const val = attr['value'];
    if (
      !name ||
      !isNode(val) ||
      val.type !== 'JSXExpressionContainer' ||
      !isNode(val['expression'])
    ) {
      continue;
    }
    const expr = unwrap(val['expression']);
    if (expr.type !== 'ObjectExpression') continue;
    const exprEscapes = collectEscapeFlags(
      run,
      val['expression'],
      attrEscapes,
      nodeRange(val)?.[0],
    );
    if (
      name === 'transition' &&
      !exprEscapes.motion &&
      run.collector.wants('bound/no-arbitrary-motion')
    ) {
      checkTimingObject(run, expr, `<${tag}> transition`, 'motionReact', exprEscapes);
    } else if (
      MOTION_TARGET_PROPS.has(name) &&
      !zeroDuration &&
      !exprEscapes.layoutAnimation &&
      run.collector.wants('bound/no-layout-animation')
    ) {
      checkLayoutObjectProperties(run, expr, `<${tag}> ${name}`, exprEscapes);
    }
  }
}

/** Evaluates WAAPI `.animate()`, smooth scroll, and `startViewTransition()` calls. */
export function checkMotionCallExpression(
  run: RunState,
  call: AstNode,
  ancestors: readonly AstNode[],
  guardCache: Map<AstNode, boolean>,
): void {
  if (run.inProtectedSource || !wantsMotionRules(run) || !isNode(call['callee'])) return;
  const callee = unwrap(call['callee']);
  if (callee.type === 'Identifier' && callee['name'] === 'startViewTransition') {
    checkViewTransitionCall(run, call, callee, ancestors, guardCache);
    return;
  }
  if (callee.type !== 'MemberExpression') return;
  const method = memberPropertyName(callee);
  if (method === 'startViewTransition') {
    checkViewTransitionCall(run, call, callee, ancestors, guardCache);
  } else if (method !== undefined && SMOOTH_SCROLL_METHODS.has(method)) {
    checkSmoothScrollCall(run, call, method, ancestors, guardCache);
  } else if (method === 'animate') {
    checkWaapiAnimateCall(run, call, callee, ancestors, guardCache);
  }
}

function reportJsMotion(
  run: RunState,
  what: string,
  where: string,
  node: AstNode,
  suggestion: string,
  target: string = suggestion,
): void {
  run.collector.add(
    'bound/no-arbitrary-motion',
    messages.arbitraryMotionJs(what, where, target),
    startOf(node),
    endOf(node),
    { suggestion },
  );
}

function checkTimingObject(
  run: RunState,
  obj: AstNode,
  where: string,
  mode: 'motionReact' | 'waapi',
  inherited: EscapeFlags,
): void {
  const suggestion = mode === 'motionReact' ? MOTION_REACT_SUGGESTION : WAAPI_SUGGESTION;
  const easeKey = mode === 'motionReact' ? 'ease' : 'easing';
  forEachObjectProperty(run, obj, inherited, (prop, _k, key, val, escapes) => {
    if (escapes.motion) return;
    if (key === 'duration' || key === 'delay') {
      const num = numericLiteral(val);
      if (num !== undefined) {
        if (num.value > 0) reportJsMotion(run, `${key} "${num.value}"`, where, val, suggestion);
      } else if (mode === 'motionReact') {
        const str = staticStringSpan(val);
        const ms = str === undefined ? undefined : parseDurationMs(str.text);
        if (str !== undefined && ms !== undefined && ms !== 0) {
          reportJsMotion(run, `${key} "${str.text}"`, where, val, suggestion);
        }
      }
      return;
    }
    if (key === easeKey) {
      const str = staticStringSpan(val);
      if (str !== undefined) {
        const trimmed = str.text.trim();
        if (trimmed.length > 0 && trimmed.toLowerCase() !== 'linear') {
          reportJsMotion(run, `easing "${trimmed}"`, where, val, suggestion);
        }
      } else if (mode === 'motionReact' && val.type === 'ArrayExpression') {
        const elems = Array.isArray(val['elements']) ? val['elements'] : [];
        if (
          elems.length > 0 &&
          elems.every((e) => isNode(e) && numericLiteral(unwrap(e)) !== undefined)
        ) {
          const tuple = elems.map((e) => numericLiteral(unwrap(e as AstNode))!.value).join(', ');
          reportJsMotion(run, `easing "[${tuple}]"`, where, val, suggestion);
        }
      }
      return;
    }
    if (mode === 'motionReact' && (key === 'stiffness' || key === 'damping')) {
      const num = numericLiteral(val);
      if (num !== undefined) {
        reportJsMotion(
          run,
          `spring parameter "${key}: ${num.value}"`,
          where,
          prop,
          suggestion,
          `BOUND_MOTION_SPRINGS with ${suggestion}`,
        );
      }
    }
  });
}

function checkLayoutObjectProperties(
  run: RunState,
  obj: AstNode,
  where: string,
  inherited: EscapeFlags,
): void {
  forEachObjectProperty(run, obj, inherited, (_prop, keyNode, key, _val, escapes) => {
    if (escapes.layoutAnimation) return;
    const prop = camelToKebab(key).toLowerCase();
    if (!LAYOUT_ANIMATION_PROPERTIES.has(prop)) return;
    const alt = layoutAnimationSuggestion(prop);
    run.collector.add(
      'bound/no-layout-animation',
      messages.layoutAnimation(prop, where, alt),
      startOf(keyNode),
      endOf(keyNode),
      { suggestion: alt },
    );
  });
}

function checkWaapiAnimateCall(
  run: RunState,
  call: AstNode,
  callee: AstNode,
  ancestors: readonly AstNode[],
  guardCache: Map<AstNode, boolean>,
): void {
  const args = Array.isArray(call['arguments']) ? call['arguments'] : [];
  if (args.length < 1 || args.length > 2 || !isNode(args[0])) return;
  const rawKeyframes = args[0];
  const rawOptions = args[1];
  const optionsNode = isNode(rawOptions) ? unwrap(rawOptions) : undefined;
  const keyframeNodes = collectWaapiKeyframeNodes(unwrap(rawKeyframes));
  const hasWaapiOptions =
    optionsNode !== undefined &&
    (numericLiteral(optionsNode) !== undefined ||
      (optionsNode.type === 'ObjectExpression' && hasWaapiOptionKey(optionsNode)));
  if (keyframeNodes.length === 0 && !hasWaapiOptions) return;

  const { collector } = run;
  const callEscapes = collectCallEscapeFlags(run, call, ancestors);
  const zeroDuration = isZeroDurationOption(optionsNode, false);

  if (!zeroDuration && collector.wants('bound/no-layout-animation')) {
    const kfEscapes = collectEscapeFlags(run, rawKeyframes, callEscapes);
    if (!kfEscapes.layoutAnimation) checkWaapiKeyframes(run, keyframeNodes, kfEscapes);
  }
  if (optionsNode !== undefined && collector.wants('bound/no-arbitrary-motion')) {
    const optEscapes = collectEscapeFlags(run, rawOptions as AstNode, callEscapes);
    if (!optEscapes.motion) {
      const num = numericLiteral(optionsNode);
      if (num !== undefined && num.value > 0) {
        reportJsMotion(
          run,
          `duration "${num.value}"`,
          'animate() timing options',
          optionsNode,
          WAAPI_SUGGESTION,
        );
      } else if (optionsNode.type === 'ObjectExpression') {
        checkTimingObject(run, optionsNode, 'animate() timing options', 'waapi', optEscapes);
      }
    }
  }
  if (
    !zeroDuration &&
    !callEscapes.reducedMotion &&
    collector.wants('bound/require-reduced-motion') &&
    !hasEnclosingReducedMotionGuard(ancestors, guardCache)
  ) {
    collector.add(
      'bound/require-reduced-motion',
      messages.requireReducedMotionJs('Web Animations API call "animate()"'),
      startOf(callee),
      endOf(callee),
    );
  }
}

function checkWaapiKeyframes(
  run: RunState,
  nodes: readonly AstNode[],
  kfEscapes: EscapeFlags,
): void {
  for (const kfNode of nodes) {
    if (kfNode.type === 'ObjectExpression') {
      checkLayoutObjectProperties(run, kfNode, 'animate() keyframes', kfEscapes);
      continue;
    }
    if (kfNode.type !== 'ArrayExpression') continue;
    let prevEnd = nodeRange(kfNode)?.[0];
    for (const el of Array.isArray(kfNode['elements']) ? kfNode['elements'] : []) {
      if (!isNode(el)) continue;
      const range = nodeRange(el);
      const escapes = collectEscapeFlags(run, el, kfEscapes, prevEnd);
      prevEnd = range?.[1] ?? prevEnd;
      const unwrapped = unwrap(el);
      if (unwrapped.type === 'ObjectExpression' && !escapes.layoutAnimation) {
        checkLayoutObjectProperties(run, unwrapped, 'animate() keyframes', escapes);
      }
    }
  }
}

function checkSmoothScrollCall(
  run: RunState,
  call: AstNode,
  method: string,
  ancestors: readonly AstNode[],
  guardCache: Map<AstNode, boolean>,
): void {
  if (!run.collector.wants('bound/require-reduced-motion')) return;
  let callEscapes: EscapeFlags | undefined;
  let guarded: boolean | undefined;
  for (const rawArg of nodeArray(call['arguments'])) {
    const arg = unwrap(rawArg);
    if (arg.type !== 'ObjectExpression') continue;
    const argEscapes = collectEscapeFlags(
      run,
      rawArg,
      (callEscapes ??= collectCallEscapeFlags(run, call, ancestors)),
    );
    forEachObjectProperty(run, arg, argEscapes, (prop, _k, key, val, escapes) => {
      if (key !== 'behavior' || escapes.reducedMotion) return;
      const span = staticStringSpan(val);
      if (span === undefined || span.text.trim().toLowerCase() !== 'smooth') return;
      if ((guarded ??= hasEnclosingReducedMotionGuard(ancestors, guardCache))) return;
      run.collector.add(
        'bound/require-reduced-motion',
        messages.requireReducedMotionJs(`Smooth scroll call "${method}({ behavior: 'smooth' })"`),
        startOf(prop),
        endOf(prop),
      );
    });
  }
}

function checkViewTransitionCall(
  run: RunState,
  call: AstNode,
  callee: AstNode,
  ancestors: readonly AstNode[],
  guardCache: Map<AstNode, boolean>,
): void {
  if (!run.collector.wants('bound/require-reduced-motion')) return;
  if (collectCallEscapeFlags(run, call, ancestors).reducedMotion) return;
  if (hasEnclosingReducedMotionGuard(ancestors, guardCache)) return;
  run.collector.add(
    'bound/require-reduced-motion',
    messages.requireReducedMotionJs('View transition call "startViewTransition()"'),
    startOf(callee),
    endOf(callee),
  );
}

function hasZeroDurationMotionTransition(attributes: readonly AstNode[]): boolean {
  const attr = attributes.find((a) => attributeName(a) === 'transition');
  const val = attr?.['value'];
  if (!isNode(val) || val.type !== 'JSXExpressionContainer' || !isNode(val['expression'])) {
    return false;
  }
  return isZeroDurationOption(unwrap(val['expression']), true);
}
