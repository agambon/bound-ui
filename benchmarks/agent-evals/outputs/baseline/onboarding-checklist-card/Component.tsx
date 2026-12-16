import { useId, useState } from "react";
import styles from "./Component.module.css";

type Step = {
  id: string;
  title: string;
  summary: string;
  instructions: string[];
  hasInfo?: boolean;
};

const STEPS: Step[] = [
  {
    id: "profile",
    title: "Complete team profile",
    summary: "Add your team name, logo, and timezone.",
    instructions: [
      "Open Settings and choose Team profile.",
      "Enter your team name and upload a square logo.",
      "Select the default timezone for reports and schedules.",
    ],
  },
  {
    id: "invite",
    title: "Invite teammates",
    summary: "Bring in the people who will work with you.",
    instructions: [
      "Go to Members and select Invite people.",
      "Paste email addresses separated by commas.",
      "Choose a role for each invitee and send the invitations.",
    ],
  },
  {
    id: "sso",
    title: "Configure SSO",
    summary: "Let your team sign in with your identity provider.",
    hasInfo: true,
    instructions: [
      "Open Security and select Single sign-on.",
      "Copy the metadata URL from your identity provider.",
      "Paste it here, test the connection, then enable enforcement.",
    ],
  },
  {
    id: "integrations",
    title: "Connect integrations",
    summary: "Link chat, source control, and alerting tools.",
    instructions: [
      "Open Integrations and pick a service to connect.",
      "Authorize access with an admin account.",
      "Choose the channels or repositories to sync.",
    ],
  },
];

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" focusable="false">
      <path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" focusable="false">
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" focusable="false">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 7.25v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="5.1" r="0.9" fill="currentColor" />
    </svg>
  );
}

export default function Component() {
  const uid = useId();
  const [done, setDone] = useState<Record<string, boolean>>({ profile: true });
  const [open, setOpen] = useState<string | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const [message, setMessage] = useState("");

  const total = STEPS.length;
  const count = STEPS.filter((s) => done[s.id]).length;
  const percent = Math.round((count / total) * 100);
  const allDone = count === total;
  const nextStep = STEPS.find((s) => !done[s.id]);

  function toggleDone(id: string) {
    setDone((prev) => ({ ...prev, [id]: !prev[id] }));
    setMessage("");
  }

  function toggleOpen(id: string) {
    setOpen((prev) => (prev === id ? null : id));
  }

  function handleContinue() {
    if (!nextStep) {
      setMessage("All setup steps are complete.");
      return;
    }
    setOpen(nextStep.id);
    setMessage(`Next up: ${nextStep.title}.`);
  }

  const titleId = `${uid}-title`;
  const progressLabelId = `${uid}-progress-label`;
  const tipId = `${uid}-tip`;

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h2 id={titleId} className={styles.title}>Team onboarding</h2>
          <p className={styles.subtitle}>Finish these steps to get your team set up.</p>
        </div>
        <span className={`${styles.badge} ${allDone ? styles.badgeSuccess : styles.badgeInfo}`}>
          {allDone ? "Complete" : `${count} of ${total} done`}
        </span>
      </header>

      <div className={styles.progressBlock}>
        <div className={styles.progressMeta}>
          <span id={progressLabelId} className={styles.progressLabel}>Setup progress</span>
          <span className={styles.progressValue}>{percent}%</span>
        </div>
        <div
          className={styles.track}
          role="progressbar"
          aria-labelledby={progressLabelId}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}% complete, ${count} of ${total} steps`}
        >
          <div className={styles.fill} data-percent={percent} />
        </div>
      </div>

      <ul className={styles.list}>
        {STEPS.map((step) => {
          const isDone = !!done[step.id];
          const isOpen = open === step.id;
          const panelId = `${uid}-${step.id}-panel`;
          const buttonId = `${uid}-${step.id}-btn`;
          const checkId = `${uid}-${step.id}-check`;
          return (
            <li key={step.id} className={styles.item} data-done={isDone}>
              <div className={styles.row}>
                <div className={styles.checkWrap}>
                  <input
                    id={checkId}
                    type="checkbox"
                    className={styles.checkInput}
                    checked={isDone}
                    onChange={() => toggleDone(step.id)}
                    aria-label={`Mark "${step.title}" as complete`}
                  />
                  <span className={styles.checkBox} aria-hidden="true">
                    <CheckIcon />
                  </span>
                </div>

                <div className={styles.rowMain}>
                  <div className={styles.rowTitleLine}>
                    <h3 className={styles.stepHeading}>
                      <button
                        type="button"
                        id={buttonId}
                        className={styles.accordionBtn}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleOpen(step.id)}
                      >
                        <span className={`${styles.stepTitle} ${isDone ? styles.stepTitleDone : ""}`}>
                          {step.title}
                        </span>
                        <span className={styles.chevron} data-open={isOpen}>
                          <ChevronIcon />
                        </span>
                      </button>
                    </h3>

                    {step.hasInfo && (
                      <span className={styles.tipWrap}>
                        <button
                          type="button"
                          className={styles.infoBtn}
                          aria-label="About SSO configuration"
                          aria-describedby={tipOpen ? tipId : undefined}
                          aria-expanded={tipOpen}
                          onClick={() => setTipOpen((v) => !v)}
                          onMouseEnter={() => setTipOpen(true)}
                          onMouseLeave={() => setTipOpen(false)}
                          onFocus={() => setTipOpen(true)}
                          onBlur={() => setTipOpen(false)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setTipOpen(false);
                          }}
                        >
                          <InfoIcon />
                        </button>
                        {tipOpen && (
                          <span role="tooltip" id={tipId} className={styles.tooltip}>
                            Single sign-on lets members use your identity provider. Requires an admin account.
                          </span>
                        )}
                      </span>
                    )}

                    <span
                      className={`${styles.badge} ${isDone ? styles.badgeSuccess : styles.badgeWarning}`}
                    >
                      {isDone ? "Done" : "Pending"}
                    </span>
                  </div>
                  <p className={styles.summary}>{step.summary}</p>
                </div>
              </div>

              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className={styles.panel}
                hidden={!isOpen}
              >
                <ol className={styles.instructions}>
                  {step.instructions.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              </div>
            </li>
          );
        })}
      </ul>

      <footer className={styles.footer}>
        <p className={styles.status} role="status" aria-live="polite">
          {message}
        </p>
        <button type="button" className={styles.cta} onClick={handleContinue}>
          {allDone ? "Review setup" : "Continue setup"}
        </button>
      </footer>
    </section>
  );
}
