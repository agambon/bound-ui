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
```

Optional calendar date picker subpath (zero bytes in core bundles):

```tsx
import '@boundui/ui/date-picker/styles.css';
import { DatePicker } from '@boundui/ui/date-picker';
```

Documentation: https://boundui.com/components/
