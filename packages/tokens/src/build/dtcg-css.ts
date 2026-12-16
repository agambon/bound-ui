// Converts W3C DTCG 2025.10 token values into CSS custom property values.
// Throwing on any unexpected shape keeps malformed sources from reaching tokens.css silently.

type DtcgComponent = number | 'none';

interface DtcgColor {
  readonly colorSpace: string;
  readonly components: readonly DtcgComponent[];
  readonly alpha?: number | 'none';
}

interface DtcgMeasure {
  readonly value: number;
  readonly unit: string;
}

interface DtcgShadow {
  readonly color: DtcgColor;
  readonly offsetX: DtcgMeasure;
  readonly offsetY: DtcgMeasure;
  readonly blur: DtcgMeasure;
  readonly spread: DtcgMeasure;
  readonly inset?: boolean;
}

const DIMENSION_UNITS = new Set(['px', 'rem', 'ch']);
const DURATION_UNITS = new Set(['ms', 's']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMeasure(value: unknown): value is DtcgMeasure {
  return isRecord(value) && typeof value.value === 'number' && typeof value.unit === 'string';
}

function isColor(value: unknown): value is DtcgColor {
  return (
    isRecord(value) &&
    typeof value.colorSpace === 'string' &&
    Array.isArray(value.components) &&
    value.components.every((c) => typeof c === 'number' || c === 'none')
  );
}

function fail(type: string, value: unknown): never {
  throw new TypeError(`Unsupported DTCG ${type} value: ${JSON.stringify(value)}`);
}

export function colorToCss(value: unknown): string {
  if (!isColor(value) || value.colorSpace !== 'oklch' || value.components.length !== 3) {
    fail('color (oklch only)', value);
  }
  const coords = value.components.map(String).join(' ');
  const alpha = value.alpha ?? 1;
  return alpha === 1 ? `oklch(${coords})` : `oklch(${coords} / ${alpha})`;
}

// Zero keeps its unit: a unitless 0 is a <number>, so calc(var(--bound-space-0) + 1px) would be invalid.
function dimensionToCss(value: unknown): string {
  if (!isMeasure(value) || !DIMENSION_UNITS.has(value.unit)) fail('dimension', value);
  return `${value.value}${value.unit}`;
}

function durationToCss(value: unknown): string {
  if (!isMeasure(value) || !DURATION_UNITS.has(value.unit)) fail('duration', value);
  return `${value.value}${value.unit}`;
}

function fontFamilyToCss(value: unknown): string {
  const names = typeof value === 'string' ? [value] : value;
  if (!Array.isArray(names) || !names.every((n) => typeof n === 'string')) {
    fail('fontFamily', value);
  }
  return names.map((n) => (/\s/.test(n) ? `'${n}'` : n)).join(', ');
}

function cubicBezierToCss(value: unknown): string {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((n) => typeof n === 'number')) {
    fail('cubicBezier', value);
  }
  return `cubic-bezier(${value.join(', ')})`;
}

function isShadow(value: unknown): value is DtcgShadow {
  return (
    isRecord(value) &&
    isColor(value.color) &&
    isMeasure(value.offsetX) &&
    isMeasure(value.offsetY) &&
    isMeasure(value.blur) &&
    isMeasure(value.spread)
  );
}

function shadowToCss(value: unknown): string {
  const layers = Array.isArray(value) ? value : [value];
  if (layers.length === 0) return 'none';
  return layers
    .map((layer) => {
      if (!isShadow(layer)) fail('shadow', layer);
      const parts = [layer.offsetX, layer.offsetY, layer.blur, layer.spread].map(dimensionToCss);
      return `${layer.inset === true ? 'inset ' : ''}${parts.join(' ')} ${colorToCss(layer.color)}`;
    })
    .join(', ');
}

function numberToCss(type: string, value: unknown): string {
  if (typeof value !== 'number') fail(type, value);
  return String(value);
}

export function dtcgValueToCss(type: string, value: unknown): string {
  switch (type) {
    case 'color':
      return colorToCss(value);
    case 'dimension':
      return dimensionToCss(value);
    case 'duration':
      return durationToCss(value);
    case 'fontFamily':
      return fontFamilyToCss(value);
    case 'cubicBezier':
      return cubicBezierToCss(value);
    case 'shadow':
      return shadowToCss(value);
    case 'number':
    case 'fontWeight':
      return numberToCss(type, value);
    default:
      return fail(type, value);
  }
}
