import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import styles from "./Component.module.css";

type Service = { id: string; name: string };
type Window = {
  id: number;
  service: string;
  minutes: number;
  notice: string;
  notify: boolean;
};

const SERVICES: Service[] = [
  { id: "api", name: "Public API" },
  { id: "db", name: "Primary database" },
  { id: "auth", name: "Authentication" },
  { id: "billing", name: "Billing service" },
  { id: "cdn", name: "Edge CDN" },
];

const MIN = 15;
const MAX = 180;
const NOTICE_MAX = 280;

function formatDuration(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  if (r === 0) return `${h} hr`;
  return `${h} hr ${r} min`;
}

export default function Component() {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const serviceId = `${uid}-service`;
  const sliderId = `${uid}-duration`;
  const noticeId = `${uid}-notice`;
  const notifyId = `${uid}-notify`;
  const serviceErrId = `${uid}-service-err`;
  const noticeErrId = `${uid}-notice-err`;

  const [open, setOpen] = useState(false);
  const [service, setService] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [notice, setNotice] = useState("");
  const [notify, setNotify] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [windows, setWindows] = useState<Window[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);
  const nextId = useRef(1);

  const serviceError = submitted && !service ? "Choose a target service." : "";
  const noticeError =
    submitted && notice.trim().length < 10
      ? "Enter a customer notice of at least 10 characters."
      : "";

  function openModal() {
    setService("");
    setMinutes(60);
    setNotice("");
    setNotify(true);
    setSubmitted(false);
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (open) firstFieldRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function onDialogKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeModal();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), select, textarea, input, [href], [tabindex]:not([tabindex="-1"])'
    );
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

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!service || notice.trim().length < 10) return;
    const entry: Window = {
      id: nextId.current++,
      service,
      minutes,
      notice: notice.trim(),
      notify,
    };
    setWindows((w) => [entry, ...w]);
    const name = SERVICES.find((s) => s.id === service)?.name ?? service;
    setToast(
      `Maintenance scheduled for ${name} (${formatDuration(minutes)}).`
    );
    setOpen(false);
    triggerRef.current?.focus();
  }

  function removeWindow(id: number) {
    setWindows((w) => w.filter((x) => x.id !== id));
  }

  const pct = ((minutes - MIN) / (MAX - MIN)) * 100;

  return (
    <div className={styles.root}>
      <section className={styles.card} aria-labelledby={`${uid}-card-title`}>
        <header className={styles.cardHeader}>
          <div>
            <h2 id={`${uid}-card-title`} className={styles.cardTitle}>
              Maintenance windows
            </h2>
            <p className={styles.cardSub}>
              Plan downtime and tell customers ahead of time.
            </p>
          </div>
          <button
            ref={triggerRef}
            type="button"
            className={styles.primaryBtn}
            onClick={openModal}
            aria-haspopup="dialog"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            >
              <path d="M8 3v10M3 8h10" />
            </svg>
            Schedule window
          </button>
        </header>

        {windows.length === 0 ? (
          <div className={styles.empty}>
            <svg
              aria-hidden="true"
              width="32"
              height="32"
              viewBox="0 0 32 32"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="5" y="7" width="22" height="20" rx="3" />
              <path d="M5 13h22M11 4v5M21 4v5" />
            </svg>
            <p>No maintenance windows scheduled.</p>
          </div>
        ) : (
          <ul className={styles.list}>
            {windows.map((w) => {
              const name =
                SERVICES.find((s) => s.id === w.service)?.name ?? w.service;
              return (
                <li key={w.id} className={styles.item}>
                  <div className={styles.itemMain}>
                    <div className={styles.itemTop}>
                      <span className={styles.itemName}>{name}</span>
                      <span className={styles.badgeInfo}>Scheduled</span>
                      {w.notify && (
                        <span className={styles.badgeSuccess}>Subscribers notified</span>
                      )}
                    </div>
                    <p className={styles.itemNotice}>{w.notice}</p>
                  </div>
                  <span className={styles.itemDuration}>
                    {formatDuration(w.minutes)}
                  </span>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={`Remove maintenance window for ${name}`}
                    onClick={() => removeWindow(w.id)}
                  >
                    <svg
                      aria-hidden="true"
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    >
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {open && (
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={dialogRef}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            onKeyDown={onDialogKeyDown}
          >
            <form onSubmit={onSubmit} noValidate>
              <div className={styles.dialogHeader}>
                <div>
                  <h2 id={titleId} className={styles.dialogTitle}>
                    Schedule maintenance window
                  </h2>
                  <p id={descId} className={styles.dialogDesc}>
                    Pick a service, set how long it will be affected, and write
                    the message customers will see.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label="Close dialog"
                  onClick={closeModal}
                >
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  >
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>

              <div className={styles.body}>
                <div className={styles.field}>
                  <label htmlFor={serviceId} className={styles.label}>
                    Target service
                  </label>
                  <select
                    id={serviceId}
                    ref={firstFieldRef}
                    className={styles.control}
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    aria-invalid={serviceError ? true : undefined}
                    aria-describedby={serviceError ? serviceErrId : undefined}
                    required
                  >
                    <option value="">Select a service</option>
                    {SERVICES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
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
                    <label htmlFor={sliderId} className={styles.label}>
                      Duration minutes
                    </label>
                    <output
                      htmlFor={sliderId}
                      className={styles.readout}
                      aria-live="polite"
                    >
                      {minutes} min
                    </output>
                  </div>
                  <input
                    id={sliderId}
                    type="range"
                    className={styles.slider}
                    min={MIN}
                    max={MAX}
                    step={5}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.target.value))}
                    aria-valuetext={formatDuration(minutes)}
                    style={{ ["--pct" as string]: `${pct}%` }}
                  />
                  <div className={styles.scale} aria-hidden="true">
                    <span>{MIN} min</span>
                    <span>{MAX} min</span>
                  </div>
                </div>

                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor={noticeId} className={styles.label}>
                      Customer notice
                    </label>
                    <span className={styles.counter}>
                      {notice.length}/{NOTICE_MAX}
                    </span>
                  </div>
                  <textarea
                    id={noticeId}
                    className={`${styles.control} ${styles.textarea}`}
                    rows={4}
                    maxLength={NOTICE_MAX}
                    value={notice}
                    onChange={(e) => setNotice(e.target.value)}
                    placeholder="We will be performing scheduled maintenance. Some requests may fail during this time."
                    aria-invalid={noticeError ? true : undefined}
                    aria-describedby={noticeError ? noticeErrId : undefined}
                    required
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

              <div className={styles.footer}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={closeModal}
                >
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

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && <div className={styles.toast}>{toast}</div>}
      </div>
    </div>
  );
}
