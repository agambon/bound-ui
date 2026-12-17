import {
  CASCADE_GAPS,
  DEFAULT_MOTION_BOUNDS,
  FULL_AMBIENT_MIN_MS,
  FULL_SPINNER_MIN_MS,
} from '@boundui/tokens/motion';
import {
  FIXABLE_STYLELINT_RULE_IDS,
  LINT_RULE_IDS,
  STYLELINT_RULE_IDS,
  type ComponentContract,
  type ContractsManifest,
} from '../src/literals/index.js';
import type { TokenManifestSchema } from '../src/schemas/index.js';

type ParsedTokenManifest = ReturnType<typeof TokenManifestSchema.parse>;

export interface LlmsSiteMeta {
  readonly origin: string;
  readonly repoUrl: string;
  readonly license: string;
}

const ROUTES = [
  [
    'Overview',
    '/',
    'What the system is, its interactive workbenches and benchmarks, and where to start whether you build with AI coding tools or integrate it as an engineer.',
  ],
  [
    'Tokens',
    '/tokens/',
    'Every design token with automatic readability checks (WCAG 2.1 and APCA) across Light, Dark, Light High Contrast, and Dark High Contrast themes.',
  ],
  [
    'W3C DTCG Design Tokens JSON',
    '/tokens.dtcg.json',
    'Complete design token set in W3C Design Tokens Community Group JSON format for programmatic tooling.',
  ],
  [
    'Motion',
    '/motion/',
    'Interactive spring physics workbench and choreography lab: tune stiffness, damping, mass, and stagger against build-time guardrails, preview live @boundui/ui overlays, and export CSS, DTCG JSON, or JS/WAAPI configs.',
  ],
  [
    'Code Checker',
    '/checker/',
    'Paste React or CSS code to catch hardcoded colors, off-scale spacing, raw HTML controls, and motion drift with the same rule engine the ESLint and Stylelint plugins use.',
  ],
  [
    'Components',
    '/components/',
    "Live demos and plain-text specs for every locked @boundui/ui component, with props, keyboard shortcuts, and dos and don'ts.",
  ],
  [
    'Create',
    '/create/',
    'Interactive six-axis Theme Workbench (neutral base, OKLCH accent or mono CTA, radius, typography, density, and motion feel) on a composed product workspace with live WCAG contrast proofs and DTCG export.',
  ],
  [
    'Benchmarks',
    '/benchmarks/',
    'Reproducible 16-task AI agent evaluation benchmark (48 runs) comparing plain React and CSS, pre-loaded tokens and a style guide, and Bound UI with local MCP docs and automated lint checks.',
  ],
  [
    'Docs',
    '/docs/',
    'How the system works: brand setup, CSS layers, pre-paint theming, RTL, motion governance, automatic code checks, codemods, and local MCP tooling.',
  ],
  [
    'Documentation (Markdown)',
    '/docs.md',
    'Complete Bound UI documentation in plain Markdown covering quickstart, tokens, theming, motion governance, linting, and local MCP setup.',
  ],
] as const;

export const contractPath = (id: string): string => `/contracts/${id}.md`;

// GFM table cells treat a bare pipe as a column break, even inside code spans.
const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const code = (text: string): string => `\`${cell(text)}\``;

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

/** `origin` is the deployed site root without a trailing slash, such as https://example.com. */
export function renderContractMarkdown(contract: ComponentContract, origin: string): string {
  const props = table(
    ['Prop', 'Type', 'Required', 'Default', 'Description'],
    contract.props.map((p) => [
      code(p.name),
      code(p.type),
      p.required ? 'Yes' : 'No',
      p.defaultValue === undefined ? 'None' : code(p.defaultValue),
      cell(p.description),
    ]),
  );
  const keyboard =
    contract.keyboardMap.length === 0
      ? 'This component has no keyboard interaction of its own.'
      : table(
          ['Key', 'Effect'],
          contract.keyboardMap.map((k) => [code(k.key), cell(k.effect)]),
        );
  const guidance = table(
    ['Do', 'Avoid'],
    contract.guidance.map((g) => [cell(g.doText), cell(g.dontText)]),
  );
  const guards = contract.compileTimeGuards.map((g) => `- ${g}`).join('\n');

  return [
    `# ${contract.displayName}`,
    contract.summary,
    `Package: ${code(contract.importPath)}. Base UI primitive: ${code(contract.baseUiPrimitive)}. Live demo: ${origin}/components/${contract.id}/.`,
    '## When to use',
    contract.whenToUse,
    '## When not to use',
    contract.whenNotToUse,
    '## Props',
    props,
    '## Keyboard shortcuts',
    keyboard,
    '## Built-in TypeScript checks',
    guards,
    "## Dos and don'ts",
    guidance,
    '## Code example',
    `\`\`\`tsx\n${contract.usageExample}\n\`\`\``,
    `[Full index (llms.txt)](${origin}/llms.txt)`,
  ]
    .join('\n\n')
    .concat('\n');
}

export function renderLlmsTxt(
  manifest: ContractsManifest,
  tokens: ParsedTokenManifest,
  site: LlmsSiteMeta,
): string {
  const absoluteUrl = (route: string): string => `${site.origin}${route}`;
  const protectedCount = tokens.tokens.filter((t) => t.tier === 'protected').length;
  const scopedCount = tokens.tokens.length - protectedCount;
  const motionCount = tokens.tokens.filter((t) => t.category === 'motion').length;
  const categories = [...new Set(tokens.tokens.map((t) => t.category))].join(', ');
  const themes = [...new Set(tokens.contrastPairs.map((p) => p.theme))];
  const passing = tokens.contrastPairs.filter((p) => p.passesWcag && p.passesApca).length;
  const motionProofTotal = tokens.motionProofs.length;
  const passingMotionProofs = tokens.motionProofs.filter((p) => p.passed).length;
  const lintRuleCount = LINT_RULE_IDS.length;
  const cssRuleCount = STYLELINT_RULE_IDS.length;
  const fixableCssRuleCount = FIXABLE_STYLELINT_RULE_IDS.length;
  const stylelintRuleSet = new Set<string>(STYLELINT_RULE_IDS);
  const fixableStylelintRuleSet = new Set<string>(FIXABLE_STYLELINT_RULE_IDS);

  const minZeta = DEFAULT_MOTION_BOUNDS.minDampingRatio;
  const maxOvershootPct = (
    Math.exp((-Math.PI * minZeta) / Math.sqrt(1 - minZeta * minZeta)) * 100
  ).toFixed(2);
  const cascadeItemCount = CASCADE_GAPS + 1;
  const baseUiNote = manifest.baseUiVersion ? ` Base UI: ${manifest.baseUiVersion}.` : '';

  const lintRuleLines = LINT_RULE_IDS.map((ruleId) => {
    const scope = !stylelintRuleSet.has(ruleId)
      ? 'ESLint only'
      : fixableStylelintRuleSet.has(ruleId)
        ? 'ESLint, Stylelint, CSS autofix'
        : 'ESLint, Stylelint';
    return `- \`${ruleId}\` (${scope})`;
  });

  const excludedLines = manifest.excludedPrimitives.map(
    (entry) => `- \`@base-ui/react/${entry.entry}\`: ${entry.useInstead}`,
  );

  return [
    '# Bound UI',
    '> A self-enforcing React 18.3 and 19 design system built on Base UI: design tokens (W3C DTCG format, OKLCH colors, and analytical CSS linear() springs) with verified contrast and build-time motion proofs, locked accessible components, automatic ESLint and Stylelint code checks, and plain-text specs for teams and AI coding tools.',
    `Repository: [${site.repoUrl}](${site.repoUrl}). License: ${site.license}.${baseUiNote}`,
    [
      'Architecture:',
      '',
      'Six scoped packages under `@boundui/*` publish to the public npm registry and can also run directly from a forked monorepo:',
      '',
      '- `@boundui/tokens` compiles DTCG sources with Style Dictionary into `tokens.css` (inside `@layer bound.tokens`), an unlayered build, a DTCG JSON export, a contrast- and motion-verified manifest, `@boundui/tokens/theme-recipe` plus `@boundui/tokens/build` for consumer theming, and `@boundui/tokens/motion` plus `@boundui/tokens/motion-solver` for JS, WAAPI, and `motion/react` consumers.',
      '- `@boundui/contracts` publishes zero-dependency prop literals, jitless Zod schemas, and the component contracts listed below.',
      '- `@boundui/ui` ships React 18.3 and 19 components on Base UI (with `DatePicker` and `DateRangePicker` at `@boundui/ui/date-picker`) whose prop types make unlabeled controls and off-palette variants fail to compile, with zero runtime animation JS and first-class `data-theme`, `data-contrast`, `data-density`, `data-motion`, and `dir` axes.',
      `- \`@boundui/lint\` enforces ${lintRuleCount} ESLint rules and ${cssRuleCount} Stylelint CSS rules covering hardcoded colors, off-scale spacing, unknown or overridden tokens, raw HTML controls, primitive duplication, breakpoints, physical directions, arbitrary motion, layout animation, and reduced-motion guards.`,
      '- `@boundui/mcp` lets AI coding tools look up component specs, search tokens (including canonical breakpoints and motion guardrails), and validate code through a local stdio MCP server.',
      '- `@boundui/cli` provides four commands (`init [--write]`, `tokens build --theme <file> [--motion <file>]`, `scaffold <Name>`, and `hook`): `init --write` writes `bound-guard.config.json`, `.mcp.json`, `.claude/settings.json`, and `AGENTS.md` while printing ESLint and Stylelint snippets without overwriting existing linter configs; `tokens build` compiles contrast- and motion-verified CSS/Tailwind tokens and automatically updates `protectedTokenGlobs` and `tokensManifest`; `scaffold` creates local governed components with `.contract.json` files; and `hook` runs the Claude Code `PostToolUse` lint hook.',
    ].join('\n'),
    '## Routes',
    ROUTES.map(([name, url, note]) => `- [${name}](${absoluteUrl(url)}): ${note}`).join('\n'),
    '## Token manifest',
    [
      `- ${tokens.tokens.length} tokens with the \`${tokens.prefix}\` prefix: ${protectedCount} locked (protected tier, including ${motionCount} motion tokens in \`motion.tokens.json\`) and ${scopedCount} customizable (scoped tier) component and role aliases.`,
      `- Categories: ${categories}.`,
      `- Themes: ${themes.join(', ')}, composed from independent \`data-theme\` (light or dark) and \`data-contrast\` (standard or high) axes; density with \`data-density\` (comfortable or compact); motion with \`data-motion\` (full, reduced, or none, following \`prefers-reduced-motion: reduce\`).`,
      `- ${passing} of ${tokens.contrastPairs.length} measured contrast pairs pass their WCAG 2.1 and APCA floors; every color is inside sRGB.`,
      `- ${passingMotionProofs} of ${motionProofTotal} build-time motion proofs pass (monotonic durations, pairwise-distinct autofix allowlist, settling at or below ${DEFAULT_MOTION_BOUNDS.maxSettlingMs}ms with spinner >= ${FULL_SPINNER_MIN_MS}ms and ambient >= ${FULL_AMBIENT_MIN_MS}ms cycle floors, spring damping floor zeta >= ${minZeta.toFixed(2)} capping overshoot at ${maxOvershootPct}%, stagger at or below ${DEFAULT_MOTION_BOUNDS.maxStaggerMs}ms within a ${DEFAULT_MOTION_BOUNDS.maxCascadeMs}ms ${cascadeItemCount}-item cascade budget, bounded spatial displacement, valid monotonic non-spring cubic-beziers, and complete reduced and none mode collapse).`,
      '- Package exports: `@boundui/tokens/manifest`, `@boundui/tokens/dtcg`, `@boundui/tokens/tokens.css`, `@boundui/tokens/tokens.tailwind.css`, `@boundui/tokens/tokens.unlayered.css`, `@boundui/tokens/theme-recipe`, `@boundui/tokens/build`, `@boundui/tokens/motion`, `@boundui/tokens/motion-solver`.',
    ].join('\n'),
    '## Lint rules',
    [
      `All ${lintRuleCount} rules run in ESLint (TSX and Astro); ${cssRuleCount} CSS rules also run in Stylelint (${fixableCssRuleCount} auto-fixable via \`stylelint --fix\`).`,
      '',
      ...lintRuleLines,
    ].join('\n'),
    '## Agent setup',
    [
      '- CLI bootstrap: run `npx @boundui/cli init` to preview or `npx @boundui/cli init --write` to create `bound-guard.config.json`, wire `.mcp.json` and the Claude Code `PostToolUse` hook (`bound-hook`) in `.claude/settings.json`, append fenced Bound UI guidance to `AGENTS.md`, and print ESLint and Stylelint snippets without overwriting existing linter configs.',
      `- [AGENTS.md starter](${absoluteUrl('/agents.md')}): instructions file to drop into a repository so coding agents use @boundui/ui components and tokens instead of raw HTML and hardcoded values.`,
      '- Local MCP server: `@boundui/mcp` speaks JSON-RPC over stdio, reads `bound-guard.config.json` from the workspace root as data only, and opens no network ports.',
      '- MCP tools: `list_components`, `get_component_contract`, `search_tokens`, and `validate_snippet`. Snippet validation accepts up to 64 KB of source and stops after 2000 ms.',
    ].join('\n'),
    '## Component contracts',
    manifest.components
      .map((c) => `- [${c.displayName}](${absoluteUrl(contractPath(c.id))}): ${c.summary}`)
      .join('\n'),
    '## Excluded Base UI primitives',
    [
      `${manifest.excludedPrimitives.length} Base UI primitives are intentionally excluded from \`@boundui/ui\`; use these governed alternatives instead:`,
      '',
      ...excludedLines,
    ].join('\n'),
    '## Optional',
    [
      `- [Privacy](${absoluteUrl('/privacy/')}): Privacy policy and telemetry disclosures for the documentation site.`,
      `- [AGENTS.md starter](${absoluteUrl('/agents.md')}): Drop-in repository instructions for AI coding tools using Bound UI.`,
    ].join('\n'),
  ]
    .join('\n\n')
    .concat('\n');
}
