import { useMemo, useState } from 'react';
import {
  Accordion,
  Alert,
  Badge,
  Card,
  Link,
  LinkButton,
  Table,
  ToggleGroup,
  type AccordionItem,
} from '@boundui/ui';
import evalData from '../data/agent-eval-results.json';
import {
  ARM_META,
  ARM_ORDER,
  CATEGORY_OPTIONS,
  matchesCategory,
  PASS1_MISTAKES,
  RULE_LABELS,
  SYSTEM_RULES,
  type CategoryFilter,
} from './evals-meta';
import styles from './EvalsPage.module.css';

export function EvalsPage({ repoUrl }: { repoUrl: string }) {
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');

  const summary = evalData.summary;
  const unprimed = summary.unprimed;
  const baseline = summary.baseline;
  const pass1 = summary['bound-pass1'];
  const governed = summary['bound-governed'];

  const codeReductionVsBaseline = Math.round(
    ((baseline.avgTotalLines - governed.avgTotalLines) / baseline.avgTotalLines) * 100,
  );
  const cssReductionVsBaseline = Math.round(
    ((baseline.avgCssLines - governed.avgCssLines) / baseline.avgCssLines) * 100,
  );
  const speedMultiple = (baseline.avgElapsedSec / governed.avgElapsedSec).toFixed(1);

  const ruleRows = useMemo(() => {
    const plainMap = unprimed.ruleBreakdown as Record<string, number>;
    const tokenMap = baseline.ruleBreakdown as Record<string, number>;
    const govMap = governed.ruleBreakdown as Record<string, number>;
    const keys = Array.from(
      new Set([...Object.keys(plainMap), ...Object.keys(tokenMap), ...Object.keys(govMap)]),
    );
    return keys
      .map((ruleId) => ({
        ruleId,
        label: RULE_LABELS[ruleId] ?? ruleId,
        scope: SYSTEM_RULES.has(ruleId) ? 'Bound UI rule' : 'Any React app',
        plainCount: plainMap[ruleId] ?? 0,
        tokenCount: tokenMap[ruleId] ?? 0,
        govCount: govMap[ruleId] ?? 0,
      }))
      .sort((a, b) => b.plainCount + b.tokenCount - (a.plainCount + a.tokenCount));
  }, [unprimed, baseline, governed]);

  const filteredTasks = useMemo(
    () => evalData.tasks.filter((task) => matchesCategory(task.category, catFilter)),
    [catFilter],
  );

  const pass1RepairItems = useMemo<AccordionItem[]>(() => {
    return evalData.tasks
      .filter((t) => (t.arms['bound-governed']?.repairPasses ?? 0) > 0)
      .map((t) => {
        const note = PASS1_MISTAKES[t.id];
        return {
          value: t.id,
          title: note
            ? `${t.title}: ${note.headline} → fixed in 1 pass`
            : `${t.title}: fixed in 1 pass`,
          content: (
            <div className={styles.cardStack}>
              <p className={styles.prosePara}>
                <strong>What went wrong:</strong> {note?.detail}
              </p>
              <p className={styles.prosePara}>
                <strong>Screen prompt:</strong> {t.prompt}
              </p>
            </div>
          ),
        };
      });
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <h1 className={styles.title}>Agent evaluation benchmark</h1>
        <p className={styles.eyebrow}>
          Claude Sonnet 5.5, effort: low, identical across all 3 setups ({evalData.taskCount} UI
          tasks, 48 generated screens, Dec 15, 2026)
        </p>
        <p className={styles.lead}>
          Writing rules in a style guide or <code>AGENTS.md</code> is not enough to keep AI coding
          tools on a design system. Left to follow prose instructions, even with verified CSS tokens
          pre-loaded, agents still emit raw HTML controls, guess spacing and motion values, leave
          phone buttons too small to tap, and write hundreds of lines of custom styles. We asked
          Claude to build the same 16 real app screens under three setups, from written guidelines
          alone to <code>@boundui/ui</code> components, a local <code>@boundui/mcp</code> docs
          server (so the AI checks exact props and tokens instead of guessing), and automated
          checks, then tested every screen in Chrome.
        </p>
      </header>

      <section className={styles.kpiGrid} aria-label="Headline benchmark outcomes">
        <Card surface="subtle" padding="md">
          <div className={styles.kpiBody}>
            <p className={styles.kpiLabel}>Design-system rule errors</p>
            <p className={styles.kpiValue}>
              {baseline.totalLintDiagnostics.toLocaleString()} → {governed.totalLintDiagnostics}
            </p>
            <p className={styles.kpiDetail}>
              Even with pre-loaded tokens and a style guide ({governed.zeroLintTasks}/16 zero-drift;{' '}
              {unprimed.totalLintDiagnostics.toLocaleString()} in plain React)
            </p>
          </div>
        </Card>
        <Card surface="subtle" padding="md">
          <div className={styles.kpiBody}>
            <p className={styles.kpiLabel}>Code written per screen</p>
            <p className={styles.kpiValue}>{codeReductionVsBaseline}% less</p>
            <p className={styles.kpiDetail}>
              {governed.avgTotalLines} lines on average vs. {baseline.avgTotalLines} with tokens +
              docs ({cssReductionVsBaseline}% less CSS; {unprimed.avgTotalLines} from scratch)
            </p>
          </div>
        </Card>
        <Card surface="subtle" padding="md">
          <div className={styles.kpiBody}>
            <p className={styles.kpiLabel}>End-to-end build speed</p>
            <p className={styles.kpiValue}>{speedMultiple}x faster</p>
            <p className={styles.kpiDetail}>
              {governed.avgElapsedSec}s vs. {baseline.avgElapsedSec}s including automatic fixes (
              {unprimed.avgElapsedSec}s from scratch)
            </p>
          </div>
        </Card>
        <Card surface="subtle" padding="md">
          <div className={styles.kpiBody}>
            <p className={styles.kpiLabel}>Accessibility &amp; phone taps</p>
            <p className={styles.kpiValue}>16 / 16 pass</p>
            <p className={styles.kpiDetail}>
              0 WCAG errors across Light, Dark, and High Contrast; 0 buttons under 44px on mobile
            </p>
          </div>
        </Card>
      </section>

      <section className={styles.section} aria-labelledby="arms-heading">
        <div className={styles.sectionIntro}>
          <h2 id="arms-heading" className={styles.sectionTitle}>
            The three setups, side by side
          </h2>
          <p className={styles.sectionLead}>
            Every setup ran the exact same 16 prompts and model settings (Claude Sonnet 5.5,{' '}
            <code>--effort low</code>). The first two setups ran in an empty folder with no Bound UI
            files in context, and received one TypeScript-only fix pass so every baseline screen
            could compile and render in Chrome. We report general CSS and UI bugs separately from
            Bound UI&apos;s 15 error-level lint rules active during the Dec 15 benchmark run (prior
            to adding the advisory <code>bound/no-primitive-duplication</code> rule).
          </p>
        </div>

        <Table caption="Final shipped results across all three setups and 16 app screens (48 generated screens total)">
          <thead>
            <tr>
              <th scope="col">Setup</th>
              <th scope="col" className={styles.num}>
                Rendered
              </th>
              <th scope="col" className={styles.num}>
                General CSS bugs
              </th>
              <th scope="col" className={styles.num}>
                All 15 lint rules
              </th>
              <th scope="col" className={styles.num}>
                WCAG errors
              </th>
              <th scope="col" className={styles.num}>
                Small phone taps
              </th>
              <th scope="col" className={styles.num}>
                Avg lines
              </th>
              <th scope="col" className={styles.num}>
                CSS lines
              </th>
              <th scope="col" className={styles.num}>
                Avg time
              </th>
            </tr>
          </thead>
          <tbody>
            {ARM_ORDER.map((arm) => {
              const s = summary[arm];
              return (
                <tr key={arm}>
                  <td>
                    <span className={styles.armName}>{ARM_META[arm].label}</span>
                    <span className={styles.armSub}>{ARM_META[arm].detail}</span>
                  </td>
                  <td className={styles.num}>
                    {s.mountedCleanCount}/{s.taskCount}
                  </td>
                  <td className={styles.num}>{s.universalLintDiagnostics.toLocaleString()}</td>
                  <td className={styles.num}>{s.totalLintDiagnostics.toLocaleString()}</td>
                  <td className={styles.num}>{s.totalAxeViolatingNodes}</td>
                  <td className={styles.num}>{s.totalSmallTouchTargets}</td>
                  <td className={styles.num}>{s.avgTotalLines}</td>
                  <td className={styles.num}>{s.avgCssLines}</td>
                  <td className={styles.num}>{s.avgElapsedSec}s</td>
                </tr>
              );
            })}
          </tbody>
        </Table>

        <Alert title="Style guides and AGENTS.md are not enough" tone="info">
          <p className={styles.prosePara}>
            Setup 2 gave Claude Bound UI&apos;s own verified <code>tokens.css</code>{' '}
            contrast-checked pairs (316 at the Dec 15 benchmark run; 388 in v0.2.1) across Light,
            Dark, and High Contrast plus a 60-line written guide. That wiped out raw hex colors and
            color-contrast errors, yet prose instructions alone still left{' '}
            {baseline.rawHtmlControlHits} raw HTML controls, 4 invented CSS variable names,{' '}
            {baseline.universalLintDiagnostics} spacing and motion bugs,{' '}
            {baseline.totalSmallTouchTargets} phone buttons under 44px, and{' '}
            {baseline.totalCompileRepairs} screens needing a TypeScript compile fix while taking{' '}
            {speedMultiple}x longer and writing 3.6x more code. Real governance (locked components,
            live contract lookups, and automated checks) closed the gap to zero.
          </p>
        </Alert>
      </section>

      <section className={styles.section} aria-labelledby="rules-heading">
        <div className={styles.sectionIntro}>
          <h2 id="rules-heading" className={styles.sectionTitle}>
            What actually broke, rule by rule
          </h2>
          <p className={styles.sectionLead}>
            All 15 automated checks split into 12 general CSS and UI bugs (issues in any React app)
            and 3 Bound UI rules (raw HTML controls, invented token names, or editing locked
            tokens). Notice how pre-loaded tokens fixed raw colors, while raw HTML controls stayed
            high until locked components took over.
          </p>
        </div>

        <Table caption="Per-rule static violation counts across all three setups">
          <thead>
            <tr>
              <th scope="col">What broke</th>
              <th scope="col">Applies to</th>
              <th scope="col" className={styles.num}>
                Plain React + CSS
              </th>
              <th scope="col" className={styles.num}>
                Tokens + guide
              </th>
              <th scope="col" className={styles.num}>
                Bound UI
              </th>
            </tr>
          </thead>
          <tbody>
            {ruleRows.map((row) => (
              <tr key={row.ruleId}>
                <td>
                  <span className={styles.armName}>{row.label}</span>
                  <span className={styles.ruleCode}>{row.ruleId}</span>
                </td>
                <td>
                  <Badge tone={row.scope === 'Bound UI rule' ? 'neutral' : 'info'}>
                    {row.scope}
                  </Badge>
                </td>
                <td className={styles.num}>{row.plainCount.toLocaleString()}</td>
                <td className={styles.num}>{row.tokenCount.toLocaleString()}</td>
                <td className={styles.num}>
                  <Badge tone={row.govCount === 0 ? 'success' : 'warning'}>{row.govCount}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>

      <section className={styles.section} aria-labelledby="mistakes-heading">
        <div className={styles.sectionIntro}>
          <h2 id="mistakes-heading" className={styles.sectionTitle}>
            What the auto-check caught on the first try
          </h2>
          <p className={styles.sectionLead}>
            Eleven of 16 Bound UI screens compiled and passed all 15 lint rules on the first try
            (only {pass1.taskCount - pass1.compiledCleanCount} of 16 hit a TypeScript error,
            compared to {baseline.totalCompileRepairs} of 16 in each baseline setup). Expand any of
            the five screens below to see the exact slip the automated check caught and fixed in one
            pass.
          </p>
        </div>

        <Accordion items={pass1RepairItems} headingLevel={3} />
      </section>

      <section className={styles.section} aria-labelledby="tasks-heading">
        <div className={styles.sectionHead}>
          <div className={styles.sectionIntro}>
            <h2 id="tasks-heading" className={styles.sectionTitle}>
              All 16 screens tested
            </h2>
            <p className={styles.sectionLead}>
              Filter the full benchmark ledger by screen type. Across the 16 Bound UI screens,
              Claude queried the local <code>@boundui/mcp</code> docs server{' '}
              {governed.totalMcpCalls} times to check exact component props and token names before
              writing code.
            </p>
          </div>
          <ToggleGroup
            label="Filter tested screens by category"
            options={CATEGORY_OPTIONS}
            value={catFilter}
            onValueChange={(next) => setCatFilter(next as CategoryFilter)}
          />
        </div>

        <Table caption="Code size, lint errors, local doc lookups, and final status for each tested screen">
          <thead>
            <tr>
              <th scope="col">Screen</th>
              <th scope="col" className={styles.num}>
                Lines (Plain / Tokens / Bound)
              </th>
              <th scope="col" className={styles.num}>
                Rule errors (Plain / Tokens / Bound)
              </th>
              <th scope="col" className={styles.num}>
                Doc lookups
              </th>
              <th scope="col" className={styles.num}>
                Bound UI result
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.map((task) => {
              const u = task.arms.unprimed;
              const b = task.arms.baseline;
              const g = task.arms['bound-governed'];
              const plainLines = u.tsxLines + u.cssLines;
              const tokenLines = b.tsxLines + b.cssLines;
              const boundLines = g.tsxLines + g.cssLines;
              return (
                <tr key={task.id}>
                  <td>
                    <span className={styles.taskTitle}>{task.title}</span>
                    <span className={styles.taskCat}>{task.category}</span>
                  </td>
                  <td className={styles.num}>
                    {plainLines.toLocaleString()} / {tokenLines.toLocaleString()} /{' '}
                    {boundLines.toLocaleString()}
                  </td>
                  <td className={styles.num}>
                    {u.totalLint} / {b.totalLint} / {g.totalLint}
                  </td>
                  <td className={styles.num}>{g.mcpCallsTotal}</td>
                  <td className={styles.num}>
                    <Badge tone={g.repairPasses === 0 ? 'success' : 'info'}>
                      {g.repairPasses === 0 ? 'Clean on 1st try' : 'Fixed in 1 pass'}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </section>

      <section className={styles.section} aria-labelledby="limits-heading">
        <div className={styles.sectionIntro}>
          <h2 id="limits-heading" className={styles.sectionTitle}>
            Boundaries and how to rerun
          </h2>
          <p className={styles.sectionLead}>
            Locked components cover everyday product UI, not every bespoke canvas, and every file
            behind these numbers is open for inspection in the repository.
          </p>
        </div>

        <div className={styles.twoCol}>
          <Card title="Where locked components stop" headingLevel={3} padding="md">
            <div className={styles.cardStack}>
              <p className={styles.prosePara}>
                When your app needs a custom map, canvas, or timeline:
              </p>
              <ul className={styles.proseList}>
                <li>
                  Build custom layouts and one-off widgets in your app stylesheet (
                  <code>@layer bound.app</code>) using <code>--bound-*</code> tokens without
                  touching component internals.
                </li>
                <li>
                  When a real exception is needed, add a short reason comment (for example,{' '}
                  <code>-- chart canvas color</code>); unexplained lint disables fail CI.
                </li>
                <li>
                  Opt out of individual HTML tags in <code>bound-guard.config.json</code>, or roll
                  out gradually on an existing app by snapshotting legacy violations so only new
                  drift fails CI.
                </li>
              </ul>
              <div className={styles.linkRow}>
                <Link href="/checker/">Try the browser Code Checker</Link>
                <Link href="/docs/#mcp">Set up local MCP</Link>
                <Link href="/docs/#governance-boundaries">Governance boundaries</Link>
              </div>
            </div>
          </Card>

          <Card title="How it was measured (and how to rerun)" headingLevel={3} padding="md">
            <div className={styles.cardStack}>
              <p className={styles.prosePara}>
                Every prompt, written guideline, raw generated file, and the Playwright +{' '}
                <code>@axe-core/playwright</code> scorer live in the repo (including pre-repair
                first-try snapshots for the 5 fixed screens). Phone tap sizes run in a 390px mobile
                touch browser, measuring each control&apos;s real clickable label box and ignoring
                visually hidden screen-reader-only inputs across every setup.
              </p>
              <pre className={styles.codeBlock}>
                <code>{`npm run build:packages\nnode benchmarks/agent-evals/run-eval.mjs --model sonnet --effort low\nnode benchmarks/agent-evals/score-eval.mjs`}</code>
              </pre>
              <div className={styles.linkRow}>
                <Link href={`${repoUrl}/tree/main/benchmarks/agent-evals`} external>
                  Inspect all raw outputs on GitHub
                </Link>
              </div>
            </div>
          </Card>
        </div>

        <div className={styles.linkRow}>
          <LinkButton href="/docs/" variant="primary">
            Get started with @boundui/ui
          </LinkButton>
          <Link href="/create/">Customize a brand theme</Link>
        </div>
      </section>
    </div>
  );
}
