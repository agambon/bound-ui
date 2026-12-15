import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Checkbox, Field, Fieldset, Input, Select } from '@bound/ui';
import styles from './patterns.module.css';

const INVOICE_CURRENCIES = [
  { value: 'usd', label: 'USD ($)' },
  { value: 'eur', label: 'EUR (€)' },
  { value: 'gbp', label: 'GBP (£)' },
  { value: 'cad', label: 'CAD ($)' },
  { value: 'aud', label: 'AUD ($)' },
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

/** Golden pattern: validated settings form inside Card with Field-owned descriptions and errors. */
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
      title="Billing preferences"
      description="Receipts and renewal alerts use the address saved below."
    >
      <form className={styles.group} onSubmit={handleSubmit} noValidate>
        {saved ? (
          <Alert title="Preferences saved" tone="success">
            Billing updates apply on the next invoice cycle.
          </Alert>
        ) : null}

        <Fieldset legend="Invoice delivery" disabled={saving}>
          <div className={styles.stack}>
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

            <Checkbox
              label="Send weekly usage digest"
              checked={digestEnabled}
              onCheckedChange={setDigestEnabled}
            />
          </div>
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
