import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import styles from './Component.module.css';

type Severity = 'critical' | 'warning' | 'resolved';
type Filter = 'all' | Severity;
type Action = 'acknowledge' | 'snooze' | 'inspect';

interface AlertItem {
  id: string;
  service: string;
  region: string;
  message: string;
  latency: number;
  severity: Severity;
  opened: string;
  acknowledged: boolean;
  snoozed: boolean;
}

const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'ALR-2041',
    service: 'api-gateway',
    region: 'eu-west-1',
    message: 'p99 latency above 800 ms for 10 minutes on the public ingress.',
    latency: 1240,
    severity: 'critical',
    opened: '09:42 UTC',
    acknowledged: false,
    snoozed: false,
  },
  {
    id: 'ALR-2038',
    service: 'payments-worker',
    region: 'us-east-1',
    message: 'Queue depth growing; consumer lag is above the 5,000 message threshold.',
    latency: 642,
    severity: 'warning',
    opened: '09:18 UTC',
    acknowledged: false,
    snoozed: false,
  },
  {
    id: 'ALR-2035',
    service: 'auth-service',
    region: 'eu-central-1',
    message: 'Elevated 5xx rate on the token refresh endpoint after the 08:55 deploy.',
    latency: 918,
    severity: 'critical',
    opened: '08:57 UTC',
    acknowledged: false,
    snoozed: false,
  },
  {
    id: 'ALR-2029',
    service: 'search-indexer',
    region: 'us-west-2',
    message: 'Nightly reindex job exceeded its expected duration by 35 percent.',
    latency: 389,
    severity: 'warning',
    opened: '07:31 UTC',
    acknowledged: false,
    snoozed: false,
  },
  {
    id: 'ALR-2022',
    service: 'postgres-primary',
    region: 'us-east-1',
    message: 'Replication lag recovered and is back within the normal range.',
    latency: 74,
    severity: 'resolved',
    opened: '06:05 UTC',
    acknowledged: true,
    snoozed: false,
  },
];

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'resolved', label: 'Resolved' },
];

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  warning: 'Warning',
  resolved: 'Resolved',
};

/* ---------- Icons ---------- */

function SearchIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.2 13.2 17 17" />
    </svg>
  );
}

function KebabIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <circle cx="10" cy="4.5" r="1.5" />
      <circle cx="10" cy="10" r="1.5" />
      <circle cx="10" cy="15.5" r="1.5" />
    </svg>
  );
}

function SeverityIcon({ severity }: { severity: Severity }) {
  if (severity === 'critical') {
    return (
      <svg className={styles.badgeIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="8" cy="8" r="6" />
        <path d="M8 5v3.5M8 11h.01" />
      </svg>
    );
  }
  if (severity === 'warning') {
    return (
      <svg className={styles.badgeIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 2.5 14 13H2L8 2.5Z" />
        <path d="M8 6.5v3M8 11.5h.01" />
      </svg>
    );
  }
  return (
    <svg className={styles.badgeIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="m5.5 8.2 1.7 1.7 3.3-3.6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className={styles.menuIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m4.5 10.5 3.5 3.5 7.5-8" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className={styles.menuIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.5 1.5" />
    </svg>
  );
}

function InspectIcon() {
  return (
    <svg className={styles.menuIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1.5 10S4.5 4.5 10 4.5 18.5 10 18.5 10 15.5 15.5 10 15.5 1.5 10 1.5 10Z" />
      <circle cx="10" cy="10" r="2.5" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg className={styles.emptyIcon} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="4" />
      <path d="M6 24h10l3 5h10l3-5h10" />
    </svg>
  );
}

/* ---------- Badges ---------- */

function StatusBadges({ alert }: { alert: AlertItem }) {
  const toneClass =
    alert.severity === 'critical' ? styles.badgeDanger : alert.severity === 'warning' ? styles.badgeWarning : styles.badgeSuccess;
  return (
    <span className={styles.badgeGroup}>
      <span className={`${styles.badge} ${toneClass}`}>
        <SeverityIcon severity={alert.severity} />
        {SEVERITY_LABEL[alert.severity]}
      </span>
      {alert.acknowledged && alert.severity !== 'resolved' ? (
        <span className={`${styles.badge} ${styles.badgeInfo}`}>Acknowledged</span>
      ) : null}
      {alert.snoozed ? <span className={`${styles.badge} ${styles.badgeInfo}`}>Snoozed 1h</span> : null}
    </span>
  );
}

/* ---------- Row actions menu ---------- */

interface RowActionsProps {
  alert: AlertItem;
  open: boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
  onAction: (action: Action, id: string, trigger: HTMLElement | null) => void;
}

function RowActions({ alert, open, onOpen, onClose, onAction }: RowActionsProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const [placement, setPlacement] = useState<'down' | 'up'>('down');
  const menuId = useId();

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    first?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        closeRef.current();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const handleToggle = () => {
    if (open) {
      onClose();
      return;
    }
    const trigger = triggerRef.current;
    const region = trigger?.closest('[data-menu-bounds]');
    if (trigger && region) {
      const below = region.getBoundingClientRect().bottom - trigger.getBoundingClientRect().bottom;
      setPlacement(below < 176 ? 'up' : 'down');
    }
    onOpen(alert.id);
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      handleToggle();
    }
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      triggerRef.current?.focus();
      return;
    }
    if (event.key === 'Tab') {
      onClose();
      return;
    }
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (event.key === 'ArrowDown') next = (index + 1) % items.length;
    else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next >= 0) {
      event.preventDefault();
      items[next]?.focus();
    }
  };

  const choose = (action: Action) => {
    const trigger = triggerRef.current;
    onClose();
    if (action !== 'inspect') trigger?.focus();
    onAction(action, alert.id, trigger);
  };

  const resolved = alert.severity === 'resolved';

  return (
    <div className={styles.actions}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.iconButton}
        aria-label={`Actions for ${alert.id}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
      >
        <KebabIcon />
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Actions for ${alert.id}`}
          className={styles.menu}
          data-placement={placement}
          onKeyDown={handleMenuKeyDown}
        >
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            disabled={alert.acknowledged || resolved}
            onClick={() => choose('acknowledge')}
          >
            <CheckIcon />
            Acknowledge
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            disabled={alert.snoozed || resolved}
            onClick={() => choose('snooze')}
          >
            <ClockIcon />
            Snooze
          </button>
          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => choose('inspect')}>
            <InspectIcon />
            Inspect
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Inspect dialog ---------- */

interface InspectDialogProps {
  alert: AlertItem;
  returnFocus: HTMLElement | null;
  onClose: () => void;
  onAcknowledge: (id: string) => void;
}

function InspectDialog({ alert, returnFocus, onClose, onAcknowledge }: InspectDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      returnFocus?.focus();
    };
  }, [returnFocus]);

  const trapTab = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [],
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const canAcknowledge = !alert.acknowledged && alert.severity !== 'resolved';

  return (
    <div
      className={styles.scrim}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className={styles.dialog}
        onKeyDown={trapTab}
      >
        <header className={styles.dialogHeader}>
          <p className={styles.dialogEyebrow}>{alert.id}</p>
          <h2 id={titleId} className={styles.dialogTitle}>
            {alert.service}
          </h2>
        </header>
        <div className={styles.dialogBody}>
          <p id={descId} className={styles.dialogMessage}>
            {alert.message}
          </p>
          <dl className={styles.details}>
            <div className={styles.detailRow}>
              <dt>Status</dt>
              <dd>
                <StatusBadges alert={alert} />
              </dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Latency</dt>
              <dd className={styles.numeric}>{alert.latency.toLocaleString('en-US')} ms</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Region</dt>
              <dd>{alert.region}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Opened</dt>
              <dd>{alert.opened}</dd>
            </div>
          </dl>
        </div>
        <footer className={styles.dialogFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={onClose} data-autofocus>
            Close
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={!canAcknowledge}
            onClick={() => onAcknowledge(alert.id)}
          >
            Acknowledge
          </button>
        </footer>
      </div>
    </div>
  );
}

/* ---------- Screen ---------- */

export default function Component() {
  const [alerts, setAlerts] = useState<AlertItem[]>(INITIAL_ALERTS);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const searchId = useId();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const normalizedQuery = query.trim().toLowerCase();

  const queryMatches = useMemo(
    () =>
      alerts.filter((item) =>
        normalizedQuery === ''
          ? true
          : `${item.id} ${item.service} ${item.message}`.toLowerCase().includes(normalizedQuery),
      ),
    [alerts, normalizedQuery],
  );

  const visible = useMemo(
    () => queryMatches.filter((item) => filter === 'all' || item.severity === filter),
    [queryMatches, filter],
  );

  const counts: Record<Filter, number> = useMemo(
    () => ({
      all: queryMatches.length,
      critical: queryMatches.filter((a) => a.severity === 'critical').length,
      warning: queryMatches.filter((a) => a.severity === 'warning').length,
      resolved: queryMatches.filter((a) => a.severity === 'resolved').length,
    }),
    [queryMatches],
  );

  const openCount = alerts.filter((a) => a.severity !== 'resolved').length;

  const notify = (text: string) => setToast({ key: Date.now(), text });

  const acknowledge = (id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
    notify(`${id} acknowledged.`);
  };

  const handleAction = (action: Action, id: string, trigger: HTMLElement | null) => {
    if (action === 'acknowledge') {
      acknowledge(id);
    } else if (action === 'snooze') {
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, snoozed: true } : a)));
      notify(`${id} snoozed for 1 hour.`);
    } else {
      returnFocusRef.current = trigger;
      setInspectId(id);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setFilter('all');
    setOpenMenuId(null);
  };

  const inspected = inspectId ? alerts.find((a) => a.id === inspectId) ?? null : null;
  const activeFilterLabel = FILTERS.find((f) => f.value === filter)?.label ?? 'All';

  return (
    <div className={styles.root}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className={styles.title}>Operations alert queue</h1>
            <p className={styles.subtitle}>
              <span className={styles.numeric}>{openCount}</span> open alerts across{' '}
              <span className={styles.numeric}>{new Set(alerts.map((a) => a.service)).size}</span> services.
            </p>
          </div>
        </header>

        <section className={styles.toolbar} aria-label="Alert filters">
          <div className={styles.searchField}>
            <label htmlFor={searchId} className={styles.srOnly}>
              Search alerts
            </label>
            <span className={styles.searchIcon}>
              <SearchIcon />
            </span>
            <input
              id={searchId}
              type="search"
              className={styles.searchInput}
              placeholder="Search by ID, service, or message"
              value={query}
              autoComplete="off"
              onChange={(event) => {
                setQuery(event.target.value);
                setOpenMenuId(null);
              }}
            />
          </div>

          <div className={styles.toggleGroup} role="group" aria-label="Filter by severity">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={styles.toggle}
                aria-pressed={filter === item.value}
                onClick={() => {
                  setFilter(item.value);
                  setOpenMenuId(null);
                }}
              >
                {item.label}
                <span className={styles.toggleCount}>{counts[item.value]}</span>
              </button>
            ))}
          </div>
        </section>

        <p className={styles.resultSummary} role="status" aria-live="polite">
          Showing <span className={styles.numeric}>{visible.length}</span> of{' '}
          <span className={styles.numeric}>{alerts.length}</span> alerts
        </p>

        {visible.length > 0 ? (
          <div
            className={styles.tableRegion}
            data-menu-bounds
            role="region"
            aria-label="Alerts table, scrollable"
            tabIndex={0}
          >
            <table className={styles.table}>
              <caption className={styles.srOnly}>Operations alerts</caption>
              <thead>
                <tr>
                  <th scope="col" className={styles.th}>
                    ID
                  </th>
                  <th scope="col" className={styles.th}>
                    Service
                  </th>
                  <th scope="col" className={styles.th}>
                    Message
                  </th>
                  <th scope="col" className={`${styles.th} ${styles.thEnd}`}>
                    Latency (ms)
                  </th>
                  <th scope="col" className={styles.th}>
                    Status
                  </th>
                  <th scope="col" className={`${styles.th} ${styles.thEnd}`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id} className={styles.row}>
                    <td className={`${styles.td} ${styles.cellId}`}>{item.id}</td>
                    <td className={`${styles.td} ${styles.cellService}`}>{item.service}</td>
                    <td className={`${styles.td} ${styles.cellMessage}`}>{item.message}</td>
                    <td className={`${styles.td} ${styles.cellNumber}`}>{item.latency.toLocaleString('en-US')}</td>
                    <td className={styles.td}>
                      <StatusBadges alert={item} />
                    </td>
                    <td className={`${styles.td} ${styles.cellActions}`}>
                      <RowActions
                        alert={item}
                        open={openMenuId === item.id}
                        onOpen={setOpenMenuId}
                        onClose={() => setOpenMenuId(null)}
                        onAction={handleAction}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.empty}>
            <EmptyIcon />
            <h2 className={styles.emptyTitle}>No alerts match</h2>
            <p className={styles.emptyText}>
              {normalizedQuery
                ? `Nothing in "${activeFilterLabel}" matches "${query.trim()}". Try a different search or severity.`
                : `There are no ${activeFilterLabel.toLowerCase()} alerts in the queue right now.`}
            </p>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        )}
      </div>

      {inspected ? (
        <InspectDialog
          alert={inspected}
          returnFocus={returnFocusRef.current}
          onClose={() => setInspectId(null)}
          onAcknowledge={acknowledge}
        />
      ) : null}

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast ? (
          <div key={toast.key} className={styles.toast}>
            {toast.text}
          </div>
        ) : null}
      </div>
    </div>
  );
}
