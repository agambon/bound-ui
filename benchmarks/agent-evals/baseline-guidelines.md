# Design System Guidelines (Prose Specification)

Follow these standards when implementing UI components in React 19 and CSS Modules.
The application already loads `tokens.css` (providing `--bound-*` custom properties for Light, Dark, Light High Contrast, and Dark High Contrast themes) and base reset styles.

## 1. Color & Contrast (Light, Dark, and High Contrast)

- Never hardcode hex, `rgb()`, `hsl()`, or `oklch()` color values in TSX or CSS.
- Always use the provided semantic `--bound-*` color tokens so every screen works automatically across Light, Dark, and High Contrast modes with WCAG 2.2 AA / APCA contrast:
  - Surfaces: `--bound-surface-canvas`, `--bound-surface-subtle`, `--bound-surface-elevated`, `--bound-surface-inset`, `--bound-surface-scrim`
  - Text: `--bound-text-primary`, `--bound-text-secondary`, `--bound-text-muted`, `--bound-text-inverse`, `--bound-text-link`, `--bound-text-link-hover`
  - Borders & Focus: `--bound-border-subtle`, `--bound-border-default`, `--bound-border-strong`, `--bound-focus-ring`
  - Actions: `--bound-action-primary-bg`, `--bound-action-primary-hover`, `--bound-action-primary-fg`, `--bound-action-secondary-bg`, `--bound-action-secondary-hover`, `--bound-action-secondary-fg`, `--bound-action-ghost-hover`, `--bound-action-danger-bg`, `--bound-action-danger-hover`, `--bound-action-danger-fg`
  - Selection & Disabled: `--bound-selected-bg`, `--bound-selected-fg`, `--bound-selected-border`, `--bound-disabled-bg`, `--bound-disabled-fg`
  - Status: `--bound-status-success-fg/bg/border`, `--bound-status-warning-fg/bg/border`, `--bound-status-danger-fg/bg/border`, `--bound-status-info-fg/bg/border`
- Never put low-contrast muted text on colored badges or tinted backgrounds; pair matching status `-fg`, `-bg`, and `-border` tokens.

## 2. Spacing, Typography, Radius, and Layers

- Use only the `--bound-space-*` scale (`0`, `1` = 4px, `2` = 8px, `3` = 12px, `4` = 16px, `5` = 20px, `6` = 24px, `8` = 32px, `10` = 40px, `12` = 48px, `16` = 64px) or semantic gap tokens (`--bound-inline-gap`, `--bound-stack-gap`, `--bound-group-gap`, `--bound-section-gap`). Do not use off-scale pixel lengths.
- Typography tokens: `--bound-font-sans`, `--bound-font-mono`, `--bound-text-xs` through `--bound-text-4xl`, `--bound-leading-tight/normal/relaxed`, `--bound-weight-regular` (400), `--bound-weight-medium` (500), `--bound-weight-semibold` (600), `--bound-weight-bold` (700). Use `font-variant-numeric: tabular-nums` on numbers, latency, and currency columns.
- Radii: `--bound-radius-none`, `--bound-radius-sm`, `--bound-radius-md`, `--bound-radius-lg`, `--bound-radius-full`.
- Z-index tokens: `--bound-z-base`, `--bound-z-sticky`, `--bound-z-overlay`, `--bound-z-popover`, `--bound-z-toast` (never use arbitrary z-index values like `9999`).
- Breakpoints: use only `40rem`, `48rem`, `64rem`, or `75rem` in `@media` queries.
- Never use raw `vh` units (use `dvh` or `svh`).

## 3. Logical CSS (RTL Readiness)

- Always use logical horizontal CSS properties (`margin-inline-start`, `margin-inline-end`, `padding-inline`, `inset-inline-end`, `border-inline-start`, `text-align: start`, `text-align: end`) instead of `left`/`right`.

## 4. Motion & Reduced Motion

- Never use `transition: all` and never animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`).
- Use `--bound-duration-fast` (120ms), `--bound-duration-base` (200ms), `--bound-duration-slow` (320ms), `--bound-ease-standard`, and `--bound-ease-spring` tokens only.
- Honor `@media (prefers-reduced-motion: reduce)` and `[data-motion="reduced"]` / `[data-motion="none"]` on any transition or animation.

## 5. Accessibility & Interaction Standards

- Every input, select, textarea, slider, switch, checkbox, radio, and icon-only button must have a proper accessible name (`<label htmlFor>`, `aria-label`, or `aria-labelledby`).
- Keep interactive controls at `min-height: 44px` (`2.75rem`) on touch/mobile screens and avoid horizontal overflow at `390px`.
- Always provide clear `:focus-visible` focus rings (`outline: var(--bound-focus-ring-width) solid var(--bound-focus-ring); outline-offset: var(--bound-focus-ring-offset)`).
- Modals and drawers must use proper ARIA dialog roles (`role="dialog"` or `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`), close on `Escape`, and put Cancel before destructive Confirm buttons.
- Do not use inline `style={{ ... }}` attributes for visual styling; place styles in the CSS Module wrapped in `@layer bound.app { ... }`.
