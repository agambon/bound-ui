import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';
import contractsManifest from '@boundui/contracts/contracts.json';
import {
  BREAKPOINT_REM_VALUES,
  BREAKPOINTS,
  CSS_LAYER_ORDER,
  ESLINT_ONLY_RULE_IDS,
  FIXABLE_STYLELINT_RULE_IDS,
  LINT_RULE_IDS,
  STYLELINT_RULE_IDS,
  type LintRuleId,
} from '@boundui/contracts/literals';
import {
  BOUND_MOTION_DURATIONS,
  BOUND_MOTION_SPRINGS,
  CASCADE_GAPS,
  DEFAULT_MOTION_BOUNDS,
  FULL_AMBIENT_MIN_MS,
  FULL_SPINNER_MIN_MS,
  REDUCED_CROSSFADE_MAX_MS,
  REDUCED_SPINNER_MIN_MS,
} from '@boundui/tokens/motion';
import { THEME_INIT_SCRIPT } from '@boundui/ui/theme-script';
import {
  BASE_UI_COMPONENT_COUNT,
  BASE_UI_ENTRY_COUNT,
  CONTRACTS,
  EXCLUDED_PRIMITIVES,
  NATIVE_COMPONENT_COUNT,
} from '../lib/contracts';
import { SITE_CONFIG, absoluteUrl } from '../lib/site';
import {
  MANIFEST,
  MOTION_PROOF_COUNT,
  PASSING_PAIRS,
  PROTECTED_COUNT,
  SCOPED_COUNT,
  TOKENS,
} from '../lib/tokens';

const BASE_UI_VERSION = contractsManifest.baseUiVersion;
const MOTION_TOKEN_COUNT = MANIFEST.tokens.filter((token) => token.category === 'motion').length;
const THEME_INIT_CSP_HASH = `sha256-${createHash('sha256')
  .update(THEME_INIT_SCRIPT.replace(/\r\n/g, '\n'), 'utf8')
  .digest('base64')}`;

const minZeta = DEFAULT_MOTION_BOUNDS.minDampingRatio;
const maxOvershootPct = (
  Math.exp((-Math.PI * minZeta) / Math.sqrt(1 - minZeta * minZeta)) * 100
).toFixed(2);
const cascadeItems = CASCADE_GAPS + 1;
const surfaceSpring = BOUND_MOTION_SPRINGS.spring.full;
const snappySpring = BOUND_MOTION_SPRINGS['spring-snappy'].full;

const ESLINT_ONLY_SET = new Set<string>(ESLINT_ONLY_RULE_IDS);
const FIXABLE_SET = new Set<string>(FIXABLE_STYLELINT_RULE_IDS);

const RULE_SUMMARIES: Readonly<Record<LintRuleId, string>> = {
  'bound/no-hardcoded-color':
    'Blocks raw hex, named, and functional colors in CSS, SVG, inline styles, and Tailwind classes (autofixes near-exact token matches).',
  'bound/no-off-scale-spacing':
    'Blocks raw px, rem, and em spacing, radius, and font-size values plus off-scale Tailwind classes (autofixes on-scale values).',
  'bound/no-unknown-token':
    'Catches unregistered --bound-* custom property references inside var() calls and autofixes close typos.',
  'bound/no-protected-token-override':
    'Prevents redefining locked protected tokens or private --_bound-full-* variables outside protectedTokenGlobs.',
  'bound/no-raw-html-controls':
    'Flags raw HTML controls that have a governed @boundui/ui replacement (button, input, textarea, select, dialog, fieldset, details, hr, progress, table).',
  'bound/no-primitive-duplication':
    'Warns by default (and errors in agentStrictConfig) when raw HTML elements duplicate governed widgets via ARIA roles (dialog, button, alert, tablist, checkbox, switch, progressbar) or pill status spans duplicating Badge.',
  'bound/no-inline-style-drift':
    'Catches hardcoded colors and off-scale lengths inside JSX style objects and inline style strings.',
  'bound/no-arbitrary-z-index':
    'Blocks arbitrary z-index integers outside -1, 0, 1, auto, and --bound-z-* tokens.',
  'bound/no-raw-vh':
    'Flags raw vh heights and Tailwind h-screen utilities that jump under mobile browser chrome; use dvh, svh, or lvh.',
  'bound/no-transition-all':
    'Disallows transition: all, transition-property: all, and transitions without explicit property names.',
  'bound/no-off-scale-font-weight':
    'Blocks raw or off-scale font weights and autofixes exact scale weights (400, 500, 600, 700) to --bound-weight-*.',
  'bound/no-physical-direction':
    'Flags physical horizontal properties and Tailwind ml/mr/pl/pr utilities in favor of RTL-safe logical properties.',
  'bound/no-arbitrary-breakpoint':
    'Enforces the four canonical rem viewport breakpoints while keeping @container queries exempt.',
  'bound/no-arbitrary-motion':
    'Blocks raw durations, raw timing functions, arbitrary Tailwind motion utilities, and hardcoded WAAPI or motion/react timings (autofixes exact fast/base/slow CSS durations).',
  'bound/no-layout-animation':
    'Flags layout-reflow properties in transitions, keyframes, will-change, WAAPI, and motion/react targets in favor of transform, opacity, or clip-path.',
  'bound/require-reduced-motion':
    'Requires reduced-motion and data-motion guards on CSS animations, smooth scrolling, view transitions, SVG SMIL, and JS animations.',
};

function ruleScope(ruleId: LintRuleId): string {
  if (ESLINT_ONLY_SET.has(ruleId)) return 'ESLint only';
  if (FIXABLE_SET.has(ruleId)) return 'ESLint, Stylelint, CSS autofix';
  return 'ESLint, Stylelint';
}

function bpPx(rem: number): number {
  return Math.round(rem * 16);
}

function buildDocsMarkdown(): string {
  const componentLines = CONTRACTS.map((contract) => {
    const backing =
      contract.backing.kind === 'native'
        ? `native \`<${contract.backing.element}>\``
        : `\`${contract.baseUiPrimitive}\``;
    return `- [${contract.displayName}](${absoluteUrl(`/contracts/${contract.id}.md`)}) (${backing}): ${contract.summary}`;
  });

  const excludedLines = EXCLUDED_PRIMITIVES.map(
    (item) => `- \`@base-ui/react/${item.entry}\`: ${item.reason} Use instead: ${item.useInstead}`,
  );

  const lintLines = LINT_RULE_IDS.map(
    (ruleId) => `- \`${ruleId}\` (${ruleScope(ruleId)}): ${RULE_SUMMARIES[ruleId]}`,
  );

  return [
    `# ${SITE_CONFIG.displayName} Documentation`,
    `> Complete plain-Markdown guide for ${SITE_CONFIG.displayName}, a self-enforcing React 18.3 and 19 design system built on Base UI ${BASE_UI_VERSION}. Interactive web docs: ${absoluteUrl('/docs/')}. Repository: ${SITE_CONFIG.repoUrl}.`,
    '## Quickstart',
    [
      'Bound UI ships six coordinated packages on npm (`@boundui/tokens`, `@boundui/contracts`, `@boundui/ui`, `@boundui/lint`, `@boundui/mcp`, and `@boundui/cli`) for React 18.3 and 19 apps (Node 22+, ESLint 9 or 10, Stylelint 16 to 18 for CLI and lint tooling).',
      '',
      '1. **Install packages:** run `npm install @boundui/ui @boundui/tokens` and `npm install -D @boundui/lint @boundui/mcp @boundui/cli eslint stylelint`.',
      '2. **Import CSS and wrap your app in `ThemeProvider`:** import `@boundui/tokens/tokens.css`, `@boundui/ui/base.css`, and `@boundui/ui/styles.css`, and wrap your tree with `<ThemeProvider>`. Import optional `@boundui/ui/date-picker` (and `@boundui/ui/date-picker/styles.css`) only where needed, and inline `THEME_INIT_SCRIPT` from `@boundui/ui/theme-script` in `<head>` for zero-flash pre-paint theming.',
      '3. **Wire governance and AI tooling:** run `npx @boundui/cli init` (dry-run preview), then `npx @boundui/cli init --write` to write `bound-guard.config.json`, `.mcp.json`, `.claude/settings.json`, and a fenced Bound UI section in `AGENTS.md` while printing ESLint and Stylelint snippets without overwriting existing linter configs.',
      `4. **Match your brand and extend locally:** compose neutrals, OKLCH or hex accent, corners, typography, density, and motion at \`/create/\` (and optional \`motion.tokens.json\` at \`/motion/\`), then run \`npx @boundui/cli tokens build --theme bound.theme.json [--motion motion.tokens.json] --out src/styles/bound-tokens\`. The build proves all ${MANIFEST.contrastPairs.length} contrast pairs and ${MOTION_PROOF_COUNT} motion proofs, emits CSS, Tailwind CSS v4, and \`tokens.dtcg.json\` (ready for Figma Variables or Tokens Studio), and automatically updates \`tokensManifest\` and \`protectedTokenGlobs\` in \`bound-guard.config.json\`. Add product-specific primitives with \`npx @boundui/cli scaffold <ComponentName>\` (see the standalone reference app at ${SITE_CONFIG.repoUrl}/tree/main/examples/reference-saas).`,
      '',
      '### Forking the monorepo',
      '',
      `Platform teams building an internal \`@acme/*\` design system can MIT-fork the repository (\`npm ci\`, \`npm run build\`, \`npm run ci:check\`), edit protected token sources under \`packages/tokens/src/protected/\` (gated by \`ALLOW_PROTECTED_TOKEN_EDIT=1\` or the \`approved-token-change\` PR label), and optionally host an internal catalog (see ${SITE_CONFIG.repoUrl}/blob/main/docs/DEPLOY.md).`,
      '',
      `**Using Bound UI without React:** Only \`@boundui/ui\` (the ${CONTRACTS.length} locked components, which declare \`react\` and \`react-dom\` peer dependencies) and the JSX rules in \`@boundui/lint/eslint\` require React 18.3 or 19. \`@boundui/tokens\` (CSS variables, contrast and motion proofs, W3C DTCG JSON, and DOM helpers in \`@boundui/tokens/motion\`), \`@boundui/lint/stylelint\` (all 13 PostCSS rules and autofix across \`.css\`, plus \`.astro\`, \`.vue\`, and \`.svelte\` via \`postcss-html\`), and \`@boundui/mcp\` token and CSS validation have zero React dependency. Astro sites can mix static CSS governance with \`@boundui/ui\` islands, while Vue, Svelte, PHP, and vanilla HTML apps can keep \`@boundui/tokens\`, Stylelint, and \`bound-guard.config.json\` with their own primitives.`,
    ].join('\n'),
    '## App integration',
    [
      `- **6-layer CSS cascade:** \`${CSS_LAYER_ORDER}\` is prepended automatically to \`@boundui/tokens/tokens.css\`, \`@boundui/ui/base.css\`, and \`@boundui/ui/styles.css\`. Starter entrypoints live in \`examples/app.css\` and \`examples/tailwind-v4.css\`. Unlayered builds (\`*.unlayered.css\`) are available when cascade layers cannot be used.`,
      `- **Pre-paint theming and four independent axes:** Color scheme (\`data-theme="light" | "dark"\`), contrast (\`data-contrast="standard" | "high"\`), density (\`data-density="comfortable" | "compact"\`), and motion (\`data-motion="full" | "reduced" | "none"\`) compose independently. Inline \`THEME_INIT_SCRIPT\` from \`@boundui/ui/theme-script\` in \`<head>\` after \`<meta name="theme-color">\`. Its pinned SHA-256 CSP hash is \`${THEME_INIT_CSP_HASH}\`. Client hooks and setters live in \`@boundui/ui/theme\`.`,
      '- **Router links and RTL:** Pass `linkComponent` to `ThemeProvider` to integrate Next.js, React Router, or TanStack Router. Set `<html dir="rtl">` (or `<ThemeProvider dir="rtl">`) for RTL layouts; `Drawer` defaults to logical `side="end"` and portals inherit direction automatically.',
    ].join('\n'),
    '## Design tokens and breakpoints',
    [
      `- **Inventory:** ${TOKENS.length} W3C DTCG OKLCH tokens (${PROTECTED_COUNT} locked in \`protected\`, including ${MOTION_TOKEN_COUNT} motion tokens in \`motion.tokens.json\`, plus ${SCOPED_COUNT} customizable in \`scoped\`). Raw DTCG export: ${absoluteUrl('/tokens.dtcg.json')}.`,
      '- **Companion typefaces:** Default font tokens target Bound Type (`Bound Sans` and `Bound Mono`, plus `Bound Humanist Sans`, `Bound Humanist Serif`, and `Bound Humanist Mono` in the `/create/` Humanist and Editorial presets, https://boundtype.dev, SIL OFL 1.1: `0.00 px` bold reflow and dark-mode `GRAD` thinning) with `system-ui` and `ui-monospace` fallbacks; no font binaries are bundled in npm packages.',
      `- **Contrast verification:** ${PASSING_PAIRS} of ${MANIFEST.contrastPairs.length} WCAG 2.1 and APCA contrast pairs pass across Light, Dark, Light High Contrast, and Dark High Contrast themes, with every color verified inside sRGB.`,
      `- **Canonical viewport breakpoints:** \`sm: ${BREAKPOINTS.sm}\` (${bpPx(BREAKPOINT_REM_VALUES.sm)}px), \`md: ${BREAKPOINTS.md}\` (${bpPx(BREAKPOINT_REM_VALUES.md)}px), \`lg: ${BREAKPOINTS.lg}\` (${bpPx(BREAKPOINT_REM_VALUES.lg)}px), and \`xl: ${BREAKPOINTS.xl}\` (${bpPx(BREAKPOINT_REM_VALUES.xl)}px).`,
    ].join('\n'),
    `## Motion governance and ${MOTION_PROOF_COUNT} build-time guardrails`,
    [
      `All ${MOTION_TOKEN_COUNT} protected motion tokens compile to native CSS \`linear()\` springs (with monotonic \`cubic-bezier()\` fallbacks) and zero runtime animation JavaScript in \`@boundui/ui\`. Shipped springs: surface \`--bound-ease-spring\` (k=${surfaceSpring.stiffness}, c=${surfaceSpring.damping}, m=${surfaceSpring.mass}, settling=${surfaceSpring.settlingMs}ms) and snappy \`--bound-ease-spring-snappy\` (k=${snappySpring.stiffness}, c=${snappySpring.damping}, m=${snappySpring.mass}, settling=${snappySpring.settlingMs}ms). Interactive durations: fast ${BOUND_MOTION_DURATIONS.fast.fullMs}ms, base ${BOUND_MOTION_DURATIONS.base.fullMs}ms, slow ${BOUND_MOTION_DURATIONS.slow.fullMs}ms.`,
      '',
      `The build verifies ${MOTION_PROOF_COUNT} build-time motion guardrails from \`DEFAULT_MOTION_BOUNDS\`:`,
      '',
      '1. **Duration monotonicity:** `0 <= fast <= base <= slow` and `fast <= spring-snappy <= spring`.',
      '2. **Pairwise-distinct autofix durations:** Non-zero `fast`, `base`, and `slow` values must be distinct for deterministic lint autofix.',
      `3. **Settling ceiling and calm loader floors:** Interactive durations stay at or below ${DEFAULT_MOTION_BOUNDS.maxSettlingMs}ms; continuous loaders stay calm with spinner >= ${FULL_SPINNER_MIN_MS}ms and ambient >= ${FULL_AMBIENT_MIN_MS}ms.`,
      `4. **Spring damping floor:** Every spring enforces damping ratio \`zeta >= ${minZeta.toFixed(2)}\`, capping step-response overshoot at ${maxOvershootPct}%.`,
      `5. **Stagger cascade budget:** \`--bound-duration-stagger\` stays at or below ${DEFAULT_MOTION_BOUNDS.maxStaggerMs}ms and a ${cascadeItems}-item spring cascade completes within ${DEFAULT_MOTION_BOUNDS.maxCascadeMs}ms.`,
      `6. **Bounded spatial displacement:** \`distance-sm <= ${DEFAULT_MOTION_BOUNDS.maxDistanceSmPx}px\`, \`distance-md <= ${DEFAULT_MOTION_BOUNDS.maxDistanceMdPx}px\`, and \`${DEFAULT_MOTION_BOUNDS.minScaleEnter.toFixed(2)} <= scale-enter <= 1.0\`.`,
      '7. **Valid cubic-beziers:** Non-spring easings and spring fallbacks keep all four coordinates in `[0, 1]`.',
      `8. **Complete reduced and none mode collapse:** Every motion token defines explicit \`reduced\` and \`none\` values. In \`reduced\`, spatial travel and ambient loops collapse to zero, overlay crossfade stays at or below ${REDUCED_CROSSFADE_MAX_MS}ms (shipped ${BOUND_MOTION_DURATIONS.crossfade.reducedMs}ms), and spinners slow to at least ${REDUCED_SPINNER_MIN_MS}ms (shipped ${BOUND_MOTION_DURATIONS.spinner.reducedMs}ms). In \`none\`, every duration collapses to 0ms.`,
      '',
      'Customize springs and durations interactively at `/motion/`, download `motion.tokens.json`, and compile via `npx @boundui/cli tokens build --motion motion.tokens.json --out src/styles/bound-tokens` (optionally layered with `--theme bound.theme.json` from `/create/`; updates `tokensManifest` and `protectedTokenGlobs` in `bound-guard.config.json` automatically). For custom JS, WAAPI, or `motion/react` transitions, use `resolveMotionForElement` and `selectMotionTransition` from `@boundui/tokens/motion` (or `@boundui/tokens/motion-solver`).',
    ].join('\n'),
    `## Components (${CONTRACTS.length}) and excluded Base UI primitives (${EXCLUDED_PRIMITIVES.length})`,
    [
      `${CONTRACTS.length} locked single-tag components (${BASE_UI_COMPONENT_COUNT} wrapping ${BASE_UI_ENTRY_COUNT} Base UI ${BASE_UI_VERSION} primitives and ${NATIVE_COMPONENT_COUNT} semantic native HTML components). Every component omits \`className\` and \`style\` props and enforces accessible labels at compile time. Parent containers in \`@layer bound.app\` own layout, \`Table\` wraps \`@tanstack/react-table\`, optional \`DatePicker\` and \`DateRangePicker\` ship at \`@boundui/ui/date-picker\` with isolated CSS (\`@boundui/ui/date-picker/styles.css\`), and consumer apps add local governed components via \`npx @boundui/cli scaffold <Name>\` inside \`localComponentsDir\`.`,
      '',
      ...componentLines,
      '',
      `### Intentionally excluded Base UI primitives (${EXCLUDED_PRIMITIVES.length})`,
      '',
      ...excludedLines,
    ].join('\n'),
    `## Automatic code checks (${LINT_RULE_IDS.length} lint rules)`,
    [
      `\`@boundui/lint\` enforces all ${LINT_RULE_IDS.length} rules in ESLint 9 or 10 (TSX and Astro; ${LINT_RULE_IDS.length - 1} of ${LINT_RULE_IDS.length} default to \`error\`, while \`bound/no-primitive-duplication\` defaults to \`warn\` and escalates in \`agentStrictConfig\`) and ${STYLELINT_RULE_IDS.length} CSS rules in Stylelint 16 to 18 (${FIXABLE_STYLELINT_RULE_IDS.length} auto-fixable via \`stylelint --fix\`), powered by one shared engine in \`@boundui/lint/core\`. Configure overrides in \`bound-guard.config.json\`, adopt incrementally with \`@boundui/lint/baseline\`, and adapt AST migrations from the GitHub codemod template at ${SITE_CONFIG.repoUrl}/blob/main/scripts/codemods/migrate-v2.mjs.`,
      '',
      ...lintLines,
    ].join('\n'),
    '## Team rollout, trust tiers, and suppression guards',
    [
      '- **Incremental rollout:** baseline legacy violations with `@boundui/lint/baseline`, enable color checks and safe autofixes first, and use `agentStrictConfig` (`@boundui/lint/eslint`) so AI-edited files meet `error`-level rules immediately even while legacy directories stay on `warn`.',
      '- **Three action trust tiers:** (1) deterministic safe auto-fixes for exact near-matches (`eslint --fix`, `stylelint --fix`, MCP `fixedCode`), (2) suggestion-only diagnostics for distant colors, raw controls, layout, and reduced-motion decisions, and (3) human sign-off gates (`bound-hook` blocks unreviewed agent edits to `bound-guard.config.json`, paired with `.github/CODEOWNERS`, plus `ALLOW_PROTECTED_TOKEN_EDIT=1` / `approved-token-change` in a monorepo fork).',
      '- **Suppression guards:** use `requireBoundSuppressionReasonConfig` (`examples/eslint.agent.config.example.mjs`) and `auditBoundSuppressions` (`@boundui/lint/baseline`) to block blanket disables and require explicit `-- <reason>` waivers on `bound/*` rules.',
      '- **Static-lint boundary:** a hand-styled `<div>` card or `<span>` status pill built from valid `--bound-*` tokens passes basic CSS rules; pair `bound/no-primitive-duplication` with the 7 CI-compiled golden patterns in `examples/patterns/` and a pull-request check for duplicate primitives.',
    ].join('\n'),
    '## Local MCP server, edit hooks, and AGENTS.md',
    [
      '`@boundui/mcp` runs locally over stdio JSON-RPC with no network ports and strict workspace root containment. Run `npx @boundui/cli init --write` to write `.mcp.json` and `.claude/settings.json` with hoisted `node_modules` paths automatically. To register manually, run `node ./node_modules/@boundui/mcp/dist/bin.js --root .` (or use absolute paths with forward slashes on Windows for external clients).',
      '',
      '- `list_components`: Returns all governed components and excluded Base UI primitives.',
      "- `get_component_contract`: Returns full typed props, keyboard shortcuts, dos and don'ts, and usage code.",
      '- `search_tokens`: Searches registered tokens by query, tier, or category, attaching canonical breakpoints and active motion guardrails when relevant.',
      `- \`validate_snippet\`: Runs all ${LINT_RULE_IDS.length} lint rules on TSX or CSS up to 64 KB (2000ms timeout) and returns \`fixedCode\` for safe near-exact token fixes.`,
      '',
      `Claude Code \`PostToolUse\` hook (\`examples/claude-hooks.json\`) runs \`node ./node_modules/@boundui/lint/dist/hook-bin.js\` (\`bound-hook\`) across JS, TS, Astro, and CSS files, preferring \`eslint.agent.config.mjs\` or \`eslint.config.*\`, skipping gracefully when unconfigured, and blocking unreviewed agent edits to \`bound-guard.config.json\`. Drop-in starter instructions live at ${absoluteUrl('/agents.md')}, pointing to all 7 CI-verified golden patterns (${SITE_CONFIG.repoUrl}/tree/main/examples/patterns) and the standalone reference app (${SITE_CONFIG.repoUrl}/tree/main/examples/reference-saas).`,
    ].join('\n'),
    `[Full index (llms.txt)](${absoluteUrl('/llms.txt')})`,
  ]
    .join('\n\n')
    .concat('\n');
}

const DOCS_MARKDOWN = buildDocsMarkdown();

export const GET: APIRoute = () =>
  new Response(DOCS_MARKDOWN, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
