import { useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type Rule = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  percent: number;
};

const INITIAL_RULES: Rule[] = [
  {
    id: "internal",
    name: "Internal Staff",
    description: "Employees signed in with a company email address.",
    enabled: true,
    percent: 100,
  },
  {
    id: "beta",
    name: "Beta Cohort",
    description: "Customers who opted in to early access programs.",
    enabled: true,
    percent: 50,
  },
  {
    id: "enterprise",
    name: "Enterprise Accounts",
    description: "Accounts on an annual enterprise contract.",
    enabled: false,
    percent: 10,
  },
];

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

function ChevronIcon() {
  return (
    <svg className={styles.chevron} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M4 14V2m0 1h8l-2 3 2 3H4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M10 2.5l8 14H2l8-14z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M10 8v4M10 14.2v.1" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export default function Component() {
  const uid = useId();
  const [percent, setPercent] = useState(25);
  const [inputText, setInputText] = useState("25");
  const [error, setError] = useState("");
  const [rules, setRules] = useState<Rule[]>(INITIAL_RULES);
  const [openId, setOpenId] = useState<string | null>("internal");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toast, setToast] = useState("");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const status =
    percent === 0 ? { label: "Off", tone: "danger" } :
    percent === 100 ? { label: "Fully rolled out", tone: "success" } :
    { label: "Rolling out", tone: "info" };

  const applyPercent = (n: number) => {
    const v = clamp(n);
    setPercent(v);
    setInputText(String(v));
    setError("");
  };

  const onInputChange = (text: string) => {
    setInputText(text);
    if (text.trim() === "") {
      setError("Enter a number between 0 and 100.");
      return;
    }
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
      setError("Use a whole number between 0 and 100.");
      return;
    }
    setError("");
    setPercent(n);
  };

  const onInputBlur = () => {
    if (error) {
      setInputText(String(percent));
      setError("");
    }
  };

  const toggleRule = (id: string) =>
    setRules((rs) => rs.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));

  const setRulePercent = (id: string, value: number) =>
    setRules((rs) => rs.map((r) => (r.id === id ? { ...r, percent: clamp(value) } : r)));

  const closeDialog = () => {
    setDialogOpen(false);
    triggerRef.current?.focus();
  };

  const confirmKill = () => {
    applyPercent(0);
    setDialogOpen(false);
    setToast("Kill switch activated. Rollout set to 0%.");
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!dialogOpen) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setDialogOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const items = dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled])");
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
  }, [dialogOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const sliderId = `${uid}-slider`;
  const inputId = `${uid}-input`;
  const errId = `${uid}-err`;
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;

  return (
    <section className={styles.card} aria-labelledby={`${uid}-heading`}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.flagIcon}><FlagIcon /></span>
          <div>
            <h2 id={`${uid}-heading`} className={styles.title}>Feature flag</h2>
            <code className={styles.flagName}>checkout-v2-pricing</code>
          </div>
        </div>
        <span className={`${styles.badge} ${styles[status.tone]}`} role="status">
          <span className={styles.dot} aria-hidden="true" />
          {status.label}
        </span>
      </header>

      <div className={styles.body}>
        <div className={styles.rolloutBlock}>
          <div className={styles.rolloutHead}>
            <label htmlFor={sliderId} className={styles.label}>Rollout percentage</label>
            <span className={styles.bigNumber} aria-hidden="true">{percent}%</span>
          </div>
          <div className={styles.controls}>
            <input
              id={sliderId}
              className={styles.slider}
              type="range"
              min={0}
              max={100}
              step={1}
              value={percent}
              onChange={(e) => applyPercent(Number(e.target.value))}
              aria-valuetext={`${percent} percent`}
              style={{ ["--fill" as string]: `${percent}%` }}
            />
            <div className={styles.numberWrap}>
              <input
                id={inputId}
                className={`${styles.numberInput} ${error ? styles.invalid : ""}`}
                type="text"
                inputMode="numeric"
                value={inputText}
                onChange={(e) => onInputChange(e.target.value)}
                onBlur={onInputBlur}
                aria-label="Rollout percentage value"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errId : undefined}
              />
              <span className={styles.suffix} aria-hidden="true">%</span>
            </div>
          </div>
          {error && (
            <p id={errId} className={styles.error} role="alert">{error}</p>
          )}
        </div>

        <div className={styles.rules}>
          <h3 className={styles.sectionTitle}>Targeting rules</h3>
          <ul className={styles.accordion}>
            {rules.map((rule) => {
              const open = openId === rule.id;
              const panelId = `${uid}-panel-${rule.id}`;
              const btnId = `${uid}-btn-${rule.id}`;
              return (
                <li key={rule.id} className={styles.item}>
                  <h4 className={styles.itemHeading}>
                    <button
                      id={btnId}
                      type="button"
                      className={styles.trigger}
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => setOpenId(open ? null : rule.id)}
                    >
                      <span className={styles.ruleName}>{rule.name}</span>
                      <span className={`${styles.ruleState} ${rule.enabled ? styles.on : ""}`}>
                        {rule.enabled ? `On \u00b7 ${rule.percent}%` : "Off"}
                      </span>
                      <ChevronIcon />
                    </button>
                  </h4>
                  {open && (
                    <div id={panelId} role="region" aria-labelledby={btnId} className={styles.panel}>
                      <p className={styles.ruleDesc}>{rule.description}</p>
                      <div className={styles.ruleRow}>
                        <label className={styles.switchLabel}>
                          <input
                            type="checkbox"
                            role="switch"
                            className={styles.switchInput}
                            checked={rule.enabled}
                            onChange={() => toggleRule(rule.id)}
                          />
                          <span className={styles.switchTrack} aria-hidden="true" />
                          <span>Enable rule</span>
                        </label>
                      </div>
                      <div className={styles.ruleRow}>
                        <label htmlFor={`${uid}-rp-${rule.id}`} className={styles.smallLabel}>
                          Audience share
                        </label>
                        <input
                          id={`${uid}-rp-${rule.id}`}
                          type="range"
                          min={0}
                          max={100}
                          className={styles.slider}
                          value={rule.percent}
                          disabled={!rule.enabled}
                          onChange={(e) => setRulePercent(rule.id, Number(e.target.value))}
                          aria-valuetext={`${rule.percent} percent`}
                          style={{ ["--fill" as string]: `${rule.percent}%` }}
                        />
                        <span className={styles.ruleNum}>{rule.percent}%</span>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <footer className={styles.footer}>
        <p className={styles.footNote}>Immediately sets rollout to 0% for all users.</p>
        <button
          ref={triggerRef}
          type="button"
          className={styles.kill}
          onClick={() => setDialogOpen(true)}
        >
          <AlertIcon />
          Emergency Kill Switch
        </button>
      </footer>

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          {toast}
          <button type="button" className={styles.toastClose} onClick={() => setToast("")} aria-label="Dismiss notification">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}

      {dialogOpen && (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) closeDialog(); }}>
          <div
            ref={dialogRef}
            className={styles.dialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <div className={styles.dialogIcon}><AlertIcon /></div>
            <h3 id={titleId} className={styles.dialogTitle}>Activate kill switch?</h3>
            <p id={descId} className={styles.dialogText}>
              This sets <code>checkout-v2-pricing</code> to 0% for every user right away. Current rollout is {percent}%.
            </p>
            <div className={styles.dialogActions}>
              <button ref={cancelRef} type="button" className={styles.cancel} onClick={closeDialog}>
                Cancel
              </button>
              <button type="button" className={styles.confirm} onClick={confirmKill}>
                Set rollout to 0%
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
