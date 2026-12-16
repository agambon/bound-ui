# Bound UI Agent Evaluation Benchmark

Controlled four-arm study measuring how a frontier coding agent (`claude-sonnet-5-5`, `--effort low`) builds `16` enterprise B2B React screens (`64` rendered screens total) under four escalating governance setups.

Interactive breakdown and per-task tables are published at [boundui.com/evals/](https://boundui.com/evals/).

## Experimental Arms

| Arm              | Setup                                                                                                                                                                                                                 | Isolation & Repair Policy                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unprimed`       | Written brand, spacing, motion, and WCAG 2.2 AA guidelines ([`unprimed-guidelines.md`](unprimed-guidelines.md)), standalone React + CSS Modules                                                                       | Runs inside an isolated `os.tmpdir()` working directory with zero Bound UI repo files and empty `--mcp-config`. Up to `1` TypeScript compile-only repair so screens mount in Chromium. |
| `baseline`       | Complete written design system spec ([`baseline-guidelines.md`](baseline-guidelines.md)) with Bound UI's compiled `tokens.css` (`316` verified OKLCH contrast pairs across Light, Dark, and High Contrast) pre-loaded | Isolated `os.tmpdir()` cwd and empty `--mcp-config`. Up to `1` TypeScript compile-only repair.                                                                                         |
| `bound-pass1`    | Locked `@bound/ui` primitives + live read-only `@bound/mcp` (`list_components`, `get_component_contract`, `search_tokens`)                                                                                            | `--disallowedTools mcp__bound__validate_snippet`. Strictly Pass 1 with `0` repair passes.                                                                                              |
| `bound-governed` | Locked `@bound/ui` primitives + full `@bound/mcp` + strict `tsc` and `@bound/lint/core` automated gate                                                                                                                | Up to `2` automated repair passes when strict TypeScript or any of the `15` lint rules report diagnostics (all `16/16` tasks converged in `<= 1` repair).                              |

## Verified Summary (`2026-12-15`, `claude-sonnet-5-5`, `--effort low`)

| Metric (16 B2B UI Tasks / Arm)                          | Plain React + CSS (`unprimed`) | Tokens + Prose (`baseline`) | Bound UI + MCP Pass 1 (`bound-pass1`) | Bound UI + MCP + Lint Gate (`bound-governed`) |
| ------------------------------------------------------- | -----------------------------: | --------------------------: | ------------------------------------: | --------------------------------------------: |
| Mounted cleanly in Chromium                             |                        `16/16` |                     `16/16` |                               `15/16` |                                       `16/16` |
| Universal CSS/UI drift (`12` rules)                     |                        `2,493` |                        `20` |                                   `1` |                                           `0` |
| All `15` `@bound/lint` rules                            |         `2,610` (`0/16` clean) |        `121` (`0/16` clean) |                   `1` (`15/16` clean) |                           `0` (`16/16` clean) |
| Live `axe-core` WCAG 2.2 AA (Light + Dark + Dark HC)    |                            `5` |                         `0` |                                   `0` |                                           `0` |
| Mobile `< 44px` touch targets (`390px`, coarse pointer) |                            `6` |                        `14` |                                   `0` |                                           `0` |
| Pass-1 strict TS failures                               |                            `9` |                         `9` |                                   `4` |                                           `0` |
| Avg lines per screen (`TSX` / `CSS`)                    |          `871` (`330` / `541`) |       `763` (`317` / `445`) |                  `213` (`153` / `60`) |                          `213` (`153` / `60`) |
| Avg wall-clock generation time                          |                        `80.4s` |                     `72.3s` |                               `21.7s` |                                       `29.6s` |
| Live `@bound/mcp` tool calls                            |                            `0` |                         `0` |                                 `160` |                                         `180` |
| Overlay `Escape` dismissal (`5` overlay tasks)          |                          `5/5` |                       `5/5` |                                 `5/5` |                                         `5/5` |

## Scoring Fairness & Methodology

- **Split rule scoring:** Static lint diagnostics from `@bound/lint/core` (loaded through canonical `loadBoundGuardConfig`) are reported both as `12` universal CSS/UI craft rules (colors, spacing, motion, font weights, reduced-motion, z-index, breakpoints, `vh`, `transition: all`, RTL logical direction, inline style drift, layout animations) and as `3` Bound UI system-contract rules (`bound/no-raw-html-controls`, `bound/no-unknown-token`, `bound/no-protected-token-override`).
- **Pre-loaded contrast advantage in Arm 1:** `baseline` intentionally loads Bound UI's own verified `tokens.css` rather than a strawman stylesheet so the study isolates whether written prose + tokens alone prevent drift compared to locked primitives + MCP + lint gates.
- **Coarse-pointer mobile touch targets:** Measured in a dedicated Playwright touch context (`viewport: 390x844`, `hasTouch: true`, `isMobile: true`) so `@media (pointer: coarse)` triggers identically across every arm. Hidden sr-only inputs (`<= 2px`) are excluded, and checkbox/radio/switch controls are measured by their real enclosing `<label>` hit box across all four arms.
- **Full raw audit trail:** Every generated `Component.tsx`, `Component.module.css`, and `meta.json` across all `64` runs lives in [`outputs/`](outputs/), with aggregate metrics in [`results.json`](results.json).

## Exact Reproduction

Requires Node `22.23.4+` and Claude Code CLI (`claude`) available on `PATH`.

```sh
npm ci
npm run build:packages
node benchmarks/agent-evals/run-eval.mjs --model sonnet --effort low --concurrency 4
node benchmarks/agent-evals/score-eval.mjs
```

To re-score existing generated outputs without calling a model:

```sh
node benchmarks/agent-evals/score-eval.mjs
```
