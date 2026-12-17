# Northstar Billing (Bound UI Reference SaaS)

Standalone multi-page B2B SaaS reference application consuming the six `@boundui/*` packages (`@boundui/tokens`, `@boundui/ui`, `@boundui/ui/date-picker`, `@boundui/contracts`, `@boundui/lint`, `@boundui/cli`).

## What it demonstrates

- **Client-side routing with `<ThemeProvider linkComponent={...}>`:** four views (`Overview`, `Invoices`, `Team & Compliance`, `Schedule & Settings`) sharing one governed shell.
- **Governed data visualization (`--bound-chart-1` to `--bound-chart-6`):** zero-baseline SVG revenue bars using contrast-verified chart tokens across all four themes.
- **Sortable, filterable B2B table:** `aria-sort` column headers, select-all and indeterminate checkboxes, `Skeleton` loading state, `EmptyState` zero-results recovery, `Drawer` detail view, and `AlertDialog` refund confirmation.
- **Validated forms (`react-hook-form` + `zod`):** `Field`, `Input`, `MultiSelect` with overflow chips, `FileUpload` with client-side accept/size/count checks and `Progress` bars, and intent `<Button name="intent" value="publish">`.
- **Optional subpath `DatePicker` and `DateRangePicker` plus `TagGroup`:** calendar pickers are imported from `@boundui/ui/date-picker` alongside `@boundui/ui/date-picker/styles.css` so apps that do not need calendars pay zero bytes, paired with removable filter tags in `ScheduleSettingsView.tsx`.
- **Local governed component (`src/components/local/MetricBanner.tsx`):** demonstrates `localComponentsDir` with its companion `MetricBanner.contract.json` while keeping every `bound/*` token and motion gate active.
- **Full theme, contrast, density, RTL, and motion axes:** live toggles verified across Light, Dark, Light High Contrast, Dark High Contrast, Compact, and RTL.

## Running locally

Install and run directly inside this folder against the published `@boundui/*` packages on npm:

```bash
npm install && npm run lint && npm run build && npm run dev
```

Or from the Bound UI monorepo root, run the tarball smoke suite to pack all six local `@boundui/*` tarballs, install this app in a clean temporary directory, and verify `tsc`, strict ESLint, Stylelint, and `vite build`:

```bash
node scripts/tarball-consumer-smoke.mjs
```
