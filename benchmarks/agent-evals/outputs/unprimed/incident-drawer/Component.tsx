import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import styles from "./Component.module.css";

type TabKey = "overview" | "timeline" | "payload";
type Status = "Investigating" | "Escalated" | "Resolved";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "timeline", label: "Timeline" },
  { key: "payload", label: "Payload" },
];

const TIMELINE = [
  { time: "14:02:11", text: "Alert fired: p95 latency above 1200 ms", latency: "1,240 ms" },
  { time: "14:05:47", text: "On-call engineer acknowledged", latency: "1,310 ms" },
  { time: "14:12:03", text: "Rolled back deploy 4.18.2", latency: "980 ms" },
  { time: "14:19:30", text: "Connection pool saturation confirmed", latency: "1,150 ms" },
];

const PAYLOAD = `{
  "incident": "INC-2043",
  "service": "checkout-api",
  "region": "eu-west-1",
  "errorRate": 0.082,
  "impactedOrders": 312,
  "revenueAtRisk": "$18,420.00"
}`;

const STACK = `Error: connect ETIMEDOUT 10.0.4.21:5432
    at TCPConnectWrap.afterConnect (node:net:1555:16)
    at Pool.acquire (db/pool.js:88:13)
    at OrderService.create (services/order.js:142:21)
    at async handler (routes/checkout.js:57:5)`;

function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className={open ? styles.chevOpen : styles.chev}>
      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Component() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>("overview");
  const [status, setStatus] = useState<Status>("Investigating");
  const [stackOpen, setStackOpen] = useState(false);
  const [confirmEscalate, setConfirmEscalate] = useState(false);
  const [toast, setToast] = useState("");

  const uid = useId();
  const titleId = `${uid}-title`;
  const stackId = `${uid}-stack`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({ overview: null, timeline: null, payload: null });

  const close = useCallback(() => {
    setOpen(false);
    setConfirmEscalate(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmEscalate) setConfirmEscalate(false);
        else close();
        return;
      }
      if (e.key === "Tab" && drawerRef.current) {
        const els = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        const first = els[0];
        const last = els[els.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close, confirmEscalate]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = TABS.length - 1;
    else return;
    e.preventDefault();
    const next = TABS[n];
    if (!next) return;
    setTab(next.key);
    tabRefs.current[next.key]?.focus();
  };

  const statusClass =
    status === "Resolved" ? styles.badgeSuccess : status === "Escalated" ? styles.badgeWarning : styles.badgeInfo;

  const doEscalate = () => {
    setStatus("Escalated");
    setConfirmEscalate(false);
    setToast("Incident escalated to the secondary on-call team.");
  };
  const doResolve = () => {
    setStatus("Resolved");
    setToast("Incident marked as resolved.");
  };

  return (
    <div className={styles.root}>
      <section className={styles.summary} aria-label="Incident summary">
        <div className={styles.summaryMain}>
          <span className={`${styles.badge} ${styles.badgeDanger}`}>Critical</span>
          <div className={styles.summaryText}>
            <p className={styles.summaryTitle}>INC-2043 · Checkout API timeouts</p>
            <p className={styles.summaryMeta}>
              <span className={styles.num}>312</span> orders affected · p95 <span className={styles.num}>1,240 ms</span>
            </p>
          </div>
        </div>
        <span className={`${styles.badge} ${statusClass}`}>{status}</span>
        <button ref={triggerRef} type="button" className={styles.btnPrimary} onClick={() => setOpen(true)} aria-haspopup="dialog">
          Inspect incident
        </button>
      </section>

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {open && (
        <div className={styles.overlay} onClick={close}>
          <div
            ref={drawerRef}
            className={styles.drawer}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
          >
            <header className={styles.drawerHeader}>
              <div className={styles.headerText}>
                <h2 id={titleId} className={styles.title}>
                  INC-2043 · Checkout API timeouts
                </h2>
                <div className={styles.badges}>
                  <span className={`${styles.badge} ${styles.badgeDanger}`}>Critical</span>
                  <span className={`${styles.badge} ${statusClass}`}>{status}</span>
                </div>
              </div>
              <button ref={closeRef} type="button" className={styles.iconBtn} onClick={close} aria-label="Close incident details">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                  <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                </svg>
              </button>
            </header>

            <div className={styles.tabList} role="tablist" aria-label="Incident sections">
              {TABS.map((t, i) => (
                <button
                  key={t.key}
                  ref={(el) => {
                    tabRefs.current[t.key] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${t.key}`}
                  aria-selected={tab === t.key}
                  aria-controls={`${uid}-panel-${t.key}`}
                  tabIndex={tab === t.key ? 0 : -1}
                  className={tab === t.key ? styles.tabActive : styles.tab}
                  onClick={() => setTab(t.key)}
                  onKeyDown={(e) => onTabKey(e, i)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className={styles.body}>
              <div
                role="tabpanel"
                id={`${uid}-panel-${tab}`}
                aria-labelledby={`${uid}-tab-${tab}`}
                tabIndex={0}
                className={styles.panel}
              >
                {tab === "overview" && (
                  <dl className={styles.defs}>
                    <div><dt>Service</dt><dd>checkout-api</dd></div>
                    <div><dt>Region</dt><dd>eu-west-1</dd></div>
                    <div><dt>Started</dt><dd className={styles.num}>14:02 UTC</dd></div>
                    <div><dt>Error rate</dt><dd className={styles.num}>8.2%</dd></div>
                    <div><dt>Revenue at risk</dt><dd className={styles.num}>$18,420.00</dd></div>
                    <div><dt>Owner</dt><dd>Payments platform</dd></div>
                  </dl>
                )}
                {tab === "timeline" && (
                  <ol className={styles.timeline}>
                    {TIMELINE.map((e) => (
                      <li key={e.time} className={styles.event}>
                        <span className={`${styles.num} ${styles.time}`}>{e.time}</span>
                        <span className={styles.eventText}>{e.text}</span>
                        <span className={`${styles.num} ${styles.latency}`}>{e.latency}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {tab === "payload" && (
                  <pre className={styles.code} tabIndex={0} aria-label="Incident payload JSON">
                    <code>{PAYLOAD}</code>
                  </pre>
                )}
              </div>

              <div className={styles.stack}>
                <button
                  type="button"
                  className={styles.stackToggle}
                  aria-expanded={stackOpen}
                  aria-controls={stackId}
                  onClick={() => setStackOpen((v) => !v)}
                >
                  <Chevron open={stackOpen} />
                  Diagnostic stack trace
                </button>
                {stackOpen && (
                  <pre id={stackId} className={styles.code} tabIndex={0} aria-label="Stack trace">
                    <code>{STACK}</code>
                  </pre>
                )}
              </div>
            </div>

            <footer className={styles.footer}>
              {confirmEscalate ? (
                <div className={styles.confirm} role="alertdialog" aria-modal="true" aria-labelledby={`${uid}-confirm`}>
                  <p id={`${uid}-confirm`} className={styles.confirmText}>
                    Escalate to the secondary on-call team?
                  </p>
                  <div className={styles.actions}>
                    <button type="button" className={styles.btnSecondary} onClick={() => setConfirmEscalate(false)} autoFocus>
                      Cancel
                    </button>
                    <button type="button" className={styles.btnDanger} onClick={doEscalate}>
                      Confirm escalation
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => setConfirmEscalate(true)}
                    disabled={status !== "Investigating"}
                  >
                    Escalate
                  </button>
                  <button type="button" className={styles.btnPrimary} onClick={doResolve} disabled={status === "Resolved"}>
                    Mark Resolved
                  </button>
                </div>
              )}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
