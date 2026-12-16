import { useId, useRef, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";
import styles from "./Component.module.css";

type Errors = { domain?: string; email?: string; retention?: string };

const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const TIMEOUTS = [
  { value: "15m", label: "15 minutes" },
  { value: "1h", label: "1 hour" },
  { value: "8h", label: "8 hours" },
  { value: "24h", label: "24 hours" },
];

function validate(domain: string, email: string, retention: string): Errors {
  const errors: Errors = {};
  const d = domain.trim();
  if (!d) errors.domain = "Workspace domain is required.";
  else if (!DOMAIN_RE.test(d)) errors.domain = "Enter a valid domain, such as acme.com.";
  const e = email.trim();
  if (e && !EMAIL_RE.test(e)) errors.email = "Enter a valid email address.";
  const n = Number(retention);
  if (retention.trim() === "" || !Number.isInteger(n) || n < 7 || n > 365) {
    errors.retention = "Enter a whole number from 7 to 365.";
  }
  return errors;
}

export default function Component() {
  const uid = useId();
  const id = (n: string) => `${uid}-${n}`;

  const [domain, setDomain] = useState("");
  const [email, setEmail] = useState("");
  const [timeout, setTimeoutValue] = useState("1h");
  const [retention, setRetention] = useState("90");
  const [mfa, setMfa] = useState(true);

  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const domainRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const retentionRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const revalidate = (d: string, e: string, r: string) => {
    if (submitted) setErrors(validate(d, e, r));
    setSaved(false);
  };

  const onDomain = (ev: ChangeEvent<HTMLInputElement>) => {
    setDomain(ev.target.value);
    revalidate(ev.target.value, email, retention);
  };
  const onEmail = (ev: ChangeEvent<HTMLInputElement>) => {
    setEmail(ev.target.value);
    revalidate(domain, ev.target.value, retention);
  };
  const onRetention = (ev: ChangeEvent<HTMLInputElement>) => {
    setRetention(ev.target.value);
    revalidate(domain, email, ev.target.value);
  };

  const onSubmit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (loading) return;
    setSubmitted(true);
    setSaved(false);
    const next = validate(domain, email, retention);
    setErrors(next);
    if (next.domain) return domainRef.current?.focus();
    if (next.email) return emailRef.current?.focus();
    if (next.retention) return retentionRef.current?.focus();
    setLoading(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setLoading(false);
      setSaved(true);
    }, 1400);
  };

  const hasErrors = submitted && Object.keys(errors).length > 0;
  const bannerText = errors.domain
    ? `The workspace domain is invalid. ${errors.domain}`
    : "Some settings need your attention before they can be saved.";

  return (
    <div className={styles.root}>
      <form className={styles.card} onSubmit={onSubmit} noValidate aria-labelledby={id("title")}>
        <header className={styles.header}>
          <span className={styles.iconWrap}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </span>
          <div>
            <h2 id={id("title")} className={styles.title}>Workspace security</h2>
            <p className={styles.subtitle}>Control how people sign in and how long data is kept.</p>
          </div>
        </header>

        {hasErrors && (
          <div className={styles.alert} role="alert">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.5h.01" />
            </svg>
            <div>
              <strong className={styles.alertTitle}>Settings not saved</strong>
              <p className={styles.alertText}>{bannerText}</p>
            </div>
          </div>
        )}

        {saved && !hasErrors && (
          <div className={styles.success} role="status">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M8.5 12.5l2.5 2.5 4.5-5" />
            </svg>
            <span>Security settings saved.</span>
          </div>
        )}

        <fieldset className={styles.group} disabled={loading}>
          <legend className={styles.legend}>Identity</legend>

          <div className={styles.field}>
            <label className={styles.label} htmlFor={id("domain")}>
              Workspace domain <span className={styles.req} aria-hidden="true">*</span>
              <span className={styles.srOnly}> (required)</span>
            </label>
            <input
              ref={domainRef}
              id={id("domain")}
              className={styles.input}
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="acme.com"
              value={domain}
              onChange={onDomain}
              required
              aria-required="true"
              aria-invalid={errors.domain ? "true" : undefined}
              aria-describedby={errors.domain ? id("domain-err") : id("domain-help")}
            />
            {errors.domain ? (
              <p id={id("domain-err")} className={styles.error}>
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.2" />
                  <path d="M8 4.8v3.8M8 11h.01" />
                </svg>
                {errors.domain}
              </p>
            ) : (
              <p id={id("domain-help")} className={styles.help}>Members must sign in with an address on this domain.</p>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor={id("email")}>Admin contact email</label>
            <input
              ref={emailRef}
              id={id("email")}
              className={styles.input}
              type="email"
              autoComplete="email"
              placeholder="security@acme.com"
              value={email}
              onChange={onEmail}
              aria-invalid={errors.email ? "true" : undefined}
              aria-describedby={errors.email ? id("email-err") : id("email-help")}
            />
            {errors.email ? (
              <p id={id("email-err")} className={styles.error}>
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.2" />
                  <path d="M8 4.8v3.8M8 11h.01" />
                </svg>
                {errors.email}
              </p>
            ) : (
              <p id={id("email-help")} className={styles.help}>We send security alerts and audit digests here.</p>
            )}
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={loading}>
          <legend className={styles.legend}>Sessions and data</legend>

          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor={id("timeout")}>Session timeout</label>
              <div className={styles.selectWrap}>
                <select
                  id={id("timeout")}
                  className={`${styles.input} ${styles.select}`}
                  value={timeout}
                  onChange={(e) => { setTimeoutValue(e.target.value); setSaved(false); }}
                >
                  {TIMEOUTS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <svg className={styles.chevron} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor={id("retention")}>Retention days</label>
              <input
                ref={retentionRef}
                id={id("retention")}
                className={`${styles.input} ${styles.num}`}
                type="number"
                inputMode="numeric"
                min={7}
                max={365}
                step={1}
                value={retention}
                onChange={onRetention}
                aria-invalid={errors.retention ? "true" : undefined}
                aria-describedby={errors.retention ? id("ret-err") : id("ret-help")}
              />
              {errors.retention ? (
                <p id={id("ret-err")} className={styles.error}>
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <circle cx="8" cy="8" r="6.2" />
                    <path d="M8 4.8v3.8M8 11h.01" />
                  </svg>
                  {errors.retention}
                </p>
              ) : (
                <p id={id("ret-help")} className={styles.help}>Between 7 and 365 days.</p>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={loading}>
          <legend className={styles.legend}>Authentication</legend>
          <div className={styles.switchRow}>
            <div className={styles.switchText}>
              <span id={id("mfa-label")} className={styles.label}>
                Enforce MFA{" "}
                <span className={`${styles.badge} ${mfa ? styles.badgeSuccess : styles.badgeWarning}`}>
                  {mfa ? "Required" : "Optional"}
                </span>
              </span>
              <p id={id("mfa-help")} className={styles.help}>
                Require every member to verify with a second factor at sign in.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={mfa}
              aria-labelledby={id("mfa-label")}
              aria-describedby={id("mfa-help")}
              className={`${styles.switch} ${mfa ? styles.switchOn : ""}`}
              onClick={() => { setMfa((v) => !v); setSaved(false); }}
            >
              <span className={styles.thumb} aria-hidden="true" />
            </button>
          </div>
        </fieldset>

        <footer className={styles.footer}>
          <button type="submit" className={styles.submit} disabled={loading} aria-busy={loading}>
            {loading && <span className={styles.spinner} aria-hidden="true" />}
            <span>{loading ? "Saving…" : "Save settings"}</span>
          </button>
        </footer>
      </form>
    </div>
  );
}
