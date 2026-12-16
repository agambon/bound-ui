import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type ViewState = "loaded" | "loading" | "empty" | "error";
type Status = "operational" | "degraded" | "outage";

interface Service {
  id: string;
  name: string;
  description: string;
  status: Status;
  region: string;
  latency: number;
  cost: number;
}

const SERVICES: Service[] = [
  {
    id: "svc-1",
    name: "Payments API",
    description: "Handles card authorization and settlement.",
    status: "operational",
    region: "us-east-1",
    latency: 42,
    cost: 1284.5,
  },
  {
    id: "svc-2",
    name: "Search Index",
    description: "Full-text search across the product catalog.",
    status: "degraded",
    region: "eu-west-2",
    latency: 187,
    cost: 642.0,
  },
  {
    id: "svc-3",
    name: "Media Pipeline",
    description: "Transcodes and serves uploaded media assets.",
    status: "outage",
    region: "ap-southeast-1",
    latency: 0,
    cost: 389.25,
  },
];

const VIEWS: { value: ViewState; label: string }[] = [
  { value: "loaded", label: "Loaded" },
  { value: "loading", label: "Loading" },
  { value: "empty", label: "Empty" },
  { value: "error", label: "Error" },
];

const STATUS_LABEL: Record<Status, string> = {
  operational: "Operational",
  degraded: "Degraded",
  outage: "Outage",
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function StatusIcon({ status }: { status: Status }) {
  if (status === "operational") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === "degraded") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        <path d="M8 2l6.5 11.5h-13z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M8 6.5v3M8 11.5v.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Component() {
  const [view, setView] = useState<ViewState>("loaded");
  const [services, setServices] = useState<Service[]>(SERVICES);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [nameError, setNameError] = useState("");
  const [toast, setToast] = useState("");

  const headingId = useId();
  const dialogTitleId = useId();
  const nameId = useId();
  const nameErrId = useId();
  const regionId = useId();
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const createBtnRef = useRef<HTMLButtonElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const closeDialog = useCallback(() => {
    setDialogOpen(false);
    setName("");
    setNameError("");
    createBtnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (dialogOpen) nameInputRef.current?.focus();
  }, [dialogOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const onToggleKey = (e: React.KeyboardEvent, index: number) => {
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

  const onDialogKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeDialog();
      return;
    }
    if (e.key === "Tab" && dialogRef.current) {
      const f = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input, select, [href], [tabindex]:not([tabindex="-1"])'
      );
      const first = f[0];
      const last = f[f.length - 1];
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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 3) {
      setNameError("Enter a service name with at least 3 characters.");
      nameInputRef.current?.focus();
      return;
    }
    setServices((s) => [
      ...s,
      {
        id: `svc-${Date.now()}`,
        name: trimmed,
        description: "Newly created service.",
        status: "operational",
        region,
        latency: 0,
        cost: 0,
      },
    ]);
    setToast(`Created "${trimmed}".`);
    setDialogOpen(false);
    setName("");
    setNameError("");
    setView("loaded");
  };

  const renderBody = () => {
    if (view === "loading") {
      return (
        <ul className={styles.grid} aria-busy="true" aria-label="Loading services">
          {[0, 1, 2].map((i) => (
            <li key={i} className={`${styles.card} ${styles.skeletonCard}`}>
              <span className={styles.srOnly}>Loading service {i + 1} of 3</span>
              <div className={`${styles.skel} ${styles.skelTitle}`} aria-hidden="true" />
              <div className={`${styles.skel} ${styles.skelLine}`} aria-hidden="true" />
              <div className={`${styles.skel} ${styles.skelLineShort}`} aria-hidden="true" />
              <div className={`${styles.skel} ${styles.skelMeta}`} aria-hidden="true" />
            </li>
          ))}
        </ul>
      );
    }
    if (view === "empty") {
      return (
        <div className={styles.empty}>
          <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false" className={styles.emptyIcon}>
            <rect x="6" y="10" width="36" height="28" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M6 18h36" stroke="currentColor" strokeWidth="2.5" />
            <path d="M24 24v8M20 28h8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <h3 className={styles.emptyTitle}>No services yet</h3>
          <p className={styles.emptyText}>Create your first service to start monitoring status, region, and latency.</p>
          <button
            type="button"
            ref={createBtnRef}
            className={styles.primaryBtn}
            onClick={() => setDialogOpen(true)}
          >
            Create Service
          </button>
        </div>
      );
    }
    if (view === "error") {
      return (
        <div className={styles.alert} role="alert">
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" className={styles.alertIcon}>
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 5.5v5.5M10 13.8v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <div className={styles.alertBody}>
            <strong className={styles.alertTitle}>Couldn't load services</strong>
            <p className={styles.alertText}>The catalog request timed out. Check your connection and try again.</p>
          </div>
          <button type="button" className={styles.secondaryBtn} onClick={() => setView("loaded")}>
            Retry
          </button>
        </div>
      );
    }
    return (
      <ul className={styles.grid}>
        {services.map((s) => (
          <li key={s.id} className={styles.card}>
            <div className={styles.cardHead}>
              <h3 className={styles.cardTitle}>{s.name}</h3>
              <span className={`${styles.badge} ${styles[s.status]}`}>
                <StatusIcon status={s.status} />
                {STATUS_LABEL[s.status]}
              </span>
            </div>
            <p className={styles.cardDesc}>{s.description}</p>
            <dl className={styles.meta}>
              <div className={styles.metaItem}>
                <dt>Region</dt>
                <dd>{s.region}</dd>
              </div>
              <div className={styles.metaItem}>
                <dt>Latency</dt>
                <dd className={styles.num}>{s.latency ? `${s.latency} ms` : "n/a"}</dd>
              </div>
              <div className={styles.metaItem}>
                <dt>Cost / mo</dt>
                <dd className={styles.num}>{currency.format(s.cost)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <header className={styles.header}>
        <div>
          <h2 id={headingId} className={styles.title}>Service Catalog</h2>
          <p className={styles.subtitle}>Monitor status and regions across your services.</p>
        </div>
        <div className={styles.toggle} role="radiogroup" aria-label="Catalog view state">
          {VIEWS.map((v, i) => {
            const active = view === v.value;
            return (
              <button
                key={v.value}
                ref={(el) => {
                  btnRefs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                className={`${styles.toggleBtn} ${active ? styles.toggleActive : ""}`}
                onClick={() => setView(v.value)}
                onKeyDown={(e) => onToggleKey(e, i)}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className={styles.body}>{renderBody()}</div>

      {dialogOpen && (
        <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && closeDialog()}>
          <div
            ref={dialogRef}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            onKeyDown={onDialogKey}
          >
            <form onSubmit={submit} noValidate>
              <h3 id={dialogTitleId} className={styles.dialogTitle}>Create service</h3>
              <div className={styles.field}>
                <label htmlFor={nameId} className={styles.label}>Service name</label>
                <input
                  id={nameId}
                  ref={nameInputRef}
                  className={styles.input}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError("");
                  }}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? nameErrId : undefined}
                  autoComplete="off"
                />
                {nameError && (
                  <p id={nameErrId} className={styles.fieldError}>{nameError}</p>
                )}
              </div>
              <div className={styles.field}>
                <label htmlFor={regionId} className={styles.label}>Region</label>
                <select
                  id={regionId}
                  className={styles.input}
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                >
                  <option value="us-east-1">us-east-1</option>
                  <option value="eu-west-2">eu-west-2</option>
                  <option value="ap-southeast-1">ap-southeast-1</option>
                </select>
              </div>
              <div className={styles.actions}>
                <button type="button" className={styles.secondaryBtn} onClick={closeDialog}>
                  Cancel
                </button>
                <button type="submit" className={styles.primaryBtn}>
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && <div className={styles.toast}>{toast}</div>}
      </div>
    </section>
  );
}
