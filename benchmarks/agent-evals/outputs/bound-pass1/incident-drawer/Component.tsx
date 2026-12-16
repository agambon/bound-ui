import { useState } from 'react';
import { Badge, Button, Collapsible, Drawer, Separator, Tabs, useToast } from '@bound/ui';
import styles from './Component.module.css';

type Status = 'Investigating' | 'Escalated' | 'Resolved';

const STACK_TRACE = `TimeoutError: upstream request exceeded 5000ms
    at PaymentGateway.charge (gateway.ts:142:11)
    at async CheckoutService.submit (checkout.ts:88:5)
    at async handler (api/checkout.ts:31:3)
Caused by: ECONNRESET 10.4.12.7:443`;

const PAYLOAD = JSON.stringify(
  {
    incidentId: 'INC-2041',
    service: 'checkout-api',
    region: 'us-east-1',
    errorRate: 0.184,
    affectedRequests: 3920,
  },
  null,
  2,
);

const TIMELINE = [
  { time: '14:02', text: 'Error rate crossed 5% threshold; alert fired.' },
  { time: '14:06', text: 'On-call engineer acknowledged the page.' },
  { time: '14:15', text: 'Payment gateway latency confirmed as the source.' },
  { time: '14:28', text: 'Traffic shifted to the secondary gateway.' },
];

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
      <path d="M12 8v5M12 16h.01" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>('Investigating');

  const resolved = status === 'Resolved';
  const statusTone = resolved ? 'success' : status === 'Escalated' ? 'warning' : 'info';

  const escalate = () => {
    setStatus('Escalated');
    toast({
      id: 'incident-escalate',
      title: 'Incident escalated',
      description: 'The secondary on-call team has been paged.',
      tone: 'warning',
    });
  };

  const resolve = () => {
    setStatus('Resolved');
    setOpen(false);
    toast({ id: 'incident-resolve', title: 'Incident marked resolved', tone: 'success' });
  };

  const overview = (
    <div className={styles.stack}>
      <p className={styles.text}>
        Checkout requests are timing out after the payment gateway stopped responding. About 18% of
        attempts failed over a 26 minute window.
      </p>
      <dl className={styles.facts}>
        <dt>Service</dt>
        <dd>checkout-api</dd>
        <dt>Region</dt>
        <dd>us-east-1</dd>
        <dt>Owner</dt>
        <dd>Payments on-call</dd>
        <dt>Started</dt>
        <dd>14:02 UTC</dd>
      </dl>
      <Collapsible trigger="Show stack trace">
        <pre className={styles.code}>{STACK_TRACE}</pre>
      </Collapsible>
    </div>
  );

  const timeline = (
    <ol className={styles.timeline}>
      {TIMELINE.map((entry) => (
        <li key={entry.time} className={styles.timelineItem}>
          <span className={styles.time}>{entry.time}</span>
          <span className={styles.text}>{entry.text}</span>
        </li>
      ))}
      {status !== 'Investigating' && (
        <li className={styles.timelineItem}>
          <span className={styles.time}>Now</span>
          <span className={styles.text}>Status changed to {status}.</span>
        </li>
      )}
    </ol>
  );

  const payload = <pre className={styles.code}>{PAYLOAD}</pre>;

  return (
    <div className={styles.page}>
      <div className={styles.summary}>
        <div className={styles.summaryInfo}>
          <ShieldIcon />
          <span className={styles.summaryTitle}>INC-2041 Checkout timeouts</span>
          <Badge tone={statusTone}>{status}</Badge>
        </div>
        <Drawer
          open={open}
          onOpenChange={setOpen}
          side="end"
          title="INC-2041: Checkout timeouts"
          description="Payment gateway latency affecting checkout-api."
          trigger="Inspect incident"
          triggerVariant="secondary"
          triggerSize="sm"
        >
          <div className={styles.drawerBody}>
            <div className={styles.badges}>
              <Badge tone="danger">Severity 1</Badge>
              <Badge tone={statusTone}>{status}</Badge>
            </div>
            <Tabs
              defaultValue="overview"
              items={[
                { value: 'overview', label: 'Overview', content: overview },
                { value: 'timeline', label: 'Timeline', content: timeline },
                { value: 'payload', label: 'Payload', content: payload },
              ]}
            />
            <Separator />
            <div className={styles.footer}>
              <Button variant="secondary" onClick={escalate} disabled={resolved || status === 'Escalated'}>
                Escalate
              </Button>
              <Button variant="primary" onClick={resolve} disabled={resolved}>
                Mark Resolved
              </Button>
            </div>
          </div>
        </Drawer>
      </div>
    </div>
  );
}
