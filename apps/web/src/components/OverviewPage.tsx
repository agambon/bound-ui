import { useState } from 'react';
import { Button, Switch } from '@boundui/ui';
import type { OverviewIconMap, OverviewIconName } from '../lib/icon-names';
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
      body: `Building tokens (npx @boundui/cli tokens build or npm run build) verifies all ${facts.pairCount} contrast pairs across four themes and ${facts.motionProofCount} motion proofs for settling, damping, and reduced-motion collapse. Any failure stops the build before CSS is emitted.`,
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

type ToolPreviewId = 'tokens' | 'motion' | 'checker' | 'components' | 'docs';

interface Tool {
  readonly previewId: ToolPreviewId;
  readonly title: string;
  readonly href: string;
  readonly icon: OverviewIconName;
  readonly body: string;
  readonly link: string;
  readonly secondaryLink?: { readonly href: string; readonly label: string } | undefined;
}

function toolsFor(facts: OverviewFacts): readonly Tool[] {
  return [
    {
      previewId: 'tokens',
      title: 'Design Tokens and Contrast',
      href: '/tokens/',
      icon: 'tool-tokens',
      body: `Inspect all ${facts.tokenCount} OKLCH color, chart, spacing, typography, and motion tokens across Light, Dark, and High Contrast with live WCAG and APCA contrast pairs, and export DTCG JSON.`,
      link: 'Open Tokens',
    },
    {
      previewId: 'motion',
      title: 'Motion Choreography',
      href: '/motion/',
      icon: 'tool-motion',
      body: 'Pick a system preset or tune overlays, switches, panels, and loaders live at 0.25x speed, check build guardrails automatically, and download a drop-in motion.tokens.json.',
      link: 'Open Motion Workbench',
    },
    {
      previewId: 'checker',
      title: 'Code Checker',
      href: '/checker/',
      icon: 'tool-checker',
      body: `Run all ${facts.lintRuleCount} lint rules locally in your browser across React, Tailwind, and CSS, inspect suggested token replacements, and apply safe fixes without uploading code.`,
      link: 'Open Code Checker',
    },
    {
      previewId: 'components',
      title: 'Components',
      href: '/components/',
      icon: 'tool-components',
      body: `${facts.componentCount} locked React 18.3 and 19 components with built-in RTL, motion governance, 44px touch targets, and the Create Theme Workbench to test custom brand themes live.`,
      link: `Browse ${facts.componentCount} Components`,
      secondaryLink: {
        href: '/create/',
        label: 'Open Theme Workbench',
      },
    },
    {
      previewId: 'docs',
      title: 'Docs and AI Setup',
      href: '/docs/',
      icon: 'tool-docs',
      body: 'Step-by-step guides for rebranding tokens, tuning motion proofs, wiring CSS layers and pre-paint theming, configuring lint rules, and setting up local MCP.',
      link: 'Read the Docs',
    },
  ];
}

const ADOPT_PATHS = [
  {
    title: 'Customize for your own brand',
    icon: 'adopt-fork' as const,
    body: 'The slate-and-teal theme here is a starting palette, not a fixed look. Compose neutrals, OKLCH accents, corners, typography, density, and motion in the Theme Workbench, export bound.theme.json, and compile verified CSS tokens with @boundui/cli or inside your fork.',
    href: '/create/',
    link: 'Open the Theme Workbench',
  },
  {
    title: 'Connect your AI coding tool',
    icon: 'adopt-ai' as const,
    body: 'Drop the starter AGENTS.md into your repo (or run npx @boundui/cli init --write) and connect @boundui/mcp. Assistants query built contracts and lint snippets locally over stdio.',
    href: '/docs/#mcp',
    link: 'Set up local AI guardrails',
  },
] as const;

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

  return (
    <div className={styles.previewTerminal} aria-hidden="true">
      <div className={styles.termLine}>
        <span className={styles.termPrompt}>MCP</span>
        <span className={styles.termTool}>validate_snippet</span>
        <span className={styles.termArg}>{`{ syntax: "tsx" }`}</span>
      </div>
      <div className={styles.termStatus}>
        <span className={styles.termDot} />
        <span>fixedCode returned, 0 remaining</span>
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
              Bound UI ships six packages (tokens, contracts, ui, lint, mcp, and cli) for npm
              installation or monorepo forking. Rules run locally at four stages.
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
                  <OverviewSvg icons={icons} name={tool.icon} className={styles.cardIcon} />
                  {tool.title}
                </h3>
                <p className={styles.cardBody}>{tool.body}</p>
                <ToolPreview id={tool.previewId} facts={facts} checkerPreview={checkerPreview} />
                <a className={styles.cardLink} href={tool.href}>
                  <LinkLabel text={tool.link} />
                </a>
                {tool.secondaryLink ? (
                  <a className={styles.cardLink} href={tool.secondaryLink.href}>
                    <LinkLabel text={tool.secondaryLink.label} />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="start-heading">
        <div className={styles.bandInner}>
          <header className={styles.bandHead}>
            <h2 id="start-heading" className={styles.bandTitle}>
              Adopt it in your repository
            </h2>
          </header>
          <ul className={styles.paths}>
            {ADOPT_PATHS.map((path) => (
              <li key={path.href} className={styles.path}>
                <h3 className={styles.cardTitle}>
                  <OverviewSvg icons={icons} name={path.icon} className={styles.cardIcon} />
                  {path.title}
                </h3>
                <p className={styles.cardBody}>{path.body}</p>
                <a className={styles.cardLink} href={path.href}>
                  <LinkLabel text={path.link} />
                </a>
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
