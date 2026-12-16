import { useId, type CSSProperties } from 'react';
import { Badge, Button, Link } from '@boundui/ui';
import { THEME_META, THEME_MODES } from '@boundui/contracts/literals';
import type { ContrastPairMeasurement, ThemeMode, TokenManifestEntry } from '@boundui/tokens';
import dtcgJson from '@boundui/tokens/dtcg';
import { useCopyToClipboard } from '../../lib/clipboard';
import {
  categoryLabel,
  consumersOf,
  cssSnippetFor,
  findToken,
  formatLc,
  formatRatio,
  gradeFor,
  pairsFor,
  parseOklch,
  primaryPair,
  shortName,
} from '../../lib/tokens';
import { Icon } from '../Icon';
import { Swatch } from './Swatch';
import { NonColorPreview } from './TokenPreview';
import styles from './CalibrationStudio.module.css';

type DtcgNode = Readonly<Record<string, unknown>>;

/** The DTCG subtree for one token, re-wrapped in its group path so it pastes into a token file. */
function dtcgSnippet(path: string): string {
  const segments = path.split('.');
  let node: unknown = dtcgJson;
  for (const segment of segments) node = (node as DtcgNode | undefined)?.[segment];
  const nested = segments.reduceRight<unknown>((child, segment) => ({ [segment]: child }), node);
  return JSON.stringify(nested, null, 2);
}

function hexFor(name: string, theme: ThemeMode): string | undefined {
  return findToken(name)?.hexPreview?.[theme];
}

function samePair(
  a: ContrastPairMeasurement | undefined,
  b: ContrastPairMeasurement | undefined,
): boolean {
  return a?.foregroundToken === b?.foregroundToken && a?.backgroundToken === b?.backgroundToken;
}

/** UI and focus pairs are judged as non-text contrast (3:1), so they preview as an edge, not text. */
function isNonTextRole(pair: ContrastPairMeasurement): boolean {
  return pair.role === 'ui' || pair.role === 'focus';
}

function PolarityCard({
  token,
  theme,
  referencePair,
}: {
  token: TokenManifestEntry;
  theme: ThemeMode;
  referencePair: ContrastPairMeasurement | undefined;
}) {
  const pair = primaryPair(token.name, theme);
  if (!pair) {
    return (
      <figure className={styles.proof}>
        <div className={styles.proofEmpty}>
          <Swatch color={token.hexPreview?.[theme]} size="lg" />
        </div>
        <figcaption className={styles.proofCaption}>
          <span className={styles.proofTheme}>{THEME_META[theme].label}</span>
          <span className={styles.muted}>No measured pair</span>
        </figcaption>
      </figure>
    );
  }
  const fg = hexFor(pair.foregroundToken, theme);
  const bg = hexFor(pair.backgroundToken, theme);
  const grade = gradeFor(pair);
  const sampleStyle = { '--swatch-fg': fg, '--swatch-bg': bg } as CSSProperties;
  const isNonText = isNonTextRole(pair);
  return (
    <figure className={styles.proof}>
      <div className={styles.proofSample} style={sampleStyle} aria-hidden="true">
        {isNonText ? <span className={styles.proofRing} /> : 'Aa'}
      </div>
      <figcaption className={styles.proofCaption}>
        <span className={styles.proofTheme}>{THEME_META[theme].label}</span>
        <span className={styles.proofNumbers}>
          <span>{formatRatio(pair.wcagRatio)}</span>
          <span>{formatLc(pair.apcaLc)}</span>
        </span>
        <Badge tone={pair.passesWcag && pair.passesApca ? 'success' : 'danger'}>
          {pair.passesWcag && pair.passesApca ? `Pass ${grade}` : 'Fails floor'}
        </Badge>
        {samePair(pair, referencePair) ? null : (
          <span className={styles.proofPair}>
            {shortName(pair.foregroundToken)} on {shortName(pair.backgroundToken)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

export function CalibrationStudio({ name, theme }: { name: string; theme: ThemeMode }) {
  const headingId = useId();
  const copyToClipboard = useCopyToClipboard();
  const token = findToken(name);
  if (!token) return null;

  const copy = (text: string, what: string) => {
    void copyToClipboard(text, {
      successTitle: `Copied ${what}`,
      errorTitle: 'Copy failed',
      errorDescription: 'Select the snippet text and copy it manually.',
    });
  };

  const isColor = token.hexPreview !== undefined;
  const variesByTheme = THEME_MODES.some((mode) => token.values[mode] !== token.values.light);
  const referencePair = primaryPair(token.name, 'light');
  const coords = parseOklch(token.values[theme]);
  const pairs = pairsFor(token.name, theme);
  const partners = [
    ...new Set(
      pairs.map((pair) =>
        pair.foregroundToken === token.name ? pair.backgroundToken : pair.foregroundToken,
      ),
    ),
  ];
  const consumers = consumersOf(token.name);
  const css = cssSnippetFor(token);
  const dtcg = dtcgSnippet(token.path);

  return (
    <section className={styles.studio} aria-labelledby={headingId}>
      <header className={styles.studioHead}>
        <div className={styles.studioTitleRow}>
          {isColor ? <Swatch color={`var(${token.name})`} size="lg" /> : null}
          <h2 id={headingId} className={styles.studioTitle}>
            {token.name}
          </h2>
          <Badge tone={token.tier === 'protected' ? 'neutral' : 'info'}>
            {token.tier === 'protected' ? 'Locked' : 'Customizable'}
          </Badge>
        </div>
        <p className={styles.studioDescription}>{token.description}</p>
      </header>

      {isColor ? (
        <div className={styles.studioBlock}>
          <h3 className={styles.blockTitle}>Contrast across themes</h3>
          {referencePair ? (
            <p className={styles.blockText}>
              {isNonTextRole(referencePair) ? 'Foreground' : 'Text'}{' '}
              <code>{shortName(referencePair.foregroundToken)}</code> on background{' '}
              <code>{shortName(referencePair.backgroundToken)}</code> in each theme.
            </p>
          ) : null}
          <div className={styles.proofGrid}>
            {THEME_MODES.map((mode) => (
              <PolarityCard key={mode} token={token} theme={mode} referencePair={referencePair} />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className={styles.studioBlock}>
            <h3 className={styles.blockTitle}>Live preview</h3>
            <NonColorPreview token={token} theme={theme} />
          </div>
          {variesByTheme ? (
            <div className={styles.studioBlock}>
              <h3 className={styles.blockTitle}>Value by theme</h3>
              <dl className={styles.facts}>
                {THEME_MODES.map((mode) => (
                  <div key={mode} className={styles.fact}>
                    <dt>{THEME_META[mode].label}</dt>
                    <dd className={styles.mono}>{token.values[mode]}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </>
      )}

      <div className={styles.studioBlock}>
        <h3 className={styles.blockTitle}>{isColor ? 'Color values' : 'Token details'}</h3>
        <dl className={styles.facts}>
          <div className={styles.fact}>
            <dt>Category</dt>
            <dd>{categoryLabel(token.category)}</dd>
          </div>
          <div className={styles.fact}>
            <dt>{token.motion?.cssLinear ? 'Fallback easing' : 'Value'}</dt>
            <dd className={styles.mono} data-theme-value="">
              {token.values[theme]}
            </dd>
          </div>
          {token.motion?.cssLinear && token.motion.spring ? (
            <div className={styles.fact}>
              <dt>Compiled CSS</dt>
              <dd className={styles.mono}>
                {`linear(...) (${token.motion.spring.stopCount} stops)`}
              </dd>
            </div>
          ) : null}
          {coords ? (
            <div className={styles.fact}>
              <dt>OKLCH (Lightness, Chroma, Hue)</dt>
              <dd className={styles.mono} data-theme-value="">
                L {coords.l.toFixed(3)} C {coords.c.toFixed(3)} H {coords.h}
                {coords.alpha === undefined ? '' : ` A ${coords.alpha}`}
              </dd>
            </div>
          ) : null}
          {token.hexPreview ? (
            <div className={styles.fact}>
              <dt>Hex color</dt>
              <dd className={styles.mono} data-theme-value="">
                {token.hexPreview[theme]}
              </dd>
            </div>
          ) : null}
          {token.inSrgbGamut ? (
            <div className={styles.fact}>
              <dt>Fits standard screens (sRGB)</dt>
              <dd>
                {THEME_MODES.every((mode) => token.inSrgbGamut?.[mode])
                  ? 'Yes, in all four themes'
                  : THEME_MODES.filter((mode) => token.inSrgbGamut?.[mode])
                      .map((mode) => THEME_META[mode].label)
                      .join(', ') || 'No'}
              </dd>
            </div>
          ) : null}
          {token.motion ? (
            <>
              <div className={styles.fact}>
                <dt>Reduced motion</dt>
                <dd className={styles.mono}>{token.motion.reducedValue}</dd>
              </div>
              <div className={styles.fact}>
                <dt>No motion (none)</dt>
                <dd className={styles.mono}>{token.motion.noneValue}</dd>
              </div>
              {token.motion.spring ? (
                <>
                  <div className={styles.fact}>
                    <dt>Spring physics</dt>
                    <dd className={styles.mono}>
                      {`k=${token.motion.spring.stiffness}, c=${token.motion.spring.damping}, m=${token.motion.spring.mass}`}
                    </dd>
                  </div>
                  <div className={styles.fact}>
                    <dt>Damping ratio (zeta)</dt>
                    <dd className={styles.mono}>{token.motion.spring.dampingRatio.toFixed(3)}</dd>
                  </div>
                  <div className={styles.fact}>
                    <dt>Peak overshoot</dt>
                    <dd className={styles.mono}>
                      {`${token.motion.spring.overshootPercent.toFixed(2)}%`}
                    </dd>
                  </div>
                  <div className={styles.fact}>
                    <dt>Arrival and settling</dt>
                    <dd className={styles.mono}>
                      {`t90 ${token.motion.spring.t90Ms}ms, settles ${token.motion.spring.settlingMs}ms (${token.motion.spring.stopCount} stops)`}
                    </dd>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
          {partners.length > 0 ? (
            <div className={styles.fact}>
              <dt>Checked against</dt>
              <dd>
                <ul className={styles.chips}>
                  {partners.map((partner) => (
                    <li key={partner} className={styles.chip}>
                      {shortName(partner)}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
        </dl>
        {token.category === 'motion' ? (
          <a className={styles.workbenchLink} href="/motion/">
            Tune in Motion Workbench
            <Icon name="arrow-right" />
          </a>
        ) : null}
      </div>

      <div className={styles.studioBlock}>
        <h3 className={styles.blockTitle}>Edit rule</h3>
        <p className={styles.blockText}>
          {token.tier === 'protected' ? (
            <>
              Locked (protected tier). Your app can use this token anywhere; ESLint and Stylelint
              flag attempts to redefine it directly in app CSS. To customize your brand palette,
              build a theme in the <Link href="/create/">Theme Workbench</Link> and compile with the
              CLI:
            </>
          ) : (
            <>
              Customizable (scoped tier). Adjust this component alias, spacing role, or heading size
              inside a scoped surface, or customize your brand in the{' '}
              <Link href="/create/">Theme Workbench</Link> and compile with the CLI:
            </>
          )}
        </p>
        <pre className={styles.code}>
          <code>npx @boundui/cli tokens build --theme bound.theme.json</code>
        </pre>
        <h4 className={styles.subTitle}>Used by</h4>
        {consumers.length > 0 ? (
          <ul className={styles.chips}>
            {consumers.map((consumer) => (
              <li key={consumer.label}>
                {consumer.componentId ? (
                  <a className={styles.chipLink} href={`/components/${consumer.componentId}/`}>
                    {consumer.label}
                  </a>
                ) : (
                  <span className={styles.chip}>{consumer.label}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.blockText}>
            Not read directly by a single @boundui/ui component; used by other tokens or page
            layouts.
          </p>
        )}
      </div>

      <div className={styles.studioBlock}>
        <h3 className={styles.blockTitle}>Copy code</h3>
        <div className={styles.snippet}>
          <div className={styles.snippetHead}>
            <span>CSS</span>
            <Button size="sm" variant="ghost" onClick={() => copy(css, 'CSS')}>
              <Icon name="copy" />
              Copy CSS
            </Button>
          </div>
          <pre className={styles.code}>
            <code>{css}</code>
          </pre>
        </div>
        <div className={styles.snippet}>
          <div className={styles.snippetHead}>
            <span>Token JSON (W3C DTCG)</span>
            <Button size="sm" variant="ghost" onClick={() => copy(dtcg, 'token JSON')}>
              <Icon name="copy" />
              Copy JSON
            </Button>
          </div>
          <pre className={styles.code}>
            <code>{dtcg}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
