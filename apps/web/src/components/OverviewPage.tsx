import { useState } from 'react';
import { Button, Link, Switch } from '@boundui/ui';
import type { IconName, OverviewIconMap, OverviewIconName } from '../lib/icon-names';
import { Icon } from './Icon';
import {
  OverviewHero,
  OverviewSvg,
  type ButtonSpecs,
  type CheckerPreview,
  type OverviewFacts,
  type PrimaryProof,
} from './OverviewHero';
import styles from './OverviewPage.module.css';

export type { ButtonSpecs, CheckerPreview, OverviewFacts, PrimaryProof };

interface Stage {
  readonly step: string;
  readonly title: string;
  readonly pkg: string;
  readonly body: string;
}

function stagesFor(facts: OverviewFacts): readonly Stage[] {
  return [
    {
      step: '01',
      title: 'At token build time',
      pkg: '@boundui/tokens',
      body: `Building tokens with npx @boundui/cli tokens build verifies all ${facts.pairCount} contrast pairs across four themes and ${facts.motionProofCount} motion proofs for settling, damping, and reduced-motion collapse. Any failure stops the build before CSS is emitted.`,
    },
    {
      step: '02',
      title: 'In TypeScript',
      pkg: '@boundui/ui',
      body: `All ${facts.componentCount} components omit className and style props, ship compiled CSS linear() choreography with automatic reduced-motion collapse, and require accessible labels so unlabeled controls fail to compile.`,
    },
    {
      step: '03',
      title: 'In your editor and CI',
      pkg: '@boundui/lint',
      body: `${facts.lintRuleCount} ESLint and Stylelint rules catch token, motion, component, layout, and RTL drift, with safe autofixes and a baseline ratchet.`,
    },
    {
      step: '04',
      title: 'Inside AI coding tools',
      pkg: '@boundui/mcp',
      body: 'A local stdio MCP server and AGENTS.md starter expose your component contracts, token manifest, motion specs, and lint engine to Cursor, Claude Code, and other assistants.',
    },
  ];
}

type ToolPreviewId = 'components' | 'create' | 'tokens' | 'motion' | 'checker' | 'benchmarks';

type CardIconSpec =
  | { readonly kind: 'overview'; readonly name: OverviewIconName }
  | { readonly kind: 'ui'; readonly name: IconName };

interface Tool {
  readonly previewId: ToolPreviewId;
  readonly title: string;
  readonly href: string;
  readonly icon: CardIconSpec;
  readonly body: string;
  readonly link: string;
}

function CardIcon({ icons, icon }: { icons: OverviewIconMap; icon: CardIconSpec }) {
  if (icon.kind === 'overview') {
    return <OverviewSvg icons={icons} name={icon.name} className={styles.cardIcon} />;
  }
  return (
    <span className={styles.cardIconWrap} aria-hidden="true">
      <Icon name={icon.name} />
    </span>
  );
}

function toolsFor(facts: OverviewFacts): readonly Tool[] {
  return [
    {
      previewId: 'components',
      title: 'Components',
      href: '/components/',
      icon: { kind: 'overview', name: 'tool-components' },
      body: `${facts.componentCount} locked React 18.3 and 19 components built on Base UI and native HTML, with built-in RTL, motion governance, and 44px touch targets.`,
      link: `Browse ${facts.componentCount} Components`,
    },
    {
      previewId: 'create',
      title: 'Theme Workbench',
      href: '/create/',
      icon: { kind: 'ui', name: 'wand' },
      body: 'Compose neutrals, OKLCH accents, corners, typography, density, and motion across a live SaaS preview, verify all four themes, and export bound.theme.json.',
      link: 'Open Theme Workbench',
    },
    {
      previewId: 'tokens',
      title: 'Tokens & Contrast',
      href: '/tokens/',
      icon: { kind: 'overview', name: 'tool-tokens' },
      body: `Inspect all ${facts.tokenCount} OKLCH color, chart, spacing, typography, and motion tokens across Light, Dark, and High Contrast with live WCAG and APCA proofs, and export DTCG JSON.`,
      link: 'Open Tokens',
    },
    {
      previewId: 'motion',
      title: 'Motion Studio',
      href: '/motion/',
      icon: { kind: 'overview', name: 'tool-motion' },
      body: `Pick a system preset or tune overlays, switches, panels, and loaders live at 0.25x speed, check ${facts.motionProofCount} build guardrails automatically, and export motion.tokens.json.`,
      link: 'Open Motion Studio',
    },
    {
      previewId: 'checker',
      title: 'Code Checker',
      href: '/checker/',
      icon: { kind: 'overview', name: 'tool-checker' },
      body: `Run all ${facts.lintRuleCount} lint rules locally in your browser across React, Tailwind, and CSS, inspect suggested token replacements, and apply safe fixes without uploading code.`,
      link: 'Open Code Checker',
    },
    {
      previewId: 'benchmarks',
      title: 'Agent Benchmarks',
      href: '/benchmarks/',
      icon: { kind: 'ui', name: 'benchmarks' },
      body: 'See Claude Sonnet 5.5 build 16 real app screens across three setups: 121 to 0 lint errors vs. pre-loaded tokens, 72% less code, and 2.4x faster builds.',
      link: 'Read the Benchmarks',
    },
  ];
}

interface AdoptPath {
  readonly title: string;
  readonly icon: CardIconSpec;
  readonly body: string;
  readonly commands: readonly string[];
  readonly primaryLink: { readonly href: string; readonly label: string };
  readonly secondaryLink?: {
    readonly href: string;
    readonly label: string;
    readonly external?: boolean | undefined;
  };
}

const ADOPT_PATHS: readonly AdoptPath[] = [
  {
    title: 'Install from npm',
    icon: { kind: 'ui', name: 'download' },
    body: 'Install the React 18.3 and 19 component library and verified tokens, then scaffold ESLint, Stylelint, and MCP config with one CLI command.',
    commands: ['npm install @boundui/ui @boundui/tokens', 'npx @boundui/cli init --write'],
    primaryLink: { href: '/docs/', label: 'Read the Docs' },
    secondaryLink: {
      href: 'https://www.npmjs.com/package/@boundui/ui',
      label: 'View on npm',
      external: true,
    },
  },
  {
    title: 'Build your brand theme',
    icon: { kind: 'ui', name: 'wand' },
    body: 'The slate-and-teal palette here is a starting theme, not a fixed look. Compose neutrals, OKLCH accents, corners, typography, density, and motion, then compile verified CSS tokens with @boundui/cli.',
    commands: ['npx @boundui/cli tokens build --theme bound.theme.json'],
    primaryLink: { href: '/create/', label: 'Open the Theme Workbench' },
  },
  {
    title: 'Reference app and AI tools',
    icon: { kind: 'overview', name: 'adopt-ai' },
    body: 'Inspect a complete Vite and React SaaS starter wired with custom tokens, lint gates, and AGENTS.md, or connect @boundui/mcp over local stdio.',
    commands: ['examples/reference-saas', 'MCP: list_components, search_tokens, validate_snippet'],
    primaryLink: { href: '/docs/#mcp', label: 'Set up local AI guardrails' },
    secondaryLink: {
      href: 'https://github.com/agambon/bound-ui/tree/main/examples/reference-saas',
      label: 'Explore reference-saas',
      external: true,
    },
  },
];

const FOOT_LINKS = [
  { href: '/benchmarks/', text: 'Read the 16-task AI agent evaluation benchmark' },
  { href: '/docs/#why-not-base-ui', text: 'Compare Bound UI vs. Base UI alone' },
  { href: '/docs/#accessibility', text: 'See what is tested automatically vs. manually' },
] as const;

const SWATCH_KEYS = [
  'n50',
  'n150',
  'n300',
  'n500',
  'n700',
  'n900',
  'accent',
  'success',
  'warning',
  'danger',
] as const;

/** Miniature preview inside each workbench card, derived from live tokens, @boundui/ui, and @boundui/lint. */
function ToolPreview({
  id,
  facts,
  checkerPreview,
}: {
  id: ToolPreviewId;
  facts: OverviewFacts;
  checkerPreview: CheckerPreview;
}) {
  const [loadingDemo, setLoadingDemo] = useState(false);

  if (id === 'tokens') {
    return (
      <div className={styles.preview} aria-hidden="true">
        <div className={styles.swatchStrip}>
          {SWATCH_KEYS.map((key) => (
            <span key={key} className={`${styles.swatchChip} ${styles[`swatch_${key}`]}`} />
          ))}
        </div>
        <div className={styles.previewMeta}>
          <span>OKLCH sRGB gamut</span>
          <span>Light / Dark / High contrast</span>
        </div>
      </div>
    );
  }

  if (id === 'motion') {
    return (
      <div className={styles.preview} aria-hidden="true">
        <svg className={styles.motionSpark} viewBox="0 0 200 52" preserveAspectRatio="none">
          <line x1="6" y1="46" x2="194" y2="46" className={styles.motionAxis} />
          <line
            x1="6"
            y1={facts.springTargetY}
            x2="194"
            y2={facts.springTargetY}
            className={styles.motionTarget}
          />
          <path d={facts.springCurvePath} className={styles.motionCurve} />
        </svg>
        <div className={styles.previewMeta}>
          <span>{`${Math.round(facts.springOvershootPercent)}% bounce`}</span>
          <span>{`${facts.springSettlingMs}ms`}</span>
          <span>CSS linear()</span>
        </div>
      </div>
    );
  }

  if (id === 'checker') {
    return (
      <div className={styles.previewDiff} aria-hidden="true">
        <div className={styles.diffRemove}>
          <span className={styles.diffMark}>-</span>
          <code>{checkerPreview.before}</code>
        </div>
        <div className={styles.diffAdd}>
          <span className={styles.diffMark}>+</span>
          <code>{checkerPreview.after}</code>
        </div>
      </div>
    );
  }

  if (id === 'components') {
    return (
      <div className={styles.previewInteractive}>
        <Switch label="Loading state" checked={loadingDemo} onCheckedChange={setLoadingDemo} />
        <Button variant="secondary" size="sm" loading={loadingDemo}>
          Save
        </Button>
      </div>
    );
  }

  if (id === 'create') {
    return (
      <div className={styles.preview} aria-hidden="true">
        <div className={styles.themeAxes}>
          <span className={styles.themeAxisChip}>
            <span className={styles.themeAxisDot} />
            OKLCH accent
          </span>
          <span className={styles.themeAxisChip}>Neutrals</span>
          <span className={styles.themeAxisChip}>Radius</span>
          <span className={styles.themeAxisChip}>Type</span>
          <span className={styles.themeAxisChip}>Motion</span>
        </div>
        <div className={styles.previewMeta}>
          <span>6 composable axes</span>
          <span>bound.theme.json</span>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.previewTerminal} aria-hidden="true">
      <div className={styles.termLine}>
        <span className={styles.termPrompt}>EVAL</span>
        <span className={styles.termTool}>16 screens</span>
        <span className={styles.termArg}>48 runs (Sonnet 5.5)</span>
      </div>
      <div className={styles.termStatus}>
        <span className={styles.termDot} />
        <span>121 → 0 lint errors, 72% less code</span>
      </div>
    </div>
  );
}

/** A link label whose arrow stays glued to the last word when the label wraps. */
function LinkLabel({ text, arrow = false }: { text: string; arrow?: boolean }) {
  if (!arrow) return <>{text}</>;
  const split = text.lastIndexOf(' ');
  return (
    <>
      {text.slice(0, split + 1)}
      <span className={styles.nowrap}>
        {text.slice(split + 1)}
        <Icon name="arrow-right" />
      </span>
    </>
  );
}

interface OverviewPageProps {
  facts: OverviewFacts;
  proof: PrimaryProof;
  specs: ButtonSpecs;
  checkerPreview: CheckerPreview;
  icons: OverviewIconMap;
}

export function OverviewPage({ facts, proof, specs, checkerPreview, icons }: OverviewPageProps) {
  return (
    <div className={styles.page}>
      <OverviewHero facts={facts} proof={proof} specs={specs} icons={icons} />

      <section className={styles.band} aria-labelledby="enforcement-heading">
        <div className={styles.bandInner}>
          <header className={styles.bandHead}>
            <h2 id="enforcement-heading" className={styles.bandTitle}>
              How it enforces the rules
            </h2>
            <p className={styles.bandLead}>
              Bound UI ships six npm packages (tokens, contracts, ui, lint, mcp, and cli). Rules run
              locally at four stages.
            </p>
          </header>
          <ol className={styles.stages}>
            {stagesFor(facts).map((stage) => (
              <li key={stage.pkg} className={styles.stage}>
                <span className={styles.stageStep} aria-hidden="true">
                  {stage.step}
                </span>
                <h3 className={styles.stageTitle}>{stage.title}</h3>
                <p className={styles.stagePkg}>
                  <code>{stage.pkg}</code>
                </p>
                <p className={styles.cardBody}>{stage.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="tools-heading">
        <div className={styles.bandInner}>
          <header className={styles.bandHead}>
            <h2 id="tools-heading" className={styles.bandTitle}>
              Inspect the system live
            </h2>
            <p className={styles.bandLead}>
              Open each workbench tool in your browser to test the tokens, motion physics, themes,
              components, and lint engine before adopting Bound UI.
            </p>
          </header>
          <ul className={styles.tools}>
            {toolsFor(facts).map((tool) => (
              <li key={tool.href} className={styles.tool}>
                <h3 className={styles.cardTitle}>
                  <CardIcon icons={icons} icon={tool.icon} />
                  {tool.title}
                </h3>
                <p className={styles.cardBody}>{tool.body}</p>
                <ToolPreview id={tool.previewId} facts={facts} checkerPreview={checkerPreview} />
                <a className={styles.cardLink} href={tool.href}>
                  <LinkLabel text={tool.link} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="start-heading">
        <div className={styles.bandInner}>
          <header className={styles.bandHead}>
            <h2 id="start-heading" className={styles.bandTitle}>
              Start in your app
            </h2>
          </header>
          <ul className={styles.paths}>
            {ADOPT_PATHS.map((path) => (
              <li key={path.primaryLink.href} className={styles.path}>
                <h3 className={styles.cardTitle}>
                  <CardIcon icons={icons} icon={path.icon} />
                  {path.title}
                </h3>
                <p className={styles.cardBody}>{path.body}</p>
                <div className={styles.pathCommand}>
                  {path.commands.map((cmd) => (
                    <code key={cmd}>{cmd}</code>
                  ))}
                </div>
                <div className={styles.cardLinks}>
                  <a className={styles.cardLink} href={path.primaryLink.href}>
                    <LinkLabel text={path.primaryLink.label} />
                  </a>
                  {path.secondaryLink ? (
                    <Link href={path.secondaryLink.href} external={path.secondaryLink.external}>
                      {path.secondaryLink.label}
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <ul className={styles.footLinks}>
            {FOOT_LINKS.map((link) => (
              <li key={link.href}>
                <a className={styles.cardLink} href={link.href}>
                  <LinkLabel text={link.text} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
