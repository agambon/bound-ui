import { useEffect, useRef, useState } from "react";
import styles from "./Component.module.css";

type ApiKey = {
  id: string;
  name: string;
  prefix: string;
  lastUsed: string;
};

const INITIAL_KEYS: ApiKey[] = [
  { id: "k1", name: "Production server", prefix: "bk_live_8f3a", lastUsed: "2 minutes ago" },
  { id: "k2", name: "Staging pipeline", prefix: "bk_test_41c9", lastUsed: "Yesterday" },
  { id: "k3", name: "Analytics export", prefix: "bk_live_a7d2", lastUsed: "12 days ago" },
];

export default function Component() {
  const [keys, setKeys] = useState<ApiKey[]>(INITIAL_KEYS);
  const [target, setTarget] = useState<ApiKey | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!target) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeDialog();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  function openDialog(key: ApiKey, el: HTMLElement) {
    triggerRef.current = el;
    setTarget(key);
  }

  function closeDialog() {
    setTarget(null);
    triggerRef.current?.focus();
  }

  function confirmRevoke() {
    if (!target) return;
    const name = target.name;
    setKeys((prev) => prev.filter((k) => k.id !== target.id));
    setTarget(null);
    setToast(`Revoked "${name}". Requests using this key will now fail.`);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }

  function trapTab(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab") return;
    const nodes = e.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled])");
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="apikeys-title">
      <header className={styles.header}>
        <h2 id="apikeys-title" className={styles.title}>API Keys</h2>
        <p className={styles.subtitle}>
          Keys grant programmatic access to your workspace. Revoke any key you no longer use.
        </p>
      </header>

      {keys.length === 0 ? (
        <p className={styles.empty}>No active API keys.</p>
      ) : (
        <ul className={styles.list}>
          {keys.map((k) => (
            <li key={k.id} className={styles.row}>
              <div className={styles.keyInfo}>
                <span className={styles.keyName}>{k.name}</span>
                <code className={styles.prefix}>{k.prefix}…</code>
              </div>
              <span className={styles.lastUsed}>Last used {k.lastUsed}</span>
              <button
                type="button"
                className={styles.revokeBtn}
                aria-label={`Revoke ${k.name}`}
                onClick={(e) => openDialog(k, e.currentTarget)}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}

      {target && (
        <div className={styles.scrim} onClick={closeDialog}>
          <div
            className={styles.dialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="revoke-title"
            aria-describedby="revoke-desc"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={trapTab}
          >
            <div className={styles.dialogHead}>
              <span className={styles.warnIcon}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                  <path d="M12 9v4M12 17h.01" />
                </svg>
              </span>
              <h3 id="revoke-title" className={styles.dialogTitle}>Revoke “{target.name}”?</h3>
            </div>
            <p id="revoke-desc" className={styles.dialogBody}>
              The key <code className={styles.prefix}>{target.prefix}…</code> will stop working immediately.
              Any application using it will lose access. This action cannot be undone.
            </p>
            <div className={styles.actions}>
              <button ref={cancelRef} type="button" className={styles.cancelBtn} onClick={closeDialog}>
                Cancel
              </button>
              <button type="button" className={styles.confirmBtn} onClick={confirmRevoke}>
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="m8 12 3 3 5-6" />
            </svg>
            <span>{toast}</span>
            <button type="button" className={styles.toastClose} aria-label="Dismiss notification" onClick={() => setToast(null)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
