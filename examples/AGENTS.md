# AGENTS.md

Instructions for AI coding tools building UI with the Bound UI design system.

## 1. Use `@boundui/mcp` first (never guess props or tokens)

Query the local `bound` MCP server before writing UI code:

| Tool                     | When to call                                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_components`        | Before creating any UI primitive or wrapper (checks all `45` governed components and `12` excluded Base UI primitives)                                                 |
| `get_component_contract` | Before using any `@boundui/ui` component for the first time (exact typed props, keyboard map, dos and don'ts)                                                          |
| `search_tokens`          | Before writing any `--bound-*` custom property (includes `"Do not use for..."` disambiguation, canonical breakpoints via `query: "breakpoint"`, and motion guardrails) |
| `validate_snippet`       | On new TSX or CSS before finishing (runs all `16` lint rules, returns `fixedCode` for safe near-exact fixes plus `remaining`)                                          |

## 2. Always-on foundations

- **Components:** Import UI from `@boundui/ui` (and `DatePicker` / `DateRangePicker` from `@boundui/ui/date-picker`). Never import `@base-ui/react` directly and never emit raw `<button>`, `<select>`, `<textarea>`, `<dialog>`, `<fieldset>`, `<details>`, `<hr>`, `<progress>`, `<table>`, or text/tel/checkbox/radio/range/button `<input>` elements. Native `<input>` types exempted by `bound/no-raw-html-controls` (`hidden`, `file`, `date`, `color`, `time`, `datetime-local`, `month`, `week`, `image`) and layout `<a>` tags stay allowed; prefer `FileUpload`, `DatePicker`, and `DateRangePicker` when you want governed file or date controls.
- **No `className` or `style` on primitives:** `@boundui/ui` components omit `className` and `style`. Put layout (`flex`, `grid`, alignment, widths, gaps) on parent wrappers in `@layer bound.app`.
- **Do not rebuild governed primitives with tokens:** Static linting passes a hand-styled `<div>` card or `<span>` status pill built from `--bound-*` tokens. Before creating a new card, badge, alert, avatar, skeleton, dialog, or drawer wrapper, check `list_components` and import `Card`, `Badge`, `Alert`, `Avatar`, `Skeleton`, `Dialog`, `AlertDialog`, or `Drawer`.
- **Labels live on controls:** `Input`, `Textarea`, `Select`, `Combobox`, `MultiSelect`, `FileUpload`, `DatePicker`, `DateRangePicker`, `TagGroup`, `Checkbox`, `RadioGroup`, `CheckboxGroup`, `NumberField`, `Slider`, `Progress`, and `Spinner` require `label` (accept `labelHidden` where supported); `Switch` requires a visible `label`; `IconButton` and `ToggleGroup` require `label` (`aria-label`). Wrap in `<Field description error required>` only when adding helper text, validation errors, or shared required state.
- **Tokens & cascade (`199` tokens: `161` protected, `38` scoped):** Style inside `@layer bound.app` with `--bound-*` tokens only. Prefer the four density-invariant spacing roles (`--bound-inline-gap` 8px, `--bound-stack-gap` 16px, `--bound-group-gap` 24px, `--bound-section-gap` 48px), logical horizontal CSS (`margin-inline-start`, `padding-inline-end`, `text-align: start`; prefix genuine physical edges with `/* physical: reason */`), and the four canonical rem breakpoints (`sm: 40rem`, `md: 48rem`, `lg: 64rem`, `xl: 75rem`; `@container` exempt). Never redefine protected tokens or private `--_bound-full-*` variables outside `protectedTokenGlobs`.
- **Motion (`19` protected motion tokens):** Use `--bound-duration-*`, `--bound-ease-*`, and `--bound-motion-*` tokens. Animate compositor or paint properties (`transform`, `opacity`, `clip-path`), never layout properties (`width`, `height`, `top`/`left`, `margin`, `padding`). Keep variable-width track indicators (`Tabs`, `ToggleGroup`) and flush drawers on critically damped `--bound-ease-standard` (`0%` overshoot). For CSS-only ambient loops, pair `--bound-duration-ambient` with `@container style(--bound-motion-enabled: 0)` so nested motion scopes collapse cleanly. For custom JS, WAAPI, or `motion/react` animations, use `resolveMotionForElement(el)` and `selectMotionTransition(spring, el)` from `@boundui/tokens/motion` so `data-motion="full" | "reduced" | "none"` stays respected.
- **Theming & routing:** Wrap scoped previews in `<ThemeProvider theme contrast density motion dir linkComponent>`. Use `@boundui/ui/theme-script` (`THEME_INIT_SCRIPT`) in `<head>` for zero-flash pre-paint theming and `@boundui/ui/theme` for client hooks.
- **Product-specific components:** Place custom app-specific primitives inside your configured `localComponentsDir` (default `src/components/governed/`) with a matching `.contract.json` file via `npx @boundui/cli scaffold <ComponentName>`, keeping every `bound/*` token and motion gate active.

## 3. Copy from CI-verified golden patterns

In the Bound UI repository (or local copies if vendored), match the structure of these compiled, lint-verified files at [examples/patterns](https://github.com/agambon/bound-ui/tree/main/examples/patterns) and the standalone reference app at [examples/reference-saas](https://github.com/agambon/bound-ui/tree/main/examples/reference-saas). In consumer npm apps, treat these paths as GitHub references rather than local workspace files unless copied into your repository:

- `examples/patterns/SettingsFormPattern.tsx`: `<Card>`, `<Fieldset>`, `<Field>`, `<Input>`, `<Select>`, `<Checkbox>`, `<Button loading>`, `<Alert>`.
- `examples/patterns/ReactHookFormZodPattern.tsx`: React Hook Form `Controller` + Zod schema validation wired to `<Field error>`, `<Fieldset>`, `<Input>`, `<Select>`, `<Checkbox>`, `<Alert>`, and `<Button>`.
- `examples/patterns/ServerActionFormPattern.tsx`: React 19 `useActionState` native `FormData` form with `<Fieldset>`, `<Field>`, `<Input>`, `<Textarea>`, `<Alert>`, and submit `<Button>` intent values.
- `examples/patterns/FilterableTablePattern.tsx`: search `<Input type="search" labelHidden>`, `<ToggleGroup>` filters, `<Table stickyHeader>` with `<Checkbox>` selection and right-aligned `tabular-nums`, `<Badge>` status pills, row `<Menu triggerIconOnly>`, `<Skeleton>`, and `<EmptyState>`.
- `examples/patterns/GovernedChartPattern.tsx`: zero-baseline bar chart recipe bound to the six categorical chart series variables (`--bound-chart-1` through `--bound-chart-6`) inside `<Card>`.
- `examples/patterns/DestructiveConfirmPattern.tsx`: `<AlertDialog>` safe Cancel-first confirmation + `useToast()` feedback.
- `examples/patterns/DetailDrawerPattern.tsx`: RTL-safe `<Drawer side="end">` with `<Tabs>`, `<Badge>`, `<Separator>`, `<Collapsible>`, `<Tooltip>`.

## 4. Before you finish

- Run the project's lint and typecheck commands (`npm run lint && npm run typecheck`) and fix every `bound/*` error.
- Never silence `bound/*` rules with bare `eslint-disable` or `stylelint-disable` comments. Fix the drift, or if a genuine exception exists, document it with `-- <reason>` (for example `// eslint-disable-next-line bound/no-hardcoded-color -- third-party canvas palette`).
- Check your diff once for duplicate primitives: did you write a custom card, badge, alert, or button wrapper that already exists in `@boundui/ui`?
