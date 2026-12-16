import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type ApiKey = {
  id: string;
  name: string;
  prefix: string;
  lastUsed: string;
  requests: number;
};

const INITIAL_KEYS: ApiKey[] = [
  { id: "k1", name: "Production Server", prefix: "sk_live_8f3a", lastUsed: "2 minutes ago", requests: 48213 },
  { id: "k2", name: "Staging Pipeline", prefix: "sk_test_c91d", lastUsed: "3 hours ago", requests: 1204 },
  { id: "k3", name: "Analytics Worker", prefix: "sk_live_27be", lastUsed: "Nov 28, 2026", requests: 356 },
];

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Component() {
  const [keys, setKeys] = useState<ApiKey[]>(INITIAL_KEYS);
  const [pending, setPending] = useState<ApiKey | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const openDialog = (key: ApiKey, el: HTMLElement) => {
    triggerRef.current = el;
    setPending(key);
  };

  const closeDialog = useCallback(() => {
    setPending(null);
    const el = triggerRef.current;
    window.setTimeout(() => {
      if (el && document.contains(el)) el.focus();
      else headingRef.current?.focus();
    }, 0);
  }, []);

  const confirmRevoke = () => {
    if (!pending) return;
    const name = pending.name;
    setKeys((prev) => prev.filter((k) => k.id !== pending.id));
    setPending(null);
    setToast(`"${name}" was revoked.`);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
    window.setTimeout(() => headingRef.current?.focus(), 0);
  };

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (!pending) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDialog();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        const first = items[0];
        const last = items[items.length - 1];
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
  }, [pending, closeDialog]);

  return (
    <section className={styles.root} aria-labelledby="apikeys-heading">
      <div className={styles.panel}>
        <header className={styles.header}>
          <div>
            <h2 id="apikeys-heading" className={styles.title} tabIndex={-1} ref={headingRef}>
              API Keys
            </h2>
            <p className={styles.subtitle}>
              Keys grant programmatic access to your workspace. Revoke any key you no longer use.
            </p>
          </div>
          <span className={styles.count}>
            <span className={styles.num}>{keys.length}</span> active
          </span>
        </header>

        {keys.length === 0 ? (
          <div className={styles.empty}>
            <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" className={styles.emptyIcon}>
              <circle cx="8" cy="15" r="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M11 12l9-9M16 7l3 3M14 9l2 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <p className={styles.emptyTitle}>No active API keys</p>
            <p className={styles.emptyText}>All keys have been revoked.</p>
            <button type="button" className={styles.secondaryBtn} onClick={() => setKeys(INITIAL_KEYS)}>
              Restore sample keys
            </button>
          </div>
        ) : (
          <ul className={styles.list}>
            {keys.map((key) => (
              <li key={key.id} className={styles.row}>
                <div className={styles.keyIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="20" height="20">
                    <circle cx="8" cy="15" r="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M11 12l9-9M16 7l3 3M14 9l2 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </div>
                <div className={styles.info}>
                  <div className={styles.nameLine}>
                    <span className={styles.name}>{key.name}</span>
                    <span className={styles.badge}>Active</span>
                  </div>
                  <div className={styles.meta}>
                    <code className={styles.prefix}>{key.prefix}…</code>
                    <span className={styles.metaItem}>Last used {key.lastUsed}</span>
                    <span className={`${styles.metaItem} ${styles.num}`}>
                      {key.requests.toLocaleString("en-US")} requests
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.revokeBtn}
                  aria-haspopup="dialog"
                  aria-label={`Revoke ${key.name}`}
                  onClick={(e) => openDialog(key, e.currentTarget)}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pending && (
        <div
          className={styles.backdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDialog();
          }}
        >
          <div
            ref={dialogRef}
            className={styles.dialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <div className={styles.dialogIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path d="M12 3l10 18H2L12 3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M12 10v5M12 18v.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <h3 id={titleId} className={styles.dialogTitle}>
              Revoke “{pending.name}”?
            </h3>
            <div id={descId} className={styles.dialogBody}>
              <p>
                The key <code className={styles.prefix}>{pending.prefix}…</code> will stop working immediately. Any
                application or service using it will start receiving authentication errors.
              </p>
              <p className={styles.warn}>This action cannot be undone.</p>
            </div>
            <div className={styles.actions}>
              <button type="button" ref={cancelRef} className={styles.secondaryBtn} onClick={closeDialog}>
                Cancel
              </button>
              <button type="button" className={styles.dangerBtn} onClick={confirmRevoke}>
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={styles.toastIcon}>
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M8 12.5l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className={styles.toastText}>{toast}</span>
            <button type="button" className={styles.toastClose} aria-label="Dismiss notification" onClick={() => setToast(null)}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
