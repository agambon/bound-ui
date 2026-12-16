import type { CheckSyntax } from '../workers/checker-protocol';

export interface CheckerPreset {
  readonly id: string;
  readonly title: string;
  readonly syntax: CheckSyntax;
  readonly source: string;
}

// These samples must contain the drift the checker is meant to find, so eslint.config.mjs exempts
// this one file from the governed-app rules.
export const CHECKER_PRESETS: readonly CheckerPreset[] = [
  {
    id: 'billing-summary',
    title: 'Billing summary card',
    syntax: 'tsx',
    source: `export function BillingSummary({
  total,
  onPay,
}: {
  total: string;
  onPay: () => void;
}) {
  return (
    <section className="rounded-lg bg-[#eff6ff] p-4">
      <h2 style={{ color: 'var(--bound-color-brand)' }}>
        Billing summary
      </h2>
      <p>Amount due: {total}</p>
      <button
        type="button"
        onClick={onPay}
        style={{ color: '#0f5c73', padding: 13 }}
      >
        Pay now
      </button>
    </section>
  );
}
`,
  },
  {
    id: 'tailwind-layout-card',
    title: 'Responsive card with layout drift',
    syntax: 'tsx',
    source: `import { cn } from './cn';

export function MetricsGrid({ compact }: { compact?: boolean }) {
  return (
    <section
      className={cn(
        'grid gap-4 rounded-lg bg-[#eff6ff] p-4 h-screen 2xl:grid-cols-3',
        compact && 'ml-4',
      )}
    >
      <div className="relative z-[99] transition-all font-[450]">
        <h3>Monthly active seats</h3>
        <span className="inline-flex rounded-full px-2 text-xs bg-surface-subtle">Active</span>
        <button type="button">Export report</button>
      </div>
    </section>
  );
}
`,
  },
  {
    id: 'inline-theme',
    title: 'Protected token override',
    syntax: 'tsx',
    source: `export function PromoBanner() {
  return (
    <div style={{ '--bound-action-primary-bg': '#ff0000' }}>
      <label>
        <input type="checkbox" name="optIn" /> Email me product updates
      </label>
    </div>
  );
}
`,
  },
  {
    id: 'motion-drift-tsx',
    title: 'Motion drift',
    syntax: 'tsx',
    source: `import { motion } from 'motion/react';

export function NotificationBanner({ open }: { open: boolean }) {
  return (
    <aside
      className="transition-[height] duration-200 ease-out animate-bounce scroll-smooth"
      style={{
        transitionDuration: '200ms',
        willChange: 'width',
      }}
    >
      <motion.div
        animate={{ height: open ? 120 : 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      >
        <div className="transition-all">
          {open ? 'Deployment finished' : 'Idle'}
        </div>
      </motion.div>
    </aside>
  );
}
`,
  },
  {
    id: 'compliant-toolbar',
    title: 'Clean toolbar, no issues',
    syntax: 'tsx',
    source: `import { Button, ToggleGroup } from '@boundui/ui';

const FORMATS = [
  { value: 'css', label: 'CSS' },
  { value: 'dtcg', label: 'DTCG JSON' },
];

export function ExportToolbar({
  format,
  onFormat,
  onExport,
}: {
  format: string;
  onFormat: (value: string) => void;
  onExport: () => void;
}) {
  return (
    <div className="flex items-center gap-2 ms-2">
      <ToggleGroup label="Format" options={FORMATS} value={format} onValueChange={onFormat} />
      <Button variant="primary" onClick={onExport}>
        Export tokens
      </Button>
    </div>
  );
}
`,
  },
  {
    id: 'responsive-drawer-css',
    title: 'Responsive drawer sheet',
    syntax: 'css',
    source: `.drawer-sheet {
  padding: 13px;
  border: 1px solid #1d4ed8;
  margin-left: var(--bound-space-4);
  /* physical: centered overlay */
  left: 50%;
  height: 100vh;
  z-index: 9999;
  transition: all 0.2s;
  font-weight: 600;
  color: var(--bound-color-brand);
  background-color: var(--bound-surface-elevated);
}

.drawer-sheet .confirm-action {
  --bound-action-primary-bg: #1d4ed8;
  color: var(--bound-action-primary-fg);
}

@media (max-width: 900px) {
  .drawer-sheet {
    padding: var(--bound-space-4);
  }
}
`,
  },
  {
    id: 'typography-and-motion-css',
    title: 'Typography and radius drift',
    syntax: 'css',
    source: `.feature-card {
  padding: 18px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 550;
  text-align: left;
  transition: all 150ms ease;
  color: #334155;
  background-color: var(--bound-surface-canvas);
}
`,
  },
  {
    id: 'motion-drift-css',
    title: 'Motion drift',
    syntax: 'css',
    source: `@keyframes banner-enter {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

.status-banner {
  scroll-behavior: smooth;
  transition-property: height;
  transition-duration: 200ms;
  transition-timing-function: cubic-bezier(0.25, 0.8, 0.25, 1);
  will-change: width;
  animation: banner-enter 300ms ease-out forwards;
}

.status-banner .action {
  transition: all 200ms;
}
`,
  },
  {
    id: 'clean-card-css',
    title: 'Clean card stylesheet, no issues',
    syntax: 'css',
    source: `@layer bound.app {
  .summary-card {
    display: grid;
    gap: var(--bound-space-3);
    padding: var(--bound-space-5);
    border: var(--bound-border-width-thin) solid var(--bound-border-subtle);
    border-radius: var(--bound-radius-lg);
    background-color: var(--bound-surface-canvas);
    color: var(--bound-text-primary);
  }

  .summary-title {
    font-size: var(--bound-text-lg);
    font-weight: var(--bound-weight-semibold);
    line-height: var(--bound-leading-tight);
  }

  @media (width < 48rem) {
    .summary-card {
      padding: var(--bound-space-4);
    }
  }
}
`,
  },
];
