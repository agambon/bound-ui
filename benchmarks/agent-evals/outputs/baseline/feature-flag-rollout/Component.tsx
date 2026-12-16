import { useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type RuleKey = "staff" | "beta" | "enterprise";

interface Rule {
  key: RuleKey;
  title: string;
  summary: string;
  audience: string;
}

const RULES: Rule[] = [
  {
    key: "staff",
    title: "Internal Staff",
    summary: "Employees with a verified company email",
    audience: "412 users",
  },
  {
    key: "beta",
    title: "Beta Cohort",
    summary: "Opted in to early access programs",
    audience: "3,870 users",
  },
  {
    key: "enterprise",
    title: "Enterprise Accounts",
    summary: "Accounts on an annual enterprise contract",
    audience: "1,206 accounts",
  },
];

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

export default function Component() {
  const uid = useId();
  const [rollout, setRollout] = useState(25);
  const [inputText, setInputText] = useState("25");
  const [error, setError] = useState("");
  const [enabled, setEnabled] = useState<Record<RuleKey, boolean>>({
    staff: true,
    beta: true,
    enterprise: false,
  });
  const [open, setOpen] = useState<RuleKey | null>("staff");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toast, setToast] = useState("");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const killRef = useRef<HTMLButtonElement>(null);

  const status =
    rollout === 0 ? "off" : rollout === 100 ? "full" : "partial";
  const statusLabel =
    status === "off"
      ? "Off"
      : status === "full"
        ? "Fully rolled out"
        : "Rolling out";

  const applyRollout = (n: number) => {
    const v = clamp(n);
    setRollout(v);
    setInputText(String(v));
    setError("");
  };

  const onInputChange = (raw: string) => {
    setInputText(raw);
    if (raw.trim() === "") {
      setError("Enter a number from 0 to 100.");
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > 100) {
      setError("Enter a whole number from 0 to 100.");
      return;
    }
    setError("");
    setRollout(n);
  };

  const onInputBlur = () => {
    if (error) {
      setInputText(String(rollout));
      setError("");
    }
  };

  useEffect(() => {
    if (!dialogOpen) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDialogOpen(false);
        killRef.current?.focus();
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

  const closeDialog = () => {
    setDialogOpen(false);
    killRef.current?.focus();
  };

  const confirmKill = () => {
    applyRollout(0);
    setDialogOpen(false);
    setToast("Kill switch activated. Rollout set to 0%.");
    killRef.current?.focus();
  };

  const onDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const nodes = e.currentTarget.querySelectorAll<HTMLElement>("button");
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
  };

  return (
    <section className={styles.card} aria-labelledby={`${uid}-title`}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h2 id={`${uid}-title`} className={styles.title}>
            Feature flag
          </h2>
          <code className={styles.flagName}>checkout-v2-pricing</code>
        </div>
        <span className={`${styles.badge} ${styles[`badge_${status}`]}`}>
          <span className={styles.dot} aria-hidden="true" />
          {statusLabel}
        </span>
      </header>

      <div className={styles.body}>
        <div className={styles.rolloutBlock}>
          <div className={styles.rolloutHead}>
            <label htmlFor={`${uid}-slider`} className={styles.label}>
              Rollout percentage
            </label>
            <output className={styles.readout} htmlFor={`${uid}-slider`}>
              {rollout}%
            </output>
          </div>
          <div className={styles.controls}>
            <input
              id={`${uid}-slider`}
              className={styles.slider}
              type="range"
              min={0}
              max={100}
              step={1}
              value={rollout}
              onChange={(e) => applyRollout(Number(e.target.value))}
              style={undefined}
              aria-valuetext={`${rollout} percent`}
            />
            <div className={styles.numberWrap}>
              <input
                id={`${uid}-number`}
                className={styles.number}
                type="text"
                inputMode="numeric"
                value={inputText}
                onChange={(e) => onInputChange(e.target.value)}
                onBlur={onInputBlur}
                aria-label="Rollout percentage value"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${uid}-err` : undefined}
              />
              <span className={styles.suffix} aria-hidden="true">
                %
              </span>
            </div>
          </div>
          <div className={styles.track} aria-hidden="true">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
          <p
            id={`${uid}-err`}
            className={styles.error}
            role="alert"
            hidden={!error}
          >
            {error}
          </p>
        </div>

        <div className={styles.rulesBlock}>
          <h3 className={styles.sectionTitle}>Targeting rules</h3>
          <ul className={styles.accordion}>
            {RULES.map((rule) => {
              const isOpen = open === rule.key;
              const panelId = `${uid}-panel-${rule.key}`;
              const btnId = `${uid}-btn-${rule.key}`;
              return (
                <li key={rule.key} className={styles.item}>
                  <h4 className={styles.itemHeading}>
                    <button
                      type="button"
                      id={btnId}
                      className={styles.trigger}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpen(isOpen ? null : rule.key)}
                    >
                      <span className={styles.triggerText}>{rule.title}</span>
                      <span
                        className={`${styles.ruleState} ${
                          enabled[rule.key] ? styles.on : styles.offState
                        }`}
                      >
                        {enabled[rule.key] ? "Enabled" : "Disabled"}
                      </span>
                      <svg
                        className={`${styles.chevron} ${
                          isOpen ? styles.chevronOpen : ""
                        }`}
                        viewBox="0 0 20 20"
                        width="16"
                        height="16"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M5 7.5l5 5 5-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </h4>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    className={styles.panel}
                    hidden={!isOpen}
                  >
                    <p className={styles.panelText}>{rule.summary}</p>
                    <p className={styles.panelMeta}>
                      Audience: <span className={styles.num}>{rule.audience}</span>
                    </p>
                    <label className={styles.switchRow}>
                      <input
                        type="checkbox"
                        role="switch"
                        className={styles.switchInput}
                        checked={enabled[rule.key]}
                        onChange={(e) =>
                          setEnabled((prev) => ({
                            ...prev,
                            [rule.key]: e.target.checked,
                          }))
                        }
                      />
                      <span className={styles.switchTrack} aria-hidden="true">
                        <span className={styles.switchThumb} />
                      </span>
                      <span>Serve checkout-v2-pricing to {rule.title}</span>
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <footer className={styles.footer}>
        <p className={styles.footNote}>
          Immediately sets rollout to 0% for all audiences.
        </p>
        <button
          ref={killRef}
          type="button"
          className={styles.kill}
          onClick={() => setDialogOpen(true)}
        >
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M10 2v8M5.5 5.2a6.5 6.5 0 1 0 9 0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          Emergency Kill Switch
        </button>
      </footer>

      {toast && (
        <div className={styles.toast} role="status">
          {toast}
        </div>
      )}

      {dialogOpen && (
        <div className={styles.scrim} onClick={closeDialog}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${uid}-dlg-title`}
            aria-describedby={`${uid}-dlg-desc`}
            className={styles.dialog}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={onDialogKeyDown}
          >
            <h3 id={`${uid}-dlg-title`} className={styles.dialogTitle}>
              Activate kill switch?
            </h3>
            <p id={`${uid}-dlg-desc`} className={styles.dialogText}>
              This sets <code>checkout-v2-pricing</code> to 0% for every
              audience. Currently serving{" "}
              <span className={styles.num}>{rollout}%</span> of traffic.
            </p>
            <div className={styles.dialogActions}>
              <button
                ref={cancelRef}
                type="button"
                className={styles.cancel}
                onClick={closeDialog}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.confirm}
                onClick={confirmKill}
              >
                Set rollout to 0%
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
