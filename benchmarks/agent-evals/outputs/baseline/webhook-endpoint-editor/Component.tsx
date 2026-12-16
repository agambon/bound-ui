import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import styles from "./Component.module.css";

const EVENTS = [
  { id: "deployment.succeeded", label: "deployment.succeeded", desc: "A deployment finished successfully." },
  { id: "deployment.failed", label: "deployment.failed", desc: "A deployment failed or was rolled back." },
  { id: "invoice.paid", label: "invoice.paid", desc: "An invoice payment was received." },
  { id: "alert.triggered", label: "alert.triggered", desc: "A monitoring alert fired." },
] as const;

const SIGNING_SECRET = "whsec_9f3c1a7e5b2d4086a1c7e93b5d0f42ab";

type ToastKind = "success" | "error" | "info";
type ToastState = { id: number; kind: ToastKind; message: string } | null;

function validateUrl(value: string): string {
  const v = value.trim();
  if (!v) return "Endpoint URL is required.";
  try {
    const u = new URL(v);
    if (u.protocol !== "https:") return "Endpoint URL must start with https://";
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return "Enter a valid host name.";
  } catch {
    return "Enter a valid URL, for example https://example.com/webhooks.";
  }
  return "";
}

function Icon({ name }: { name: "copy" | "check" | "alert" | "close" | "send" | "info" }) {
  const common = {
    className: styles.icon,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: false as const,
  };
  switch (name) {
    case "copy":
      return (
        <svg {...common}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 0 1 2-2h9" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      );
    case "alert":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5h.01" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "send":
      return (
        <svg {...common}>
          <path d="M21 3L10 14" />
          <path d="M21 3l-7 18-4-7-7-4 18-7z" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.5h.01" />
        </svg>
      );
  }
}

export default function Component() {
  const uid = useId();
  const urlId = `${uid}-url`;
  const urlHintId = `${uid}-url-hint`;
  const urlErrId = `${uid}-url-err`;
  const eventsErrId = `${uid}-events-err`;
  const secretId = `${uid}-secret`;
  const secretHintId = `${uid}-secret-hint`;
  const tipId = `${uid}-tip`;

  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [selected, setSelected] = useState<string[]>(["deployment.succeeded", "deployment.failed"]);
  const [eventsError, setEventsError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const urlRef = useRef<HTMLInputElement>(null);
  const secretRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const copyTimer = useRef<number | undefined>(undefined);
  const workTimer = useRef<number | undefined>(undefined);
  const toastSeq = useRef(0);

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(copyTimer.current);
      window.clearTimeout(workTimer.current);
    };
  }, []);

  function showToast(kind: ToastKind, message: string) {
    window.clearTimeout(toastTimer.current);
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, kind, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }

  function dismissToast() {
    window.clearTimeout(toastTimer.current);
    setToast(null);
  }

  function toggleEvent(id: string) {
    setSaved(false);
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id];
      if (next.length > 0) setEventsError("");
      return next;
    });
  }

  function validateAll(): boolean {
    const uErr = validateUrl(url);
    const eErr = selected.length === 0 ? "Select at least one event to subscribe to." : "";
    setUrlError(uErr);
    setEventsError(eErr);
    if (uErr) urlRef.current?.focus();
    return !uErr && !eErr;
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!validateAll()) {
      showToast("error", "Fix the highlighted fields before saving.");
      return;
    }
    setSaving(true);
    window.clearTimeout(workTimer.current);
    workTimer.current = window.setTimeout(() => {
      setSaving(false);
      setSaved(true);
      showToast("success", `Endpoint saved with ${selected.length} subscribed event${selected.length === 1 ? "" : "s"}.`);
    }, 700);
  }

  function handleTest() {
    if (testing) return;
    const uErr = validateUrl(url);
    setUrlError(uErr);
    if (uErr) {
      urlRef.current?.focus();
      showToast("error", "Enter a valid Endpoint URL before sending a test event.");
      return;
    }
    const evt = selected[0] ?? EVENTS[0].id;
    setTesting(true);
    window.clearTimeout(workTimer.current);
    workTimer.current = window.setTimeout(() => {
      setTesting(false);
      showToast("info", `Test event "${evt}" sent to ${url.trim()}.`);
    }, 900);
  }

  async function handleCopy() {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(SIGNING_SECRET);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && secretRef.current) {
      try {
        secretRef.current.focus();
        secretRef.current.select();
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      setTipOpen(true);
      showToast("success", "Signing secret copied to clipboard.");
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast("error", "Could not copy. Select the secret and copy it manually.");
    }
  }

  const urlDescribedBy = urlError ? `${urlHintId} ${urlErrId}` : urlHintId;

  return (
    <section className={styles.card} aria-labelledby={`${uid}-title`}>
      <header className={styles.header}>
        <h2 id={`${uid}-title`} className={styles.title}>
          Webhook endpoint
        </h2>
        <p className={styles.subtitle}>
          Receive signed HTTP POST requests when events happen in your workspace.
        </p>
      </header>

      <form className={styles.form} onSubmit={handleSave} noValidate>
        <div className={styles.field}>
          <label htmlFor={urlId} className={styles.label}>
            Endpoint URL <span className={styles.required} aria-hidden="true">*</span>
            <span className={styles.visuallyHidden}> (required)</span>
          </label>
          <input
            ref={urlRef}
            id={urlId}
            className={styles.input}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://example.com/webhooks"
            value={url}
            required
            aria-required="true"
            aria-invalid={urlError ? true : undefined}
            aria-describedby={urlDescribedBy}
            onChange={(e) => {
              setUrl(e.target.value);
              setSaved(false);
              if (urlError) setUrlError("");
            }}
            onBlur={() => {
              if (url) setUrlError(validateUrl(url));
            }}
          />
          <p id={urlHintId} className={styles.hint}>
            Must be a publicly reachable HTTPS address.
          </p>
          {urlError && (
            <p id={urlErrId} className={styles.error}>
              <Icon name="alert" />
              <span>{urlError}</span>
            </p>
          )}
        </div>

        <fieldset
          className={styles.fieldset}
          aria-describedby={eventsError ? eventsErrId : undefined}
        >
          <legend className={styles.label}>Subscribed events</legend>
          <ul className={styles.checkList}>
            {EVENTS.map((ev) => {
              const cid = `${uid}-ev-${ev.id}`;
              const did = `${cid}-desc`;
              return (
                <li key={ev.id} className={styles.checkItem}>
                  <input
                    id={cid}
                    className={styles.checkbox}
                    type="checkbox"
                    checked={selected.includes(ev.id)}
                    onChange={() => toggleEvent(ev.id)}
                    aria-describedby={did}
                  />
                  <label htmlFor={cid} className={styles.checkLabel}>
                    <span className={styles.eventName}>{ev.label}</span>
                    <span id={did} className={styles.eventDesc}>
                      {ev.desc}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {eventsError && (
            <p id={eventsErrId} className={styles.error} role="alert">
              <Icon name="alert" />
              <span>{eventsError}</span>
            </p>
          )}
        </fieldset>

        <div className={styles.field}>
          <label htmlFor={secretId} className={styles.label}>
            Signing secret
          </label>
          <div className={styles.secretRow}>
            <input
              ref={secretRef}
              id={secretId}
              className={`${styles.input} ${styles.secretInput}`}
              type="text"
              readOnly
              value={SIGNING_SECRET}
              aria-describedby={secretHintId}
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className={styles.tipWrap}>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={copied ? "Signing secret copied" : "Copy signing secret"}
                aria-describedby={tipOpen ? tipId : undefined}
                onClick={handleCopy}
                onMouseEnter={() => setTipOpen(true)}
                onMouseLeave={() => setTipOpen(false)}
                onFocus={() => setTipOpen(true)}
                onBlur={() => setTipOpen(false)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setTipOpen(false);
                }}
              >
                <Icon name={copied ? "check" : "copy"} />
              </button>
              <span
                id={tipId}
                role="tooltip"
                className={styles.tooltip}
                data-open={tipOpen ? "true" : "false"}
              >
                {copied ? "Copied" : "Copy secret"}
              </span>
            </div>
          </div>
          <p id={secretHintId} className={styles.hint}>
            Use this secret to verify the signature header on incoming requests.
          </p>
        </div>

        <div className={styles.actions}>
          <button type="submit" className={styles.primary} disabled={saving} aria-busy={saving}>
            {saving && <span className={styles.spinner} aria-hidden="true" />}
            {saving ? "Saving…" : "Save Endpoint"}
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={handleTest}
            disabled={testing}
            aria-busy={testing}
          >
            {testing ? <span className={styles.spinner} aria-hidden="true" /> : <Icon name="send" />}
            {testing ? "Sending…" : "Send Test Event"}
          </button>
          {saved && (
            <span className={styles.savedNote}>
              <Icon name="check" /> Saved
            </span>
          )}
        </div>
      </form>

      <div className={styles.toastRegion} role="status" aria-live="polite" aria-atomic="true">
        {toast && (
          <div key={toast.id} className={styles.toast} data-kind={toast.kind}>
            <Icon name={toast.kind === "error" ? "alert" : toast.kind === "success" ? "check" : "info"} />
            <span className={styles.toastText}>{toast.message}</span>
            <button
              type="button"
              className={styles.toastClose}
              aria-label="Dismiss notification"
              onClick={dismissToast}
            >
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
