/**
 * Property classification shared by the CSS evaluator and the inline style rule so both
 * judge the same declarations the same way. Names are kebab case CSS properties.
 */
const COLOR_PROPERTY_RE =
  /^(?:color|background|background-color|background-image|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline|outline-color|box-shadow|text-shadow|fill|stroke|caret-color|accent-color|text-decoration|text-decoration-color|column-rule|column-rule-color|stop-color|flood-color|lighting-color|scrollbar-color|-webkit-text-fill-color|filter)$/;

const SPACING_PROPERTY_RE =
  /^(?:(?:margin|padding)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|gap|row-gap|column-gap|grid-gap|grid-row-gap|grid-column-gap|inset(?:-(?:block|inline)(?:-(?:start|end))?)?)$/;

const RADIUS_PROPERTY_RE = /^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/;

/** Name segments that mark a custom property as a spacing value even without a property suffix. */
const SPACING_NAME_SEGMENTS: ReadonlySet<string> = new Set(['space', 'spacing', 'gutter', 'gap']);

/**
 * Name segments of custom properties that hold words rather than colors, where a named
 * color is part of a name: `--font-family: Red Hat Display` or `--animation: tomato 1s`.
 */
const NON_COLOR_NAME_SEGMENTS: ReadonlySet<string> = new Set([
  'font',
  'family',
  'content',
  'animation',
  'area',
  'name',
]);

export function isColorProperty(prop: string): boolean {
  return COLOR_PROPERTY_RE.test(prop);
}

export type LengthFamily = 'space' | 'radius' | 'text';

/** Scale family for properties governed by spacing, radius, or type size tokens. */
export function lengthFamily(prop: string): LengthFamily | undefined {
  if (SPACING_PROPERTY_RE.test(prop)) return 'space';
  if (RADIUS_PROPERTY_RE.test(prop)) return 'radius';
  if (prop === 'font-size') return 'text';
  return undefined;
}

/**
 * Scale family a custom property's value belongs to, read from its name: `--card-padding`
 * and `--row-gap` are spacing, `--panel-radius` is radius, `--heading-font-size` is text.
 * Names such as `--sidebar-width` or `--row-offset` describe lengths no scale governs, so
 * they return undefined and only their colors are checked.
 */
export function customPropertyFamily(name: string): LengthFamily | undefined {
  const segments = name.toLowerCase().replace(/^--/, '').split('-').filter(Boolean);
  for (let size = Math.min(4, segments.length); size >= 1; size -= 1) {
    const family = lengthFamily(segments.slice(-size).join('-'));
    if (family) return family;
  }
  if (segments.includes('radius')) return 'radius';
  if (segments.some((segment) => SPACING_NAME_SEGMENTS.has(segment))) return 'space';
  if (segments.includes('type') && segments.includes('size')) return 'text';
  return undefined;
}

/**
 * Whether a custom property's value is checked for literal colors. Every custom property
 * is, except names that hold font, content, or animation words (unless they also say `color`).
 */
export function customPropertyMayHoldColor(name: string): boolean {
  const segments = name.toLowerCase().replace(/^--/, '').split('-');
  if (segments.includes('color')) return true;
  return !segments.some((segment) => NON_COLOR_NAME_SEGMENTS.has(segment));
}

/** Converts a React camel case style key (`marginTop`) or a quoted kebab key to CSS form. */
export function camelToKebab(name: string): string {
  return name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
}
