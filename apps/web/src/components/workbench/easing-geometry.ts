const CUBIC_BEZIER_RE =
  /^cubic-bezier\(\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*\)$/i;

export interface LinearPoint {
  readonly x: number;
  readonly y: number;
}

export interface EaseSvgGeometry {
  readonly path: string;
  readonly targetY: number | undefined;
}

/** Parses a CSS duration string (`ms` or `s`) into milliseconds. */
export function durationToMs(value: string): number | undefined {
  const match = /^([\d.]+)(ms|s)$/.exec(value.trim());
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return undefined;
  return match[2] === 's' ? amount * 1000 : amount;
}

/** Parses a CSS `cubic-bezier(x1, y1, x2, y2)` string into four numeric control coordinates. */
export function parseCubicBezier(
  value: string,
): readonly [number, number, number, number] | undefined {
  const match = CUBIC_BEZIER_RE.exec(value.trim());
  if (!match) return undefined;
  const coords = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])] as const;
  return coords.every(Number.isFinite) ? coords : undefined;
}

/** Parses CSS `linear(...)` stops into normalized `(x, y)` coordinates in `[0, 1] x R`. */
export function parseCssLinear(value: string): readonly LinearPoint[] | undefined {
  const trimmed = value.trim();
  if (!/^linear\(/i.test(trimmed) || !trimmed.endsWith(')')) return undefined;
  const inner = trimmed.slice(trimmed.indexOf('(') + 1, -1).trim();
  if (!inner) return undefined;
  const parts = inner
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return undefined;

  const rawStops: { readonly y: number; x: number | undefined }[] = [];
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const y = Number(tokens[0]);
    if (!Number.isFinite(y)) return undefined;
    const pctTokens = tokens.slice(1);
    if (pctTokens.length === 0) {
      rawStops.push({ y, x: undefined });
    } else {
      for (const pct of pctTokens) {
        if (!pct.endsWith('%')) return undefined;
        const x = Number(pct.slice(0, -1)) / 100;
        if (!Number.isFinite(x)) return undefined;
        rawStops.push({ y, x });
      }
    }
  }
  if (rawStops.length < 2) return undefined;
  if (rawStops[0]!.x === undefined) rawStops[0]!.x = 0;
  if (rawStops[rawStops.length - 1]!.x === undefined) rawStops[rawStops.length - 1]!.x = 1;

  // Interpolate any stops whose input percentage was omitted.
  let i = 0;
  while (i < rawStops.length) {
    if (rawStops[i]!.x === undefined) {
      const startIdx = i - 1;
      let endIdx = i;
      while (endIdx < rawStops.length && rawStops[endIdx]!.x === undefined) endIdx += 1;
      const startX = rawStops[startIdx]!.x ?? 0;
      const endX = rawStops[endIdx]?.x ?? 1;
      const span = endIdx - startIdx;
      for (let j = 1; j < span; j += 1) {
        rawStops[startIdx + j]!.x = startX + ((endX - startX) * j) / span;
      }
      i = endIdx;
    } else {
      i += 1;
    }
  }

  return rawStops.map((stop) => ({ x: stop.x ?? 0, y: stop.y }));
}

function svgCoord(value: number): string {
  return Number(value.toFixed(1)).toString();
}

/** Builds normalized 0..100 SVG path geometry for `linear`, `linear(...)`, or `cubic-bezier(...)`. */
export function easeCurveGeometry(value: string): EaseSvgGeometry | undefined {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'linear') return { path: 'M 4 96 L 96 4', targetY: undefined };

  const linearPoints = parseCssLinear(trimmed);
  if (linearPoints) {
    let minY = 0;
    let maxY = 1;
    for (const pt of linearPoints) {
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const hasOvershoot = maxY > 1.001;
    const ceiling = hasOvershoot ? Math.max(1.14, maxY + 0.05) : 1;
    const span = Math.max(ceiling - minY, 1e-6);
    const toX = (x: number) => 4 + Math.min(1, Math.max(0, x)) * 92;
    const toY = (y: number) => 96 - ((y - minY) / span) * 88;
    const path = linearPoints
      .map(
        (pt, index) => `${index === 0 ? 'M' : 'L'} ${svgCoord(toX(pt.x))} ${svgCoord(toY(pt.y))}`,
      )
      .join(' ');
    return { path, targetY: hasOvershoot ? Number(svgCoord(toY(1))) : undefined };
  }

  const bezier = parseCubicBezier(lower);
  if (!bezier) return undefined;
  const [x1, y1, x2, y2] = bezier;
  const cx1 = svgCoord(4 + x1 * 92);
  const cy1 = svgCoord(96 - Math.min(1, Math.max(0, y1)) * 92);
  const cx2 = svgCoord(4 + x2 * 92);
  const cy2 = svgCoord(96 - Math.min(1, Math.max(0, y2)) * 92);
  return { path: `M 4 96 C ${cx1} ${cy1}, ${cx2} ${cy2}, 96 4`, targetY: undefined };
}
