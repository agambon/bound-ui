import type { CSSProperties, ReactNode } from 'react';
import type { ThemeMode, TokenManifestEntry } from '@boundui/tokens';
import { TOKENS, cssPropertyFor, resolveTokenValue, shortName } from '../../lib/tokens';
import { Icon } from '../Icon';
import { durationToMs, easeCurveGeometry, parseCubicBezier } from './easing-geometry';
import styles from './CalibrationStudio.module.css';

function lengthToRem(value: string): number | undefined {
  const match = /^([\d.]+)(rem|ch|px)$/.exec(value.trim());
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return undefined;
  if (match[2] === 'rem') return amount;
  if (match[2] === 'ch') return amount * 0.55;
  return amount / 16;
}

const MAX_WIDTH_REM = Math.max(
  ...TOKENS.filter((entry) => {
    const key = shortName(entry.name);
    return /^measure-/.test(key) || (/width$/.test(key) && !/border-width|focus-ring/.test(key));
  }).map((entry) => lengthToRem(resolveTokenValue(entry, 'light').resolved) ?? 0),
  1,
);

const MAX_DURATION_MS = Math.max(
  ...TOKENS.filter((entry) => /^duration-/.test(shortName(entry.name))).map(
    (entry) => durationToMs(resolveTokenValue(entry, 'light').resolved) ?? 0,
  ),
  1,
);

function ratioForLength(value: string, maxRem: number): string {
  const asRem = lengthToRem(value);
  if (asRem === undefined) return '60%';
  return `${Math.min(100, Math.max(12, (asRem / maxRem) * 100)).toFixed(1)}%`;
}

function ratioForDuration(value: string, maxMs: number): string {
  const ms = durationToMs(value);
  if (ms === undefined) return '60%';
  return `${Math.min(100, Math.max(16, (ms / maxMs) * 100)).toFixed(1)}%`;
}

function zLayersFor(
  theme: ThemeMode,
): { readonly name: string; readonly label: string; readonly value: string }[] {
  return TOKENS.filter((entry) => entry.category === 'z-index')
    .map((entry) => ({
      name: entry.name,
      label: shortName(entry.name).replace(/^z-/, ''),
      value: resolveTokenValue(entry, theme).resolved,
    }))
    .sort((a, b) => Number(b.value) - Number(a.value));
}

const EASE_HINTS: Readonly<Record<string, string>> = {
  '--bound-ease-standard': 'Fast start, gentle settle',
  '--bound-ease-enter': 'Decelerating entrance',
  '--bound-ease-exit': 'Fast ease-out exit',
  '--bound-ease-in-out': 'Symmetric ease in and out',
};

function easeHint(token: TokenManifestEntry, value: string): string {
  if (token.motion?.spring) {
    const { overshootPercent, settlingMs } = token.motion.spring;
    return `Spring linear(), ${overshootPercent.toFixed(1)}% overshoot, ${settlingMs}ms`;
  }
  const namedHint = EASE_HINTS[token.name];
  if (namedHint) return namedHint;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === 'linear') return 'Linear timing';
  if (trimmed.startsWith('linear(')) return 'Compiled CSS linear() curve';
  return parseCubicBezier(trimmed) ? 'Cubic bezier curve' : 'Custom timing function';
}

interface PreviewSpecimen {
  readonly kind: string;
  readonly body: ReactNode;
}

function buildPreview(
  token: TokenManifestEntry,
  theme: ThemeMode,
  resolved: string,
  caption: string,
): PreviewSpecimen {
  const key = shortName(token.name);
  const valueStyle = { '--specimen-value': `var(${token.name})` } as CSSProperties;

  if (/^(?:text-|type-.*-size$)/.test(key)) {
    const cls = key.startsWith('type-') ? styles.previewHeadingSize : styles.previewTypeSize;
    return {
      kind: 'type-size',
      body: (
        <p className={cls} style={valueStyle}>
          The quick brown fox
        </p>
      ),
    };
  }
  if (/^font-/.test(key)) {
    return {
      kind: 'font',
      body: (
        <div className={styles.previewStack} style={valueStyle}>
          <p className={styles.previewFontDisplay}>Aa Bb Cc 0123456789</p>
          <p className={styles.previewFontBody}>The quick brown fox jumps over the lazy dog.</p>
        </div>
      ),
    };
  }
  if (/^weight-/.test(key)) {
    return {
      kind: 'weight',
      body: (
        <p className={styles.previewWeight} data-weight={key}>
          The quick brown fox 0123
        </p>
      ),
    };
  }
  if (/^leading-/.test(key)) {
    return {
      kind: 'leading',
      body: (
        <p className={styles.previewLeading} style={valueStyle}>
          Tokens keep reading rhythm steady across Light, Dark, and High contrast surfaces. Every
          heading, label, and paragraph inherits its line spacing from this scale.
        </p>
      ),
    };
  }
  if (/^tracking-/.test(key)) {
    return {
      kind: 'tracking',
      body: (
        <div className={styles.previewStack}>
          <p className={styles.previewTracking} style={valueStyle}>
            Design tokens and contrast
          </p>
          <p className={styles.previewTrackingCaps} style={valueStyle}>
            CALIBRATION 0123
          </p>
        </div>
      ),
    };
  }
  if (/^(?:space-|cell-pad-)|-(?:pad|gap)$/.test(key)) {
    const cls = resolved === '0px' || resolved === '0' ? styles.previewZeroTick : styles.previewBar;
    return {
      kind: 'spacing',
      body: (
        <div className={styles.previewTrack}>
          <span className={cls} style={valueStyle} aria-hidden="true" />
        </div>
      ),
    };
  }
  if (/^measure-/.test(key) || (/width$/.test(key) && !/border-width|focus-ring/.test(key))) {
    const ratioStyle = {
      '--specimen-ratio': ratioForLength(resolved, MAX_WIDTH_REM),
    } as CSSProperties;
    return {
      kind: 'measure',
      body: (
        <div className={styles.previewRuler}>
          <div className={styles.previewTrack}>
            <span className={styles.previewRatioBar} style={ratioStyle} aria-hidden="true" />
          </div>
          <p className={styles.previewHint}>
            <code>{`${cssPropertyFor(token)}: var(${token.name})`}</code>
          </p>
        </div>
      ),
    };
  }
  if (/radius/.test(key)) {
    return {
      kind: 'radius',
      body: (
        <div className={styles.previewCenter}>
          <span className={styles.previewRadiusBox} style={valueStyle} aria-hidden="true" />
        </div>
      ),
    };
  }
  if (/^shadow-/.test(key)) {
    return {
      kind: 'shadow',
      body: (
        <div className={styles.previewShadowStage}>
          <div className={styles.previewShadowCard} style={valueStyle}>
            Elevated surface
          </div>
        </div>
      ),
    };
  }
  if (/^border-width-/.test(key)) {
    return {
      kind: 'border-width',
      body: (
        <div className={styles.previewCenter}>
          <span className={styles.previewBorderBox} style={valueStyle}>
            Border stroke
          </span>
        </div>
      ),
    };
  }
  if (/^focus-ring-/.test(key)) {
    return {
      kind: 'focus-ring',
      body: (
        <div className={styles.previewCenter}>
          <span className={styles.previewFocusChip}>Focused control</span>
        </div>
      ),
    };
  }
  if (/^icon-/.test(key)) {
    return {
      kind: 'icon',
      body: (
        <div className={styles.previewIconRow}>
          <span className={styles.previewIconBox} style={valueStyle} aria-hidden="true">
            <Icon name="components" />
          </span>
          <span className={styles.previewHint}>Actual rendered icon size</span>
        </div>
      ),
    };
  }
  if (/^opacity-/.test(key)) {
    return {
      kind: 'opacity',
      body: (
        <div className={styles.previewOpacityRow}>
          <span className={styles.previewOpacityChip}>100%</span>
          <span className={styles.previewOpacityChip} style={valueStyle}>
            Sample
          </span>
        </div>
      ),
    };
  }
  if (/height/.test(key)) {
    const label = /table-row/.test(key) ? 'Live table row height' : 'Live control height';
    return {
      kind: 'height',
      body: (
        <div className={styles.previewHeightBar} style={valueStyle}>
          <span>{label}</span>
        </div>
      ),
    };
  }
  if (/^z-/.test(key)) {
    return {
      kind: 'z-index',
      body: (
        <ol className={styles.previewZStack} reversed>
          {zLayersFor(theme).map((layer) => (
            <li
              key={layer.name}
              className={styles.previewZLayer}
              data-active={layer.name === token.name || undefined}
            >
              <span>{layer.label}</span>
              <span className={styles.mono}>{layer.value}</span>
            </li>
          ))}
        </ol>
      ),
    };
  }
  if (/^duration-/.test(key)) {
    const ratioStyle = {
      '--specimen-ratio': ratioForDuration(resolved, MAX_DURATION_MS),
    } as CSSProperties;
    const reduced = token.motion?.reducedValue;
    return {
      kind: 'duration',
      body: (
        <div className={styles.previewRuler}>
          <div className={styles.previewTrack}>
            <span className={styles.previewRatioBar} style={ratioStyle} aria-hidden="true" />
          </div>
          {reduced ? (
            <p className={styles.previewHint}>{`Full ${resolved}, Reduced ${reduced}`}</p>
          ) : null}
        </div>
      ),
    };
  }
  if (/^ease-/.test(key)) {
    const easeSource = token.motion?.cssLinear ?? resolved;
    const geometry = easeCurveGeometry(easeSource);
    return {
      kind: 'ease',
      body: (
        <div className={styles.previewEaseRow}>
          {geometry ? (
            <svg className={styles.previewEaseSvg} viewBox="0 0 100 100" aria-hidden="true">
              <rect x="4" y="4" width="92" height="92" className={styles.easeGrid} />
              {geometry.targetY !== undefined ? (
                <line
                  x1="4"
                  y1={geometry.targetY}
                  x2="96"
                  y2={geometry.targetY}
                  className={styles.easeTarget}
                />
              ) : (
                <line x1="4" y1="96" x2="96" y2="4" className={styles.easeDiag} />
              )}
              <path d={geometry.path} className={styles.easeCurve} />
            </svg>
          ) : null}
          <span className={styles.previewHint}>{easeHint(token, easeSource)}</span>
        </div>
      ),
    };
  }
  if (/^motion-distance-/.test(key)) {
    return {
      kind: 'motion-distance',
      body: (
        <div className={styles.previewMotionRow}>
          <div className={styles.previewDistanceTrack} aria-hidden="true">
            <span className={styles.previewDistanceOrigin} />
            <span className={styles.previewDistanceShift} style={valueStyle} />
          </div>
          <span className={styles.previewHint}>
            {`Nudge ${resolved}, Reduced ${token.motion?.reducedValue ?? '0px'}`}
          </span>
        </div>
      ),
    };
  }
  if (/^motion-scale-/.test(key)) {
    return {
      kind: 'motion-scale',
      body: (
        <div className={styles.previewMotionRow}>
          <div className={styles.previewScaleFrame} aria-hidden="true">
            <span className={styles.previewScaleInner} style={valueStyle} />
          </div>
          <span className={styles.previewHint}>
            {`Entry scale ${resolved}, Reduced ${token.motion?.reducedValue ?? '1'}`}
          </span>
        </div>
      ),
    };
  }
  if (key === 'motion-enabled') {
    return {
      kind: 'motion-flag',
      body: (
        <div className={styles.previewFlagRow}>
          <span className={styles.previewFlagActive}>{`Full: ${resolved}`}</span>
          <span className={styles.previewFlagMuted}>
            {`Reduced: ${token.motion?.reducedValue ?? '0'}`}
          </span>
          <span className={styles.previewFlagMuted}>
            {`None: ${token.motion?.noneValue ?? '0'}`}
          </span>
        </div>
      ),
    };
  }
  return { kind: 'fallback', body: <p className={styles.mono}>{caption}</p> };
}

export function NonColorPreview({ token, theme }: { token: TokenManifestEntry; theme: ThemeMode }) {
  const { resolved, caption } = resolveTokenValue(token, theme);
  const specimen = buildPreview(token, theme, resolved, caption);
  return (
    <figure className={styles.previewCard}>
      <div className={styles.previewSurface} data-preview-kind={specimen.kind}>
        {specimen.body}
      </div>
      <figcaption className={styles.previewCaption}>
        <span className={styles.mono} data-theme-value="">
          {caption}
        </span>
      </figcaption>
    </figure>
  );
}
