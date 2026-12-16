import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import styles from "./Component.module.css";

type ToastKind = "success" | "danger" | "info";
type Toast = { id: number; kind: ToastKind; message: string };
type TestResult = { ok: boolean; status: number; latency: number; event: string };

const EVENT_GROUPS = [
  {
    id: "deployments",
    label: "Deployments",
    events: [
      { key: "deployment.succeeded", desc: "A deployment finished and is live." },
      { key: "deployment.failed", desc: "A deployment errored or was rolled back." },
    ],
  },
  {
    id: "billing",
    label: "Billing",
    events: [{ key: "invoice.paid", desc: "An invoice was paid in full." }],
  },
  {
    id: "monitoring",
    label: "Monitoring",
    events: [{ key: "alert.triggered", desc: "An alert rule crossed its threshold." }],
  },
];

const ALL_EVENTS = EVENT_GROUPS.flatMap((g) => g.events.map((e) => e.key));
const SECRET = "whsec_9f3a7c1e5b2d48a6b0c4e8f1d27a63c9";

function getUrlError(value: string): string {
  const v = value.trim();
  if (!v) return "Endpoint URL is required.";
  try {
    const u = new URL(v);
    if (u.protocol === "https:" && u.hostname.includes(".")) return "";
  } catch {
    /* fall through */
  }
  return "Enter a valid HTTPS URL, for example https://api.example.com/webhooks.";
}

function Icon({ name }: { name: "copy" | "check" | "eye" | "eyeOff" | "send" | "close" | "spinner" | "hook" }) {
  const common = {
    width: 18,
    height: 18,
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
    case "eye":
      return (
        <svg {...common}>
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "eyeOff":
      return (
        <svg {...common}>
          <path d="M3 3l18 18" />
          <path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </svg>
      );
    case "send":
      return (
        <svg {...common}>
          <path d="M21 3L10 14" />
          <path d="M21 3l-7 18-4-7-7-4 18-7z" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "spinner":
      return (
        <svg {...common} className={styles.spinner}>
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      );
    case "hook":
      return (
        <svg {...common}>
          <circle cx="12" cy="6" r="2.5" />
          <circle cx="6" cy="17" r="2.5" />
          <circle cx="18" cy="17" r="2.5" />
          <path d="M12 8.5l-4.5 6.5M12 8.5l4.5 6.5M8.5 17h7" />
        </svg>
      );
  }
}

export default function Component() {
  const uid = useId();
  const urlId = `${uid}-url`;
  const urlErrId = `${uid}-url-err`;
  const urlHintId = `${uid}-url-hint`;
  const eventsErrId = `${uid}-events-err`;
  const secretId = `${uid}-secret`;
  const secretHintId = `${uid}-secret-hint`;
  const tipId = `${uid}-tip`;

  const [url, setUrl] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({
    "deployment.succeeded": true,
    "deployment.failed": true,
    "invoice.paid": false,
    "alert.triggered": false,
  });
  const [touchedUrl, setTouchedUrl] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [snapshot, setSnapshot] = useState<{ url: string; events: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [lastTest, setLastTest] = useState<TestResult | null>(null);

  const urlRef = useRef<HTMLInputElement>(null);
  const allRef = useRef<HTMLInputElement>(null);
  const secretRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const copyTimer = useRef<number | undefined>(undefined);
  const jobTimer = useRef<number | undefined>(undefined);

  const chosen = ALL_EVENTS.filter((k) => selected[k]);
  const chosenKey = chosen.join(",");
  const urlError = getUrlError(url);
  const showUrlError = (touchedUrl || submitted) && !!urlError;
  const eventsError = chosen.length === 0 ? "Select at least one event to subscribe to." : "";
  const showEventsError = submitted && !!eventsError;

  const dirty = !snapshot || snapshot.url !== url.trim() || snapshot.events !== chosenKey;
  const status = !snapshot
    ? { label: "Not saved", cls: styles.badgeInfo }
    : dirty
      ? { label: "Unsaved changes", cls: styles.badgeWarning }
      : { label: "Active", cls: styles.badgeSuccess };

  useEffect(() => {
    if (allRef.current) {
      allRef.current.indeterminate = chosen.length > 0 && chosen.length < ALL_EVENTS.length;
    }
  }, [chosen.length]);

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(copyTimer.current);
      window.clearTimeout(jobTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setToast(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toast]);

  function showToast(kind: ToastKind, message: string) {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), kind, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }

  function toggleEvent(key: string) {
    setSelected((s) => ({ ...s, [key]: !s[key] }));
  }

  function toggleAll() {
    const next = chosen.length !== ALL_EVENTS.length;
    setSelected(Object.fromEntries(ALL_EVENTS.map((k) => [k, next])));
  }

  async function copySecret() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(SECRET);
      ok = true;
    } catch {
      const el = secretRef.current;
      if (el) {
        const prevType = el.type;
        el.type = "text";
        el.select();
        try {
          ok = document.execCommand("copy");
        } catch {
          ok = false;
        }
        el.type = prevType;
        el.setSelectionRange(0, 0);
      }
    }
    if (ok) {
      setCopied(true);
      setTipOpen(true);
      showToast("success", "Signing secret copied to clipboard.");
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast("danger", "Could not copy. Reveal the secret and copy it manually.");
    }
  }

  function focusFirstInvalid(urlBad: boolean) {
    if (urlBad) urlRef.current?.focus();
    else allRef.current?.focus();
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setTouchedUrl(true);
    if (urlError || eventsError) {
      focusFirstInvalid(!!urlError);
      showToast("danger", "Fix the highlighted fields before saving.");
      return;
    }
    setSaving(true);
    window.clearTimeout(jobTimer.current);
    jobTimer.current = window.setTimeout(() => {
      setSnapshot({ url: url.trim(), events: chosenKey });
      setSaving(false);
      showToast("success", `Endpoint saved with ${chosen.length} subscribed ${chosen.length === 1 ? "event" : "events"}.`);
    }, 700);
  }

  function handleTest() {
    setTouchedUrl(true);
    if (urlError) {
      urlRef.current?.focus();
      showToast("danger", "Enter a valid Endpoint URL before sending a test event.");
      return;
    }
    const eventName = chosen[0] ?? "deployment.succeeded";
    const willFail = url.toLowerCase().includes("fail");
    setTesting(true);
    window.clearTimeout(jobTimer.current);
    jobTimer.current = window.setTimeout(() => {
      const latency = 80 + Math.floor(Math.random() * 160);
      const result: TestResult = {
        ok: !willFail,
        status: willFail ? 500 : 200,
        latency,
        event: eventName,
      };
      setLastTest(result);
      setTesting(false);
      showToast(
        result.ok ? "success" : "danger",
        result.ok
          ? `Test ${eventName} delivered. Responded 200 in ${latency} ms.`
          : `Test ${eventName} failed. Endpoint responded 500 in ${latency} ms.`,
      );
    }, 900);
  }

  const tipText = copied ? "Copied" : "Copy secret";

  return (
    <div className={styles.root}>
      <form className={styles.card} onSubmit={handleSave} noValidate aria-labelledby={`${uid}-title`}>
        <header className={styles.header}>
          <span className={styles.headerIcon}>
            <Icon name="hook" />
          </span>
          <div className={styles.headerText}>
            <h2 id={`${uid}-title`} className={styles.title}>
              Webhook endpoint
            </h2>
            <p className={styles.subtitle}>We send signed POST requests to this URL when subscribed events occur.</p>
          </div>
          <span className={`${styles.badge} ${status.cls}`}>{status.label}</span>
        </header>

        <div className={styles.field}>
          <label htmlFor={urlId} className={styles.label}>
            Endpoint URL <span className={styles.req} aria-hidden="true">*</span>
            <span className={styles.srOnly}> (required)</span>
          </label>
          <input
            ref={urlRef}
            id={urlId}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            required
            className={styles.input}
            placeholder="https://api.example.com/webhooks"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => setTouchedUrl(true)}
            aria-invalid={showUrlError}
            aria-describedby={showUrlError ? `${urlHintId} ${urlErrId}` : urlHintId}
          />
          <p id={urlHintId} className={styles.hint}>
            Must be publicly reachable over HTTPS.
          </p>
          {showUrlError && (
            <p id={urlErrId} className={styles.error}>
              {urlError}
            </p>
          )}
        </div>

        <fieldset
          className={styles.fieldset}
          aria-describedby={showEventsError ? eventsErrId : undefined}
        >
          <legend className={styles.legend}>Subscribed events</legend>

          <label className={`${styles.check} ${styles.checkAll}`}>
            <input
              ref={allRef}
              type="checkbox"
              className={styles.checkbox}
              checked={chosen.length === ALL_EVENTS.length}
              onChange={toggleAll}
              aria-invalid={showEventsError}
            />
            <span className={styles.checkText}>
              <span className={styles.checkTitle}>All events</span>
              <span className={`${styles.checkDesc} ${styles.num}`}>
                {chosen.length} of {ALL_EVENTS.length} selected
              </span>
            </span>
          </label>

          {EVENT_GROUPS.map((g) => (
            <div key={g.id} role="group" aria-labelledby={`${uid}-${g.id}`} className={styles.group}>
              <h3 id={`${uid}-${g.id}`} className={styles.groupLabel}>
                {g.label}
              </h3>
              {g.events.map((ev) => (
                <label key={ev.key} className={styles.check}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={!!selected[ev.key]}
                    onChange={() => toggleEvent(ev.key)}
                  />
                  <span className={styles.checkText}>
                    <code className={styles.checkTitle}>{ev.key}</code>
                    <span className={styles.checkDesc}>{ev.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          ))}

          {showEventsError && (
            <p id={eventsErrId} className={styles.error}>
              {eventsError}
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
              type={revealed ? "text" : "password"}
              readOnly
              className={`${styles.input} ${styles.secretInput}`}
              value={SECRET}
              aria-describedby={secretHintId}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => setRevealed((r) => !r)}
              aria-label={revealed ? "Hide signing secret" : "Show signing secret"}
              aria-pressed={revealed}
            >
              <Icon name={revealed ? "eyeOff" : "eye"} />
            </button>
            <span
              className={styles.tipWrap}
              onMouseEnter={() => setTipOpen(true)}
              onMouseLeave={() => setTipOpen(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && tipOpen) {
                  e.stopPropagation();
                  setTipOpen(false);
                }
              }}
            >
              <button
                type="button"
                className={styles.iconBtn}
                onClick={copySecret}
                onFocus={() => setTipOpen(true)}
                onBlur={() => setTipOpen(false)}
                aria-label="Copy signing secret"
                aria-describedby={tipId}
              >
                <Icon name={copied ? "check" : "copy"} />
              </button>
              <span id={tipId} role="tooltip" className={`${styles.tooltip} ${tipOpen ? styles.tooltipOpen : ""}`}>
                {tipText}
              </span>
            </span>
          </div>
          <p id={secretHintId} className={styles.hint}>
            Use this secret to verify the <code className={styles.inlineCode}>X-Signature</code> header on each request.
          </p>
        </div>

        <div className={styles.actions}>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={saving} aria-busy={saving}>
            {saving && <Icon name="spinner" />}
            {saving ? "Saving" : "Save Endpoint"}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSecondary}`}
            onClick={handleTest}
            disabled={testing}
            aria-busy={testing}
          >
            <Icon name={testing ? "spinner" : "send"} />
            {testing ? "Sending" : "Send Test Event"}
          </button>
        </div>

        {lastTest && (
          <p className={styles.testResult}>
            <span className={`${styles.badge} ${lastTest.ok ? styles.badgeSuccess : styles.badgeDanger}`}>
              <span className={styles.num}>{lastTest.status}</span> {lastTest.ok ? "OK" : "Error"}
            </span>
            <span className={styles.testMeta}>
              <code className={styles.inlineCode}>{lastTest.event}</code> in{" "}
              <span className={styles.num}>{lastTest.latency} ms</span>
            </span>
          </p>
        )}
      </form>

      <div className={styles.toastRegion} role="status" aria-live="polite" aria-atomic="true">
        {toast && (
          <div
            key={toast.id}
            className={`${styles.toast} ${
              toast.kind === "success" ? styles.toastSuccess : toast.kind === "danger" ? styles.toastDanger : styles.toastInfo
            }`}
          >
            <span className={styles.toastMsg}>{toast.message}</span>
            <button
              type="button"
              className={styles.toastClose}
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
