import { useMemo, useState } from 'react';
import {
  Accordion,
  Alert,
  Badge,
  Card,
  Link,
  Table,
  ToggleGroup,
  type AccordionItem,
} from '@bound/ui';
import evalData from '../data/agent-eval-results.json';
import {
  ARM_META,
  ARM_ORDER,
  CATEGORY_OPTIONS,
  COMPARE_OPTIONS,
  matchesCategory,
  PASS1_MISTAKES,
  RULE_LABELS,
  SYSTEM_RULES,
  type CategoryFilter,
  type CompareArmKey,
} from './evals-meta';
import styles from './EvalsPage.module.css';

export function EvalsPage({ repoUrl }: { repoUrl: string }) {
  const [compareArm, setCompareArm] = useState<CompareArmKey>('unprimed');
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
  const speedMultiplePass1 = (baseline.avgElapsedSec / pass1.avgElapsedSec).toFixed(1);

  const ruleRows = useMemo(() => {
    const compareMap = summary[compareArm].ruleBreakdown as Record<string, number>;
    const pass1Map = pass1.ruleBreakdown as Record<string, number>;
    const govMap = governed.ruleBreakdown as Record<string, number>;
    const keys = Array.from(
      new Set([...Object.keys(compareMap), ...Object.keys(pass1Map), ...Object.keys(govMap)]),
    );
    return keys
      .map((ruleId) => ({
        ruleId,
        label: RULE_LABELS[ruleId] ?? ruleId,
        scope: SYSTEM_RULES.has(ruleId) ? 'Bound UI rule' : 'Any React app',
        compareCount: compareMap[ruleId] ?? 0,
        pass1Count: pass1Map[ruleId] ?? 0,
        govCount: govMap[ruleId] ?? 0,
      }))
      .sort((a, b) => b.compareCount - a.compareCount);
  }, [compareArm, summary, pass1, governed]);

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
        <p className={styles.eyebrow}>
          Claude Sonnet 5.5 · {evalData.taskCount} UI tasks · 64 generated screens · Dec 15, 2026
        </p>
        <h1 className={styles.title}>Agent evaluation benchmark</h1>
        <p className={styles.lead}>
          AI coding tools drift off a design system quickly. Left to write plain React and CSS, they
          hardcode hex colors, guess pixel spacing, leave phone buttons too small to tap, and write
          hundreds of lines of custom styles. We gave Claude the same 16 real app screens under four
          setups, from written docs alone to <code>@bound/ui</code>, local <code>@bound/mcp</code>{' '}
          contracts, and automated checks, then tested every rendered screen in Chrome.
        </p>
      </header>

      <section className={styles.kpiGrid} aria-label="Headline benchmark outcomes">
        <Card surface="subtle" padding="md">
          <div className={styles.kpiBody}>
            <p className={styles.kpiLabel}>Design-system rule errors</p>
            <p className={styles.kpiValue}>
              {unprimed.totalLintDiagnostics.toLocaleString()} → {governed.totalLintDiagnostics}
            </p>
            <p className={styles.kpiDetail}>
              Down from {baseline.totalLintDiagnostics} even when CSS tokens were pre-loaded (
              {pass1.totalLintDiagnostics} on first try)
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
            <p className={styles.kpiLabel}>First-try build speed</p>
            <p className={styles.kpiValue}>{speedMultiplePass1}x faster</p>
            <p className={styles.kpiDetail}>
              {pass1.avgElapsedSec}s vs. {baseline.avgElapsedSec}s on the first try (
              {governed.avgElapsedSec}s total including automatic fixes)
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
            The four setups, side by side
          </h2>
          <p className={styles.sectionLead}>
            Every setup ran the exact same 16 prompts and model settings. The first two setups ran
            in an empty folder with no Bound UI files in context, and received one TypeScript-only
            fix pass so every baseline screen could render in Chrome.
          </p>
        </div>

        <Table caption="Comparison of all four setups across 16 app screens (64 generated screens total)">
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
                1st-try TS fails
              </th>
              <th scope="col" className={styles.num}>
                Avg lines (CSS)
              </th>
              <th scope="col" className={styles.num}>
                Avg time
              </th>
            </tr>
          </thead>
          <tbody>
            {ARM_ORDER.map((arm) => {
              const s = summary[arm];
              const pass1TsFails =
                arm === 'unprimed' || arm === 'baseline'
                  ? s.totalCompileRepairs
                  : arm === 'bound-pass1'
                    ? s.taskCount - s.compiledCleanCount
                    : 0;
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
                  <td className={styles.num}>{pass1TsFails}</td>
                  <td className={styles.num}>
                    {s.avgTotalLines} ({s.avgCssLines})
                  </td>
                  <td className={styles.num}>{s.avgElapsedSec}s</td>
                </tr>
              );
            })}
          </tbody>
        </Table>

        <Alert title="Why CSS tokens and written docs still drifted" tone="info">
          <p className={styles.prosePara}>
            Setup 2 intentionally gave Claude Bound UI&apos;s own verified <code>tokens.css</code>{' '}
            (316 contrast-checked pairs across Light, Dark, and High Contrast) plus a 60-line style
            guide so it never had to guess colors. That eliminated raw hex values and color-contrast
            errors, yet written rules alone still left {baseline.rawHtmlControlHits} raw HTML
            controls, 4 invented token names, {baseline.universalLintDiagnostics} spacing and motion
            bugs, {baseline.totalSmallTouchTargets} mobile touch targets under 44px, and{' '}
            {baseline.totalCompileRepairs} first-try TypeScript failures while writing 3.6x more
            code.
          </p>
        </Alert>
      </section>

      <section className={styles.section} aria-labelledby="rules-heading">
        <div className={styles.sectionHead}>
          <div className={styles.sectionIntro}>
            <h2 id="rules-heading" className={styles.sectionTitle}>
              What actually broke (by rule)
            </h2>
            <p className={styles.sectionLead}>
              Static checks split into 12 general CSS and UI bugs (problems in any React codebase)
              and 3 Bound UI contract rules (raw HTML controls, invented token names, or overriding
              locked tokens).
            </p>
          </div>
          <ToggleGroup
            label="Baseline comparison setup"
            options={COMPARE_OPTIONS}
            value={compareArm}
            onValueChange={(next) => setCompareArm(next as CompareArmKey)}
          />
        </div>

        <Table caption="Per-rule static violation counts comparing baseline setups against Bound UI">
          <thead>
            <tr>
              <th scope="col">What broke</th>
              <th scope="col">Applies to</th>
              <th scope="col" className={styles.num}>
                {compareArm === 'unprimed' ? 'Plain React + CSS' : 'Tokens + guide'}
              </th>
              <th scope="col" className={styles.num}>
                Bound 1st try
              </th>
              <th scope="col" className={styles.num}>
                Bound checked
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
                <td className={styles.num}>{row.compareCount.toLocaleString()}</td>
                <td className={styles.num}>{row.pass1Count}</td>
                <td className={styles.num}>
                  <Badge tone={row.govCount === 0 ? 'success' : 'warning'}>{row.govCount}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>

      <section className={styles.section} aria-labelledby="tasks-heading">
        <div className={styles.sectionHead}>
          <div className={styles.sectionIntro}>
            <h2 id="tasks-heading" className={styles.sectionTitle}>
              All 16 screens tested
            </h2>
            <p className={styles.sectionLead}>
              Every screen built across all four setups, from data tables and settings forms to
              destructive dialogs, command palettes, and mobile drawers. Claude queried{' '}
              <code>@bound/mcp</code> {pass1.totalMcpCalls} times on the first pass instead of
              guessing prop names.
            </p>
          </div>
          <ToggleGroup
            label="Filter tested screens by category"
            options={CATEGORY_OPTIONS}
            value={catFilter}
            onValueChange={(next) => setCatFilter(next as CategoryFilter)}
          />
        </div>

        <Table caption="Code size, lint errors, MCP lookups, and final status for each tested screen">
          <thead>
            <tr>
              <th scope="col">Screen</th>
              <th scope="col" className={styles.num}>
                Code size (Plain → Bound)
              </th>
              <th scope="col" className={styles.num}>
                Rule errors (Plain → Tokens → 1st try)
              </th>
              <th scope="col" className={styles.num}>
                MCP calls
              </th>
              <th scope="col" className={styles.num}>
                Final checked result
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.map((task) => {
              const u = task.arms.unprimed;
              const b = task.arms.baseline;
              const p1 = task.arms['bound-pass1'];
              const g = task.arms['bound-governed'];
              const plainLines = u.tsxLines + u.cssLines;
              const boundLines = g.tsxLines + g.cssLines;
              return (
                <tr key={task.id}>
                  <td>
                    <span className={styles.taskTitle}>{task.title}</span>
                    <span className={styles.taskCat}>{task.category}</span>
                  </td>
                  <td className={styles.num}>
                    {plainLines.toLocaleString()} → {boundLines.toLocaleString()} lines
                  </td>
                  <td className={styles.num}>
                    {u.totalLint} → {b.totalLint} → {p1.totalLint}
                  </td>
                  <td className={styles.num}>{p1.mcpCallsTotal}</td>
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

      <section className={styles.section} aria-labelledby="honesty-heading">
        <div className={styles.sectionIntro}>
          <h2 id="honesty-heading" className={styles.sectionTitle}>
            The 5 first-try mistakes (and how they fixed)
          </h2>
          <p className={styles.sectionLead}>
            Eleven of 16 Bound UI screens compiled and passed all 15 lint rules on the first try.
            The other five hit small TypeScript or CSS slips that the automated check caught and
            fixed in one pass (none needed a second).
          </p>
        </div>

        <Accordion items={pass1RepairItems} headingLevel={3} />

        <div className={styles.twoCol}>
          <Card title="Where locked components stop" headingLevel={3} padding="md">
            <div className={styles.cardStack}>
              <p className={styles.prosePara}>
                Locked components cover standard app UI, not every screen. When you need a custom
                map, canvas, or timeline:
              </p>
              <ul className={styles.proseList}>
                <li>
                  Put layout grids and bespoke containers in <code>@layer bound.app</code> using{' '}
                  <code>--bound-*</code> tokens without touching component internals.
                </li>
                <li>
                  When a real exception is needed, add an inline <code>-- reason</code> comment;
                  blanket disables fail CI under <code>bound/require-suppression-reason</code>.
                </li>
                <li>
                  Opt out of individual HTML tags in <code>bound-guard.config.json</code>, or adopt
                  incrementally with a saved baseline snapshot.
                </li>
              </ul>
              <div className={styles.linkRow}>
                <Link href="/docs/#governance-boundaries">Read governance boundaries</Link>
                <Link href="/demo/">Open Demo workspace</Link>
              </div>
            </div>
          </Card>

          <Card title="How it was measured (and how to rerun)" headingLevel={3} padding="md">
            <div className={styles.cardStack}>
              <p className={styles.prosePara}>
                Every prompt, written guideline, raw generated file across all 64 runs, and the
                Playwright + <code>@axe-core/playwright</code> scorer live in the repo. Mobile tap
                sizes run in a 390px touch context, measuring each control&apos;s real clickable
                label box and ignoring visually hidden sr-only inputs across every setup.
              </p>
              <pre className={styles.codeBlock}>
                <code>{`npm run build:packages\nnode benchmarks/agent-evals/run-eval.mjs --model sonnet --effort low\nnode benchmarks/agent-evals/score-eval.mjs`}</code>
              </pre>
              <div className={styles.linkRow}>
                <Link href={`${repoUrl}/tree/main/benchmarks/agent-evals`} external>
                  Inspect all 64 raw outputs on GitHub
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
