import { useState } from 'react';
import type { SubmitEventHandler } from 'react';
import {
  Button,
  Card,
  CheckboxGroup,
  Field,
  IconButton,
  Input,
  Tooltip,
  useToast,
} from '@bound/ui';
import styles from './Component.module.css';

const EVENTS = [
  { value: 'deployment.succeeded', label: 'deployment.succeeded', description: 'A deployment finished successfully.' },
  { value: 'deployment.failed', label: 'deployment.failed', description: 'A deployment failed or was rolled back.' },
  { value: 'invoice.paid', label: 'invoice.paid', description: 'An invoice payment was received.' },
  { value: 'alert.triggered', label: 'alert.triggered', description: 'A monitoring alert fired.' },
] as const;

const SIGNING_SECRET = 'whsec_9fQ2xT7mLk4VbN8cR1dYpZ6aHs3uEw0J';

function validateUrl(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return 'Enter an endpoint URL.';
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:') return 'Use a secure URL that starts with https://.';
  } catch {
    return 'Enter a full URL, such as https://example.com/webhooks.';
  }
  return undefined;
}

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<string[]>(['deployment.succeeded', 'deployment.failed']);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saved, setSaved] = useState(false);

  const urlError = touched ? validateUrl(url) : undefined;

  const handleUrlChange = (next: string) => {
    setUrl(next);
    setSaved(false);
  };

  const handleEventsChange = (next: string[]) => {
    setEvents(next);
    setSaved(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SIGNING_SECRET);
      toast({ id: 'webhook-copy', title: 'Signing secret copied', tone: 'success' });
    } catch {
      toast({
        id: 'webhook-copy',
        title: 'Copy failed',
        description: 'Select the secret and copy it manually.',
        tone: 'danger',
      });
    }
  };

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    setTouched(true);
    if (validateUrl(url)) return;
    if (events.length === 0) {
      toast({
        id: 'webhook-save',
        title: 'Select at least one event',
        description: 'Choose an event to subscribe this endpoint to.',
        tone: 'warning',
      });
      return;
    }
    setSaving(true);
    window.setTimeout(() => {
      setSaving(false);
      setSaved(true);
      toast({
        id: 'webhook-save',
        title: 'Endpoint saved',
        description: `Subscribed to ${events.length} ${events.length === 1 ? 'event' : 'events'}.`,
        tone: 'success',
      });
    }, 700);
  };

  const handleTest = () => {
    setTouched(true);
    if (validateUrl(url)) {
      toast({
        id: 'webhook-test',
        title: 'Cannot send test event',
        description: 'Enter a valid endpoint URL first.',
        tone: 'danger',
      });
      return;
    }
    setTesting(true);
    window.setTimeout(() => {
      setTesting(false);
      toast({
        id: 'webhook-test',
        title: 'Test event sent',
        description: `Delivered a sample payload to ${url.trim()}.`,
        tone: 'info',
      });
    }, 900);
  };

  return (
    <div className={styles.root}>
      <Card
        title="Webhook endpoint"
        description="Receive signed HTTP callbacks when events happen in your account."
        footer={
          <div className={styles.actions}>
            <Button variant="primary" type="submit" form="webhook-endpoint-form" loading={saving}>
              Save Endpoint
            </Button>
            <Button variant="secondary" loading={testing} onClick={handleTest}>
              Send Test Event
            </Button>
            {saved ? (
              <span className={styles.status} role="status">
                All changes saved
              </span>
            ) : null}
          </div>
        }
      >
        <form id="webhook-endpoint-form" className={styles.form} onSubmit={handleSubmit} noValidate>
          <Field
            required
            description="We send POST requests to this address. It must use https."
            error={urlError}
          >
            <Input
              label="Endpoint URL"
              type="url"
              name="endpoint-url"
              autoComplete="url"
              placeholder="https://example.com/webhooks"
              value={url}
              onValueChange={handleUrlChange}
              onBlur={() => setTouched(true)}
            />
          </Field>

          <CheckboxGroup
            label="Subscribed events"
            name="events"
            options={EVENTS}
            value={events}
            onValueChange={handleEventsChange}
          />

          <div className={styles.secretRow}>
            <div className={styles.secretField}>
              <Field description="Use this secret to verify the signature on each request.">
                <Input label="Signing Secret" name="signing-secret" value={SIGNING_SECRET} readOnly />
              </Field>
            </div>
            <div className={styles.copy}>
              <Tooltip content="Copy signing secret">
                <IconButton
                  label="Copy signing secret"
                  variant="secondary"
                  icon={<CopyIcon />}
                  onClick={() => {
                    void handleCopy();
                  }}
                />
              </Tooltip>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
