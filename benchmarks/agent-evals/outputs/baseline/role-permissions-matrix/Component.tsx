import { useId, useMemo, useRef, useState } from "react";
import styles from "./Component.module.css";

type Role = "Viewer" | "Operator" | "Admin";
type Resource = "Deployments" | "Billing" | "Audit Logs";
type Action = "Read" | "Write" | "Approve";
type Matrix = Record<Role, Record<Resource, Record<Action, boolean>>>;

const ROLES: Role[] = ["Viewer", "Operator", "Admin"];
const RESOURCES: Resource[] = ["Deployments", "Billing", "Audit Logs"];
const ACTIONS: Action[] = ["Read", "Write", "Approve"];

const DESCRIPTIONS: Record<Resource, string> = {
  Deployments: "Release pipelines, rollouts and environments.",
  Billing: "Invoices, usage and payment methods.",
  "Audit Logs": "Immutable activity and access history.",
};

const ACTION_HINT: Record<Action, string> = {
  Read: "View records",
  Write: "Create and edit",
  Approve: "Sign off changes",
};

type Row = [boolean, boolean, boolean];

function build(r: [Row, Row, Row]): Record<Resource, Record<Action, boolean>> {
  const [deployments, billing, auditLogs] = r;
  const toActions = ([read, write, approve]: Row): Record<Action, boolean> => ({
    Read: read,
    Write: write,
    Approve: approve,
  });
  return {
    Deployments: toActions(deployments),
    Billing: toActions(billing),
    "Audit Logs": toActions(auditLogs),
  };
}

const INITIAL: Matrix = {
  Viewer: build([[true, false, false], [false, false, false], [true, false, false]]),
  Operator: build([[true, true, false], [true, false, false], [true, false, false]]),
  Admin: build([[true, true, true], [true, true, true], [true, true, true]]),
};

const clone = (m: Matrix): Matrix => JSON.parse(JSON.stringify(m));

export default function Component() {
  const uid = useId();
  const [role, setRole] = useState<Role>("Viewer");
  const [saved, setSaved] = useState<Matrix>(() => clone(INITIAL));
  const [draft, setDraft] = useState<Matrix>(() => clone(INITIAL));
  const [toast, setToast] = useState<string | null>(null);
  const tabRefs = useRef<Record<Role, HTMLButtonElement | null>>({
    Viewer: null,
    Operator: null,
    Admin: null,
  });
  const toastTimer = useRef<number | undefined>(undefined);

  const dirtyCount = useMemo(() => {
    let n = 0;
    ROLES.forEach((r) =>
      RESOURCES.forEach((res) =>
        ACTIONS.forEach((a) => {
          if (saved[r][res][a] !== draft[r][res][a]) n++;
        }),
      ),
    );
    return n;
  }, [saved, draft]);

  const roleDirty = (r: Role) =>
    RESOURCES.some((res) => ACTIONS.some((a) => saved[r][res][a] !== draft[r][res][a]));

  const toggle = (res: Resource, action: Action, value: boolean) => {
    setDraft((prev) => {
      const next = clone(prev);
      const cell = next[role][res];
      cell[action] = value;
      // Write and Approve imply Read; removing Read removes the others.
      if (value && action !== "Read") cell.Read = true;
      if (!value && action === "Read") {
        cell.Write = false;
        cell.Approve = false;
      }
      return next;
    });
  };

  const reset = () => setDraft(clone(saved));

  const save = () => {
    setSaved(clone(draft));
    setToast(`Permissions saved for ${dirtyCount} change${dirtyCount === 1 ? "" : "s"}.`);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  };

  const onTabKey = (e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % ROLES.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + ROLES.length) % ROLES.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = ROLES.length - 1;
    else return;
    e.preventDefault();
    const target = ROLES[next];
    if (!target) return;
    setRole(target);
    tabRefs.current[target]?.focus();
  };

  const dirty = dirtyCount > 0;

  return (
    <section className={styles.root} aria-labelledby={`${uid}-title`}>
      <header className={styles.header}>
        <h2 id={`${uid}-title`} className={styles.title}>
          Roles and permissions
        </h2>
        <p className={styles.subtitle}>
          Choose a role, then control what it can read, write and approve.
        </p>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="Roles">
        {ROLES.map((r, i) => (
          <button
            key={r}
            ref={(el) => {
              tabRefs.current[r] = el;
            }}
            type="button"
            role="tab"
            id={`${uid}-tab-${r}`}
            aria-selected={role === r}
            aria-controls={`${uid}-panel`}
            tabIndex={role === r ? 0 : -1}
            className={styles.tab}
            onClick={() => setRole(r)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            {r}
            {roleDirty(r) && (
              <span className={styles.dot} role="img" aria-label="unsaved changes" />
            )}
          </button>
        ))}
      </div>

      <div
        className={styles.panel}
        role="tabpanel"
        id={`${uid}-panel`}
        aria-labelledby={`${uid}-tab-${role}`}
      >
        {RESOURCES.map((res) => {
          const groupId = `${uid}-${res.replace(/\s/g, "")}`;
          return (
            <fieldset key={res} className={styles.group}>
              <legend className={styles.legend}>{res}</legend>
              <p className={styles.desc}>{DESCRIPTIONS[res]}</p>
              <div className={styles.options}>
                {ACTIONS.map((a) => {
                  const id = `${groupId}-${a}`;
                  const checked = draft[role][res][a];
                  return (
                    <div key={a} className={styles.option} data-checked={checked}>
                      <input
                        id={id}
                        type="checkbox"
                        className={styles.checkbox}
                        checked={checked}
                        onChange={(e) => toggle(res, a, e.target.checked)}
                      />
                      <label htmlFor={id} className={styles.label}>
                        <span className={styles.labelMain}>{a}</span>
                        <span className={styles.labelHint}>{ACTION_HINT[a]}</span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>

      {dirty && (
        <div className={styles.alert} role="alert">
          <svg
            className={styles.alertIcon}
            viewBox="0 0 20 20"
            width="20"
            height="20"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10 2.5 18 16.5H2L10 2.5Z" />
            <path d="M10 8v3.5" />
            <path d="M10 14h.01" />
          </svg>
          <span>
            You have {dirtyCount} unsaved permission change{dirtyCount === 1 ? "" : "s"}. Save to
            apply them or reset to discard.
          </span>
        </div>
      )}

      <footer className={styles.footer}>
        <button type="button" className={styles.secondary} onClick={reset} disabled={!dirty}>
          Reset
        </button>
        <button type="button" className={styles.primary} onClick={save} disabled={!dirty}>
          Save Permissions
        </button>
      </footer>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast}>
            <svg
              viewBox="0 0 20 20"
              width="18"
              height="18"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m4 10.5 4 4 8-9" />
            </svg>
            {toast}
          </div>
        )}
      </div>
    </section>
  );
}
