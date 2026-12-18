import type { CSSProperties } from 'react';
import { Button, Link, LinkButton } from '@boundui/ui';
import { BREAKPOINT_NAMES, BREAKPOINT_REM_VALUES, BREAKPOINTS } from '@boundui/contracts/literals';
import { findToken, resolveTokenValue } from '../../lib/tokens';
import { Icon } from '../Icon';
import { durationToMs, easeCurveGeometry } from './easing-geometry';
import styles from './FoundationsBand.module.css';

interface HeadingRow {
  readonly tag: string;
  readonly token: string;
  readonly sample: string;
  readonly sampleClass: keyof typeof styles;
}

const HEADING_LADDER: readonly HeadingRow[] = [
  { tag: 'h1', token: '--bound-type-h1-size', sample: 'Page heading', sampleClass: 'sampleH1' },
  { tag: 'h2', token: '--bound-type-h2-size', sample: 'Section heading', sampleClass: 'sampleH2' },
  { tag: 'h3', token: '--bound-type-h3-size', sample: 'Group heading', sampleClass: 'sampleH3' },
  { tag: 'h4', token: '--bound-type-h4-size', sample: 'Card heading', sampleClass: 'sampleH4' },
  { tag: 'h5', token: '--bound-type-h5-size', sample: 'Subheading', sampleClass: 'sampleH5' },
  { tag: 'h6', token: '--bound-type-h6-size', sample: 'Label heading', sampleClass: 'sampleH6' },
];

interface SpacingRoleRow {
  readonly token: string;
  readonly purpose: string;
}

const SPACING_ROLES: readonly SpacingRoleRow[] = [
  { token: '--bound-inline-gap', purpose: 'Inline controls and chips' },
  { token: '--bound-stack-gap', purpose: 'Stacked paragraphs and fields' },
  { token: '--bound-group-gap', purpose: 'Related groups inside a section' },
  { token: '--bound-section-gap', purpose: 'Major page bands' },
];

const MAX_BREAKPOINT_REM = Math.max(...Object.values(BREAKPOINT_REM_VALUES));

function resolveRawLength(name: string): string {
  const token = findToken(name);
  return token ? resolveTokenValue(token, 'light').resolved : '';
}

function parseRemPx(cssLength: string): { readonly rem: number; readonly px: number } | undefined {
  const match = /^([\d.]+)rem$/.exec(cssLength);
  if (!match) return undefined;
  const rem = Number(match[1]);
  return { rem, px: Math.round(rem * 16) };
}

function formatLengthMeta(name: string): string {
  const raw = resolveRawLength(name);
  const parsed = parseRemPx(raw);
  return parsed ? `${raw} / ${parsed.px}px` : raw;
}

const MAX_SPACING_REM = Math.max(
  ...SPACING_ROLES.map((role) => parseRemPx(resolveRawLength(role.token))?.rem ?? 0),
  1,
);

const PROSE_MEASURE = resolveRawLength('--bound-measure-prose');

interface MotionDurationRow {
  readonly token: string;
  readonly purpose: string;
}

const MOTION_DURATIONS: readonly MotionDurationRow[] = [
  { token: '--bound-duration-fast', purpose: 'Hover states, tooltips, and fast overlay exits' },
  { token: '--bound-duration-base', purpose: 'Standard transitions and disclosure height' },
  { token: '--bound-duration-slow', purpose: 'Flush-edge drawer entrance' },
  { token: '--bound-duration-spring-snappy', purpose: 'Micro-control spring settling' },
  { token: '--bound-duration-spring', purpose: 'Dialog, toast, and surface spring settling' },
];

interface MotionEasingRow {
  readonly token: string;
  readonly purpose: string;
}

const MOTION_EASINGS: readonly MotionEasingRow[] = [
  {
    token: '--bound-ease-standard',
    purpose: 'Non-overshooting deceleration for drawers and panels',
  },
  { token: '--bound-ease-enter', purpose: 'Decelerating entrance and opacity dissolves' },
  { token: '--bound-ease-exit', purpose: 'Fast ease-out exit for dismissing overlays' },
  { token: '--bound-ease-spring', purpose: 'Compiled CSS linear() spring for dialogs and toasts' },
];

const MAX_MOTION_MS = Math.max(
  ...MOTION_DURATIONS.map((row) => durationToMs(resolveRawLength(row.token)) ?? 0),
  1,
);

interface FoundationsBandProps {
  readonly selected?: string | undefined;
  readonly onSelect: (name: string) => void;
}

export function FoundationsBand({ selected, onSelect }: FoundationsBandProps) {
  return (
    <>
      <section className={styles.panel} aria-labelledby="theme-workbench-link-heading">
        <div className={styles.panelHead}>
          <h2 id="theme-workbench-link-heading" className={styles.blockTitle}>
            Customize colors, neutrals, radius, type, and motion
          </h2>
          <p className={styles.panelNote}>
            Build a custom theme from your brand color, neutral palette, corners, typography, and
            motion settings in the Theme Workbench, with live four-theme contrast checks and CLI
            export.
          </p>
          <div>
            <LinkButton href="/create/" variant="primary" size="sm">
              Open Theme Workbench
            </LinkButton>
          </div>
        </div>
      </section>
      <section className={styles.foundations} aria-labelledby="foundations-heading">
        <div className={styles.head}>
          <h2 id="foundations-heading" className={styles.sectionTitle}>
            Typography, spacing roles, breakpoints, and motion
          </h2>
          <p className={styles.sectionText}>
            Heading defaults from <code>@boundui/ui/base.css</code>, density-invariant spacing
            roles, canonical viewport breakpoints, and build-verified motion scales. Select any
            token row to inspect it.
          </p>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3 className={styles.blockTitle}>Typography and reading measure</h3>
            <p className={styles.panelNote}>
              Six heading sizes and the <code>.bound-prose</code> reading measure from{' '}
              <code>@boundui/ui/base.css</code>. Default font stacks target{' '}
              <Link href="https://boundtype.dev" external>
                Bound Type
              </Link>{' '}
              (zero-reflow bold and dark-mode GRAD thinning) with system fallbacks.
            </p>
          </div>

          <ul className={styles.ladder}>
            {HEADING_LADDER.map((row) => {
              const isSelected = selected === row.token;
              return (
                <li
                  key={row.token}
                  className={styles.interactiveItem}
                  data-selected={isSelected || undefined}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    ariaPressed={isSelected}
                    onClick={() => onSelect(row.token)}
                  >
                    <span className={styles.ladderRow}>
                      <span className={styles.tag}>{row.tag}</span>
                      <span className={styles[row.sampleClass]}>{row.sample}</span>
                      <span className={styles.rowMeta}>
                        <span className={styles.tokenName}>{row.token}</span>
                        <span className={styles.sizeValue}>{formatLengthMeta(row.token)}</span>
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>

          <div className={styles.proseBlock}>
            <div className={styles.proseHead}>
              <span className={styles.proseLabel}>
                <code>.bound-prose</code> reading width
              </span>
              <div
                className={styles.measureAction}
                data-selected={selected === '--bound-measure-prose' || undefined}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  ariaPressed={selected === '--bound-measure-prose'}
                  onClick={() => onSelect('--bound-measure-prose')}
                >
                  <span className={styles.tokenName}>--bound-measure-prose</span>
                  <span className={styles.sizeValue}>{PROSE_MEASURE}</span>
                </Button>
              </div>
            </div>
            <div className={`bound-prose ${styles.proseSpecimen}`}>
              <p>
                Long-form copy caps at {PROSE_MEASURE} so lines stay comfortable to scan across wide
                monitors, with relaxed line height and logical block spacing between paragraphs.
              </p>
            </div>
          </div>
        </div>

        <div className={styles.splitGrid}>
          <div className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.blockTitle}>Semantic spacing roles</h3>
              <p className={styles.panelNote}>
                These four spacing roles stay steady across Comfortable and Compact density.
              </p>
            </div>

            <ul className={styles.meterList}>
              {SPACING_ROLES.map((role) => {
                const isSelected = selected === role.token;
                const rem = parseRemPx(resolveRawLength(role.token))?.rem ?? 0;
                const ratio = `${((rem / MAX_SPACING_REM) * 100).toFixed(1)}%`;
                const barStyle = { '--meter-ratio': ratio } as CSSProperties;
                return (
                  <li
                    key={role.token}
                    className={styles.interactiveItem}
                    data-selected={isSelected || undefined}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      ariaPressed={isSelected}
                      onClick={() => onSelect(role.token)}
                    >
                      <span className={styles.meterRow}>
                        <span className={styles.meterHeader}>
                          <span className={styles.tokenName}>{role.token}</span>
                          <span className={styles.sizeValue}>{formatLengthMeta(role.token)}</span>
                        </span>
                        <span className={styles.meterTrack} aria-hidden="true">
                          <span className={styles.meterFill} style={barStyle} />
                        </span>
                        <span className={styles.meterCaption}>{role.purpose}</span>
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.blockTitle}>Canonical breakpoints</h3>
              <p className={styles.panelNote}>
                Enforced in CSS <code>@media</code> width queries and Tailwind variants.{' '}
                <code>@container</code> queries stay exempt.
              </p>
            </div>

            <ul className={styles.meterList}>
              {BREAKPOINT_NAMES.map((name) => {
                const rem = BREAKPOINT_REM_VALUES[name];
                const px = rem * 16;
                const ratio = `${((rem / MAX_BREAKPOINT_REM) * 100).toFixed(1)}%`;
                const barStyle = { '--meter-ratio': ratio } as CSSProperties;
                return (
                  <li key={name} className={styles.breakpointItem}>
                    <div className={styles.meterRow}>
                      <div className={styles.meterHeader}>
                        <span className={styles.breakpointName}>{name}</span>
                        <span className={styles.sizeValue}>
                          {BREAKPOINTS[name]} / {px}px
                        </span>
                      </div>
                      <div className={styles.meterTrack} aria-hidden="true">
                        <span className={styles.meterFill} style={barStyle} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <p className={styles.rangeRef}>
              Range syntax: <code>@media (width &lt; 64rem)</code> or{' '}
              <code>@media (width &gt;= 48rem)</code>.
            </p>
          </div>
        </div>

        <div className={styles.splitGrid}>
          <div className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.blockTitle}>Motion duration scale</h3>
              <p className={styles.panelNote}>
                Interactive durations stay monotonically ordered and bounded at 600ms or under,
                collapsing automatically under reduced motion.
              </p>
            </div>

            <ul className={styles.meterList}>
              {MOTION_DURATIONS.map((row) => {
                const isSelected = selected === row.token;
                const raw = resolveRawLength(row.token);
                const ms = durationToMs(raw) ?? 0;
                const ratio = `${((ms / MAX_MOTION_MS) * 100).toFixed(1)}%`;
                const barStyle = { '--meter-ratio': ratio } as CSSProperties;
                return (
                  <li
                    key={row.token}
                    className={styles.interactiveItem}
                    data-selected={isSelected || undefined}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      ariaPressed={isSelected}
                      onClick={() => onSelect(row.token)}
                    >
                      <span className={styles.meterRow}>
                        <span className={styles.meterHeader}>
                          <span className={styles.tokenName}>{row.token}</span>
                          <span className={styles.sizeValue}>{raw}</span>
                        </span>
                        <span className={styles.meterTrack} aria-hidden="true">
                          <span className={styles.meterFill} style={barStyle} />
                        </span>
                        <span className={styles.meterCaption}>{row.purpose}</span>
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 className={styles.blockTitle}>Easing and spring curves</h3>
              <p className={styles.panelNote}>
                Smooth easing curves paired with compiled CSS <code>linear()</code> spring easings.
              </p>
            </div>

            <ul className={styles.meterList}>
              {MOTION_EASINGS.map((row) => {
                const isSelected = selected === row.token;
                const entry = findToken(row.token);
                const curveSource =
                  entry?.motion?.cssLinear ??
                  (entry ? resolveTokenValue(entry, 'light').resolved : '');
                const geometry = easeCurveGeometry(curveSource);
                const badge = entry?.motion?.spring
                  ? `zeta ${entry.motion.spring.dampingRatio.toFixed(2)}, ${entry.motion.spring.settlingMs}ms`
                  : entry
                    ? resolveTokenValue(entry, 'light').resolved
                    : '';
                return (
                  <li
                    key={row.token}
                    className={styles.interactiveItem}
                    data-selected={isSelected || undefined}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      ariaPressed={isSelected}
                      onClick={() => onSelect(row.token)}
                    >
                      <span className={styles.easeRow}>
                        {geometry ? (
                          <svg
                            className={styles.easeThumb}
                            viewBox="0 0 100 100"
                            aria-hidden="true"
                          >
                            <rect x="4" y="4" width="92" height="92" className={styles.easeGrid} />
                            {geometry.targetY !== undefined ? (
                              <line
                                x1="4"
                                y1={geometry.targetY}
                                x2="96"
                                y2={geometry.targetY}
                                className={styles.easeRef}
                              />
                            ) : null}
                            <path d={geometry.path} className={styles.easeStroke} />
                          </svg>
                        ) : null}
                        <span className={styles.easeInfo}>
                          <span className={styles.meterHeader}>
                            <span className={styles.tokenName}>{row.token}</span>
                            <span className={styles.sizeValue}>{badge}</span>
                          </span>
                          <span className={styles.meterCaption}>{row.purpose}</span>
                        </span>
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>

            <a className={styles.motionLink} href="/motion/">
              Tune curves in Motion Choreography Workbench
              <Icon name="arrow-right" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
