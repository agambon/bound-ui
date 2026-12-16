import { useMemo, useState } from 'react';
import { Badge, Button, Card, Input, Menu, Table, ToggleGroup, useToast } from '@bound/ui';
import styles from './Component.module.css';

type Severity = 'critical' | 'warning' | 'resolved';
type Filter = 'all' | Severity;

interface Alert {
  id: string;
  service: string;
  message: string;
  latency: number;
  status: Severity;
  acknowledged: boolean;
  snoozed: boolean;
}

const INITIAL_ALERTS: readonly Alert[] = [
  { id: 'ALR-2041', service: 'checkout-api', message: 'p99 latency above SLO for 10 minutes', latency: 1840, status: 'critical', acknowledged: false, snoozed: false },
  { id: 'ALR-2042', service: 'auth-gateway', message: 'Token refresh error rate at 2.4%', latency: 612, status: 'warning', acknowledged: false, snoozed: false },
  { id: 'ALR-2043', service: 'search-index', message: 'Replica lag exceeding 30 seconds', latency: 934, status: 'warning', acknowledged: false, snoozed: false },
  { id: 'ALR-2044', service: 'payments-worker', message: 'Queue depth crossed 10,000 jobs', latency: 2310, status: 'critical', acknowledged: false, snoozed: false },
  { id: 'ALR-2045', service: 'media-cdn', message: 'Cache hit ratio recovered above 92%', latency: 148, status: 'resolved', acknowledged: true, snoozed: false },
];

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'critical', label: 'Critical' },
  { value: 'warning', label: 'Warning' },
  { value: 'resolved', label: 'Resolved' },
] as const;

const STATUS_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  warning: 'Warning',
  resolved: 'Resolved',
};

const STATUS_TONE: Record<Severity, 'danger' | 'warning' | 'success'> = {
  critical: 'danger',
  warning: 'warning',
  resolved: 'success',
};

function isFilter(value: string): value is Filter {
  return FILTERS.some((f) => f.value === value);
}

function MoreIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [alerts, setAlerts] = useState<readonly Alert[]>(INITIAL_ALERTS);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts.filter((a) => {
      if (filter !== 'all' && a.status !== filter) return false;
      if (!q) return true;
      return [a.id, a.service, a.message].some((field) => field.toLowerCase().includes(q));
    });
  }, [alerts, query, filter]);

  const update = (id: string, patch: Partial<Alert>) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const acknowledge = (alert: Alert) => {
    update(alert.id, { acknowledged: true });
    toast({ title: `${alert.id} acknowledged`, description: `${alert.service} is now owned by you.`, tone: 'success' });
  };

  const snooze = (alert: Alert) => {
    update(alert.id, { snoozed: true });
    toast({ title: `${alert.id} snoozed`, description: 'Notifications paused for 1 hour.' });
  };

  const inspect = (alert: Alert) => {
    toast({ title: `Inspecting ${alert.id}`, description: `${alert.service}: ${alert.message}` });
  };

  const clearFilters = () => {
    setQuery('');
    setFilter('all');
  };

  return (
    <main className={styles.page}>
      <Card
        title="Operations alert queue"
        description="Triage active alerts across production services."
        headingLevel={2}
        padding="md"
      >
        <div className={styles.stack}>
          <div className={styles.toolbar}>
            <div className={styles.search}>
              <Input
                label="Search alerts"
                labelHidden
                type="search"
                value={query}
                onValueChange={setQuery}
                placeholder="Search by ID, service, or message"
              />
            </div>
            <ToggleGroup
              label="Filter by severity"
              options={FILTERS}
              value={filter}
              onValueChange={(v) => {
                if (isFilter(v)) setFilter(v);
              }}
            />
          </div>

          {visible.length > 0 ? (
            <Table caption="Active alerts" stickyHeader>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Service</th>
                  <th scope="col">Message</th>
                  <th scope="col" className={styles.numeric}>
                    Latency (ms)
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className={styles.visuallyHidden}>Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((alert) => (
                  <tr key={alert.id}>
                    <td>{alert.id}</td>
                    <td>{alert.service}</td>
                    <td>{alert.message}</td>
                    <td className={styles.numeric}>{alert.latency.toLocaleString('en-US')}</td>
                    <td>
                      <div className={styles.statusCell}>
                        <Badge tone={STATUS_TONE[alert.status]}>{STATUS_LABEL[alert.status]}</Badge>
                        {alert.acknowledged && alert.status !== 'resolved' ? (
                          <Badge tone="info">Acked</Badge>
                        ) : null}
                        {alert.snoozed ? <Badge tone="neutral">Snoozed</Badge> : null}
                      </div>
                    </td>
                    <td>
                      <Menu
                        trigger={<MoreIcon />}
                        triggerIconOnly
                        triggerLabel={`Actions for ${alert.id}`}
                        triggerVariant="ghost"
                        triggerSize="sm"
                        align="end"
                        items={[
                          {
                            id: 'acknowledge',
                            label: 'Acknowledge',
                            disabled: alert.acknowledged,
                            onSelect: () => acknowledge(alert),
                          },
                          {
                            id: 'snooze',
                            label: 'Snooze',
                            disabled: alert.snoozed,
                            onSelect: () => snooze(alert),
                          },
                          { id: 'inspect', label: 'Inspect', onSelect: () => inspect(alert) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <Card surface="subtle" title="No alerts match" headingLevel={3}>
              <div className={styles.empty}>
                <EmptyIcon />
                <p className={styles.emptyText}>
                  Nothing matches the current search and severity filter. Try a different term or clear the filters.
                </p>
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            </Card>
          )}
        </div>
      </Card>
    </main>
  );
}
