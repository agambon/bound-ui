import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Button, Card, Field, Fieldset, Input, NumberField, Select, Switch, useToast } from '@bound/ui';
import styles from './Component.module.css';

const TIMEOUT_OPTIONS = [
  { value: '15m', label: '15 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '8h', label: '8 hours' },
  { value: '24h', label: '24 hours' },
] as const;

const DOMAIN_PATTERN = /^(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateDomain(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your workspace domain, for example acme.com.';
  if (!DOMAIN_PATTERN.test(trimmed)) {
    return 'Use a valid domain such as acme.com, without http:// or spaces.';
  }
  return undefined;
}

function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return EMAIL_PATTERN.test(trimmed) ? undefined : 'Enter an email address like admin@acme.com.';
}

function validateRetention(value: number | null): string | undefined {
  if (value === null) return 'Enter a number of days between 7 and 365.';
  if (value < 7 || value > 365) return 'Retention must be between 7 and 365 days.';
  return undefined;
}

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [domain, setDomain] = useState('');
  const [email, setEmail] = useState('');
  const [timeout, setTimeoutValue] = useState('1h');
  const [retention, setRetention] = useState<number | null>(90);
  const [mfa, setMfa] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const domainRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const domainError = submitted || domain ? validateDomain(domain) : undefined;
  const showDomainError = submitted ? validateDomain(domain) : undefined;
  const emailError = submitted ? validateEmail(email) : undefined;
  const retentionError = submitted ? validateRetention(retention) : undefined;
  void domainError;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (validateDomain(domain) || validateEmail(email) || validateRetention(retention)) {
      if (validateDomain(domain)) domainRef.current?.focus();
      return;
    }
    setSaving(true);
    timerRef.current = window.setTimeout(() => {
      setSaving(false);
      setSubmitted(false);
      toast({
        id: 'security-saved',
        title: 'Security settings saved',
        description: `Domain ${domain.trim()} now enforces ${mfa ? 'MFA' : 'optional MFA'}.`,
        tone: 'success',
      });
    }, 1200);
  }

  return (
    <div className={styles.page}>
      <Card
        title="Workspace security"
        description="Control how members sign in and how long data is kept."
        headerAction={<ShieldIcon />}
      >
        <form className={styles.form} onSubmit={handleSubmit} noValidate aria-busy={saving}>
          {showDomainError ? (
            <Alert tone="danger" title="Settings were not saved.">
              {showDomainError}
            </Alert>
          ) : null}

          <Fieldset legend="Identity" description="Who owns this workspace and who to contact.">
            <div className={styles.stack}>
              <Field
                required
                error={showDomainError}
                description="Members with this email domain can join the workspace."
              >
                <Input
                  ref={domainRef}
                  label="Workspace domain"
                  name="domain"
                  type="url"
                  placeholder="acme.com"
                  value={domain}
                  onValueChange={setDomain}
                  disabled={saving}
                />
              </Field>
              <Field error={emailError} description="We send security notices to this address.">
                <Input
                  label="Admin contact email"
                  name="adminEmail"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@acme.com"
                  value={email}
                  onValueChange={setEmail}
                  disabled={saving}
                />
              </Field>
            </div>
          </Fieldset>

          <Fieldset legend="Sessions and data" description="Sign-in lifetime and how long records stay available.">
            <div className={styles.stack}>
              <Select
                label="Session timeout"
                name="sessionTimeout"
                options={TIMEOUT_OPTIONS}
                value={timeout}
                onValueChange={setTimeoutValue}
                disabled={saving}
              />
              <Field error={retentionError} description="Between 7 and 365 days.">
                <NumberField
                  label="Retention days"
                  name="retentionDays"
                  min={7}
                  max={365}
                  step={1}
                  value={retention}
                  onValueChange={setRetention}
                  disabled={saving}
                />
              </Field>
            </div>
          </Fieldset>

          <Fieldset legend="Authentication">
            <Switch
              label="Enforce MFA for all members"
              name="enforceMfa"
              checked={mfa}
              onCheckedChange={setMfa}
              disabled={saving}
            />
          </Fieldset>

          <div className={styles.actions}>
            <Button type="submit" variant="primary" loading={saving}>
              Save settings
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
