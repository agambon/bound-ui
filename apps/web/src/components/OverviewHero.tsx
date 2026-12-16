import { useEffect, useRef, useState } from 'react';
import { THEME_META, THEME_MODES } from '@boundui/contracts/literals';
import { Badge, Button, LinkButton, useToast } from '@boundui/ui';
import type { ThemeMode } from '@boundui/tokens';
import { useCopyToClipboard } from '../lib/clipboard';
import type { OverviewIconMap, OverviewIconName } from '../lib/icon-names';
import { Icon } from './Icon';
import styles from './OverviewHero.module.css';
import pageStyles from './OverviewPage.module.css';

const INSTALL_COMMAND = 'npm install @boundui/ui @boundui/tokens';

/** Counts read from the build manifest and the component contracts. */
export interface OverviewFacts {
  readonly tokenCount: number;
  readonly pairCount: number;
  readonly passingPairs: number;
  readonly motionProofCount: number;
  readonly springSettlingMs: number;
  readonly springDampingRatio: number;
  readonly springOvershootPercent: number;
  readonly springCurvePath: string;
  readonly springTargetY: number;
  readonly componentCount: number;
  readonly lintRuleCount: number;
}

/** Button dimensions resolved from the token manifest at build time. */
export interface ButtonSpecs {
  readonly height: {
    readonly comfortable: { readonly rem: string; readonly px: string };
    readonly compact: { readonly rem: string; readonly px: string };
  };
  readonly radius: { readonly rem: string; readonly px: string };
}

/** Real output of @boundui/lint/core suggestFix() computed at build time. */
export interface CheckerPreview {
  readonly before: string;
  readonly after: string;
}

/** The primary button's contrast and fill values in each theme, measured at build time. */
export type PrimaryProof = Readonly<
  Record<
    ThemeMode,
    {
      readonly ratio: string;
      readonly grade: string;
      readonly value: string;
      readonly hex: string;
    }
  >
>;

export function OverviewSvg({
  icons,
  name,
  className,
}: {
  icons: OverviewIconMap;
  name: OverviewIconName;
  className?: string | undefined;
}) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 256 256"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  );
}

export interface OverviewHeroProps {
  facts: OverviewFacts;
  proof: PrimaryProof;
  specs: ButtonSpecs;
  icons: OverviewIconMap;
}

export function OverviewHero({ facts, proof, specs, icons }: OverviewHeroProps) {
  const { toast } = useToast();
  const copyToClipboard = useCopyToClipboard();
  const [showSpecs, setShowSpecs] = useState(false);
  const [copiedInstall, setCopiedInstall] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  const copyInstallCommand = () => {
    void copyToClipboard(INSTALL_COMMAND, {
      successTitle: 'Copied install command',
      successDescription: INSTALL_COMMAND,
      errorTitle: 'Copy failed',
      errorDescription: 'Select the npm install command and copy it manually.',
    }).then((ok) => {
      if (!ok) return;
      setCopiedInstall(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopiedInstall(false), 1800);
    });
  };

  return (
    <section className={styles.hero} aria-labelledby="overview-title">
      <div className={styles.heroInner}>
        <div className={styles.intro}>
          <h1 id="overview-title" className={styles.title}>
            A design system that enforces itself
          </h1>
          <p className={styles.lead}>
            Bound UI is a React 18.3 and 19 design system built on Base UI that acts like an API for
            safe UI generation: locked components handle accessibility, themes, RTL, and motion out
            of the box, while build proofs, lint rules, and local MCP catch drift before code
            review.
          </p>
          <div className={styles.actions}>
            <LinkButton href="/docs/" variant="primary" size="lg">
              <Icon name="docs" />
              Get Started
            </LinkButton>
            <LinkButton href="/create/" variant="secondary" size="lg">
              <Icon name="wand" />
              Create a Theme
            </LinkButton>
          </div>
          <div className={pageStyles.heroInstall} role="group" aria-label="Install Bound UI">
            <code className={pageStyles.heroInstallCode}>
              <span className={pageStyles.heroInstallPrompt} aria-hidden="true">
                $
              </span>
              <span className={pageStyles.heroInstallText}>{INSTALL_COMMAND}</span>
            </code>
            <Button variant="ghost" size="sm" onClick={copyInstallCommand}>
              <Icon name="copy" />
              {copiedInstall ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <dl className={styles.metrics} aria-label="System inventory">
            <div className={styles.metric}>
              <dt className={styles.metricLabel}>Design tokens</dt>
              <dd className={styles.metricValue}>{facts.tokenCount}</dd>
            </div>
            <div className={styles.metric}>
              <dt className={styles.metricLabel}>Verified contrast pairs</dt>
              <dd className={styles.metricValue}>
                {facts.passingPairs === facts.pairCount
                  ? facts.pairCount
                  : `${facts.passingPairs}/${facts.pairCount}`}
              </dd>
            </div>
            <div className={styles.metric}>
              <dt className={styles.metricLabel}>Components</dt>
              <dd className={styles.metricValue}>{facts.componentCount}</dd>
            </div>
            <div className={styles.metric}>
              <dt className={styles.metricLabel}>Lint rules</dt>
              <dd className={styles.metricValue}>{facts.lintRuleCount}</dd>
            </div>
          </dl>
        </div>

        <div className={styles.studioFrame}>
          <div className={styles.studio}>
            <h2 className="visually-hidden">The same button, before and after</h2>
            <div className={styles.panel}>
              <h3 className={styles.panelTitle}>
                <OverviewSvg icons={icons} name="warning" className={styles.panelIconDanger} />
                Without guardrails
              </h3>
              <pre className={styles.snippet}>
                <code>
                  <span className={styles.synPunct}>{'<'}</span>
                  <mark className={styles.flag}>button</mark>
                  {'\n  '}
                  <span className={styles.synAttr}>style</span>
                  <span className={styles.synPunct}>{'={{\n    '}</span>
                  <span className={styles.synAttr}>color</span>
                  <span className={styles.synPunct}>{': '}</span>
                  <mark className={styles.flag}>{"'#2563eb'"}</mark>
                  <span className={styles.synPunct}>{',\n    '}</span>
                  <span className={styles.synAttr}>padding</span>
                  <span className={styles.synPunct}>{': '}</span>
                  <mark className={styles.flag}>13</mark>
                  <span className={styles.synPunct}>{',\n  }}>'}</span>
                  {'\n  Test this button\n'}
                  <span className={styles.synPunct}>{'</'}</span>
                  <span className={styles.synKeyword}>button</span>
                  <span className={styles.synPunct}>{'>'}</span>
                </code>
              </pre>
              <ul className={styles.issues} aria-label="Problems the checker flags">
                <li>
                  <Badge tone="danger">Raw HTML button</Badge>
                </li>
                <li>
                  <Badge tone="danger">Hardcoded color</Badge>
                </li>
                <li>
                  <Badge tone="danger">Off-scale spacing</Badge>
                </li>
              </ul>
            </div>

            <div className={styles.panel}>
              <div className={styles.panelHead}>
                <h3 className={styles.panelTitle}>
                  <OverviewSvg icons={icons} name="verified" className={styles.panelIconSuccess} />
                  With Bound UI
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  ariaPressed={showSpecs}
                  onClick={() => setShowSpecs((open) => !open)}
                >
                  <OverviewSvg icons={icons} name="specs" className={styles.specsIcon} />
                  Show specs
                </Button>
              </div>
              <pre className={styles.snippet}>
                <code>
                  <span className={styles.synPunct}>{'<'}</span>
                  <span className={styles.synFn}>Button</span>{' '}
                  <span className={styles.synAttr}>variant</span>
                  <span className={styles.synPunct}>=</span>
                  <span className={styles.synString}>{'"primary"'}</span>
                  <span className={styles.synPunct}>{'>'}</span>
                  {'\n  Test this button\n'}
                  <span className={styles.synPunct}>{'</'}</span>
                  <span className={styles.synFn}>Button</span>
                  <span className={styles.synPunct}>{'>'}</span>
                </code>
              </pre>
              <div className={styles.demo}>
                <span className={showSpecs ? styles.specTargetActive : styles.specTarget}>
                  <Button
                    variant="primary"
                    onClick={() =>
                      toast({
                        title: 'Primary button clicked',
                        description: `Styled from --bound-action-primary-bg and --bound-comp-button-radius (${specs.radius.px}).`,
                        tone: 'success',
                      })
                    }
                  >
                    Test this button
                  </Button>
                  {showSpecs ? (
                    <span className={styles.specMeasure} aria-hidden="true">
                      <span data-density-only="comfortable">{specs.height.comfortable.px}</span>
                      <span data-density-only="compact">{specs.height.compact.px}</span>
                    </span>
                  ) : null}
                </span>
                <div className={styles.telemetry} aria-live="polite" data-testid="primary-contrast">
                  {THEME_MODES.map((mode) => (
                    <p key={mode} data-theme-only={mode}>
                      <span className={styles.ratio}>{proof[mode].ratio}</span>{' '}
                      <Badge tone="success">WCAG {proof[mode].grade}</Badge>{' '}
                      <span className={styles.telemetryNote}>
                        Contrast in {THEME_META[mode].label}.
                      </span>
                    </p>
                  ))}
                </div>
              </div>
              {showSpecs ? (
                <dl className={styles.specSheet} aria-label="Live button token specs">
                  <div className={styles.specRow}>
                    <dt>Fill</dt>
                    <dd className={styles.specFill}>
                      <span className={styles.specSwatch} aria-hidden="true" />
                      {THEME_MODES.map((mode) => (
                        <span key={mode} data-theme-only={mode}>
                          <code>{proof[mode].value}</code>
                          <span className={styles.specHex}>{proof[mode].hex}</span>
                        </span>
                      ))}
                    </dd>
                  </div>
                  <div className={styles.specRow}>
                    <dt>Height</dt>
                    <dd>
                      <code>--bound-control-height-md</code>
                      <span className={styles.specHex} data-density-only="comfortable">
                        {specs.height.comfortable.rem} ({specs.height.comfortable.px})
                      </span>
                      <span className={styles.specHex} data-density-only="compact">
                        {specs.height.compact.rem} ({specs.height.compact.px})
                      </span>
                    </dd>
                  </div>
                  <div className={styles.specRow}>
                    <dt>Radius</dt>
                    <dd>
                      <code>--bound-comp-button-radius</code>
                      <span className={styles.specHex}>
                        {specs.radius.rem} ({specs.radius.px} scoped)
                      </span>
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className={styles.caption}>
                  Light, Dark, and High contrast in the top bar update the button tokens and
                  contrast ratio.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
