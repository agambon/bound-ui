import { useEffect, useRef, useState } from "react";
import styles from "./Component.module.css";

type Tone = "success" | "warning" | "danger" | "info";

interface Metric {
  id: string;
  label: string;
  value: string;
  unit?: string;
  delta: string;
  tone: Tone;
  toneLabel: string;
  note: string;
}

const ERROR_TARGET = 0.1;

const INITIAL: Metric[] = [
  { id: "uptime", label: "Uptime", value: "99.98", unit: "%", delta: "+0.02%", tone: "success", toneLabel: "Improved", note: "vs. previous 24h" },
  { id: "latency", label: "P95 Latency", value: "142", unit: "ms", delta: "+12ms", tone: "warning", toneLabel: "Slower", note: "vs. previous 24h" },
  { id: "errors", label: "Error Rate", value: "0.14", unit: "%", delta: "+0.05%", tone: "danger", toneLabel: "Worse", note: `Target below ${ERROR_TARGET.toFixed(2)}%` },
  { id: "workers", label: "Active Workers", value: "48", delta: "+4", tone: "info", toneLabel: "Scaled up", note: "of 64 capacity" },
];

function Icon({ tone }: { tone: Tone }) {
  const paths: Record<Tone, string> = {
    success: "M3 8.5l3 3 7-7",
    warning: "M8 3v6M8 12v.5",
    danger: "M4 4l8 8M12 4l-8 8",
    info: "M8 7v5M8 4v.5",
  };
  return (
    <svg className={styles.badgeIcon} viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path d={paths[tone]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Component() {
  const [metrics, setMetrics] = useState<Metric[]>(INITIAL);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updated, setUpdated] = useState("Just now");
  const [announce, setAnnounce] = useState("");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const errorMetric = metrics.find((m) => m.id === "errors")!;
  const errorValue = parseFloat(errorMetric.value);
  const exceeded = errorValue > ERROR_TARGET;

  function refresh() {
    if (loading) return;
    setLoading(true);
    setAnnounce("Refreshing metrics");
    timer.current = window.setTimeout(() => {
      setMetrics((prev) =>
        prev.map((m) => {
          if (m.id === "errors") {
            const next = Math.max(0.03, errorValue + (Math.random() - 0.55) * 0.08);
            const over = next > ERROR_TARGET;
            return { ...m, value: next.toFixed(2), tone: over ? "danger" : "success", toneLabel: over ? "Worse" : "Within target", delta: `${over ? "+" : "-"}${Math.abs(next - errorValue).toFixed(2)}%` };
          }
          if (m.id === "latency") {
            const next = Math.round(120 + Math.random() * 50);
            return { ...m, value: String(next), tone: next > 150 ? "warning" : "success", toneLabel: next > 150 ? "Slower" : "Healthy" };
          }
          return m;
        })
      );
      setDismissed(false);
      setLoading(false);
      setUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setAnnounce("Metrics updated");
    }, 1200);
  }

  return (
    <section className={styles.root} aria-labelledby="health-title">
      <header className={styles.header}>
        <div>
          <h2 id="health-title" className={styles.title}>System Health</h2>
          <p className={styles.sub}>Last updated: <span className={styles.num}>{updated}</span></p>
        </div>
        <button type="button" className={styles.button} onClick={refresh} aria-busy={loading} disabled={loading}>
          {loading ? (
            <svg className={styles.spinner} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
              <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
              <path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v4h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <span>{loading ? "Refreshing…" : "Refresh Metrics"}</span>
        </button>
      </header>

      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>

      <ul className={styles.grid} aria-label="Key metrics">
        {metrics.map((m) => (
          <li key={m.id} className={styles.card} data-loading={loading || undefined}>
            <h3 className={styles.label}>{m.label}</h3>
            <p className={styles.value}>
              <span className={styles.num}>{m.value}</span>
              {m.unit && <span className={styles.unit}>{m.unit}</span>}
            </p>
            <div className={styles.metaRow}>
              <span className={`${styles.badge} ${styles[m.tone]}`}>
                <Icon tone={m.tone} />
                <span className={styles.num}>{m.delta}</span>
                <span className={styles.srOnly}>{m.toneLabel}</span>
              </span>
              <span className={styles.note}>{m.note}</span>
            </div>
          </li>
        ))}
      </ul>

      {exceeded && !dismissed && (
        <div className={styles.alert} role="alert">
          <svg className={styles.alertIcon} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <path d="M12 3l10 18H2L12 3z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M12 10v5M12 18v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <p className={styles.alertText}>
            <strong>Error rate above target.</strong> Currently <span className={styles.num}>{errorMetric.value}%</span>, target is below <span className={styles.num}>{ERROR_TARGET.toFixed(2)}%</span>. Investigate recent deploys.
          </p>
          <button type="button" className={styles.dismiss} onClick={() => setDismissed(true)} aria-label="Dismiss error rate warning">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
