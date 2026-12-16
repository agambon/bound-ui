import { useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./Component.module.css";

type AuditEvent = {
  id: string;
  timestamp: string;
  iso: string;
  actor: string;
  initials: string;
  action: string;
  tone: "success" | "warning" | "danger" | "info";
  target: string;
  ip: string;
  requestId: string;
};

const EVENTS: AuditEvent[] = [
  {
    id: "e1",
    timestamp: "Dec 15, 2026 09:42:18",
    iso: "2026-12-15T09:42:18Z",
    actor: "Priya Raman",
    initials: "PR",
    action: "Rotated API key",
    tone: "info",
    target: "key/prod-payments-01",
    ip: "203.0.113.24",
    requestId: "req_8f2a91c4d7",
  },
  {
    id: "e2",
    timestamp: "Dec 15, 2026 09:17:03",
    iso: "2026-12-15T09:17:03Z",
    actor: "Marcus Webb",
    initials: "MW",
    action: "Changed role to Admin",
    tone: "warning",
    target: "user/jlindqvist",
    ip: "198.51.100.77",
    requestId: "req_3b7e20aa51",
  },
  {
    id: "e3",
    timestamp: "Dec 15, 2026 08:55:41",
    iso: "2026-12-15T08:55:41Z",
    actor: "Elena Voss",
    initials: "EV",
    action: "Deleted audit export",
    tone: "danger",
    target: "export/q3-compliance.csv",
    ip: "192.0.2.119",
    requestId: "req_c940de1b62",
  },
  {
    id: "e4",
    timestamp: "Dec 14, 2026 22:08:56",
    iso: "2026-12-14T22:08:56Z",
    actor: "Tomás Herrera",
    initials: "TH",
    action: "Enabled SSO enforcement",
    tone: "success",
    target: "org/settings/sso",
    ip: "203.0.113.200",
    requestId: "req_51d6f08e93",
  },
  {
    id: "e5",
    timestamp: "Dec 14, 2026 18:31:12",
    iso: "2026-12-14T18:31:12Z",
    actor: "Priya Raman",
    initials: "PR",
    action: "Failed sign-in (3 attempts)",
    tone: "warning",
    target: "session/web-console",
    ip: "198.51.100.5",
    requestId: "req_a07c4432fe",
  },
];

function DetailsPopover({ event }: { event: AuditEvent }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(event.requestId);
    } catch {
      /* clipboard unavailable; still show feedback */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className={styles.popWrap} ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className={styles.detailsBtn}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="8" cy="8" r="6.25" />
          <path d="M8 7.25V11M8 5v.01" />
        </svg>
        <span>Details</span>
        <span className={styles.srOnly}>for event {event.requestId}</span>
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-labelledby={titleId} className={styles.popover}>
          <h3 id={titleId} className={styles.popTitle}>Event metadata</h3>
          <dl className={styles.meta}>
            <dt>IP address</dt>
            <dd>{event.ip}</dd>
            <dt>Request ID</dt>
            <dd>{event.requestId}</dd>
          </dl>
          <button type="button" className={styles.copyBtn} onClick={copy}>
            {copied ? "Copied" : "Copy request ID"}
          </button>
          <span className={styles.srOnly} role="status">{copied ? "Request ID copied" : ""}</span>
        </div>
      )}
    </div>
  );
}

export default function Component() {
  const [query, setQuery] = useState("");
  const searchId = useId();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? EVENTS.filter((e) => e.actor.toLowerCase().includes(q)) : EVENTS;
  }, [query]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <nav aria-label="Breadcrumb">
          <ol className={styles.crumbs}>
            <li><a href="#organization">Organization</a></li>
            <li><a href="#security">Security</a></li>
            <li aria-current="page">Audit Log</li>
          </ol>
        </nav>
        <h1 className={styles.title}>Audit Trail</h1>
        <p className={styles.subtitle}>
          A chronological record of security-relevant activity across your organization.
        </p>
      </header>

      <div className={styles.toolbar}>
        <label htmlFor={searchId} className={styles.label}>Actor</label>
        <div className={styles.searchWrap}>
          <svg aria-hidden="true" className={styles.searchIcon} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="7" cy="7" r="4.75" />
            <path d="M10.5 10.5L14 14" />
          </svg>
          <input
            id={searchId}
            type="search"
            className={styles.search}
            placeholder="Search by actor name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>
        <p className={styles.count} role="status">
          {rows.length} of {EVENTS.length} events
        </p>
      </div>

      <div className={styles.tableWrap} role="region" aria-label="Security events" tabIndex={0}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Timestamp</th>
              <th scope="col">Actor</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col"><span className={styles.srOnly}>Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td data-label="Timestamp" className={styles.num}>
                  <time dateTime={e.iso}>{e.timestamp}</time>
                </td>
                <td data-label="Actor">
                  <span className={styles.actor}>
                    <span className={styles.avatar} aria-hidden="true">{e.initials}</span>
                    <span className={styles.actorName}>{e.actor}</span>
                  </span>
                </td>
                <td data-label="Action">
                  <span className={`${styles.badge} ${styles[e.tone]}`}>{e.action}</span>
                </td>
                <td data-label="Target"><code className={styles.target}>{e.target}</code></td>
                <td data-label="Details" className={styles.detailsCell}>
                  <DetailsPopover event={e} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className={styles.empty}>No events match that actor.</p>
        )}
      </div>
    </div>
  );
}
