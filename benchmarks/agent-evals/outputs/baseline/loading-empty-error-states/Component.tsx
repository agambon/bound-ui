import { useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type ViewState = "loaded" | "loading" | "empty" | "error";
type ServiceStatus = "healthy" | "degraded" | "down";

interface Service {
  id: string;
  name: string;
  description: string;
  status: ServiceStatus;
  region: string;
  latencyMs: number;
}

const SERVICES: Service[] = [
  {
    id: "svc-1",
    name: "Auth Gateway",
    description: "Token issuance and session validation.",
    status: "healthy",
    region: "us-east-1",
    latencyMs: 42,
  },
  {
    id: "svc-2",
    name: "Billing API",
    description: "Invoices, subscriptions, and payment webhooks.",
    status: "degraded",
    region: "eu-west-1",
    latencyMs: 318,
  },
  {
    id: "svc-3",
    name: "Media Pipeline",
    description: "Image and video transcoding workers.",
    status: "down",
    region: "ap-southeast-2",
    latencyMs: 0,
  },
];

const VIEWS: { value: ViewState; label: string }[] = [
  { value: "loaded", label: "Loaded" },
  { value: "loading", label: "Loading" },
  { value: "empty", label: "Empty" },
  { value: "error", label: "Error" },
];

const STATUS_LABEL: Record<ServiceStatus, string> = {
  healthy: "Healthy",
  degraded: "Degraded",
  down: "Down",
};

function StatusIcon({ status }: { status: ServiceStatus }) {
  if (status === "healthy") {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === "degraded") {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <path d="M8 2l6.5 11.5h-13z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M8 6.5v3M8 11.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Component() {
  const [view, setView] = useState<ViewState>("loaded");
  const [services, setServices] = useState<Service[]>(SERVICES);
  const [created, setCreated] = useState(0);
  const groupId = useId();
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = index;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % VIEWS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + VIEWS.length) % VIEWS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = VIEWS.length - 1;
    else return;
    e.preventDefault();
    const target = VIEWS[next];
    if (target) setView(target.value);
    btnRefs.current[next]?.focus();
  };

  const handleCreate = () => {
    const n = created + 1;
    setCreated(n);
    const newService: Service = {
      id: `svc-new-${n}`,
      name: `New Service ${n}`,
      description: "Newly created service awaiting first deploy.",
      status: "healthy",
      region: "us-east-1",
      latencyMs: 24,
    };
    setServices([newService, ...SERVICES].slice(0, 3));
    setView("loaded");
  };

  return (
    <section className={styles.panel} aria-labelledby={`${groupId}-title`}>
      <header className={styles.header}>
        <div className={styles.titleBlock}>
          <h2 id={`${groupId}-title`} className={styles.title}>Service Catalog</h2>
          <p className={styles.subtitle}>Monitor the services running across your regions.</p>
        </div>
        <div className={styles.toggleGroup} role="radiogroup" aria-label="Catalog view state">
          {VIEWS.map((v, i) => {
            const selected = view === v.value;
            return (
              <button
                key={v.value}
                ref={(el) => { btnRefs.current[i] = el; }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                className={`${styles.toggle} ${selected ? styles.toggleSelected : ""}`}
                onClick={() => setView(v.value)}
                onKeyDown={(e) => onKeyDown(e, i)}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className={styles.body}>
        {view === "loaded" && (
          <ul className={styles.list}>
            {services.map((s) => (
              <li key={s.id} className={styles.card}>
                <div className={styles.cardTop}>
                  <h3 className={styles.cardName}>{s.name}</h3>
                  <span className={`${styles.badge} ${styles[`badge_${s.status}`]}`}>
                    <StatusIcon status={s.status} />
                    {STATUS_LABEL[s.status]}
                  </span>
                </div>
                <p className={styles.cardDesc}>{s.description}</p>
                <dl className={styles.meta}>
                  <div className={styles.metaItem}>
                    <dt>Region</dt>
                    <dd className={styles.mono}>{s.region}</dd>
                  </div>
                  <div className={styles.metaItem}>
                    <dt>Latency</dt>
                    <dd className={styles.numeric}>{s.status === "down" ? "N/A" : `${s.latencyMs} ms`}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}

        {view === "loading" && (
          <div role="status" aria-live="polite" aria-busy="true">
            <span className={styles.srOnly}>Loading services…</span>
            <ul className={styles.list} aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className={`${styles.card} ${styles.skeletonCard}`}>
                  <div className={styles.cardTop}>
                    <span className={`${styles.skeleton} ${styles.skLineTitle}`} />
                    <span className={`${styles.skeleton} ${styles.skBadge}`} />
                  </div>
                  <span className={`${styles.skeleton} ${styles.skLine}`} />
                  <span className={`${styles.skeleton} ${styles.skLineShort}`} />
                </li>
              ))}
            </ul>
          </div>
        )}

        {view === "empty" && (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
                <path d="M3 7l9-4 9 4-9 4-9-4z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M3 12l9 4 9-4M3 17l9 4 9-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </div>
            <h3 className={styles.emptyTitle}>No services yet</h3>
            <p className={styles.emptyText}>Create your first service to start tracking its health and region.</p>
            <button type="button" className={styles.primary} onClick={handleCreate}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Create Service
            </button>
          </div>
        )}

        {view === "error" && (
          <div role="alert" className={styles.alert}>
            <svg className={styles.alertIcon} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <path d="M10 6v5M10 13.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <div className={styles.alertText}>
              <p className={styles.alertTitle}>Couldn't load services</p>
              <p className={styles.alertDesc}>The catalog request failed. Check your connection and try again.</p>
            </div>
            <button type="button" className={styles.danger} onClick={() => setView("loaded")}>
              Retry
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
