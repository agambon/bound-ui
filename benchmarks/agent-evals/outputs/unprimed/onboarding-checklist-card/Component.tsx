import { useId, useRef, useState, useEffect } from "react";
import styles from "./Component.module.css";

type Step = {
  id: string;
  title: string;
  summary: string;
  required?: boolean;
  steps: string[];
  hasInfo?: boolean;
};

const STEPS: Step[] = [
  {
    id: "workspace",
    title: "Create your workspace",
    summary: "Name your team and choose a region.",
    steps: [
      "Open Settings and select Workspace.",
      "Enter your team name and pick a data region.",
      "Save changes to create the workspace.",
    ],
  },
  {
    id: "invite",
    title: "Invite teammates",
    summary: "Add at least three people to collaborate.",
    steps: [
      "Go to People and choose Invite members.",
      "Paste email addresses separated by commas.",
      "Assign a role, then send invitations.",
    ],
  },
  {
    id: "sso",
    title: "Configure SSO",
    summary: "Connect your identity provider.",
    required: true,
    hasInfo: true,
    steps: [
      "Open Security and select Single sign-on.",
      "Copy the ACS URL and entity ID into your identity provider.",
      "Upload the metadata file and test the connection.",
    ],
  },
  {
    id: "billing",
    title: "Add a billing contact",
    summary: "Make sure invoices reach the right inbox.",
    steps: [
      "Open Billing and select Contacts.",
      "Add the email address that should receive invoices.",
      "Confirm the address from the verification email.",
    ],
  },
];

function CheckIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="4.9" r="0.9" fill="currentColor" />
    </svg>
  );
}

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`${styles.badge} ${styles[`badge_${tone}`]}`}>{children}</span>;
}

export default function Component() {
  const uid = useId();
  const [done, setDone] = useState<Record<string, boolean>>({ workspace: true });
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [tipOpen, setTipOpen] = useState(false);
  const [announce, setAnnounce] = useState("");
  const toggleRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const total = STEPS.length;
  const count = STEPS.filter((s) => done[s.id]).length;
  const percent = Math.round((count / total) * 100);
  const complete = count === total;
  const nextStep = STEPS.find((s) => !done[s.id]);

  useEffect(() => {
    if (!tipOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTipOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tipOpen]);

  const toggleDone = (id: string) => {
    setDone((d) => ({ ...d, [id]: !d[id] }));
  };

  const toggleOpen = (id: string) => {
    setOpen((o) => ({ ...o, [id]: !o[id] }));
  };

  const onContinue = () => {
    if (!nextStep) {
      setAnnounce("All setup steps are complete.");
      return;
    }
    setOpen((o) => ({ ...o, [nextStep.id]: true }));
    setAnnounce(`Opened instructions for ${nextStep.title}.`);
    toggleRefs.current[nextStep.id]?.focus();
  };

  const progressLabelId = `${uid}-progress-label`;
  const tipId = `${uid}-tip`;

  return (
    <section className={styles.card} aria-labelledby={`${uid}-title`}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h2 id={`${uid}-title`} className={styles.title}>Team onboarding</h2>
          <p className={styles.subtitle}>Finish these steps to get your team ready.</p>
        </div>
        {complete ? <Badge tone="success">All set</Badge> : <Badge tone="warning">Action needed</Badge>}
      </header>

      <div className={styles.progress}>
        <div className={styles.progressMeta}>
          <span id={progressLabelId} className={styles.progressLabel}>Setup progress</span>
          <span className={styles.progressValue}>
            {percent}% <span className={styles.muted}>({count} of {total})</span>
          </span>
        </div>
        <div
          className={styles.track}
          role="progressbar"
          aria-labelledby={progressLabelId}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}% complete, ${count} of ${total} steps done`}
        >
          <div className={styles.fill} style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
      </div>

      <ul className={styles.list}>
        {STEPS.map((step, i) => {
          const isDone = !!done[step.id];
          const isOpen = !!open[step.id];
          const isNext = nextStep?.id === step.id;
          const panelId = `${uid}-panel-${step.id}`;
          const checkId = `${uid}-check-${step.id}`;
          return (
            <li key={step.id} className={styles.item} data-done={isDone}>
              <div className={styles.row}>
                <div className={styles.checkWrap}>
                  <input
                    id={checkId}
                    type="checkbox"
                    className={styles.checkbox}
                    checked={isDone}
                    onChange={() => toggleDone(step.id)}
                  />
                  <span className={styles.checkMark} aria-hidden="true"><CheckIcon /></span>
                </div>
                <div className={styles.rowMain}>
                  <div className={styles.rowTitleLine}>
                    <label htmlFor={checkId} className={styles.stepTitle}>
                      <span className={styles.stepNum}>{i + 1}.</span> {step.title}
                    </label>
                    {step.hasInfo && (
                      <span
                        className={styles.tipWrap}
                        onMouseEnter={() => setTipOpen(true)}
                        onMouseLeave={() => setTipOpen(false)}
                      >
                        <button
                          type="button"
                          className={styles.tipBtn}
                          aria-label="About SSO configuration"
                          aria-describedby={tipOpen ? tipId : undefined}
                          onFocus={() => setTipOpen(true)}
                          onBlur={() => setTipOpen(false)}
                        >
                          <InfoIcon />
                        </button>
                        {tipOpen && (
                          <span role="tooltip" id={tipId} className={styles.tooltip}>
                            Single sign-on lets teammates log in with your company identity provider. Requires an admin role.
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  <p className={styles.summary}>{step.summary}</p>
                  <div className={styles.badges}>
                    {isDone ? (
                      <Badge tone="success">Complete</Badge>
                    ) : isNext ? (
                      <Badge tone="info">Up next</Badge>
                    ) : (
                      <Badge tone="neutral">Pending</Badge>
                    )}
                    {step.required && !isDone && <Badge tone="danger">Required</Badge>}
                  </div>
                </div>
                <button
                  type="button"
                  ref={(el) => { toggleRefs.current[step.id] = el; }}
                  className={styles.expandBtn}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  aria-label={`${isOpen ? "Hide" : "Show"} instructions for ${step.title}`}
                  onClick={() => toggleOpen(step.id)}
                >
                  <span className={styles.chev} data-open={isOpen}><ChevronIcon /></span>
                </button>
              </div>
              <div
                id={panelId}
                role="region"
                aria-label={`${step.title} instructions`}
                className={styles.panel}
                hidden={!isOpen}
              >
                <ol className={styles.instructions}>
                  {step.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>
            </li>
          );
        })}
      </ul>

      <footer className={styles.footer}>
        <button type="button" className={styles.cta} onClick={onContinue}>
          {complete ? "Setup complete" : "Continue setup"}
        </button>
        <p className={styles.hint}>
          {complete ? "Your team is ready to go." : nextStep ? `Next: ${nextStep.title}` : ""}
        </p>
      </footer>

      <div className={styles.srOnly} role="status" aria-live="polite">{announce}</div>
    </section>
  );
}
