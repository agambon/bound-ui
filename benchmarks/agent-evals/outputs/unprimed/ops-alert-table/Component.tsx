import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import styles from "./Component.module.css";

type Severity = "critical" | "warning" | "resolved";
type Filter = "all" | Severity;

interface Alert {
  id: string;
  service: string;
  message: string;
  latency: number;
  severity: Severity;
  acknowledged: boolean;
  snoozedFor: string | null;
  opened: string;
}

const INITIAL: Alert[] = [
  { id: "ALR-2041", service: "payments-api", message: "p99 latency above 800 ms threshold for 10 minutes", latency: 1284, severity: "critical", acknowledged: false, snoozedFor: null, opened: "09:42 UTC" },
  { id: "ALR-2040", service: "auth-gateway", message: "Elevated 5xx rate (2.3%) on token refresh endpoint", latency: 642, severity: "critical", acknowledged: false, snoozedFor: null, opened: "09:18 UTC" },
  { id: "ALR-2038", service: "search-indexer", message: "Queue backlog growing, consumer lag at 14,200 events", latency: 436, severity: "warning", acknowledged: false, snoozedFor: null, opened: "08:51 UTC" },
  { id: "ALR-2035", service: "media-cdn", message: "Cache hit ratio dropped below 85% in eu-west", latency: 212, severity: "warning", acknowledged: false, snoozedFor: null, opened: "08:07 UTC" },
  { id: "ALR-2029", service: "billing-worker", message: "Nightly invoice job retried and completed successfully", latency: 98, severity: "resolved", acknowledged: false, snoozedFor: null, opened: "03:30 UTC" },
];

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "critical", label: "Critical" },
  { value: "warning", label: "Warning" },
  { value: "resolved", label: "Resolved" },
];

const SNOOZE_OPTIONS = ["15 minutes", "1 hour", "4 hours", "24 hours"];
const DEFAULT_SNOOZE: string = SNOOZE_OPTIONS[1] ?? "1 hour";
const SEVERITY_LABEL: Record<Severity, string> = { critical: "Critical", warning: "Warning", resolved: "Resolved" };
const BADGE_CLASS: Record<Severity, string> = { critical: styles.badgeDanger ?? "", warning: styles.badgeWarning ?? "", resolved: styles.badgeSuccess ?? "" };

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function trapKeys(e: ReactKeyboardEvent<HTMLElement>, container: HTMLElement | null, onClose: () => void) {
  if (e.key === "Escape") {
    e.stopPropagation();
    onClose();
    return;
  }
  if (e.key !== "Tab" || !container) return;
  const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

const SearchIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="9" cy="9" r="5.5" />
    <path d="M13.2 13.2 17 17" />
  </svg>
);
const DotsIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="currentColor">
    <circle cx="10" cy="4.5" r="1.6" />
    <circle cx="10" cy="10" r="1.6" />
    <circle cx="10" cy="15.5" r="1.6" />
  </svg>
);
const CloseIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="m5 5 10 10M15 5 5 15" />
  </svg>
);
const InboxIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 28 12 10h24l6 18v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V28Z" />
    <path d="M6 28h11a7 7 0 0 0 14 0h11" />
  </svg>
);

interface MenuState {
  id: string;
  top: number;
  left: number;
}

export default function Component() {
  const [alerts, setAlerts] = useState<Alert[]>(INITIAL);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [snoozeId, setSnoozeId] = useState<string | null>(null);
  const [snoozeValue, setSnoozeValue] = useState<string>(DEFAULT_SNOOZE);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; key: number } | null>(null);

  const uid = useId();
  const searchId = `${uid}-search`;
  const snoozeSelectId = `${uid}-snooze`;
  const snoozeTitleId = `${uid}-snooze-title`;
  const snoozeDescId = `${uid}-snooze-desc`;
  const drawerTitleId = `${uid}-drawer-title`;

  const openerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const snoozeRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const snoozeSelectRef = useRef<HTMLSelectElement>(null);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: alerts.length, critical: 0, warning: 0, resolved: 0 };
    alerts.forEach((a) => (c[a.severity] += 1));
    return c;
  }, [alerts]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts.filter((a) => {
      if (filter !== "all" && a.severity !== filter) return false;
      if (!q) return true;
      return [a.id, a.service, a.message].some((s) => s.toLowerCase().includes(q));
    });
  }, [alerts, query, filter]);

  const menuAlert = menu ? alerts.find((a) => a.id === menu.id) ?? null : null;
  const snoozeAlert = snoozeId ? alerts.find((a) => a.id === snoozeId) ?? null : null;
  const inspectAlert = inspectId ? alerts.find((a) => a.id === inspectId) ?? null : null;

  // Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Menu: focus first item, close on outside press / scroll / resize
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (openerRef.current?.contains(target)) return;
      setMenu(null);
    };
    const close = () => setMenu(null);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);

  useEffect(() => {
    if (snoozeId) snoozeSelectRef.current?.focus();
  }, [snoozeId]);

  useEffect(() => {
    if (inspectId) drawerCloseRef.current?.focus();
  }, [inspectId]);

  const restoreFocus = () => {
    const el = openerRef.current;
    if (el && document.contains(el)) window.setTimeout(() => el.focus(), 0);
  };

  const notify = (msg: string) => setToast({ msg, key: Date.now() });

  const openMenu = (e: React.MouseEvent<HTMLButtonElement>, id: string) => {
    if (menu?.id === id) {
      setMenu(null);
      return;
    }
    const btn = e.currentTarget;
    openerRef.current = btn;
    const r = btn.getBoundingClientRect();
    const width = 188;
    const height = 3 * 44 + 12;
    const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
    const top = r.bottom + 4 + height > window.innerHeight ? Math.max(8, r.top - height - 4) : r.bottom + 4;
    setMenu({ id, top, left });
  };

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      setMenu(null);
      restoreFocus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      setMenu(null);
    }
  };

  const acknowledge = (id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true, snoozedFor: null } : a)));
    notify(`${id} acknowledged.`);
    setMenu(null);
    restoreFocus();
  };

  const startSnooze = (id: string) => {
    setSnoozeValue(DEFAULT_SNOOZE);
    setSnoozeId(id);
    setMenu(null);
  };

  const startInspect = (id: string) => {
    setInspectId(id);
    setMenu(null);
  };

  const closeSnooze = () => {
    setSnoozeId(null);
    restoreFocus();
  };

  const confirmSnooze = () => {
    if (!snoozeAlert) return;
    setAlerts((prev) => prev.map((a) => (a.id === snoozeAlert.id ? { ...a, snoozedFor: snoozeValue } : a)));
    notify(`${snoozeAlert.id} snoozed for ${snoozeValue}.`);
    setSnoozeId(null);
    restoreFocus();
  };

  const closeDrawer = () => {
    setInspectId(null);
    restoreFocus();
  };

  const clearFilters = () => {
    setQuery("");
    setFilter("all");
  };

  return (
    <div className={styles.root}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Operations Alert Queue</h1>
            <p className={styles.subtitle}>Triage active incidents across production services.</p>
          </div>
        </header>

        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <label className={styles.srOnly} htmlFor={searchId}>
              Search alerts by ID, service, or message
            </label>
            <span className={styles.searchIcon}>
              <SearchIcon />
            </span>
            <input
              id={searchId}
              type="search"
              className={styles.search}
              placeholder="Search ID, service, or message"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div className={styles.filterGroup} role="group" aria-label="Filter by severity">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={styles.filterBtn}
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
                <span className={styles.count}>{counts[f.value]}</span>
              </button>
            ))}
          </div>
        </div>

        <p className={styles.srOnly} role="status" aria-live="polite">
          {rows.length} {rows.length === 1 ? "alert" : "alerts"} shown
        </p>

        <section className={styles.card} aria-label="Alerts">
          {rows.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <InboxIcon />
              </span>
              <h2 className={styles.emptyTitle}>No alerts match your filters</h2>
              <p className={styles.emptyText}>Try a different search term or severity to see more of the queue.</p>
              <button type="button" className={styles.secondaryBtn} onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Alerts table, scrollable">
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Service</th>
                    <th scope="col">Message</th>
                    <th scope="col" className={styles.numCol}>
                      Latency (ms)
                    </th>
                    <th scope="col">Status</th>
                    <th scope="col" className={styles.actionCol}>
                      <span className={styles.srOnly}>Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id}>
                      <td className={styles.mono}>{a.id}</td>
                      <td className={styles.service}>{a.service}</td>
                      <td className={styles.message}>{a.message}</td>
                      <td className={styles.numCol}>{a.latency.toLocaleString("en-US")}</td>
                      <td>
                        <div className={styles.badges}>
                          <span className={`${styles.badge} ${BADGE_CLASS[a.severity]}`}>{SEVERITY_LABEL[a.severity]}</span>
                          {a.acknowledged && <span className={`${styles.badge} ${styles.badgeInfo}`}>Acknowledged</span>}
                          {a.snoozedFor && <span className={`${styles.badge} ${styles.badgeInfo}`}>Snoozed {a.snoozedFor}</span>}
                        </div>
                      </td>
                      <td className={styles.actionCol}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Actions for ${a.id}`}
                          aria-haspopup="menu"
                          aria-expanded={menu?.id === a.id}
                          onClick={(e) => openMenu(e, a.id)}
                        >
                          <DotsIcon />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {menu && menuAlert && (
        <div
          ref={menuRef}
          className={styles.menu}
          role="menu"
          aria-label={`Actions for ${menuAlert.id}`}
          style={{ top: menu.top, left: menu.left }}
          onKeyDown={onMenuKey}
        >
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            disabled={menuAlert.severity === "resolved" || menuAlert.acknowledged}
            onClick={() => acknowledge(menuAlert.id)}
          >
            Acknowledge
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            disabled={menuAlert.severity === "resolved"}
            onClick={() => startSnooze(menuAlert.id)}
          >
            Snooze
          </button>
          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => startInspect(menuAlert.id)}>
            Inspect
          </button>
        </div>
      )}

      {snoozeAlert && (
        <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && closeSnooze()}>
          <div
            ref={snoozeRef}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={snoozeTitleId}
            aria-describedby={snoozeDescId}
            onKeyDown={(e) => trapKeys(e, snoozeRef.current, closeSnooze)}
          >
            <h2 id={snoozeTitleId} className={styles.dialogTitle}>
              Snooze {snoozeAlert.id}
            </h2>
            <p id={snoozeDescId} className={styles.dialogText}>
              Notifications for {snoozeAlert.service} will be paused for the selected time.
            </p>
            <label className={styles.fieldLabel} htmlFor={snoozeSelectId}>
              Snooze duration
            </label>
            <select
              id={snoozeSelectId}
              ref={snoozeSelectRef}
              className={styles.select}
              value={snoozeValue}
              onChange={(e) => setSnoozeValue(e.target.value)}
            >
              {SNOOZE_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.secondaryBtn} onClick={closeSnooze}>
                Cancel
              </button>
              <button type="button" className={styles.primaryBtn} onClick={confirmSnooze}>
                Snooze alert
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectAlert && (
        <div className={`${styles.overlay} ${styles.overlayDrawer}`} onMouseDown={(e) => e.target === e.currentTarget && closeDrawer()}>
          <aside
            ref={drawerRef}
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerTitleId}
            onKeyDown={(e) => trapKeys(e, drawerRef.current, closeDrawer)}
          >
            <div className={styles.drawerHead}>
              <h2 id={drawerTitleId} className={styles.dialogTitle}>
                {inspectAlert.id}
              </h2>
              <button ref={drawerCloseRef} type="button" className={styles.iconBtn} aria-label="Close details" onClick={closeDrawer}>
                <CloseIcon />
              </button>
            </div>
            <dl className={styles.details}>
              <div>
                <dt>Service</dt>
                <dd>{inspectAlert.service}</dd>
              </div>
              <div>
                <dt>Message</dt>
                <dd>{inspectAlert.message}</dd>
              </div>
              <div>
                <dt>Latency</dt>
                <dd className={styles.tabular}>{inspectAlert.latency.toLocaleString("en-US")} ms</dd>
              </div>
              <div>
                <dt>Severity</dt>
                <dd>
                  <span className={`${styles.badge} ${BADGE_CLASS[inspectAlert.severity]}`}>{SEVERITY_LABEL[inspectAlert.severity]}</span>
                </dd>
              </div>
              <div>
                <dt>Opened</dt>
                <dd>{inspectAlert.opened}</dd>
              </div>
              <div>
                <dt>Handling</dt>
                <dd>
                  {inspectAlert.snoozedFor
                    ? `Snoozed for ${inspectAlert.snoozedFor}`
                    : inspectAlert.acknowledged
                      ? "Acknowledged"
                      : inspectAlert.severity === "resolved"
                        ? "Closed automatically"
                        : "Awaiting acknowledgement"}
                </dd>
              </div>
            </dl>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.secondaryBtn} onClick={closeDrawer}>
                Close
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div key={toast.key} className={styles.toast}>
            <span>{toast.msg}</span>
            <button type="button" className={styles.toastClose} aria-label="Dismiss notification" onClick={() => setToast(null)}>
              <CloseIcon />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
