# Bound UI

[![CI](https://github.com/agambon/bound-ui/actions/workflows/ci.yml/badge.svg)](https://github.com/agambon/bound-ui/actions/workflows/ci.yml)

Bound UI is a forkable, self-enforcing React 19 design system built on Base UI: effortless for humans, strict for machines. Acting like an API that lets teammates and AI coding tools build UI safely, its locked components handle accessibility, themes, RTL, and physics-checked motion out of the box while build proofs, lint rules, golden patterns, and a local MCP server catch drift before code review.

Live workbench and docs: [boundui.com](https://boundui.com)

![Bound UI token workbench showing OKLCH swatches, contrast ledger, and token inspector](docs/workbench-preview.png)

```tsx
import { Button, Dialog, Field, Input } from '@bound/ui';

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

## Quickstart

Requires Node `22.23.4` or later (see `.nvmrc`).

```sh
npm ci
npm run build       # packages, the static site, then apps/web/dist/.htaccess
npm run dev         # packages, then the Astro dev server
npm run ci:check    # format, typecheck, ESLint and Stylelint, Vitest, hygiene
```

Run `npm run test:e2e` after `npm run build` for Playwright across Chromium, Firefox, and WebKit against `apps/web/dist` (with `REQUIRE_DIST=1` or in CI, `ci:check` fails if `apps/web/dist` is missing). Before deploying a fork, update `PRODUCTION_HOST` in `site.config.ts` and see [`docs/DEPLOY.md`](docs/DEPLOY.md).

## What is in the box

- **39 locked React components (`@bound/ui`):** `29` built on Base UI 1.9.0 and `10` native HTML components with no `className` or `style` props, zero-JS CSS choreography, typed contracts, Markdown mirrors, and `10` documented exclusions in `EXCLUDED_PRIMITIVES`.
- **Theming, RTL, and mobile ergonomics:** opt-in `@bound/ui/base.css`, pre-paint theme and motion bootstrapping across independent `data-theme`, `data-contrast`, `data-density`, and `data-motion` axes, scoped portal propagation, router `linkComponent` support, RTL mirroring, `44px` coarse touch targets, and `16px` mobile inputs.
- **191 OKLCH and motion tokens, 316 contrast pairs, and 8 motion proofs:** `153` protected tokens (including `19` motion tokens) and `38` customizable scoped tokens compiled by Style Dictionary 5 with automatic WCAG 2, APCA, sRGB gamut, and motion proof gates.
- **15 lint rules and local AI tooling:** one browser-safe engine powers ESLint 10, Stylelint 18 (`13` CSS rules with safe token autofix), a legacy baseline ratchet, the local stdio MCP server, and the browser Code Checker.
- **49 static pages:** Overview, OKLCH token workbench with Brand Accent Playground, `/motion/` studio, Code Checker, Component catalog and `39` component pages, dedicated `/demo/` workspace (demonstrating nine token-only example brands), `/evals/` agent benchmark results, docs, privacy, 404, and machine-readable `/contracts/<id>.md`, `/llms.txt`, and `/agents.md`.

[`DESIGN.md`](DESIGN.md) holds the full visual, token, spring solver, cascade, RTL, theming, and accessibility contract.

## Motion governance and `/motion/` workbench

Bound UI governs motion at build time with zero runtime animation JS in `@bound/ui`:

- **Analytical CSS `linear()` springs:** `packages/tokens/src/protected/motion.tokens.json` defines `19` motion tokens, including `--bound-ease-spring` (`330ms`, `6.01%` overshoot) and `--bound-ease-spring-snappy` (`280ms`, `6.43%` overshoot), compiled with monotonic `cubic-bezier()` fallbacks and `bound.springDurationOf` build locks (solver specs live in [`DESIGN.md`](DESIGN.md)).
- **Three motion modes:** `data-motion="full" | "reduced" | "none"` works globally (`bound-motion` and OS `prefers-reduced-motion: reduce`) and on scoped `<ThemeProvider motion="...">` subtrees, collapsing spatial travel and ambient loops in `reduced` while keeping a `100ms` overlay crossfade and calm `2000ms` spinner, or forcing strict `0ms` everywhere in `none`.
- **Interactive `/motion/` workbench:** switch system presets (`Crisp`, `Snappy`, `Calm`, `Lively`, `Editorial`, `Expressive`, or `Too bouncy`), tune overlays, controls, panels, and loaders live on real portaled `@bound/ui` components, check guardrails with one-click fixes, and export a drop-in `motion.tokens.json` or CSS and JS/WAAPI configs.
- **JS, WAAPI, and `motion/react` interop and linting:** `@bound/tokens/motion` exports spring/duration specs, `resolveMotionForElement(el)`, and `selectMotionTransition(spring, el)` for custom JS or velocity-preserving drag gestures, while ESLint and Stylelint enforce governed motion across CSS, Tailwind, WAAPI, `<motion.*>`, smooth scrolling, View Transitions, and SVG SMIL.

## Adopting in five minutes

The `@bound/*` packages are private workspace packages inside this monorepo, designed to be forked and owned directly inside your product repository rather than installed as a black-box npm dependency:

1. **Fork or clone** this repository and install dependencies with `npm ci` (Node `22.23.4` or later).
2. **Swap in your brand tokens:** preview your palette in the Brand Accent Playground on the [Tokens page](https://boundui.com/tokens/), download `brand-accent.json`, and apply it to the four protected semantic theme files with `node scripts/apply-brand-accent.mjs brand-accent.json` (or edit `packages/tokens/src/protected/` and `packages/tokens/src/scoped/` directly; see `ALLOW_PROTECTED_TOKEN_EDIT=1` below).
3. **Rebuild and prove contrast and motion** with `npm run build`. Style Dictionary emits fresh CSS (with the unified 6-layer order prepended) and manifests, and fails automatically if any of the 316 contrast pairs falls below WCAG or APCA floors or any of the 8 motion proofs fails.
4. **Update fork ownership and site identity:** update `.github/CODEOWNERS` to your team and set `PRODUCTION_HOST`, `author`, and `repoUrl` in `site.config.ts` if you deploy the docs site. Analytics (`PUBLIC_GA4_ID`), footer newsletter (`PUBLIC_NEWSLETTER_ENDPOINT`), and Cloudflare Web Analytics (`PUBLIC_CLOUDFLARE_INSIGHTS`) default to off so forks ship zero third-party tracking out of the box (copy `apps/web/.env.example` to gitignored `apps/web/.env.local` to opt in).
5. **Wire CSS layers and pre-paint theming:** start from `examples/app.css` (or `examples/tailwind-v4.css`), import `@bound/ui/base.css` for Bound UI's base defaults, and inline `THEME_INIT_SCRIPT` from `@bound/ui/theme-script` paired with `@bound/ui/theme` color scheme, contrast, density, and motion hooks.
6. **Enable ESLint and Stylelint:** copy the ESLint and Stylelint starter configs from [`examples/`](examples/) beside `bound-guard.config.json` to enforce all `15` lint rules locally and in CI.
7. **Connect AI tooling:** drop `examples/AGENTS.md` into your repository and point Cursor, Claude Code, or another MCP client at `packages/mcp/dist/bin.js`.
8. **Connect your router (optional):** pass a `linkComponent` adapter to `ThemeProvider` so `Link`, `LinkButton`, `Breadcrumbs`, and `Pagination` use client-side navigation for relative routes while automatically rendering native anchors for `external`, `mailto:`, `tel:`, and `https://` URLs. In React Server Components frameworks such as Next.js App Router, define the adapter in a Client Component module (`'use client'`):

```tsx
'use client';
// app/providers.tsx
import NextLink from 'next/link';
import { ThemeProvider, type BoundLinkRenderProps } from '@bound/ui';

function AppLink({ href, className, children, ...rest }: BoundLinkRenderProps) {
  return (
    <NextLink href={href} className={className} {...rest}>
      {children}
    </NextLink>
  );
}

export const Providers = ({ children }: { children: React.ReactNode }) => (
  <ThemeProvider linkComponent={AppLink}>{children}</ThemeProvider>
);
```

### Adopting into an existing repository

You do not have to move your product into this Astro repository. `apps/web/` stays here as the live proof that `@bound/lint` governs a real frontend at `error` level, and as a ready-made internal docs portal if you want one. To adopt Bound UI inside an existing monorepo:

1. **Copy `packages/*` and `bound-guard.config.json`** into your existing repository's `workspaces` (or publish `@bound/tokens`, `@bound/contracts`, `@bound/ui`, `@bound/lint`, and `@bound/mcp` to your private registry) and drop `apps/web/`.
2. **Swap neutrals, radii, and fonts alongside your accent:** beyond the Brand Accent Playground, neutral hue and warmth, corner radii, and font families live in `packages/tokens/src/protected/primitives.tokens.json`, and per-component radii live in `packages/tokens/src/scoped/components.tokens.json`. Export `tokens.dtcg.json` from `npm run build` to keep Figma Variables or Tokens Studio synced to the verified code source of truth.
3. **Know the runtime vs. framework boundary:** `@bound/tokens` and `@bound/contracts` are framework-agnostic ESM and CSS packages, `@bound/ui` targets React 19, and Node `22.23.4+`, ESLint 10, Stylelint 18, and Astro 7 apply to this repository's lint and docs toolchain.
4. **Use the governance layer without React:** Only `@bound/ui` and the JSX rules in `@bound/lint/eslint` require React 19. `@bound/tokens` (OKLCH CSS variables, contrast and motion proofs, W3C DTCG JSON, `@bound/tokens/motion` DOM helpers), `@bound/lint/stylelint` (all `13` PostCSS rules and autofix across `.css`, `.astro`, `.vue`, and `.svelte`), `THEME_INIT_SCRIPT`, `base.css`, and `@bound/mcp` token/CSS checks have zero React dependency. Astro sites can pair CSS governance with `@bound/ui` islands; Vue, Svelte, PHP, and vanilla HTML apps can drop `@bound/ui` and pair `@bound/tokens` + Stylelint with their own primitives.
5. **Extend cleanly:** build one-off product layouts in `@layer bound.app` using `--bound-*` tokens (with parent flex/grid containers owning layout instead of `className` on primitives), and promote repeating patterns into `@bound/ui` with a matching contract in `packages/contracts/src/data/components/`. See `/docs/#governance-boundaries` for details.

## Configuration

`bound-guard.config.json` at the workspace root tells the lint plugins and the MCP server where everything is. `loadBoundGuardConfig` from `@bound/lint/config` validates it and turns it into plugin options; see [`examples/`](examples/) for ready ESLint and Stylelint configs.

| Key                   | Purpose                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `$schema`             | `./packages/contracts/dist/bound-guard.schema.json`, so editors validate and autocomplete                                                                                                                                |
| `schemaVersion`       | Always `1`                                                                                                                                                                                                               |
| `tokenPrefix`         | Prefix of every design token, `--bound-`                                                                                                                                                                                 |
| `tokensManifest`      | Built token manifest the rules and MCP tools read                                                                                                                                                                        |
| `contractsManifest`   | Built component contracts the MCP tools serve                                                                                                                                                                            |
| `protectedTokenGlobs` | The only files allowed to define protected tokens                                                                                                                                                                        |
| `governedAppGlobs`    | Files the 15 ESLint rules check; here every `.ts`, `.tsx`, and `.astro` file in `apps/web/src`                                                                                                                           |
| `componentMap`        | Per-tag overrides or `false` opt-outs merged over the 10 contract-derived defaults (`button`, `input`, `textarea`, `select`, `dialog`, `fieldset`, `details`, `hr`, `progress`, `table`); leave `{}` to use all defaults |
| `rules`               | Optional per-rule severity overrides (`off`, `warn`, or `error`) for any of the 15 `bound/*` rules, applied by `recommendedConfig`, `recommendedStylelintRules`, and MCP `validate_snippet`                              |

Unknown keys fail validation, so a typo can never silently turn governance off.

## AI coding tools (MCP and AGENTS.md)

`@bound/mcp` is a local MCP server: it talks JSON-RPC over stdio and opens no network ports. Inside this checkout, the root `.mcp.json` registers it, so tools that read a project `.mcp.json`, such as Claude Code, offer to start it after `npm run build`. On initialization, `BOUND_MCP_INSTRUCTIONS` guides assistants to look up component contracts, use semantic spacing roles, canonical breakpoints, and governed motion tokens, and validate snippets before presenting them.

For a client configured elsewhere, use absolute paths. `--root` is a built Bound UI workspace containing `bound-guard.config.json` and the manifests it names:

```json
{
  "mcpServers": {
    "bound": {
      "command": "node",
      "args": ["/path/to/bound-ui/packages/mcp/dist/bin.js", "--root", "/path/to/bound-ui"]
    }
  }
}
```

On Windows, write the paths with forward slashes, such as `C:/projects/bound-ui/packages/mcp/dist/bin.js`.

| Tool                     | Returns                                                                                                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_components`        | Every governed component with its id, name, group, Base UI primitive, and summary (filterable by query), plus all 10 excluded Base UI primitives and what to use instead                                                                                                                                      |
| `get_component_contract` | Props, keyboard map, dos and don'ts, and a usage example for one component                                                                                                                                                                                                                                    |
| `search_tokens`          | Tokens by text, tier, and category, up to 50 per call; querying `"breakpoint"` (or `"media"`, `"responsive"`, `"screen"`) also returns the four canonical rem breakpoints (`sm` to `xl`), and any result containing motion tokens attaches `motionSummary` with active house bounds and reduced-motion policy |
| `validate_snippet`       | Diagnostics for all 15 rules on TSX or CSS up to 64 KB (honoring `bound-guard.config.json` `rules`), plus `fixedCode` with safe near-exact token fixes applied and what remains                                                                                                                               |

[`AGENTS.md`](AGENTS.md) guides agents working in this repository, and [`examples/AGENTS.md`](examples/AGENTS.md) (also served at [boundui.com/agents.md](https://boundui.com/agents.md)) is a compact starter pointing to four CI-verified golden patterns under [`examples/patterns/`](examples/patterns/). Pair it with [`examples/eslint.agent.config.example.mjs`](examples/eslint.agent.config.example.mjs) (strict agent rules plus suppression-reason enforcement) and [`examples/claude-hooks.json`](examples/claude-hooks.json) (a `PostToolUse` hook that lints edited files in the agent's immediate loop). The full agent index is [boundui.com/llms.txt](https://boundui.com/llms.txt).

## Agent evaluation benchmark

A controlled four-arm benchmark across `16` enterprise B2B UI tasks (`64` rendered screens on `claude-sonnet-5-5`, `--effort low`) measures how coding agents behave under four conditions: plain React and CSS guidelines, pre-loaded Bound UI `tokens.css` plus written prose, locked `@bound/ui` primitives with read-only `@bound/mcp` contracts (Pass 1), and the full governed loop with TypeScript and `@bound/lint` repair (`<= 1` repair pass). Full results and methodology are published at [boundui.com/evals/](https://boundui.com/evals/) and reproducible from [`benchmarks/agent-evals/`](benchmarks/agent-evals/README.md).

| Condition (16 B2B UI tasks each)              | Mounted | Universal drift | All 15 lint rules | axe-core (3 themes) | Mobile `< 44px` taps | Avg lines (CSS) | Avg time |
| --------------------------------------------- | ------: | --------------: | ----------------: | ------------------: | -------------------: | --------------: | -------: |
| Plain React + CSS (`unprimed`)                | `16/16` |         `2,493` |           `2,610` |                 `5` |                  `6` |   `871` (`541`) |  `80.4s` |
| Tokens + prose guide (`baseline`)             | `16/16` |            `20` |             `121` |                 `0` |                 `14` |   `763` (`445`) |  `72.3s` |
| Bound UI + MCP Pass 1 (`bound-pass1`)         | `15/16` |             `1` |               `1` |                 `0` |                  `0` |    `213` (`60`) |  `21.7s` |
| Bound UI + MCP + Lint gate (`bound-governed`) | `16/16` |             `0` |               `0` |                 `0` |                  `0` |    `213` (`60`) |  `29.6s` |

## Rolling out to a team

Adopt incrementally without turning the design system into a human bottleneck:

1. **Baseline first:** record existing legacy violations with `@bound/lint/baseline` so old files never block unrelated pull requests while new drift fails CI.
2. **Enforce color and safe autofix before stricter rules:** turn on `bound/no-hardcoded-color` and `eslint --fix` / `stylelint --fix` first, then tighten spacing, motion, and RTL once your token set covers every screen.
3. **Hold agents to the target bar early:** use `agentStrictConfig` and `requireBoundSuppressionReasonConfig` from `@bound/lint/eslint` (`examples/eslint.agent.config.example.mjs`) so AI-edited files meet `error`-level rules immediately and cannot silently drop unexplained `eslint-disable` comments.
4. **Know the static-lint boundary:** static linting catches tokens, props, raw controls, and motion, but a hand-styled `<div>` card or `<span>` badge built from valid `--bound-*` tokens still passes lint and TypeScript. Point agents at `examples/patterns/` and add one pull-request review check: _"Does any new file duplicate a primitive in `@bound/ui`?"_ See [`/docs/#rollout`](https://boundui.com/docs/#rollout) for action trust tiers and waiver auditing.

## Example migration codemod

```sh
node scripts/codemods/migrate-v2.mjs src            # dry run: reports what would change
node scripts/codemods/migrate-v2.mjs --write src    # applies the edits
```

`scripts/codemods/migrate-v2.mjs` is a working AST migration template for rolling out breaking API changes in a fork. As its worked example, it renames `<Button intent>` to `<Button variant>` (`danger` becomes `destructive`) and turns `<Dialog confirmDestructive>` into `<AlertDialog>`, updating the `@bound/ui` import with range edits so quotes, comments, and formatting survive. It exits `0` when every rewrite applied, `2` when some call sites (including `.astro` files) need migrating by hand, and `1` for a usage error, a missing path, or a parse failure.

## Workspaces

| Workspace            | Package            | Role                                                                                                                                                                                                                                                                            |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/tokens`    | `@bound/tokens`    | 191 DTCG OKLCH and motion tokens (`153` protected including `19` motion tokens, `38` scoped), Style Dictionary 5 builds to layered and unlayered CSS, DTCG export, contrast- and motion-verified manifest (`8` motion proofs), and `@bound/tokens/motion` plus `/motion-solver` |
| `packages/contracts` | `@bound/contracts` | Component contracts, dependency-free `/literals` (`CSS_LAYER_ORDER`, canonical `BREAKPOINTS`, `MOTION_MODES`), Zod `/schemas`, Markdown mirrors, and `llms.txt`                                                                                                                 |
| `packages/ui`        | `@bound/ui`        | 39 locked components (`29` Base UI 1.9.0, `10` native HTML) with CSS Modules, tiered motion choreography with zero runtime animation JS, standalone `@bound/ui/base.css`, pre-paint theming and motion, RTL, touch ergonomics, and router links                                 |
| `packages/lint`      | `@bound/lint`      | Shared 15-rule browser-safe core plus `/eslint`, `/stylelint` (`13` CSS rules, `5` with safe autofix), `/baseline`, and `/config` entry points                                                                                                                                  |
| `packages/mcp`       | `@bound/mcp`       | Local stdio MCP server exposing component contracts, token manifest, canonical breakpoints, motion guardrails, and the 15-rule lint engine                                                                                                                                      |
| `apps/web`           | `@bound/web`       | Static Astro 7 and React 19 workbench (`49` pages including `/motion/`, `/demo/`, and `/evals/`) served with a generated hash-based Content Security Policy                                                                                                                     |

## Repository scripts

| Script                               | Purpose                                                                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/apply-brand-accent.mjs`     | Merges a `brand-accent.json` export from `/tokens/` into the four protected semantic theme JSON files                                                                                                                                    |
| `scripts/build-htaccess.mjs`         | Writes `apps/web/dist/.htaccess`: CSP hashes, security headers, caching, and canonical redirects for a real HTTPS origin                                                                                                                 |
| `scripts/check-hygiene.mjs`          | Flags stray dashes in prose, local machine paths, lockfile entries that would break a Linux install, and doc count parity                                                                                                                |
| `scripts/check-protected-tokens.mjs` | Fails when a branch changes protected token sources, unless `ALLOW_PROTECTED_TOKEN_EDIT=1` (or the `approved-token-change` PR label in CI) records the acknowledgment (pair with `.github/CODEOWNERS` branch protection for enforcement) |
| `scripts/release.mjs`                | Production build with a real origin, then origin parity, `.htaccess`, and `ci:check` verification                                                                                                                                        |
| `scripts/smoke-live.mjs`             | Read-only post-deploy checks of redirects, status codes, content types, and security headers                                                                                                                                             |
| `scripts/codemods/migrate-v2.mjs`    | Example migration codemod template                                                                                                                                                                                                       |

Hosting, releases, and Google Analytics 4 settings are in [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Third-party assets

- [Overused Grotesk](https://github.com/RandomMaerks/Overused-Grotesk) by RandomMaerks, SIL Open Font License 1.1 ([license](apps/web/public/fonts/LICENSE-OverusedGrotesk.txt))
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1 ([license](apps/web/public/fonts/LICENSE-JetBrainsMono.txt))
- [Phosphor Icons](https://github.com/phosphor-icons/core) through `@iconify-json/ph`, MIT
- [Base UI](https://github.com/mui/base-ui) (`@base-ui/react`), MIT

## License

[MIT](LICENSE) © 2026 Alexander Gambon
