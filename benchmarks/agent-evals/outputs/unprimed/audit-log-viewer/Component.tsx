import { useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./Component.module.css";

type Tone = "success" | "warning" | "danger" | "info";

interface AuditEvent {
  id: string;
  iso: string;
  display: string;
  actor: string;
  email: string;
  action: string;
  tone: Tone;
  target: string;
  ip: string;
  requestId: string;
}

const EVENTS: AuditEvent[] = [
  {
    id: "e1",
    iso: "2026-12-15T09:42:18Z",
    display: "Dec 15, 2026 09:42:18",
    actor: "Maya Okafor",
    email: "maya.okafor@example.com",
    action: "Signed in",
    tone: "success",
    target: "Admin console",
    ip: "203.0.113.24",
    requestId: "req_8f3a21c9d4",
  },
  {
    id: "e2",
    iso: "2026-12-15T09:15:02Z",
    display: "Dec 15, 2026 09:15:02",
    actor: "Daniel Reyes",
    email: "daniel.reyes@example.com",
    action: "Role changed",
    tone: "warning",
    target: "user: j.park (Editor to Admin)",
    ip: "198.51.100.77",
    requestId: "req_2b7e90a1ff",
  },
  {
    id: "e3",
    iso: "2026-12-14T22:03:51Z",
    display: "Dec 14, 2026 22:03:51",
    actor: "Priya Nair",
    email: "priya.nair@example.com",
    action: "API key revoked",
    tone: "danger",
    target: "key: prod-ingest-04",
    ip: "192.0.2.153",
    requestId: "req_c41d77be02",
  },
  {
    id: "e4",
    iso: "2026-12-14T17:30:44Z",
    display: "Dec 14, 2026 17:30:44",
    actor: "Tomas Lindqvist",
    email: "tomas.lindqvist@example.com",
    action: "Policy updated",
    tone: "info",
    target: "MFA policy: Required",
    ip: "203.0.113.9",
    requestId: "req_90ae5d3c18",
  },
  {
    id: "e5",
    iso: "2026-12-14T11:08:29Z",
    display: "Dec 14, 2026 11:08:29",
    actor: "Maya Okafor",
    email: "maya.okafor@example.com",
    action: "Export downloaded",
    tone: "info",
    target: "Billing report (Nov 2026)",
    ip: "203.0.113.24",
    requestId: "req_5d02f8e7a6",
  },
];

const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function SearchIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M3 3l8 8M11 3l-8 8" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.5V11M8 5.2v.1" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 2.5L8 6l-3.5 3.5" />
    </svg>
  );
}

export default function Component() {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const searchId = useId();
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const popRef = useRef<HTMLDivElement | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return EVENTS;
    return EVENTS.filter(
      (e) => e.actor.toLowerCase().includes(q) || e.email.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        const id = openId;
        setOpenId(null);
        btnRefs.current[id]?.focus();
      }
    };
    const onDown = (ev: MouseEvent) => {
      const t = ev.target as Node;
      if (popRef.current?.contains(t)) return;
      if (btnRefs.current[openId]?.contains(t)) return;
      setOpenId(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [openId]);

  useEffect(() => {
    if (openId && !rows.some((r) => r.id === openId)) setOpenId(null);
  }, [rows, openId]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      /* clipboard may be unavailable; still show feedback state */
    }
    setCopied(value);
  };

  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
          <ol className={styles.crumbList}>
            <li className={styles.crumb}>
              <a href="#organization" className={styles.crumbLink}>Organization</a>
              <ChevronIcon />
            </li>
            <li className={styles.crumb}>
              <a href="#security" className={styles.crumbLink}>Security</a>
              <ChevronIcon />
            </li>
            <li className={styles.crumb}>
              <span aria-current="page" className={styles.crumbCurrent}>Audit Log</span>
            </li>
          </ol>
        </nav>

        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className={styles.title}>Audit Log</h1>
            <p className={styles.subtitle}>
              Review security events across your organization, newest first.
            </p>
          </div>
          <div className={styles.search}>
            <label htmlFor={searchId} className={styles.searchLabel}>Actor</label>
            <div className={styles.searchField}>
              <span className={styles.searchIcon}><SearchIcon /></span>
              <input
                id={searchId}
                type="search"
                className={styles.searchInput}
                placeholder="Search by actor name or email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  className={styles.clearBtn}
                  aria-label="Clear actor search"
                  onClick={() => setQuery("")}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          </div>
        </header>

        <p className={styles.count} role="status" aria-live="polite">
          Showing <span className={styles.num}>{rows.length}</span> of{" "}
          <span className={styles.num}>{EVENTS.length}</span> events
        </p>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Security events in chronological order, newest first</caption>
            <thead>
              <tr>
                <th scope="col" className={styles.th}>Timestamp</th>
                <th scope="col" className={styles.th}>Actor</th>
                <th scope="col" className={styles.th}>Action</th>
                <th scope="col" className={styles.th}>Target</th>
                <th scope="col" className={`${styles.th} ${styles.thEnd}`}>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const open = openId === e.id;
                const popId = `pop-${e.id}`;
                const titleId = `pop-title-${e.id}`;
                return (
                  <tr key={e.id} className={styles.row}>
                    <td className={`${styles.td} ${styles.tdTime}`} data-label="Timestamp">
                      <time dateTime={e.iso} className={styles.num}>{e.display}</time>
                    </td>
                    <td className={styles.td} data-label="Actor">
                      <div className={styles.actor}>
                        <span className={styles.avatar} aria-hidden="true">{initials(e.actor)}</span>
                        <span className={styles.actorText}>
                          <span className={styles.actorName}>{e.actor}</span>
                          <span className={styles.actorEmail}>{e.email}</span>
                        </span>
                      </div>
                    </td>
                    <td className={styles.td} data-label="Action">
                      <span className={`${styles.badge} ${styles[e.tone]}`}>
                        <span className={styles.dot} aria-hidden="true" />
                        {e.action}
                      </span>
                    </td>
                    <td className={`${styles.td} ${styles.tdTarget}`} data-label="Target">
                      {e.target}
                    </td>
                    <td className={`${styles.td} ${styles.tdEnd}`} data-label="Details">
                      <div className={styles.popAnchor}>
                        <button
                          type="button"
                          ref={(el) => {
                            btnRefs.current[e.id] = el;
                          }}
                          className={styles.detailsBtn}
                          aria-expanded={open}
                          aria-controls={open ? popId : undefined}
                          aria-haspopup="dialog"
                          onClick={() => setOpenId(open ? null : e.id)}
                        >
                          <InfoIcon />
                          <span>Details</span>
                          <span className={styles.srOnly}>
                            for {e.action} by {e.actor}
                          </span>
                        </button>
                        {open && (
                          <div
                            ref={popRef}
                            id={popId}
                            role="dialog"
                            aria-modal="false"
                            aria-labelledby={titleId}
                            className={styles.popover}
                          >
                            <div className={styles.popHead}>
                              <h2 id={titleId} className={styles.popTitle}>Event metadata</h2>
                              <button
                                type="button"
                                className={styles.popClose}
                                aria-label="Close details"
                                onClick={() => {
                                  setOpenId(null);
                                  btnRefs.current[e.id]?.focus();
                                }}
                              >
                                <CloseIcon />
                              </button>
                            </div>
                            <dl className={styles.meta}>
                              <div className={styles.metaRow}>
                                <dt>IP address</dt>
                                <dd>
                                  <code className={styles.code}>{e.ip}</code>
                                  <button
                                    type="button"
                                    className={styles.copyBtn}
                                    onClick={() => copy(e.ip)}
                                    aria-label={`Copy IP address ${e.ip}`}
                                  >
                                    {copied === e.ip ? "Copied" : "Copy"}
                                  </button>
                                </dd>
                              </div>
                              <div className={styles.metaRow}>
                                <dt>Request ID</dt>
                                <dd>
                                  <code className={styles.code}>{e.requestId}</code>
                                  <button
                                    type="button"
                                    className={styles.copyBtn}
                                    onClick={() => copy(e.requestId)}
                                    aria-label={`Copy request ID ${e.requestId}`}
                                  >
                                    {copied === e.requestId ? "Copied" : "Copy"}
                                  </button>
                                </dd>
                              </div>
                            </dl>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {rows.length === 0 && (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>No events match this actor</p>
              <p className={styles.emptyText}>Try a different name or email.</p>
              <button type="button" className={styles.resetBtn} onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
