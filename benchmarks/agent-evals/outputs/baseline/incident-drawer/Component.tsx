import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import styles from "./Component.module.css";

type Severity = "SEV-1" | "SEV-2" | "SEV-3";
type Status = "Investigating" | "Escalated" | "Resolved";
type TabKey = "overview" | "timeline" | "payload";

interface TimelineEntry {
  id: string;
  time: string;
  actor: string;
  text: string;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "timeline", label: "Timeline" },
  { key: "payload", label: "Payload" },
];

const INITIAL_TIMELINE: TimelineEntry[] = [
  { id: "t4", time: "14:32", actor: "On-call", text: "Rolled back checkout-api to v412. Error rate still elevated." },
  { id: "t3", time: "14:21", actor: "Priya N.", text: "Acknowledged page and began investigating." },
  { id: "t2", time: "14:18", actor: "PagerDuty", text: "Paged primary on-call for checkout-api." },
  { id: "t1", time: "14:17", actor: "Monitor", text: "Error rate exceeded 5% for 3 consecutive minutes." },
];

const PAYLOAD = {
  incident_id: "INC-20418",
  service: "checkout-api",
  region: "eu-west-1",
  error_rate: 0.087,
  p95_latency_ms: 2840,
  affected_requests: 12904,
  release: "v413",
  tags: ["payments", "customer-facing"],
};

const STACK_TRACE = `TimeoutError: upstream request timed out after 2500ms
    at PaymentGateway.charge (src/payments/gateway.ts:142:11)
    at CheckoutService.submit (src/checkout/service.ts:88:23)
    at async handler (src/routes/checkout.ts:37:5)
    at async Router.dispatch (node_modules/router/index.js:214:9)
Caused by: ECONNRESET read at TLSSocket.onStreamRead`;

const SEVERITY_CLASS: Record<Severity, string> = {
  "SEV-1": styles.badgeDanger ?? "",
  "SEV-2": styles.badgeWarning ?? "",
  "SEV-3": styles.badgeInfo ?? "",
};

const STATUS_CLASS: Record<Status, string> = {
  Investigating: styles.badgeInfo ?? "",
  Escalated: styles.badgeDanger ?? "",
  Resolved: styles.badgeSuccess ?? "",
};

function nowLabel(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function Badge({ className, label, kind }: { className: string; label: string; kind: string }) {
  return (
    <span className={`${styles.badge} ${className}`}>
      <svg className={styles.badgeDot} viewBox="0 0 8 8" aria-hidden="true" focusable="false">
        <circle cx="4" cy="4" r="4" fill="currentColor" />
      </svg>
      <span className={styles.visuallyHidden}>{kind}: </span>
      {label}
    </span>
  );
}

export default function Component() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>("overview");
  const [traceOpen, setTraceOpen] = useState(false);
  const [severity, setSeverity] = useState<Severity>("SEV-2");
  const [status, setStatus] = useState<Status>("Investigating");
  const [timeline, setTimeline] = useState<TimelineEntry[]>(INITIAL_TIMELINE);
  const [toast, setToast] = useState<string | null>(null);

  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const traceId = `${uid}-trace`;
  const tabId = (k: TabKey) => `${uid}-tab-${k}`;
  const panelId = (k: TabKey) => `${uid}-panel-${k}`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    overview: null,
    timeline: null,
    payload: null,
  });
  const toastTimer = useRef<number | undefined>(undefined);

  const closeDrawer = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Escape closes; focus moves in on open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer();
      }
    };
    document.addEventListener("keydown", onKey);
    const raf = requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      document.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
    };
  }, [open, closeDrawer]);

  const onDrawerKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !drawerRef.current) return;
    const focusables = Array.from(
      drawerRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const onTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    const key = TABS[next]?.key;
    if (!key) return;
    setTab(key);
    tabRefs.current[key]?.focus();
  };

  const addTimeline = (actor: string, text: string) => {
    setTimeline((prev) => [{ id: `t${Date.now()}`, time: nowLabel(), actor, text }, ...prev]);
  };

  const escalate = () => {
    setSeverity("SEV-1");
    setStatus("Escalated");
    addTimeline("You", "Escalated to SEV-1 and paged the engineering manager.");
    showToast("Incident escalated to SEV-1.");
  };

  const resolve = () => {
    setStatus("Resolved");
    addTimeline("You", "Marked the incident as resolved.");
    showToast("Incident marked as resolved.");
  };

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(PAYLOAD, null, 2));
      showToast("Payload copied to clipboard.");
    } catch {
      showToast("Copy failed. Select the text and copy manually.");
    }
  };

  const resolved = status === "Resolved";
  const escalated = status === "Escalated";

  return (
    <div className={styles.root}>
      <section className={styles.summary} aria-label="Incident summary">
        <div className={styles.summaryMain}>
          <p className={styles.eyebrow}>INC-20418</p>
          <h2 className={styles.summaryTitle}>Elevated checkout errors in eu-west-1</h2>
          <div className={styles.badgeRow}>
            <Badge kind="Severity" label={severity} className={SEVERITY_CLASS[severity]} />
            <Badge kind="Status" label={status} className={STATUS_CLASS[status]} />
            <span className={styles.meta}>
              <span className={styles.tabular}>12,904</span> requests affected
            </span>
          </div>
        </div>
        <button
          ref={triggerRef}
          type="button"
          className={`${styles.btn} ${styles.btnPrimary}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          Inspect incident
        </button>
      </section>

      <div
        className={styles.scrim}
        data-open={open}
        aria-hidden="true"
        onClick={closeDrawer}
      />

      <div
        ref={drawerRef}
        className={styles.drawer}
        data-open={open}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onKeyDown={onDrawerKeyDown}
      >
        <header className={styles.drawerHeader}>
          <div className={styles.headerText}>
            <p className={styles.eyebrow}>INC-20418</p>
            <h2 id={titleId} className={styles.drawerTitle}>
              Elevated checkout errors in eu-west-1
            </h2>
            <div className={styles.badgeRow}>
              <Badge kind="Severity" label={severity} className={SEVERITY_CLASS[severity]} />
              <Badge kind="Status" label={status} className={STATUS_CLASS[status]} />
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className={styles.iconBtn}
            aria-label="Close incident details"
            onClick={closeDrawer}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
              <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
            </svg>
          </button>
        </header>

        <div className={styles.tablist} role="tablist" aria-label="Incident sections">
          {TABS.map((t, i) => (
            <button
              key={t.key}
              ref={(el) => {
                tabRefs.current[t.key] = el;
              }}
              id={tabId(t.key)}
              type="button"
              role="tab"
              className={styles.tab}
              aria-selected={tab === t.key}
              aria-controls={panelId(t.key)}
              tabIndex={tab === t.key ? 0 : -1}
              onClick={() => setTab(t.key)}
              onKeyDown={(e) => onTabKeyDown(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className={styles.body}>
          <div
            id={panelId("overview")}
            role="tabpanel"
            aria-labelledby={tabId("overview")}
            hidden={tab !== "overview"}
            className={styles.panel}
          >
            <p id={descId} className={styles.lead}>
              Payment authorizations are timing out after the v413 release. Customers see intermittent
              failures at the final checkout step.
            </p>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>Service</dt>
                <dd>checkout-api</dd>
              </div>
              <div className={styles.fact}>
                <dt>Region</dt>
                <dd>eu-west-1</dd>
              </div>
              <div className={styles.fact}>
                <dt>Error rate</dt>
                <dd className={styles.tabular}>8.7%</dd>
              </div>
              <div className={styles.fact}>
                <dt>p95 latency</dt>
                <dd className={styles.tabular}>2,840 ms</dd>
              </div>
              <div className={styles.fact}>
                <dt>Owner</dt>
                <dd>Priya N.</dd>
              </div>
              <div className={styles.fact}>
                <dt>Started</dt>
                <dd className={styles.tabular}>14:17 UTC</dd>
              </div>
            </dl>

            <div className={styles.trace}>
              <button
                type="button"
                className={styles.traceToggle}
                aria-expanded={traceOpen}
                aria-controls={traceId}
                onClick={() => setTraceOpen((v) => !v)}
              >
                <svg
                  className={styles.chevron}
                  data-open={traceOpen}
                  viewBox="0 0 20 20"
                  width="16"
                  height="16"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M7 4l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
                Diagnostic stack trace
              </button>
              <div id={traceId} role="region" aria-label="Stack trace" hidden={!traceOpen}>
                <pre className={styles.code} tabIndex={0}>
                  <code>{STACK_TRACE}</code>
                </pre>
              </div>
            </div>
          </div>

          <div
            id={panelId("timeline")}
            role="tabpanel"
            aria-labelledby={tabId("timeline")}
            hidden={tab !== "timeline"}
            className={styles.panel}
          >
            <ol className={styles.timeline}>
              {timeline.map((entry) => (
                <li key={entry.id} className={styles.timelineItem}>
                  <span className={`${styles.time} ${styles.tabular}`}>{entry.time}</span>
                  <div>
                    <p className={styles.actor}>{entry.actor}</p>
                    <p className={styles.eventText}>{entry.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div
            id={panelId("payload")}
            role="tabpanel"
            aria-labelledby={tabId("payload")}
            hidden={tab !== "payload"}
            className={styles.panel}
          >
            <div className={styles.payloadBar}>
              <p className={styles.payloadLabel}>Alert payload (JSON)</p>
              <button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={copyPayload}>
                Copy
              </button>
            </div>
            <pre className={styles.code} tabIndex={0}>
              <code>{JSON.stringify(PAYLOAD, null, 2)}</code>
            </pre>
          </div>
        </div>

        <footer className={styles.footer}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSecondary}`}
            onClick={escalate}
            disabled={escalated || resolved}
          >
            Escalate
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={resolve}
            disabled={resolved}
          >
            {resolved ? "Resolved" : "Mark Resolved"}
          </button>
        </footer>
      </div>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && <p className={styles.toast}>{toast}</p>}
      </div>
    </div>
  );
}
