import { useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type WindowItem = {
  id: number;
  service: string;
  minutes: number;
  notice: string;
  notify: boolean;
};

const SERVICES = [
  "API Gateway",
  "Authentication",
  "Billing",
  "Database cluster",
  "Search",
  "Web dashboard",
];

const MIN = 15;
const MAX = 180;

function formatDuration(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} hr` : `${h} hr ${r} min`;
}

export default function Component() {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const serviceId = `${uid}-service`;
  const durationId = `${uid}-duration`;
  const noticeId = `${uid}-notice`;
  const notifyId = `${uid}-notify`;
  const serviceErrId = `${uid}-service-err`;
  const noticeErrId = `${uid}-notice-err`;

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<WindowItem[]>([]);
  const [service, setService] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [notice, setNotice] = useState("");
  const [notify, setNotify] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [toast, setToast] = useState("");

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);
  const nextId = useRef(1);

  const serviceError = submitted && !service ? "Choose a target service." : "";
  const noticeError =
    submitted && notice.trim().length < 10
      ? "Enter a customer notice of at least 10 characters."
      : "";

  function reset() {
    setService("");
    setMinutes(60);
    setNotice("");
    setNotify(true);
    setSubmitted(false);
  }

  function close() {
    setOpen(false);
    reset();
  }

  useEffect(() => {
    if (!open) return;
    firstFieldRef.current?.focus();
    const trigger = triggerRef.current;

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        setService("");
        setMinutes(60);
        setNotice("");
        setNotify(true);
        setSubmitted(false);
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), select, textarea, input, [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!service || notice.trim().length < 10) return;
    setItems((prev) => [
      ...prev,
      {
        id: nextId.current++,
        service,
        minutes,
        notice: notice.trim(),
        notify,
      },
    ]);
    setToast(`Maintenance window scheduled for ${service}.`);
    close();
  }

  function removeItem(id: number) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  const pct = ((minutes - MIN) / (MAX - MIN)) * 100;

  return (
    <section className={styles.card} aria-labelledby={`${uid}-card-title`}>
      <header className={styles.cardHeader}>
        <div>
          <h2 id={`${uid}-card-title`} className={styles.cardTitle}>
            Maintenance Windows
          </h2>
          <p className={styles.cardSub}>
            Plan downtime and keep customers informed.
          </p>
        </div>
        <button
          ref={triggerRef}
          type="button"
          className={styles.primaryBtn}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M10 4v12M4 10h12" />
          </svg>
          Schedule window
        </button>
      </header>

      {items.length === 0 ? (
        <p className={styles.empty}>No maintenance windows scheduled.</p>
      ) : (
        <ul className={styles.list}>
          {items.map((i) => (
            <li key={i.id} className={styles.item}>
              <div className={styles.itemMain}>
                <span className={styles.itemService}>{i.service}</span>
                <span className={styles.itemNotice}>{i.notice}</span>
              </div>
              <div className={styles.itemMeta}>
                <span className={styles.duration}>{formatDuration(i.minutes)}</span>
                {i.notify && <span className={styles.badge}>Subscribers notified</span>}
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={() => removeItem(i.id)}
                  aria-label={`Remove maintenance window for ${i.service}`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M5 5l10 10M15 5L5 15" />
                  </svg>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && <div className={styles.toast}>{toast}</div>}
      </div>

      {open && (
        <div
          className={styles.scrim}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div
            ref={dialogRef}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <form onSubmit={handleSubmit} noValidate>
              <div className={styles.dialogHeader}>
                <h3 id={titleId} className={styles.dialogTitle}>
                  Schedule maintenance window
                </h3>
                <p id={descId} className={styles.dialogDesc}>
                  Choose the affected service and how long it will be down.
                </p>
              </div>

              <div className={styles.dialogBody}>
                <div className={styles.field}>
                  <label htmlFor={serviceId} className={styles.label}>
                    Target Service
                  </label>
                  <select
                    ref={firstFieldRef}
                    id={serviceId}
                    className={styles.control}
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    aria-invalid={serviceError ? true : undefined}
                    aria-describedby={serviceError ? serviceErrId : undefined}
                  >
                    <option value="">Select a service</option>
                    {SERVICES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {serviceError && (
                    <p id={serviceErrId} className={styles.error} role="alert">
                      {serviceError}
                    </p>
                  )}
                </div>

                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor={durationId} className={styles.label}>
                      Duration Minutes
                    </label>
                    <output
                      htmlFor={durationId}
                      className={styles.readout}
                      aria-live="polite"
                    >
                      {minutes} min
                    </output>
                  </div>
                  <input
                    id={durationId}
                    type="range"
                    className={styles.slider}
                    min={MIN}
                    max={MAX}
                    step={5}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.target.value))}
                    aria-valuetext={formatDuration(minutes)}
                    data-pct={pct}
                  />
                  <div className={styles.scale} aria-hidden="true">
                    <span>{MIN} min</span>
                    <span>{MAX} min</span>
                  </div>
                </div>

                <div className={styles.field}>
                  <label htmlFor={noticeId} className={styles.label}>
                    Customer Notice
                  </label>
                  <textarea
                    id={noticeId}
                    className={`${styles.control} ${styles.textarea}`}
                    rows={4}
                    value={notice}
                    onChange={(e) => setNotice(e.target.value)}
                    placeholder="We will be performing scheduled maintenance..."
                    aria-invalid={noticeError ? true : undefined}
                    aria-describedby={noticeError ? noticeErrId : undefined}
                  />
                  {noticeError && (
                    <p id={noticeErrId} className={styles.error} role="alert">
                      {noticeError}
                    </p>
                  )}
                </div>

                <div className={styles.checkRow}>
                  <input
                    id={notifyId}
                    type="checkbox"
                    className={styles.checkbox}
                    checked={notify}
                    onChange={(e) => setNotify(e.target.checked)}
                  />
                  <label htmlFor={notifyId} className={styles.checkLabel}>
                    Notify status page subscribers
                  </label>
                </div>
              </div>

              <div className={styles.dialogFooter}>
                <button type="button" className={styles.secondaryBtn} onClick={close}>
                  Cancel
                </button>
                <button type="submit" className={styles.primaryBtn}>
                  Schedule Window
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
