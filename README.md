# Bound UI

[![CI](https://github.com/agambon/bound-ui/actions/workflows/ci.yml/badge.svg)](https://github.com/agambon/bound-ui/actions/workflows/ci.yml)
[![npm @boundui/ui](https://img.shields.io/npm/v/@boundui/ui?label=%40boundui%2Fui)](https://www.npmjs.com/package/@boundui/ui)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Bound UI is a self-enforcing React 18.3 and 19 design system built on Base UI: effortless for humans, strict for machines. Acting like an API that lets teammates and AI coding tools build UI safely, its locked components handle accessibility, themes, RTL, and physics-checked motion out of the box while build proofs, lint rules, golden patterns, and a local MCP server catch drift before code review.

[Live Workbench & Docs](https://boundui.com) · [Theme Creator](https://boundui.com/create/) · [Components](https://boundui.com/components/) · [Benchmarks](https://boundui.com/benchmarks/) · [Reference SaaS App](examples/reference-saas/)

![Bound UI Theme Workbench showing neutral and OKLCH brand accent controls, four-theme WCAG contrast proofs, corner radius control, and live workspace preview](docs/workbench-preview.png)

```tsx
import { Button, Dialog, Field, Input } from '@boundui/ui';

export const InviteTeammate = ({ onInvite }: { onInvite: () => void }) => (
  <Dialog title="Invite a teammate" trigger="Invite" triggerVariant="secondary">
    <Field description="They get an email with a sign in link." required>
      <Input label="Work email" type="email" autoComplete="email" />
    </Field>
    <Button variant="primary" onClick={onInvite}>
      Send invite
    </Button>
  </Dialog>
);
```

Labels live on the control, so an unlabeled `Input` fails to compile. `required` may be set on the control or on an enclosing `Field`; `Field` adds description and error text, and there is no `className` or `style` prop to drift with.

### How layout and escape hatches work

- **Layout lives on parent containers:** style page grids, flex rows, gaps, and widths on wrapper elements in `@layer bound.app` using `--bound-*` tokens (or Tailwind layout utilities), rather than overriding primitive internals via `className`.
- **Product-specific components:** run `npx @boundui/cli scaffold MetricBanner` to create a governed local component and `.contract.json` in `src/components/governed` while keeping token and motion checks active.
- **One-off exceptions:** genuine exceptions use explicit reasoned waivers (`// eslint-disable-next-line bound/<rule> -- <reason>`, `/* physical: reason */`, `/* motion: reason */`) so every bypass is visible in code review.

## Get started (npm)

Works with **React 18.3 or 19** (Node `22+` for CLI and lint tooling).

### 1. Install packages

```sh
# Runtime components and verified CSS tokens
npm install @boundui/ui @boundui/tokens

# Optional (recommended): lint rules, local MCP server, CLI, and linters
npm install -D @boundui/lint @boundui/mcp @boundui/cli eslint stylelint
```

### 2. Import CSS and wrap your app in `ThemeProvider`

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@boundui/tokens/tokens.css';
import '@boundui/ui/base.css';
import '@boundui/ui/styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

```tsx
// src/App.tsx
import { Button, ThemeProvider } from '@boundui/ui';

export function App() {
  return (
    <ThemeProvider>
      <Button variant="primary">Save changes</Button>
    </ThemeProvider>
  );
}
```

- **CSS cascade and fonts:** `@boundui/tokens/tokens.css`, `@boundui/ui/base.css`, and `@boundui/ui/styles.css` declare a unified 6-layer cascade (see [`examples/app.css`](examples/app.css) for plain CSS). Tokens default to `'Overused Grotesk'` and `'JetBrains Mono'` with `system-ui` and `ui-monospace` fallbacks (no font files are bundled; load your own fonts or pick a stack in `/create/`).
- **Optional `DatePicker` subpath:** import `@boundui/ui/date-picker` and `@boundui/ui/date-picker/styles.css` (layered on top of `@boundui/ui/styles.css`) only where you need a calendar; apps without calendars pay zero bytes.
- **Pre-paint theme and motion bootstrapping:** inline `THEME_INIT_SCRIPT` from `@boundui/ui/theme-script` paired with `@boundui/ui/theme` hooks so Light, Dark, High Contrast, Compact, and Motion preferences apply before first paint.

### 3. Wire governance and AI tooling

```sh
npx @boundui/cli init          # dry run: previews every planned file change first
npx @boundui/cli init --write  # writes bound-guard.config.json, .mcp.json, .claude/settings.json, and AGENTS.md
```

`init` never overwrites existing linter configs. Instead, it prints ready-to-paste ESLint (9 or 10) and Stylelint (16 to 18) snippets (also under [`examples/`](examples/)) and configures `.mcp.json` and the Claude Code `PostToolUse` hook automatically.

### 4. Match your brand in 60 seconds

Open the [Create Theme Workbench](https://boundui.com/create/), compose your neutral palette, OKLCH or `#hex` brand accent, corner radius, typography, motion feel, and density across all four WCAG themes, download `bound.theme.json`, and compile verified tokens directly into your app:

```sh
npx @boundui/cli tokens build --theme bound.theme.json --out src/styles/bound-tokens

# Optional: layer a custom motion.tokens.json exported from boundui.com/motion/
npx @boundui/cli tokens build --theme bound.theme.json --motion motion.tokens.json --out src/styles/bound-tokens
```

Then swap `@boundui/tokens/tokens.css` for `./styles/bound-tokens/tokens.css` (and `./styles/bound-tokens/tokens.tailwind.css` if using Tailwind CSS v4). `tokens build` automatically registers the output in `protectedTokenGlobs` and points `tokensManifest` in `bound-guard.config.json` at `./src/styles/bound-tokens/tokens.manifest.json` so lint autofixes and MCP `search_tokens` match your custom palette (pass `--no-config-update` to manage `bound-guard.config.json` manually).

The build automatically proves all 388 contrast pairs across Light, Dark, Light High Contrast, and Dark High Contrast plus all 8 motion proofs, failing fast if anything violates WCAG 2, APCA perceptual contrast, sRGB gamut, or spring physics bounds.

## Integrations and next steps

### Tailwind CSS v4

Keep Tailwind for layout utilities (`flex`, `grid`, `gap-4`) while letting Bound UI govern tokens and primitives. Import `@boundui/tokens/tokens.tailwind.css` inside your Tailwind CSS entry after `@import 'tailwindcss';` and `@boundui/tokens/tokens.css`:

```css
/* src/index.css */
@layer reset, theme, base, bound, components, utilities;
@import 'tailwindcss';
@import '@boundui/tokens/tokens.css';
@import '@boundui/tokens/tokens.tailwind.css';
@import '@boundui/ui/base.css';
@import '@boundui/ui/styles.css';
```

`@boundui/lint/eslint` inspects Tailwind class lists (including `clsx`, `cn`, and `cva`) and flags raw palette colors (`bg-blue-500`), off-scale spacing, `2xl:`, `h-screen`, and physical `ml-`/`pr-`. See [`examples/tailwind-v4.css`](examples/tailwind-v4.css) for the standalone inline `@theme` breakpoint and motion template.

### Client-side routing

Pass a `linkComponent` adapter to `ThemeProvider` so `Link`, `LinkButton`, `Breadcrumbs`, and `Pagination` use your router for relative routes while keeping native anchors for `external`, `mailto:`, `tel:`, and `https://` URLs. In React Server Components frameworks such as Next.js App Router, define the adapter in a `'use client'` module:

```tsx
'use client';
import type { ReactNode } from 'react';
import NextLink from 'next/link';
import { ThemeProvider, type BoundLinkRenderProps } from '@boundui/ui';

function AppLink({ href, className, children, ...rest }: BoundLinkRenderProps) {
  return (
    <NextLink href={href} className={className} {...rest}>
      {children}
    </NextLink>
  );
}

export const Providers = ({ children }: { children: ReactNode }) => (
  <ThemeProvider linkComponent={AppLink}>{children}</ThemeProvider>
);
```

### Full working reference app

See [`examples/reference-saas/`](examples/reference-saas/) for a standalone multi-page B2B SaaS application built with the six `@boundui/*` packages (client-side routing, governed `--bound-chart-1..6` charts, sortable table, `react-hook-form` + `zod`, `FileUpload`, `DatePicker`, and a scaffolded local component).

### Using Bound UI without React

Only `@boundui/ui` and the JSX rules in `@boundui/lint/eslint` require React 18.3 or 19. `@boundui/tokens` (OKLCH CSS variables, contrast and motion proofs, W3C DTCG standard token JSON, and `@boundui/tokens/motion` DOM helpers), `@boundui/lint/stylelint` (`13` CSS rules and safe autofix; add `postcss-html` to lint `.astro`, `.vue`, and `.svelte` files), and `@boundui/mcp` token/CSS checks have zero React dependency.

## Packages

Six coordinated packages ship on npm under `@boundui/*`:

| Package                                                                  | Workspace            | Role                                                                                                                                               |
| ------------------------------------------------------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@boundui/tokens`](https://www.npmjs.com/package/@boundui/tokens)       | `packages/tokens`    | OKLCH and motion tokens, CSS/Tailwind outputs, contrast and motion build proofs, `/theme-recipe`, `/motion`, and `/motion-solver`                  |
| [`@boundui/contracts`](https://www.npmjs.com/package/@boundui/contracts) | `packages/contracts` | Typed component contracts, dependency-free `/literals`, Zod `/schemas`, Markdown mirrors, and `llms.txt`                                           |
| [`@boundui/ui`](https://www.npmjs.com/package/@boundui/ui)               | `packages/ui`        | Locked components for React 18.3 and 19 (`@boundui/ui` + optional `@boundui/ui/date-picker`), `base.css`, pre-paint theming, RTL, and router links |
| [`@boundui/lint`](https://www.npmjs.com/package/@boundui/lint)           | `packages/lint`      | Shared browser-safe rule engine powering ESLint 9/10, Stylelint 16 to 18, legacy baselines, config loader, and cross-platform `bound-hook`         |
| [`@boundui/mcp`](https://www.npmjs.com/package/@boundui/mcp)             | `packages/mcp`       | Local stdio MCP server exposing component contracts (including local contracts), tokens, breakpoints, motion guardrails, and snippet validation    |
| [`@boundui/cli`](https://www.npmjs.com/package/@boundui/cli)             | `packages/cli`       | Consumer CLI (`init`, `tokens build --theme <file> [--motion <file>]`, `scaffold`, `hook`)                                                         |

`apps/web` (`@boundui/web`, private) is the static Astro 7 and React 19 workbench deployed to [boundui.com](https://boundui.com).

## What is in the box

- **43 locked React components (`@boundui/ui`):** `31` built on Base UI 1.9.0 and `12` native HTML components (42 core + optional `@boundui/ui/date-picker` subpath), no `className` or `style` props, zero-JS CSS choreography, `44px` coarse touch targets, `16px` mobile inputs, RTL mirroring, typed contracts, Markdown mirrors, and `10` documented exclusions in `EXCLUDED_PRIMITIVES` (measured Vite shipped JS gzip including React + Base UI: `71.7 kB` Button route, `121.6 kB` 10-component route).
- **197 OKLCH and motion tokens, 388 contrast pairs, and 8 motion proofs:** `159` protected build-proved tokens (including `19` motion tokens and `6` categorical `--bound-chart-1..6` tokens) and `38` customizable scoped tokens compiled by Style Dictionary 5 to layered, unlayered, and Tailwind CSS plus W3C DTCG standard token JSON.
- **16 lint rules and local AI tooling:** one browser-safe engine powers ESLint 9 or 10 (`15` error-level rules plus advisory `bound/no-primitive-duplication`, escalated to `error` in `agentStrictConfig`), Stylelint 16 to 18 (`13` CSS rules, `5` with safe autofix), a legacy baseline ratchet, the local stdio MCP server, `@boundui/cli`, and the browser Code Checker.
- **53 static pages:** Overview, OKLCH token workbench, `/motion/` studio, composable `/create/` Theme Workbench (six token axes plus nine starter presets), Code Checker, Component catalog and `43` component pages, `/benchmarks/` agent benchmark results, docs, privacy, 404, and machine-readable `/contracts/<id>.md`, `/llms.txt`, and `/agents.md`.

[`DESIGN.md`](DESIGN.md) holds the full visual, token, spring solver, cascade, RTL, theming, and accessibility contract.

## Agent evaluation benchmark

A controlled three-setup benchmark across `16` enterprise B2B UI tasks (`48` generated screens on `claude-sonnet-5-5`, `--effort low`) compares plain React and CSS guidelines, pre-loaded Bound UI `tokens.css` plus written prose, and locked `@boundui/ui` primitives with live `@boundui/mcp` contracts and automated TypeScript/`@boundui/lint` checks (`11/16` clean on the first try, `5/16` fixed in `1` automated pass; scored against the 15 rules active when the benchmark ran, where general CSS bugs are a subset of total lint issues). Full results and methodology are published at [boundui.com/benchmarks/](https://boundui.com/benchmarks/) and reproducible from [`benchmarks/agent-evals/`](benchmarks/agent-evals/README.md).

| Setup (16 B2B UI tasks each)                      | Rendered | General CSS bugs | Total lint issues (15 rules) | WCAG errors | Mobile `< 44px` taps | Avg lines (CSS) | Avg time |
| ------------------------------------------------- | -------: | ---------------: | ---------------------------: | ----------: | -------------------: | --------------: | -------: |
| 1. Plain React + CSS (`unprimed`)                 |  `16/16` |          `2,493` |                      `2,610` |         `5` |                  `6` |   `871` (`541`) |  `80.4s` |
| 2. CSS tokens + style guide (`baseline`)          |  `16/16` |             `20` |                        `121` |         `0` |                 `14` |   `763` (`445`) |  `72.3s` |
| 3. Bound UI + MCP + auto-check (`bound-governed`) |  `16/16` |              `0` |                          `0` |         `0` |                  `0` |    `213` (`60`) |  `29.6s` |

## Motion governance and `/motion/` studio

Bound UI governs motion at build time with zero runtime animation JS in `@boundui/ui`:

- **Analytical CSS `linear()` springs:** `packages/tokens/src/protected/motion.tokens.json` defines `19` motion tokens, including `--bound-ease-spring` (`330ms`, `6.01%` overshoot) and `--bound-ease-spring-snappy` (`280ms`, `6.43%` overshoot), compiled with monotonic `cubic-bezier()` fallbacks and locked spring durations (solver specs live in [`DESIGN.md`](DESIGN.md)).
- **Three motion modes:** `data-motion="full" | "reduced" | "none"` works globally (`bound-motion` in `localStorage` persists `full` or `reduced`, alongside OS `prefers-reduced-motion: reduce`; `none` is set explicitly via `<ThemeProvider motion="none">` or `<html data-motion="none">`) and on scoped `<ThemeProvider motion="...">` subtrees, collapsing spatial travel and ambient loops in `reduced` while keeping a `100ms` overlay crossfade and calm `2000ms` spinner, or forcing strict `0ms` everywhere in `none`.
- **Interactive `/motion/` studio:** switch feel presets (`Crisp`, `Snappy`, `Calm`, `Lively`, `Editorial`, `Expressive`, or `Too bouncy`), tune overlays, controls, panels, and loaders live on portaled `@boundui/ui` components, check guardrails with one-click fixes, and export `motion.tokens.json` for `npx @boundui/cli tokens build --motion motion.tokens.json`.
- **JS, WAAPI, and `motion/react` interop:** `@boundui/tokens/motion` exports spring/duration specs, `resolveMotionForElement(el)`, and `selectMotionTransition(spring, el)` for custom JS or drag gestures, while ESLint and Stylelint govern motion across CSS, Tailwind, WAAPI, `<motion.*>`, smooth scrolling, View Transitions, and SVG SMIL.

## AI coding tools (MCP and AGENTS.md)

`@boundui/mcp` is a local MCP server over stdio with zero network ports. Running `npx @boundui/cli init --write` creates `.mcp.json`, `.claude/settings.json`, and a fenced Bound UI section in `AGENTS.md` automatically. To configure an MCP client manually in an npm project:

```json
{
  "mcpServers": {
    "bound": {
      "command": "node",
      "args": ["./node_modules/@boundui/mcp/dist/bin.js", "--root", "."]
    }
  }
}
```

For a client configured outside the project directory (or inside a cloned Bound UI monorepo), pass absolute paths with forward slashes on Windows (for example `C:/projects/my-app/node_modules/@boundui/mcp/dist/bin.js` and `--root C:/projects/my-app`).

| Tool                     | Returns                                                                                                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_components`        | Every governed component with its id, name, group, Base UI primitive, and summary (filterable by query), plus all 10 excluded Base UI primitives and what to use instead                                                                                                                                      |
| `get_component_contract` | Props, keyboard map, dos and don'ts, and a usage example for one component                                                                                                                                                                                                                                    |
| `search_tokens`          | Tokens by text, tier, and category, up to 50 per call; querying `"breakpoint"` (or `"media"`, `"responsive"`, `"screen"`) also returns the four canonical rem breakpoints (`sm` to `xl`), and any result containing motion tokens attaches `motionSummary` with active house bounds and reduced-motion policy |
| `validate_snippet`       | Diagnostics for all 16 rules on TSX or CSS up to 64 KB (honoring `bound-guard.config.json` `rules`), plus `fixedCode` with safe near-exact token fixes applied and what remains                                                                                                                               |

[`examples/AGENTS.md`](examples/AGENTS.md) (also served at [boundui.com/agents.md](https://boundui.com/agents.md)) is a compact starter pointing to `7` CI-verified golden patterns under [`examples/patterns/`](examples/patterns/) plus [`examples/reference-saas/`](examples/reference-saas/). Pair it with [`examples/eslint.agent.config.example.mjs`](examples/eslint.agent.config.example.mjs) (`agentStrictConfig` + suppression-reason enforcement) and [`examples/claude-hooks.json`](examples/claude-hooks.json) (`PostToolUse` hook). The full machine index is [boundui.com/llms.txt](https://boundui.com/llms.txt).

## Configuration (`bound-guard.config.json`)

`bound-guard.config.json` at your project root tells the lint plugins and MCP server where your tokens, contracts, and governed files live. `loadBoundGuardConfig` from `@boundui/lint/config` validates it strictly; unknown keys fail validation so a typo can never silently disable governance.

| Key                         | Purpose                                                                                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `$schema`                   | Path to `bound-guard.schema.json` for editor validation and autocomplete                                                                                                                                                 |
| `schemaVersion`             | Always `1`                                                                                                                                                                                                               |
| `tokenPrefix`               | Prefix of every design token, `--bound-`                                                                                                                                                                                 |
| `tokensManifest`            | Built token manifest (`@boundui/tokens/manifest` or your compiled custom output)                                                                                                                                         |
| `contractsManifest`         | Built component contracts (`@boundui/contracts/contracts.json`)                                                                                                                                                          |
| `protectedTokenGlobs`       | The only files allowed to define protected tokens                                                                                                                                                                        |
| `governedAppGlobs`          | App files checked by the 16 ESLint rules (for example `src/**/*.{ts,tsx}`)                                                                                                                                               |
| `localComponentsDir`        | Optional folder for scaffolded product-specific components (default `src/components/governed`)                                                                                                                           |
| `localContractsDir`         | Optional folder for local `.contract.json` files when stored separately from `localComponentsDir`                                                                                                                        |
| `componentMap`              | Per-tag overrides or `false` opt-outs merged over the 10 contract-derived defaults (`button`, `input`, `textarea`, `select`, `dialog`, `fieldset`, `details`, `hr`, `progress`, `table`); leave `{}` to use all defaults |
| `rules`                     | Optional per-rule severity overrides (`off`, `warn`, or `error`) for any of the 16 `bound/*` rules, applied by `recommendedConfig`, `recommendedStylelintRules`, and MCP `validate_snippet`                              |
| `enforceTailwindPaletteBan` | Optional boolean controlling whether raw Tailwind palette classes (such as `bg-blue-500`) are flagged                                                                                                                    |
| `fixScales`                 | Optional boolean controlling whether near-exact spacing, radius, and font-weight autofixes are enabled                                                                                                                   |

## Rolling out to a team

Adopt incrementally without turning the design system into a human bottleneck:

1. **Baseline first:** record existing legacy violations with `@boundui/lint/baseline` so old files never block unrelated pull requests while new drift fails CI.
2. **Enforce color and safe autofix before stricter rules:** turn on `bound/no-hardcoded-color` and `eslint --fix` / `stylelint --fix` first, then tighten spacing, motion, and RTL once your token set covers every screen.
3. **Hold agents to the target bar early:** use `agentStrictConfig` and `requireBoundSuppressionReasonConfig` from `@boundui/lint/eslint` (`examples/eslint.agent.config.example.mjs`) so AI-edited files meet `error`-level rules immediately and cannot silently drop unexplained `eslint-disable` comments.
4. **Know the static-lint boundary:** static linting catches tokens, props, raw controls, motion, and ARIA-role or pill-span duplication (`bound/no-primitive-duplication`), while hand-styled `<div>` cards built from valid `--bound-*` tokens still require review. Point agents at `examples/patterns/` and add one pull-request review check: _"Does any new file duplicate a primitive in `@boundui/ui`?"_ See [`boundui.com/docs/#rollout`](https://boundui.com/docs/#rollout) for action trust tiers and waiver auditing.

## Forking or developing this repository

You do not need to move your product into this Astro repository to use Bound UI. If you want to fork and own the monorepo (or contribute to Bound UI directly), Node `22.23.4` or later is required (see `.nvmrc`):

```sh
npm ci
npm run build       # builds all 6 packages, apps/web/dist, and .htaccess
npm run dev         # builds packages, then starts the Astro workbench dev server
npm run ci:check    # format, typecheck, ESLint, Stylelint, Vitest, hygiene
npm run test:e2e    # Playwright E2E across Chromium, Firefox, and WebKit (run after npm run build)
```

Before deploying a forked docs site, update `.github/CODEOWNERS` and set `PRODUCTION_HOST`, `author`, and `repoUrl` in `site.config.ts` (analytics, newsletter, and Cloudflare Web Analytics default to off; see [`docs/DEPLOY.md`](docs/DEPLOY.md)). You can also vendor `packages/*` and `bound-guard.config.json` into an existing monorepo `workspaces` and drop `apps/web/`.

### Example migration codemod

```sh
node scripts/codemods/migrate-v2.mjs src            # dry run: reports what would change
node scripts/codemods/migrate-v2.mjs --write src    # applies the edits
```

`scripts/codemods/migrate-v2.mjs` is a working AST migration template for rolling out breaking API changes in a fork. As its worked example, it renames `<Button intent>` to `<Button variant>` (`danger` becomes `destructive`) and turns `<Dialog confirmDestructive>` into `<AlertDialog>`, preserving formatting via range edits. It exits `0` when every rewrite applied, `2` when some call sites need manual edits, and `1` for a usage or parse error.

### Repository scripts

| Script                               | Purpose                                                                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/build-htaccess.mjs`         | Writes `apps/web/dist/.htaccess`: CSP hashes, security headers, caching, and canonical redirects for a real HTTPS origin                                                                                                                 |
| `scripts/check-hygiene.mjs`          | Flags stray dashes in prose, local machine paths, lockfile entries that would break a Linux install, and doc count parity                                                                                                                |
| `scripts/check-protected-tokens.mjs` | Fails when a branch changes protected token sources, unless `ALLOW_PROTECTED_TOKEN_EDIT=1` (or the `approved-token-change` PR label in CI) records the acknowledgment (pair with `.github/CODEOWNERS` branch protection for enforcement) |
| `scripts/release.mjs`                | Production build with a real origin, then origin parity, `.htaccess`, and `ci:check` verification                                                                                                                                        |
| `scripts/smoke-live.mjs`             | Read-only post-deploy checks of redirects, status codes, content types, and security headers                                                                                                                                             |
| `scripts/tarball-consumer-smoke.mjs` | Packs all 6 packages and verifies clean installs, CLI init/build/scaffold, hooks, MCP, React 18.3 SSR, and `examples/reference-saas`                                                                                                     |
| `scripts/apply-brand-accent.mjs`     | Legacy monorepo helper that merges `brand-accent.json` into protected semantic token files (for new themes, prefer `/create/` + `npx @boundui/cli tokens build --theme bound.theme.json`)                                                |
| `scripts/codemods/migrate-v2.mjs`    | Example migration codemod template                                                                                                                                                                                                       |

Hosting, npm OIDC releases, and Google Analytics 4 settings live in [`docs/DEPLOY.md`](docs/DEPLOY.md). Contributor guidance for AI agents inside this checkout lives in [`AGENTS.md`](AGENTS.md).

## Third-party assets

- [Overused Grotesk](https://github.com/RandomMaerks/Overused-Grotesk) by RandomMaerks, SIL Open Font License 1.1 ([license](apps/web/public/fonts/LICENSE-OverusedGrotesk.txt))
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1 ([license](apps/web/public/fonts/LICENSE-JetBrainsMono.txt))
- [Phosphor Icons](https://github.com/phosphor-icons/core) through `@iconify-json/ph`, MIT
- [Base UI](https://github.com/mui/base-ui) (`@base-ui/react`), MIT

## License

[MIT](LICENSE) © 2026 Fort Whimsy LLC
