import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Checkbox, Field, Fieldset, Input, Select } from '@boundui/ui';
import styles from './patterns.module.css';

const INVOICE_CURRENCIES = [
  { value: 'usd', label: 'USD ($)', description: 'United States dollar' },
  { value: 'eur', label: 'EUR (€)', description: 'Euro, SEPA supported' },
  { value: 'gbp', label: 'GBP (£)', description: 'British pound sterling' },
  { value: 'cad', label: 'CAD ($)', description: 'Canadian dollar' },
  { value: 'aud', label: 'AUD ($)', description: 'Australian dollar' },
] as const;

export interface WorkspaceSettingsValues {
  readonly email: string;
  readonly currency: string;
  readonly digestEnabled: boolean;
}

export interface SettingsFormPatternProps {
  readonly initial: WorkspaceSettingsValues;
  readonly onSave: (values: WorkspaceSettingsValues) => Promise<void>;
}

function BillingIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </svg>
  );
}

/** Golden pattern: validated settings form inside Card with plain Fieldset sections and row toggles. */
export function SettingsFormPattern({ initial, onSave }: SettingsFormPatternProps) {
  const [email, setEmail] = useState(initial.email);
  const [currency, setCurrency] = useState(initial.currency);
  const [digestEnabled, setDigestEnabled] = useState(initial.digestEnabled);
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaved(false);
    const trimmed = email.trim();
    if (!trimmed.includes('@')) {
      setEmailError('Enter a valid work email address.');
      return;
    }
    setEmailError(undefined);
    setSaving(true);
    try {
      await onSave({ email: trimmed, currency, digestEnabled });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      eyebrow="Workspace"
      icon={<BillingIcon />}
      title="Billing preferences"
      description="Receipts and renewal alerts use the address saved below."
    >
      <form className={styles.group} onSubmit={handleSubmit} noValidate>
        {saved ? (
          <Alert title="Preferences saved" tone="success" onDismiss={() => setSaved(false)}>
            Billing updates apply on the next invoice cycle.
          </Alert>
        ) : null}

        <Fieldset variant="plain" legend="Invoice delivery" disabled={saving}>
          <div className={styles.twoCol}>
            <Field
              description="Receipts are sent automatically after each payment."
              error={emailError}
              required
            >
              <Input
                label="Billing email"
                type="email"
                autoComplete="email"
                value={email}
                onValueChange={(next) => {
                  setEmail(next);
                  if (emailError) setEmailError(undefined);
                }}
              />
            </Field>

            <Field description="Applies to new invoices; existing balances stay unchanged.">
              <Select
                label="Invoice currency"
                options={INVOICE_CURRENCIES}
                value={currency}
                onValueChange={setCurrency}
              />
            </Field>
          </div>
        </Fieldset>

        <Fieldset variant="plain" legend="Notifications" disabled={saving}>
          <Checkbox
            layout="row"
            label="Send weekly usage digest"
            description="Weekly summary of seat usage and invoice totals."
            checked={digestEnabled}
            onCheckedChange={setDigestEnabled}
          />
        </Fieldset>

        <div className={styles.actions}>
          <Button type="submit" variant="primary" loading={saving}>
            Save preferences
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => {
              setEmail(initial.email);
              setCurrency(initial.currency);
              setDigestEnabled(initial.digestEnabled);
              setEmailError(undefined);
              setSaved(false);
            }}
          >
            Reset
          </Button>
        </div>
      </form>
    </Card>
  );
}
