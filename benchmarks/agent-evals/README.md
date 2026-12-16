# Bound UI Agent Evaluation Benchmark

Controlled three-setup benchmark measuring how `claude-sonnet-5-5` (`--effort low`) builds `16` enterprise B2B React screens (`48` generated screens across the three setups, plus raw pre-repair first-try snapshots in `outputs/bound-pass1/`).

Interactive breakdown and per-task tables are published at [boundui.com/benchmarks/](https://boundui.com/benchmarks/).

## Setups Compared

| Setup                                               | What Claude Received                                                                                                                                                                                                  | Isolation & Check Policy                                                                                                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `1. Plain React + CSS` (`unprimed`)                 | Written style and WCAG 2.2 AA guide ([`unprimed-guidelines.md`](unprimed-guidelines.md)), standalone React + CSS Modules                                                                                              | Isolated `os.tmpdir()` working directory, zero Bound UI repo files, empty `--mcp-config`. Up to `1` TypeScript compile-only fix so baseline screens render in Chrome.                                |
| `2. CSS tokens + style guide` (`baseline`)          | Complete written design system spec ([`baseline-guidelines.md`](baseline-guidelines.md)) with Bound UI's compiled `tokens.css` (`316` verified OKLCH contrast pairs across Light, Dark, and High Contrast) pre-loaded | Isolated `os.tmpdir()` working directory, empty `--mcp-config`. Up to `1` TypeScript compile-only fix.                                                                                               |
| `3. Bound UI + MCP + auto-check` (`bound-governed`) | Locked `@boundui/ui` primitives + live `@boundui/mcp` contracts + strict `tsc` and `@boundui/lint/core` check                                                                                                         | `11/16` screens compiled and passed all `15` lint rules on the first try; `5/16` converged in `1` automated pass (`0` needed a second). Raw pre-repair snapshots are kept in `outputs/bound-pass1/`. |

## Verified Summary (`2026-12-15`, `claude-sonnet-5-5`, `--effort low`)

| Metric (16 B2B UI Tasks / Setup)                        | 1. Plain React + CSS (`unprimed`) | 2. CSS Tokens + Guide (`baseline`) | 3. Bound UI + MCP + Auto-Check (`bound-governed`) |
| ------------------------------------------------------- | --------------------------------: | ---------------------------------: | ------------------------------------------------: |
| Rendered cleanly in Chromium                            |                           `16/16` |                            `16/16` |                                           `16/16` |
| General CSS/UI bugs (`12` rules)                        |                           `2,493` |                               `20` |                                               `0` |
| All `15` `@boundui/lint` rules                          |            `2,610` (`0/16` clean) |               `121` (`0/16` clean) |                               `0` (`16/16` clean) |
| Live `axe-core` WCAG 2.2 AA (Light + Dark + Dark HC)    |                               `5` |                                `0` |                                               `0` |
| Mobile `< 44px` touch targets (`390px`, coarse pointer) |                               `6` |                               `14` |                                               `0` |
| Screens needing a TS compile fix                        |                            `9/16` |                             `9/16` |                                            `4/16` |
| Avg lines per screen (`TSX` / `CSS`)                    |             `871` (`330` / `541`) |              `763` (`317` / `445`) |                              `213` (`153` / `60`) |
| Avg wall-clock generation time                          |                           `80.4s` |                            `72.3s` |                                           `29.6s` |
| Live `@boundui/mcp` tool calls                          |                               `0` |                                `0` |                                             `180` |
| Overlay `Escape` dismissal (`5` overlay tasks)          |                             `5/5` |                              `5/5` |                                             `5/5` |

## Scoring Fairness & Methodology

- **Split rule scoring:** Static lint diagnostics from `@boundui/lint/core` (loaded through canonical `loadBoundGuardConfig`) are reported both as `12` general CSS/UI bugs (colors, spacing, motion, font weights, reduced-motion, z-index, breakpoints, `vh`, `transition: all`, RTL logical direction, inline style drift, layout animations) and as `3` Bound UI contract rules (`bound/no-raw-html-controls`, `bound/no-unknown-token`, `bound/no-protected-token-override`).
- **Pre-loaded contrast advantage in Setup 2:** `baseline` intentionally loads Bound UI's own verified `tokens.css` rather than a strawman stylesheet so the study isolates whether written prose + tokens alone prevent drift compared to locked primitives + MCP + automated checks.
- **Coarse-pointer mobile touch targets:** Measured in a dedicated Playwright touch context (`viewport: 390x844`, `hasTouch: true`, `isMobile: true`) so `@media (pointer: coarse)` triggers identically across every setup. Hidden sr-only inputs (`<= 2px`) are excluded, and checkbox/radio/switch controls are measured by their real enclosing `<label>` hit box across all setups.
- **Full raw audit trail:** Every generated `Component.tsx`, `Component.module.css`, and `meta.json` lives in [`outputs/`](outputs/) (including pre-repair `outputs/bound-pass1/` snapshots), with aggregate metrics in [`results.json`](results.json).

## Exact Reproduction

Requires Node `22.23.4+` and Claude Code CLI (`claude`) available on `PATH`.

```sh
npm ci
npm run build:packages
node benchmarks/agent-evals/run-eval.mjs --model sonnet --effort low
node benchmarks/agent-evals/score-eval.mjs
```

To re-score existing generated outputs without calling a model:

```sh
node benchmarks/agent-evals/score-eval.mjs
```
