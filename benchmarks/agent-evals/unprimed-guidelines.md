# Product UI Design Guidelines (Standard Written Spec)

Build a clean, production-grade React 19 UI component using CSS Modules (`./Component.module.css`).

## Visual & Theme Requirements

- Primary brand accent: teal (`#1D6F8A`), neutral slate surfaces, crisp off-black text in light mode and off-white text in dark mode.
- Support theme and contrast switching driven by `html[data-theme="light"]`, `html[data-theme="dark"]`, and `html[data-contrast="high"]` attributes so the screen stays readable across Light, Dark, and Dark High Contrast modes.
- Meet WCAG 2.2 AA contrast (`>= 4.5:1` for normal text and UI labels, `>= 3:1` for large text and UI borders) across every theme mode, including status badges (success, warning, danger, info).

## Layout, Typography & Motion

- Use a `4px` spacing rhythm (`4px, 8px, 12px, 16px, 24px, 32px, 48px`) and a clean sans-serif UI stack with `font-variant-numeric: tabular-nums` on numbers, latency, and currency columns.
- Prefer logical horizontal CSS (`margin-inline-start`, `padding-inline`, `text-align: start`) for RTL readiness.
- Keep animations crisp and restrained (never use `transition: all` or animate layout properties) and honor `@media (prefers-reduced-motion: reduce)` and `[data-motion="reduced"]`.
- Prevent horizontal overflow on `390px` mobile screens and keep touch controls at least `44px` tall on touch devices.

## Accessibility & Keyboard Interaction

- Every form control, switch, checkbox, radio, slider, select, and icon-only button must have a proper accessible label (`<label htmlFor>`, `aria-label`, or `aria-labelledby`).
- Provide visible `:focus-visible` focus rings on all interactive elements.
- Dialogs and drawers must expose `role="dialog"` or `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, close on `Escape`, and place Cancel before destructive Confirm actions.
