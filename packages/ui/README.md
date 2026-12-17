# @boundui/ui

Locked, accessible React 18.3 and 19 UI components built on Base UI and Bound UI design tokens.

## Install

```sh
npm install @boundui/ui @boundui/tokens
```

## Usage

```tsx
import '@boundui/tokens/tokens.css';
import '@boundui/ui/base.css';
import '@boundui/ui/styles.css';
import { Button, ThemeProvider } from '@boundui/ui';

export function App() {
  return (
    <ThemeProvider>
      <Button variant="primary">Save changes</Button>
    </ThemeProvider>
  );
}
```

For lint governance, MCP setup, and custom themes compiled from the [Theme Workbench](https://boundui.com/create/), install `@boundui/lint`, `@boundui/mcp`, `@boundui/cli`, `eslint`, and `stylelint` as devDependencies and run `npx @boundui/cli init --write`.

Optional calendar date picker subpath (zero bytes in core bundles; layer `@boundui/ui/date-picker/styles.css` after `@boundui/ui/styles.css`):

```tsx
import '@boundui/ui/date-picker/styles.css';
import { DatePicker, DateRangePicker } from '@boundui/ui/date-picker';
```

Documentation: [boundui.com/components/](https://boundui.com/components/)
