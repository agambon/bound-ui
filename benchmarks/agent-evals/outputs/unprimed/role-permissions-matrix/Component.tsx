import { useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./Component.module.css";

type Role = "Viewer" | "Operator" | "Admin";
type Resource = "Deployments" | "Billing" | "Audit Logs";
type Perm = "Read" | "Write" | "Approve";

type ResourcePerms = Record<Perm, boolean>;
type RolePerms = Record<Resource, ResourcePerms>;
type Matrix = Record<Role, RolePerms>;

const ROLES: Role[] = ["Viewer", "Operator", "Admin"];
const RESOURCES: { name: Resource; hint: string }[] = [
  { name: "Deployments", hint: "Releases, rollbacks and environments" },
  { name: "Billing", hint: "Invoices, plans and payment methods" },
  { name: "Audit Logs", hint: "Activity history and exports" },
];
const PERMS: Perm[] = ["Read", "Write", "Approve"];

const ROLE_DESC: Record<Role, string> = {
  Viewer: "Can look at things but not change them.",
  Operator: "Can run day-to-day changes within approved limits.",
  Admin: "Full control, including approvals.",
};

const p = (r: boolean, w: boolean, a: boolean): ResourcePerms => ({
  Read: r,
  Write: w,
  Approve: a,
});

const INITIAL: Matrix = {
  Viewer: {
    Deployments: p(true, false, false),
    Billing: p(false, false, false),
    "Audit Logs": p(true, false, false),
  },
  Operator: {
    Deployments: p(true, true, false),
    Billing: p(true, false, false),
    "Audit Logs": p(true, false, false),
  },
  Admin: {
    Deployments: p(true, true, true),
    Billing: p(true, true, true),
    "Audit Logs": p(true, true, true),
  },
};

const clone = (m: Matrix): Matrix => JSON.parse(JSON.stringify(m)) as Matrix;

function roleDirty(a: RolePerms, b: RolePerms) {
  return RESOURCES.some(({ name }) => PERMS.some((k) => a[name][k] !== b[name][k]));
}

function countGranted(r: RolePerms) {
  return RESOURCES.reduce(
    (n, { name }) => n + PERMS.filter((k) => r[name][k]).length,
    0,
  );
}

function WarnIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" className={styles.icon}>
      <path
        d="M10 2.5 18 16.5H2L10 2.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M10 8v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="14.2" r="0.95" fill="currentColor" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" className={styles.icon}>
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="m6.8 10.2 2.2 2.2 4.2-4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" className={styles.icon}>
      <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function Component() {
  const uid = useId();
  const [saved, setSaved] = useState<Matrix>(() => clone(INITIAL));
  const [draft, setDraft] = useState<Matrix>(() => clone(INITIAL));
  const [role, setRole] = useState<Role>("Viewer");
  const [toast, setToast] = useState<string | null>(null);
  const tabRefs = useRef<Record<Role, HTMLButtonElement | null>>({
    Viewer: null,
    Operator: null,
    Admin: null,
  });

  const dirtyByRole = useMemo(
    () =>
      ROLES.reduce(
        (acc, r) => ({ ...acc, [r]: roleDirty(draft[r], saved[r]) }),
        {} as Record<Role, boolean>,
      ),
    [draft, saved],
  );
  const dirtyRoles = ROLES.filter((r) => dirtyByRole[r]);
  const dirty = dirtyRoles.length > 0;

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  function setPerm(res: Resource, perm: Perm, value: boolean) {
    setDraft((prev) => {
      const next = clone(prev);
      const cell = next[role][res];
      cell[perm] = value;
      // Dependencies: Approve needs Write, Write needs Read.
      if (value) {
        if (perm === "Approve") cell.Write = true;
        if (perm === "Approve" || perm === "Write") cell.Read = true;
      } else {
        if (perm === "Read") {
          cell.Write = false;
          cell.Approve = false;
        }
        if (perm === "Write") cell.Approve = false;
      }
      return next;
    });
  }

  function setAll(res: Resource, value: boolean) {
    setDraft((prev) => {
      const next = clone(prev);
      PERMS.forEach((k) => {
        next[role][res][k] = value;
      });
      return next;
    });
  }

  function onTabKey(e: React.KeyboardEvent, idx: number) {
    let target = -1;
    if (e.key === "ArrowRight") target = (idx + 1) % ROLES.length;
    else if (e.key === "ArrowLeft") target = (idx - 1 + ROLES.length) % ROLES.length;
    else if (e.key === "Home") target = 0;
    else if (e.key === "End") target = ROLES.length - 1;
    if (target < 0) return;
    const next = ROLES[target];
    if (next === undefined) return;
    e.preventDefault();
    setRole(next);
    tabRefs.current[next]?.focus();
  }

  function reset() {
    setDraft(clone(saved));
    setToast("Changes discarded.");
  }

  function save() {
    setSaved(clone(draft));
    setToast(
      `Permissions saved for ${dirtyRoles.join(", ")}.`,
    );
  }

  const current = draft[role];
  const total = RESOURCES.length * PERMS.length;
  const granted = countGranted(current);

  return (
    <section className={styles.root} aria-labelledby={`${uid}-title`}>
      <div className={styles.card}>
        <header className={styles.header}>
          <h2 id={`${uid}-title`} className={styles.title}>
            Roles and permissions
          </h2>
          <p className={styles.subtitle}>
            Choose a role, then decide what it can do in each area.
          </p>
        </header>

        <div role="tablist" aria-label="Role" className={styles.tabs}>
          {ROLES.map((r, i) => {
            const selected = r === role;
            return (
              <button
                key={r}
                ref={(el) => {
                  tabRefs.current[r] = el;
                }}
                type="button"
                role="tab"
                id={`${uid}-tab-${r}`}
                aria-selected={selected}
                aria-controls={`${uid}-panel`}
                tabIndex={selected ? 0 : -1}
                className={styles.tab}
                onClick={() => setRole(r)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {r}
                {dirtyByRole[r] && (
                  <>
                    <span className={styles.dot} aria-hidden="true" />
                    <span className={styles.srOnly}> (unsaved changes)</span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`${uid}-panel`}
          aria-labelledby={`${uid}-tab-${role}`}
          className={styles.panel}
        >
          <div className={styles.panelHead}>
            <p className={styles.roleDesc}>{ROLE_DESC[role]}</p>
            <span className={styles.count}>
              <span className={styles.num}>{granted}</span> of{" "}
              <span className={styles.num}>{total}</span> granted
            </span>
          </div>

          <table className={styles.table}>
            <caption className={styles.srOnly}>
              Permissions for the {role} role
            </caption>
            <thead>
              <tr>
                <th scope="col" className={styles.thArea}>
                  Resource
                </th>
                {PERMS.map((k) => (
                  <th scope="col" key={k} className={styles.thPerm}>
                    {k}
                  </th>
                ))}
                <th scope="col" className={styles.thPerm}>
                  All
                </th>
              </tr>
            </thead>
            <tbody>
              {RESOURCES.map(({ name, hint }) => {
                const cell = current[name];
                const n = PERMS.filter((k) => cell[k]).length;
                const all = n === PERMS.length;
                const some = n > 0 && !all;
                return (
                  <tr key={name} className={styles.row}>
                    <th scope="row" className={styles.area}>
                      <span className={styles.areaName}>{name}</span>
                      <span className={styles.areaHint}>{hint}</span>
                    </th>
                    {PERMS.map((k) => (
                      <td key={k} className={styles.cell}>
                        <label className={styles.check}>
                          <input
                            type="checkbox"
                            className={styles.input}
                            checked={cell[k]}
                            onChange={(e) => setPerm(name, k, e.target.checked)}
                            aria-label={`${k} access to ${name} for ${role}`}
                          />
                        </label>
                      </td>
                    ))}
                    <td className={styles.cell}>
                      <label className={styles.check}>
                        <input
                          type="checkbox"
                          className={styles.input}
                          checked={all}
                          ref={(el) => {
                            if (el) el.indeterminate = some;
                          }}
                          onChange={(e) => setAll(name, e.target.checked)}
                          aria-label={`All permissions for ${name} for ${role}`}
                        />
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={styles.note}>
            Write requires Read, and Approve requires Write. Turning on a higher level
            turns on the ones it needs.
          </p>
        </div>

        {dirty && (
          <div role="alert" className={styles.alert}>
            <WarnIcon />
            <p className={styles.alertText}>
              <strong>You have unsaved changes</strong> to {dirtyRoles.join(", ")}.
              Save them to apply, or reset to go back to the last saved version.
            </p>
          </div>
        )}

        <footer className={styles.actions}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={reset}
            disabled={!dirty}
          >
            Reset
          </button>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={save}
            disabled={!dirty}
          >
            Save Permissions
          </button>
        </footer>
      </div>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast}>
            <CheckIcon />
            <span className={styles.toastText}>{toast}</span>
            <button
              type="button"
              className={styles.toastClose}
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >
              <CloseIcon />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
