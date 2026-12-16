import { useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type ChannelKey = "email" | "slack" | "pager" | "sms";
type QuietKey = "off" | "weeknights" | "weekends";
type DigestKey = "immediate" | "hourly" | "daily";

const CHANNELS: { key: ChannelKey; label: string; hint: string }[] = [
  { key: "email", label: "Email", hint: "Sent to your primary address" },
  { key: "slack", label: "Slack", hint: "Posts to #alerts" },
  { key: "pager", label: "Pager", hint: "Pages the on-call engineer" },
  { key: "sms", label: "SMS", hint: "Text message to your phone" },
];

const QUIET: { key: QuietKey; label: string }[] = [
  { key: "off", label: "Off" },
  { key: "weeknights", label: "Weeknights 22:00 to 07:00" },
  { key: "weekends", label: "Weekends" },
];

const DIGEST: { key: DigestKey; label: string }[] = [
  { key: "immediate", label: "Immediate" },
  { key: "hourly", label: "Hourly" },
  { key: "daily", label: "Daily" },
];

function BellIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export default function Component() {
  const uid = useId();
  const [channels, setChannels] = useState<Record<ChannelKey, boolean>>({
    email: true,
    slack: true,
    pager: false,
    sms: false,
  });
  const [quiet, setQuiet] = useState<QuietKey>("weeknights");
  const [digest, setDigest] = useState<DigestKey>("immediate");
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const dismissToast = () => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  };

  const touch = () => {
    setDirty(true);
    setSaved(false);
  };

  const enabledCount = Object.values(channels).filter(Boolean).length;

  const handleSave = () => {
    const active = CHANNELS.filter((c) => channels[c.key]).map((c) => c.label);
    const msg =
      active.length === 0
        ? "Preferences saved. All channels are off."
        : `Preferences saved. Alerts go to ${active.join(", ")}.`;
    setToast(msg);
    setSaved(true);
    setDirty(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 5000);
  };

  return (
    <section className={styles.root} aria-labelledby={`${uid}-title`}>
      <div className={styles.panel}>
        <header className={styles.header}>
          <span className={styles.headerIcon}>
            <BellIcon />
          </span>
          <div className={styles.headerText}>
            <h2 id={`${uid}-title`} className={styles.title}>
              Alert Routing Preferences
            </h2>
            <p className={styles.subtitle}>
              <span className={styles.num}>{enabledCount}</span> of{" "}
              <span className={styles.num}>{CHANNELS.length}</span> channels
              active
            </p>
          </div>
        </header>

        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Channels</legend>
            <ul className={styles.channelList}>
              {CHANNELS.map((c) => {
                const id = `${uid}-ch-${c.key}`;
                const on = channels[c.key];
                return (
                  <li key={c.key} className={styles.channelRow}>
                    <div className={styles.channelText}>
                      <label htmlFor={id} className={styles.channelLabel}>
                        {c.label}
                      </label>
                      <span id={`${id}-hint`} className={styles.hint}>
                        {c.hint}
                      </span>
                    </div>
                    <button
                      id={id}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-describedby={`${id}-hint`}
                      className={styles.switch}
                      data-on={on}
                      onClick={() => {
                        setChannels((prev) => ({ ...prev, [c.key]: !prev[c.key] }));
                        touch();
                      }}
                    >
                      <span className={styles.thumb} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Quiet Hours</legend>
            <div className={styles.radioGroup} role="radiogroup" aria-label="Quiet Hours">
              {QUIET.map((q) => {
                const id = `${uid}-q-${q.key}`;
                return (
                  <label key={q.key} htmlFor={id} className={styles.radioRow}>
                    <input
                      id={id}
                      type="radio"
                      name={`${uid}-quiet`}
                      value={q.key}
                      className={styles.radioInput}
                      checked={quiet === q.key}
                      onChange={() => {
                        setQuiet(q.key);
                        touch();
                      }}
                    />
                    <span className={styles.radioMark} aria-hidden="true" />
                    <span className={styles.radioText}>{q.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className={styles.field}>
            <label htmlFor={`${uid}-digest`} className={styles.legend}>
              Digest Frequency
            </label>
            <div className={styles.selectWrap}>
              <select
                id={`${uid}-digest`}
                className={styles.select}
                value={digest}
                onChange={(e) => {
                  setDigest(e.target.value as DigestKey);
                  touch();
                }}
              >
                {DIGEST.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </select>
              <svg
                aria-hidden="true"
                className={styles.chevron}
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          <hr className={styles.separator} />

          <footer className={styles.footer}>
            <span className={styles.status} aria-live="polite">
              {dirty ? "Unsaved changes" : saved ? "All changes saved" : ""}
            </span>
            <button type="submit" className={styles.saveButton}>
              Save Preferences
            </button>
          </footer>
        </form>
      </div>

      <div className={styles.toastRegion} role="status" aria-live="polite">
        {toast && (
          <div className={styles.toast}>
            <span className={styles.toastIcon}>
              <CheckIcon />
            </span>
            <span className={styles.toastText}>{toast}</span>
            <button
              type="button"
              className={styles.toastClose}
              aria-label="Dismiss notification"
              onClick={dismissToast}
            >
              <CloseIcon />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
