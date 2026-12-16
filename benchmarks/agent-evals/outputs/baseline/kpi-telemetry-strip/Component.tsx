import { useEffect, useRef, useState } from "react";
import styles from "./Component.module.css";

type Tone = "success" | "warning" | "danger" | "info";

interface Metric {
  id: string;
  label: string;
  value: string;
  unit?: string;
  delta: string;
  deltaLabel: string;
  tone: Tone;
  trend: "up" | "down" | "flat";
  hint: string;
}

const INITIAL: Metric[] = [
  {
    id: "uptime",
    label: "Uptime",
    value: "99.98",
    unit: "%",
    delta: "+0.02%",
    deltaLabel: "Healthy, up 0.02 percent",
    tone: "success",
    trend: "up",
    hint: "Last 30 days",
  },
  {
    id: "latency",
    label: "P95 Latency",
    value: "142",
    unit: "ms",
    delta: "+12ms",
    deltaLabel: "Warning, up 12 milliseconds",
    tone: "warning",
    trend: "up",
    hint: "Target under 150ms",
  },
  {
    id: "errors",
    label: "Error Rate",
    value: "0.14",
    unit: "%",
    delta: "+0.06%",
    deltaLabel: "Critical, up 0.06 percent",
    tone: "danger",
    trend: "up",
    hint: "Target under 0.10%",
  },
  {
    id: "workers",
    label: "Active Workers",
    value: "48",
    delta: "0",
    deltaLabel: "Informational, no change",
    tone: "info",
    trend: "flat",
    hint: "Of 64 provisioned",
  },
];

const ERROR_TARGET = 0.1;

function Icon({ trend }: { trend: Metric["trend"] }) {
  if (trend === "flat") {
    return (
      <svg className={styles.deltaIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M3 8h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className={styles.deltaIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M8 13V3M3.5 7.5 8 3l4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Component() {
  const [metrics, setMetrics] = useState<Metric[]>(INITIAL);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState("Just now");
  const [announce, setAnnounce] = useState("");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const errorMetric = metrics.find((m) => m.id === "errors");
  const errorValue = errorMetric ? parseFloat(errorMetric.value) : 0;
  const overTarget = errorValue > ERROR_TARGET;

  function refresh() {
    if (loading) return;
    setLoading(true);
    setAnnounce("Refreshing metrics");
    timer.current = window.setTimeout(() => {
      setMetrics((prev) =>
        prev.map((m) => {
          if (m.id === "latency") {
            const v = 130 + Math.floor(Math.random() * 30);
            return {
              ...m,
              value: String(v),
              tone: v > 150 ? "danger" : v > 140 ? "warning" : "success",
              delta: `${v >= 142 ? "+" : "-"}${Math.abs(v - 142)}ms`,
              deltaLabel: `${v > 150 ? "Critical" : v > 140 ? "Warning" : "Healthy"}, ${
                v >= 142 ? "up" : "down"
              } ${Math.abs(v - 142)} milliseconds`,
              trend: v >= 142 ? "up" : "down",
            };
          }
          if (m.id === "errors") {
            const v = 0.05 + Math.random() * 0.15;
            const over = v > ERROR_TARGET;
            return {
              ...m,
              value: v.toFixed(2),
              tone: over ? "danger" : "success",
              delta: `${over ? "+" : "-"}${Math.abs(v - ERROR_TARGET).toFixed(2)}%`,
              deltaLabel: `${over ? "Critical, above" : "Healthy, below"} target`,
              trend: over ? "up" : "down",
            };
          }
          if (m.id === "workers") {
            const v = 44 + Math.floor(Math.random() * 10);
            return {
              ...m,
              value: String(v),
              delta: v === 48 ? "0" : `${v > 48 ? "+" : "-"}${Math.abs(v - 48)}`,
              deltaLabel: `Informational, ${v === 48 ? "no change" : "changed by " + Math.abs(v - 48)}`,
              trend: v === 48 ? "flat" : v > 48 ? "up" : "down",
            };
          }
          return m;
        }),
      );
      setDismissed(false);
      setLoading(false);
      setUpdatedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setAnnounce("Metrics updated");
    }, 1200);
  }

  return (
    <section className={styles.root} aria-labelledby="health-title">
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 id="health-title" className={styles.title}>
            System Health
          </h2>
          <p className={styles.subtitle}>Updated {updatedAt}</p>
        </div>
        <button
          type="button"
          className={styles.refresh}
          onClick={refresh}
          aria-disabled={loading}
          data-loading={loading || undefined}
        >
          {loading ? (
            <svg className={styles.spinner} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
              <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          ) : (
            <svg className={styles.btnIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <span>{loading ? "Refreshing…" : "Refresh Metrics"}</span>
        </button>
      </header>

      <div className={styles.visuallyHidden} role="status" aria-live="polite">
        {announce}
      </div>

      <ul className={styles.grid} aria-busy={loading} aria-label="Key system metrics">
        {metrics.map((m) => (
          <li key={m.id} className={styles.card} data-tone={m.tone} data-loading={loading || undefined}>
            <span className={styles.label}>{m.label}</span>
            <div className={styles.valueRow}>
              <span className={styles.value}>{m.value}</span>
              {m.unit ? <span className={styles.unit}>{m.unit}</span> : null}
            </div>
            <div className={styles.footer}>
              <span className={`${styles.badge} ${styles[m.tone]}`}>
                <Icon trend={m.trend} />
                <span aria-hidden="true">{m.delta}</span>
                <span className={styles.visuallyHidden}>{m.deltaLabel}</span>
              </span>
              <span className={styles.hint}>{m.hint}</span>
            </div>
          </li>
        ))}
      </ul>

      {overTarget && !dismissed ? (
        <div className={styles.alert} role="alert">
          <svg className={styles.alertIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M12 3 2 21h20L12 3Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M12 10v5M12 18v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <div className={styles.alertBody}>
            <strong className={styles.alertTitle}>Error rate above target</strong>
            <p className={styles.alertText}>
              Current error rate is <span className={styles.num}>{errorMetric?.value}%</span>, above the{" "}
              <span className={styles.num}>{ERROR_TARGET.toFixed(2)}%</span> target. Investigate recent deploys and
              upstream dependencies.
            </p>
          </div>
          <button type="button" className={styles.dismiss} onClick={() => setDismissed(true)} aria-label="Dismiss error rate alert">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={styles.btnIcon}>
              <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}
    </section>
  );
}
