import { useId, useRef, useState } from "react";
import styles from "./Component.module.css";

type Timeout = "15m" | "1h" | "8h" | "24h";

const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateDomain(v: string): string {
  const t = v.trim();
  if (!t) return "Workspace domain is required.";
  if (!DOMAIN_RE.test(t)) return "Enter a valid domain, such as example.com.";
  return "";
}
function validateEmail(v: string): string {
  const t = v.trim();
  if (!t) return "";
  return EMAIL_RE.test(t) ? "" : "Enter a valid email address.";
}
function validateRetention(v: string): string {
  if (v.trim() === "") return "Retention days is required.";
  const n = Number(v);
  if (!Number.isInteger(n)) return "Enter a whole number.";
  if (n < 7 || n > 365) return "Enter a value from 7 to 365.";
  return "";
}

export default function Component() {
  const uid = useId();
  const [domain, setDomain] = useState("");
  const [email, setEmail] = useState("");
  const [timeout, setTimeoutValue] = useState<Timeout>("1h");
  const [retention, setRetention] = useState("90");
  const [mfa, setMfa] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [touched, setTouched] = useState({ domain: false, email: false, retention: false });
  const domainRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const domainErr = validateDomain(domain);
  const emailErr = validateEmail(email);
  const retErr = validateRetention(retention);

  const showDomainErr = (touched.domain || submitted) && !!domainErr;
  const showEmailErr = (touched.email || submitted) && !!emailErr;
  const showRetErr = (touched.retention || submitted) && !!retErr;
  const showBanner = submitted && !!domainErr;

  const ids = {
    domain: `${uid}-domain`,
    domainErr: `${uid}-domain-err`,
    email: `${uid}-email`,
    emailHelp: `${uid}-email-help`,
    emailErr: `${uid}-email-err`,
    timeout: `${uid}-timeout`,
    retention: `${uid}-retention`,
    retHelp: `${uid}-ret-help`,
    retErr: `${uid}-ret-err`,
    mfa: `${uid}-mfa`,
    mfaDesc: `${uid}-mfa-desc`,
    banner: `${uid}-banner`,
  };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setSubmitted(true);
    setSaved(false);
    if (domainErr) {
      domainRef.current?.focus();
      return;
    }
    if (emailErr || retErr) return;
    setLoading(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setLoading(false);
      setSaved(true);
    }, 1400);
  }

  return (
    <div className={styles.page}>
      <section className={styles.card} aria-labelledby={`${uid}-title`}>
        <header className={styles.header}>
          <span className={styles.headerIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </span>
          <div>
            <h2 id={`${uid}-title`} className={styles.title}>Workspace security</h2>
            <p className={styles.subtitle}>Control how people sign in and how long data is kept.</p>
          </div>
        </header>

        {showBanner && (
          <div id={ids.banner} className={styles.banner} role="alert">
            <svg className={styles.bannerIcon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v6M12 16.5v.5" />
            </svg>
            <div>
              <strong className={styles.bannerTitle}>Settings were not saved</strong>
              <p className={styles.bannerText}>{domainErr} Fix the workspace domain and try again.</p>
            </div>
          </div>
        )}

        {saved && !showBanner && (
          <div className={styles.success} role="status">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M8 12.5l2.5 2.5L16 9.5" />
            </svg>
            <span>Security settings saved.</span>
          </div>
        )}

        <form noValidate onSubmit={onSubmit} className={styles.form} aria-busy={loading}>
          <fieldset className={styles.fieldset} disabled={loading}>
            <legend className={styles.legend}>Workspace</legend>

            <div className={styles.field}>
              <label htmlFor={ids.domain} className={styles.label}>
                Workspace domain <span className={styles.req} aria-hidden="true">*</span>
              </label>
              <input
                ref={domainRef}
                id={ids.domain}
                className={styles.input}
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="example.com"
                required
                aria-required="true"
                aria-invalid={showDomainErr}
                aria-describedby={showDomainErr ? ids.domainErr : undefined}
                value={domain}
                onChange={(e) => { setDomain(e.target.value); setSaved(false); }}
                onBlur={() => setTouched((t) => ({ ...t, domain: true }))}
              />
              {showDomainErr && (
                <p id={ids.domainErr} className={styles.error}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6M12 16.5v.5" />
                  </svg>
                  {domainErr}
                </p>
              )}
            </div>

            <div className={styles.field}>
              <label htmlFor={ids.email} className={styles.label}>Admin contact email</label>
              <input
                id={ids.email}
                className={styles.input}
                type="email"
                autoComplete="email"
                placeholder="admin@example.com"
                aria-invalid={showEmailErr}
                aria-describedby={showEmailErr ? `${ids.emailHelp} ${ids.emailErr}` : ids.emailHelp}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setSaved(false); }}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              />
              <p id={ids.emailHelp} className={styles.help}>We send security alerts and audit digests here.</p>
              {showEmailErr && (
                <p id={ids.emailErr} className={styles.error}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6M12 16.5v.5" />
                  </svg>
                  {emailErr}
                </p>
              )}
            </div>
          </fieldset>

          <fieldset className={styles.fieldset} disabled={loading}>
            <legend className={styles.legend}>Sessions and data</legend>

            <div className={styles.row}>
              <div className={styles.field}>
                <label htmlFor={ids.timeout} className={styles.label}>Session timeout</label>
                <div className={styles.selectWrap}>
                  <select
                    id={ids.timeout}
                    className={styles.select}
                    value={timeout}
                    onChange={(e) => { setTimeoutValue(e.target.value as Timeout); setSaved(false); }}
                  >
                    <option value="15m">15 minutes</option>
                    <option value="1h">1 hour</option>
                    <option value="8h">8 hours</option>
                    <option value="24h">24 hours</option>
                  </select>
                  <svg className={styles.chevron} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor={ids.retention} className={styles.label}>Retention days</label>
                <input
                  id={ids.retention}
                  className={`${styles.input} ${styles.numeric}`}
                  type="number"
                  inputMode="numeric"
                  min={7}
                  max={365}
                  step={1}
                  aria-invalid={showRetErr}
                  aria-describedby={showRetErr ? `${ids.retHelp} ${ids.retErr}` : ids.retHelp}
                  value={retention}
                  onChange={(e) => { setRetention(e.target.value); setSaved(false); }}
                  onBlur={() => setTouched((t) => ({ ...t, retention: true }))}
                />
                <p id={ids.retHelp} className={styles.help}>Between 7 and 365 days.</p>
                {showRetErr && (
                  <p id={ids.retErr} className={styles.error}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v6M12 16.5v.5" />
                    </svg>
                    {retErr}
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <fieldset className={styles.fieldset} disabled={loading}>
            <legend className={styles.legend}>Authentication</legend>
            <div className={styles.switchRow}>
              <div className={styles.switchText}>
                <label htmlFor={ids.mfa} className={styles.label}>Enforce MFA</label>
                <p id={ids.mfaDesc} className={styles.help}>Require every member to verify with a second factor.</p>
              </div>
              <button
                id={ids.mfa}
                type="button"
                role="switch"
                aria-checked={mfa}
                aria-describedby={ids.mfaDesc}
                className={styles.switch}
                data-on={mfa}
                onClick={() => { setMfa((v) => !v); setSaved(false); }}
              >
                <span className={styles.thumb} aria-hidden="true" />
              </button>
            </div>
          </fieldset>

          <div className={styles.actions}>
            <button type="submit" className={styles.submit} disabled={loading} aria-busy={loading}>
              {loading && <span className={styles.spinner} aria-hidden="true" />}
              <span>{loading ? "Saving…" : "Save settings"}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
