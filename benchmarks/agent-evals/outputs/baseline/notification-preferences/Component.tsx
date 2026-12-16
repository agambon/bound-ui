import { useEffect, useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type ChannelKey = "email" | "slack" | "pager" | "sms";
type QuietKey = "off" | "weeknights" | "weekends";
type DigestKey = "immediate" | "hourly" | "daily";

const CHANNELS: { key: ChannelKey; label: string; hint: string }[] = [
  { key: "email", label: "Email", hint: "Sent to your account address" },
  { key: "slack", label: "Slack", hint: "Posted to #alerts" },
  { key: "pager", label: "Pager", hint: "Pages the on-call rotation" },
  { key: "sms", label: "SMS", hint: "Text message to your phone" },
];

const QUIET: { key: QuietKey; label: string }[] = [
  { key: "off", label: "Off" },
  { key: "weeknights", label: "Weeknights 22:00 to 07:00" },
  { key: "weekends", label: "Weekends" },
];

const DIGESTS: { key: DigestKey; label: string }[] = [
  { key: "immediate", label: "Immediate" },
  { key: "hourly", label: "Hourly" },
  { key: "daily", label: "Daily" },
];

export default function Component() {
  const uid = useId();
  const [channels, setChannels] = useState<Record<ChannelKey, boolean>>({
    email: true,
    slack: true,
    pager: false,
    sms: false,
  });
  const [quiet, setQuiet] = useState<QuietKey>("off");
  const [digest, setDigest] = useState<DigestKey>("immediate");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saveTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(saveTimer.current);
    },
    [],
  );

  const enabledCount = Object.values(channels).filter(Boolean).length;

  function toggle(key: ChannelKey) {
    setChannels((c) => ({ ...c, [key]: !c[key] }));
  }

  function save() {
    if (saving) return;
    setSaving(true);
    saveTimer.current = window.setTimeout(() => {
      setSaving(false);
      setToast(
        `Preferences saved. ${enabledCount} channel${enabledCount === 1 ? "" : "s"} active.`,
      );
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(null), 4000);
    }, 600);
  }

  return (
    <section className={styles.panel} aria-labelledby={`${uid}-title`}>
      <header className={styles.header}>
        <h2 id={`${uid}-title`} className={styles.title}>
          Alert Routing Preferences
        </h2>
        <p className={styles.subtitle}>
          Choose where alerts go and when they are held back.
        </p>
      </header>

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Channels</legend>
        <ul className={styles.list}>
          {CHANNELS.map((c) => {
            const id = `${uid}-ch-${c.key}`;
            return (
              <li key={c.key} className={styles.row}>
                <div className={styles.rowText}>
                  <label htmlFor={id} className={styles.rowLabel}>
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
                  aria-checked={channels[c.key]}
                  aria-describedby={`${id}-hint`}
                  className={styles.switch}
                  onClick={() => toggle(c.key)}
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
        <div className={styles.radios} role="radiogroup" aria-label="Quiet Hours">
          {QUIET.map((q) => {
            const id = `${uid}-q-${q.key}`;
            return (
              <label key={q.key} htmlFor={id} className={styles.radio}>
                <input
                  id={id}
                  type="radio"
                  name={`${uid}-quiet`}
                  value={q.key}
                  checked={quiet === q.key}
                  onChange={() => setQuiet(q.key)}
                  className={styles.radioInput}
                />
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
            onChange={(e) => setDigest(e.target.value as DigestKey)}
          >
            {DIGESTS.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>
          <svg
            className={styles.chevron}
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
        </div>
      </div>

      <hr className={styles.separator} />

      <footer className={styles.footer}>
        <span className={styles.summary}>
          {enabledCount} of {CHANNELS.length} channels on
        </span>
        <button
          type="button"
          className={styles.save}
          onClick={save}
          disabled={saving}
        >
          {saving ? "Saving..." : "Save Preferences"}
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
              focusable="false"
            >
              <path
                d="M4 10.5l4 4 8-9"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{toast}</span>
          </div>
        )}
      </div>
    </section>
  );
}
