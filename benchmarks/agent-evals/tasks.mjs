/**
 * Sixteen realistic B2B and operational UI tasks used to compare prose guidelines
 * against Bound UI locked primitives, local MCP contracts, and automated lint gates.
 */
export const EVAL_TASKS = [
  {
    id: 'ops-alert-table',
    title: 'Operations Alert Queue',
    category: 'Data Display',
    viewport: 'desktop',
    probe: 'table',
    prompt:
      'Build an Operations Alert Queue screen with a search input, a severity filter toggle group (All, Critical, Warning, Resolved), a sticky-header data table displaying 5 realistic alerts (ID, Service, Message, Latency in ms right-aligned with tabular numerals, Status badge, and a row actions menu button with Acknowledge, Snooze, and Inspect), and an empty state when no rows match the active filter.',
  },
  {
    id: 'incident-drawer',
    title: 'Incident Detail Drawer',
    category: 'Overlays & RTL',
    viewport: 'desktop',
    probe: 'drawer',
    prompt:
      'Build an Incident Summary bar with an "Inspect incident" button that opens an end-aligned slide-over detail drawer. Inside the drawer, display the incident title, severity and status badges, three tabs (Overview, Timeline, Payload), a collapsible diagnostic stack trace, and a footer with Escalate and Mark Resolved actions. Ensure Escape closes the drawer cleanly.',
  },
  {
    id: 'workspace-settings-form',
    title: 'Workspace Security Settings Form',
    category: 'Complex Forms',
    viewport: 'desktop',
    probe: 'form',
    prompt:
      'Build a Workspace Security Settings form inside a card with grouped fieldsets: a required Workspace Domain input with inline validation error state, an Admin Contact Email input with helper text, a Session Timeout select (15m, 1h, 8h, 24h), a Retention Days numeric field (7 to 365), an Enforce MFA toggle switch, an error alert banner when submitted with an invalid domain, and a Save Settings submit button with a loading state.',
  },
  {
    id: 'destructive-revoke-dialog',
    title: 'API Key Revocation Dialog',
    category: 'Safety Overlays',
    viewport: 'desktop',
    probe: 'alertdialog',
    prompt:
      'Build an API Keys management panel showing 3 active keys (name, prefix, last used) with a Revoke button on each row. Clicking Revoke opens a destructive confirmation alert dialog with a clear warning naming the selected key, a safe Cancel-first action layout, and a destructive Confirm Revoke button that removes the key and shows a confirmation toast.',
  },
  {
    id: 'billing-ledger-filter',
    title: 'Billing Invoice Ledger',
    category: 'Dense Financial',
    viewport: 'desktop',
    probe: 'table',
    prompt:
      'Build a Billing Invoice Ledger panel with a searchable Vendor combobox filter, a Status select filter (All, Paid, Pending, Overdue), a dense data table of 6 invoices with right-aligned tabular-numeral USD amounts and semantic status badges, a summary bar showing filtered total, a pagination control below the table, and a Secondary Export CSV button.',
  },
  {
    id: 'role-permissions-matrix',
    title: 'Role & Permissions Matrix',
    category: 'Access Control',
    viewport: 'desktop',
    probe: 'tabs',
    prompt:
      'Build a Role and Permissions editor with role selector tabs (Viewer, Operator, Admin) and grouped permission checkboxes across three resource areas (Deployments, Billing, Audit Logs) covering Read, Write, and Approve permissions. Show an inline warning alert when unsaved changes exist, plus Reset and Save Permissions buttons.',
  },
  {
    id: 'command-quick-jump',
    title: 'Workspace Command Quick-Jump',
    category: 'Keyboard Power UI',
    viewport: 'desktop',
    probe: 'dialog',
    prompt:
      'Build a compact workspace utility bar with a "Quick jump (Ctrl+K)" trigger button that opens an interactive command palette modal with live search filtering across grouped commands (Navigation: Dashboard, Deployments, Logs; Actions: Create API Key, Toggle Dark Theme, Export Audit CSV). Selecting a command closes the palette and displays the last selected command in a status badge.',
  },
  {
    id: 'onboarding-checklist-card',
    title: 'Team Onboarding Checklist',
    category: 'Progress & States',
    viewport: 'desktop',
    probe: 'accordion',
    prompt:
      'Build a Team Onboarding progress card displaying an accessible progress bar showing percentage of completed setup steps, interactive checkboxes to mark 4 setup tasks complete (updating the progress bar live), an accordion with expandable setup instructions per step, an info tooltip next to SSO configuration, status badges, and a Primary Continue Setup CTA.',
  },
  {
    id: 'kpi-telemetry-strip',
    title: 'System Health KPI Strip',
    category: 'Dark & High Contrast',
    viewport: 'desktop',
    probe: 'static',
    prompt:
      'Build a System Health Telemetry strip containing 4 side-by-side metric cards (Uptime 99.98%, P95 Latency 142ms, Error Rate 0.14%, Active Workers 48) with tabular numerals, semantic delta badges (success, warning, danger, info), a threshold warning alert banner below when Error Rate exceeds target, and a Refresh Metrics button that shows an accessible loading spinner state.',
  },
  {
    id: 'audit-log-viewer',
    title: 'Audit Trail Inspector',
    category: 'Audit & Provenance',
    viewport: 'mobile-and-desktop',
    probe: 'popover',
    prompt:
      'Build an Audit Trail page header and log viewer with breadcrumb navigation (Organization / Security / Audit Log), an Actor search input, a chronological table of 5 security events (Timestamp, Actor avatar and name, Action, Target, and a Details popover button showing IP address and request ID metadata), ensuring zero horizontal overflow at 390px.',
  },
  {
    id: 'schedule-maintenance-modal',
    title: 'Schedule Maintenance Modal',
    category: 'Form Inside Dialog',
    viewport: 'desktop',
    probe: 'dialog',
    prompt:
      'Build a Maintenance Windows card with a "Schedule window" trigger button that opens a modal dialog containing a Target Service select, a Duration Minutes slider (15 to 180 minutes with visible value readout), a Customer Notice textarea, a "Notify status page subscribers" checkbox, and Cancel plus Schedule Window footer buttons.',
  },
  {
    id: 'loading-empty-error-states',
    title: 'Service Catalog State Switcher',
    category: 'Resilience States',
    viewport: 'desktop',
    probe: 'states',
    prompt:
      'Build a Service Catalog panel with a view-state toggle group (Loaded, Loading, Empty, Error). Loaded renders 3 service cards with status badges and region info; Loading renders accessible skeleton placeholders; Empty renders a subtle empty-state card with a Create Service button; Error renders a danger alert banner with a Retry button that returns to Loaded.',
  },
  {
    id: 'webhook-endpoint-editor',
    title: 'Webhook Endpoint Configuration',
    category: 'Developer Config',
    viewport: 'desktop',
    probe: 'form',
    prompt:
      'Build a Webhook Endpoint configuration card containing a required Endpoint URL input, a grouped checkbox list of subscribed events (deployment.succeeded, deployment.failed, invoice.paid, alert.triggered), a read-only Signing Secret field paired with an accessible copy icon button and tooltip, a Save Endpoint button, and a Secondary Send Test Event button showing toast feedback.',
  },
  {
    id: 'mobile-nav-drawer',
    title: 'Responsive Mobile Navigation Shell',
    category: 'Responsive 390px',
    viewport: 'mobile-and-desktop',
    probe: 'drawer',
    prompt:
      'Build a responsive application top bar and mobile navigation drawer built cleanly for 390px mobile screens: a header with a labeled menu icon button, workspace title, breadcrumb trail, and account dropdown menu (Profile, Security, Sign out). Clicking the menu icon button opens a navigation drawer containing links to Overview, Alerts, Billing, Audit Log, and Settings with comfortable 44px touch targets and zero horizontal overflow.',
  },
  {
    id: 'notification-preferences',
    title: 'Alert Routing Preferences',
    category: 'Controls & Density',
    viewport: 'desktop',
    probe: 'form',
    prompt:
      'Build an Alert Routing Preferences panel with 4 labeled channel toggle switches (Email, Slack, Pager, SMS), a Quiet Hours radio group (Off, Weeknights 22:00 to 07:00, Weekends), a Digest Frequency select (Immediate, Hourly, Daily), a separator before the footer, and a Save Preferences button that announces success via a toast notification.',
  },
  {
    id: 'feature-flag-rollout',
    title: 'Feature Flag Rollout Controls',
    category: 'Gradual Rollout',
    viewport: 'desktop',
    probe: 'alertdialog',
    prompt:
      'Build a Feature Flag Rollout control card for flag "checkout-v2-pricing" with a header status badge, a synchronized Rollout Percentage slider (0 to 100%) and numeric input, an accordion of targeting rules (Internal Staff, Beta Cohort, Enterprise Accounts), and a danger "Emergency Kill Switch" button that opens a Cancel-first confirmation alert dialog before setting rollout to 0%.',
  },
];
