import { useEffect, useId, useRef, useState } from 'react';
import { Button, Field, Input } from '@boundui/ui';
import { NAV_ROUTES, type NewsletterConfig, type ShellData } from '../lib/shell';
import { trackEvent } from '../lib/track-event';
import { BrandMark } from './BrandMark';
import styles from './SiteFooter.module.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REQUEST_TIMEOUT_MS = 10_000;

interface SubscribeResponse {
  ok?: boolean;
  status?: string;
  message?: string;
}

function ReleasesSignupBand({
  author,
  newsletter,
}: {
  author: string;
  newsletter: NewsletterConfig;
}) {
  const headingId = useId();
  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const startedAtRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    setMounted(true);
    startedAtRef.current = Date.now();
    return () => {
      const controller = abortRef.current;
      abortRef.current = null;
      controller?.abort();
    };
  }, []);

  useEffect(() => {
    if (doneMsg) okRef.current?.focus();
  }, [doneMsg]);

  const handleEmailChange = (next: string) => {
    setEmail(next);
    if (errorMsg) setErrorMsg('');
  };

  const submitSignup = async () => {
    if (sending) return;
    const trimmed = email.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) {
      setErrorMsg('Please enter a valid email address.');
      inputRef.current?.focus();
      return;
    }

    setErrorMsg('');
    setSending(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(newsletter.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          list: newsletter.list,
          website: honeypot,
          startedAt: startedAtRef.current || Date.now(),
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as SubscribeResponse;
      if (abortRef.current !== controller) return;
      if (res.ok && data.ok) {
        setDoneMsg(
          data.status === 'already_subscribed'
            ? "You're already on the list."
            : "You're on the list.",
        );
        trackEvent('newsletter_signup', { location: 'footer' });
        return;
      }
      setErrorMsg(
        typeof data.message === 'string' && data.message
          ? data.message
          : 'Something went wrong saving your address. Please try again in a moment.',
      );
      inputRef.current?.focus();
    } catch {
      if (controller.signal.aborted && abortRef.current !== controller) return;
      setErrorMsg('Could not reach the signup server. Please try again in a moment.');
      inputRef.current?.focus();
    } finally {
      window.clearTimeout(timer);
      if (abortRef.current === controller) {
        abortRef.current = null;
        setSending(false);
      }
    }
  };

  return (
    <section className={styles.signupBand} aria-labelledby={headingId}>
      <div className={styles.signupInner}>
        <div className={styles.signupCopy}>
          <p id={headingId} className={styles.signupTitle}>
            Follow new releases from {author}
          </p>
          <p className={styles.signupDesc}>
            Occasional notes when a new tool, design system update, or project ships. No schedule,
            no spam.
          </p>
        </div>

        <div className={styles.signupControl}>
          {doneMsg ? (
            <p
              ref={okRef}
              className={styles.signupDone}
              role="status"
              aria-live="polite"
              tabIndex={-1}
            >
              {doneMsg}
            </p>
          ) : (
            <form
              className={styles.signupForm}
              onSubmit={(event) => {
                event.preventDefault();
                void submitSignup();
              }}
              noValidate
            >
              <div className={styles.signupRow}>
                <div className={styles.emailField}>
                  <Field error={errorMsg || undefined}>
                    <Input
                      ref={inputRef}
                      label="Email address"
                      labelHidden
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      required
                      disabled={sending}
                      placeholder="you@example.com"
                      value={email}
                      onValueChange={handleEmailChange}
                    />
                  </Field>
                </div>
                {/* eslint-disable-next-line bound/no-raw-html-controls -- Hidden bot-trap honeypot field; not a visible user control. */}
                <input
                  className={styles.honeypot}
                  type="text"
                  name="company_website"
                  tabIndex={-1}
                  autoComplete="new-password"
                  data-1p-ignore=""
                  data-lpignore="true"
                  aria-hidden="true"
                  value={honeypot}
                  onChange={(event) => setHoneypot(event.target.value)}
                />
                <Button type="submit" variant="primary" disabled={!mounted} loading={sending}>
                  {sending ? 'Saving...' : 'Keep me posted'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export interface SiteFooterProps {
  shell: ShellData;
}

export function SiteFooter({ shell }: SiteFooterProps) {
  return (
    <footer className={styles.footer}>
      {shell.newsletter ? (
        <ReleasesSignupBand author={shell.author} newsletter={shell.newsletter} />
      ) : null}

      <div className={styles.mainInner}>
        <div className={styles.brandCol}>
          <a
            className={styles.brand}
            href="/"
            aria-current={shell.route === 'overview' ? 'page' : undefined}
          >
            <BrandMark className={styles.mark} />
            {shell.brand}
          </a>
          <p className={styles.tagline}>
            A React 18.3+ and Base UI design system with verified contrast, governed motion, locked
            components, and local code checks.
          </p>
          <p className={styles.attribution}>
            Built by{' '}
            <a href={shell.authorUrl} target="_blank" rel="noopener noreferrer">
              {shell.author}
            </a>
            .{' '}
            <a href={shell.projectsUrl} target="_blank" rel="noopener noreferrer">
              See more projects
            </a>
            .
          </p>
        </div>

        <nav className={styles.navCol} aria-label="Explore">
          <p className={styles.colHeading}>Explore</p>
          <ul className={styles.linkList}>
            {NAV_ROUTES.map((route) => (
              <li key={route.key}>
                <a
                  className={styles.footerLink}
                  href={route.href}
                  aria-current={route.key === shell.route ? 'page' : undefined}
                >
                  {route.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <nav className={styles.navCol} aria-label="Project and specs">
          <p className={styles.colHeading}>Project &amp; Specs</p>
          <ul className={styles.linkList}>
            <li>
              <a
                className={styles.footerLink}
                href={shell.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
            </li>
            <li>
              <a
                className={styles.footerLink}
                href="https://boundtype.dev"
                target="_blank"
                rel="noopener noreferrer"
              >
                Bound Type
              </a>
            </li>
            <li>
              <a className={styles.footerLink} href="/llms.txt">
                llms.txt
              </a>
            </li>
            <li>
              <a className={styles.footerLink} href="/agents.md">
                AGENTS.md
              </a>
            </li>
            <li>
              <a
                className={styles.footerLink}
                href="/privacy/"
                aria-current={shell.route === 'privacy' ? 'page' : undefined}
              >
                Privacy
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
