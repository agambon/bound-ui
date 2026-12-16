import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Card, Checkbox, Dialog, Field, Select, Slider, Textarea, useToast } from '@bound/ui';
import styles from './Component.module.css';

const SERVICES = [
  { value: 'api', label: 'Public API' },
  { value: 'dashboard', label: 'Customer dashboard' },
  { value: 'billing', label: 'Billing' },
  { value: 'auth', label: 'Authentication' },
  { value: 'webhooks', label: 'Webhook delivery' },
] as const;

interface MaintenanceWindow {
  id: number;
  service: string;
  minutes: number;
  notice: string;
  notified: boolean;
}

const DEFAULT_MINUTES = 60;

function serviceLabel(value: string): string {
  return SERVICES.find((s) => s.value === value)?.label ?? value;
}

function CalendarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Component() {
  const formId = useId();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [service, setService] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [notice, setNotice] = useState('');
  const [notify, setNotify] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [windows, setWindows] = useState<readonly MaintenanceWindow[]>([]);

  const serviceError = submitted && !service ? 'Choose the service that will be affected.' : undefined;
  const noticeError =
    submitted && notice.trim().length === 0 ? 'Write a short notice so customers know what to expect.' : undefined;

  function reset() {
    setService(null);
    setMinutes(DEFAULT_MINUTES);
    setNotice('');
    setNotify(true);
    setSubmitted(false);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!service || notice.trim().length === 0) return;
    setWindows((prev) => [
      ...prev,
      { id: Date.now(), service, minutes, notice: notice.trim(), notified: notify },
    ]);
    toast({
      id: 'maintenance-scheduled',
      title: 'Maintenance window scheduled',
      description: notify
        ? `${serviceLabel(service)} for ${minutes} minutes. Subscribers will be notified.`
        : `${serviceLabel(service)} for ${minutes} minutes.`,
      tone: 'success',
    });
    handleOpenChange(false);
  }

  return (
    <div className={styles.root}>
      <Card
        title="Maintenance windows"
        description="Plan downtime and tell customers ahead of time."
        headerAction={
          <Dialog
            title="Schedule maintenance window"
            description="Customers see the notice on the status page."
            trigger="Schedule window"
            triggerVariant="primary"
            triggerSize="sm"
            open={open}
            onOpenChange={handleOpenChange}
            footer={{
              primaryAction: { label: 'Schedule Window', type: 'submit', form: formId },
              cancelLabel: 'Cancel',
            }}
          >
            <form id={formId} className={styles.form} onSubmit={handleSubmit} noValidate>
              <Field error={serviceError} required>
                <Select
                  label="Target service"
                  placeholder="Select a service"
                  options={SERVICES}
                  value={service}
                  onValueChange={setService}
                />
              </Field>
              <Slider
                label="Duration minutes"
                min={15}
                max={180}
                step={15}
                value={minutes}
                onValueChange={setMinutes}
                formatValue={(v) => `${v} min`}
              />
              <Field
                description="Shown to customers on the status page."
                error={noticeError}
                required
              >
                <Textarea
                  label="Customer notice"
                  rows={4}
                  maxLength={500}
                  value={notice}
                  onValueChange={setNotice}
                />
              </Field>
              <Checkbox
                label="Notify status page subscribers"
                checked={notify}
                onCheckedChange={setNotify}
              />
            </form>
          </Dialog>
        }
      >
        {windows.length === 0 ? (
          <p className={styles.empty}>No maintenance windows scheduled.</p>
        ) : (
          <ul className={styles.list}>
            {windows.map((w) => (
              <li key={w.id} className={styles.item}>
                <span className={styles.icon}>
                  <CalendarIcon />
                </span>
                <div className={styles.body}>
                  <strong>{serviceLabel(w.service)}</strong>
                  <span className={styles.meta}>
                    {w.minutes} min{w.notified ? ', subscribers notified' : ', no subscriber notice'}
                  </span>
                  <span>{w.notice}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
