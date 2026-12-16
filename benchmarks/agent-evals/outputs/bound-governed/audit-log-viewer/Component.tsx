import { useMemo, useState } from 'react';
import { Avatar, Breadcrumbs, Input, Popover, Table } from '@bound/ui';
import styles from './Component.module.css';

interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  ip: string;
  requestId: string;
}

const EVENTS: readonly AuditEvent[] = [
  { id: 'e1', timestamp: '2026-12-15 09:42:17 UTC', actor: 'Priya Natarajan', action: 'Rotated API key', target: 'prod-payments-key', ip: '203.0.113.24', requestId: 'req_8f2a91c4' },
  { id: 'e2', timestamp: '2026-12-15 08:15:03 UTC', actor: 'Marcus Webb', action: 'Updated role', target: 'dana.ortiz@example.com', ip: '198.51.100.77', requestId: 'req_3b7d05e1' },
  { id: 'e3', timestamp: '2026-12-14 22:58:41 UTC', actor: 'Elena Kowalski', action: 'Disabled SSO enforcement', target: 'Organization policy', ip: '192.0.2.108', requestId: 'req_c41e6a90' },
  { id: 'e4', timestamp: '2026-12-14 17:20:09 UTC', actor: 'Marcus Webb', action: 'Exported audit data', target: 'Q4 security report', ip: '198.51.100.77', requestId: 'req_72d9b3f8' },
  { id: 'e5', timestamp: '2026-12-14 11:03:55 UTC', actor: 'Jordan Avery', action: 'Revoked session', target: 'Session 4821 (Berlin)', ip: '203.0.113.190', requestId: 'req_1a6c4e27' },
];

const TRAIL = [
  { label: 'Organization', href: '#organization' },
  { label: 'Security', href: '#security' },
  { label: 'Audit Log' },
];

export default function Component() {
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? EVENTS.filter((e) => e.actor.toLowerCase().includes(q)) : EVENTS;
  }, [query]);

  return (
    <main className={styles.page}>
      <Breadcrumbs items={TRAIL} />
      <header className={styles.header}>
        <h1 className={styles.title}>Audit Trail</h1>
        <p className={styles.lead}>Review security events across your organization, newest first.</p>
      </header>

      <div className={styles.search}>
        <Input
          label="Actor search"
          type="search"
          value={query}
          onValueChange={setQuery}
          placeholder="Search by actor name"
        />
      </div>

      <Table caption="Security events">
        <thead>
          <tr>
            <th scope="col">Timestamp</th>
            <th scope="col">Actor</th>
            <th scope="col">Action</th>
            <th scope="col">Target</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5}>No events match “{query}”.</td>
            </tr>
          ) : (
            rows.map((e) => (
              <tr key={e.id}>
                <td className={styles.nowrap}>{e.timestamp}</td>
                <td>
                  <span className={styles.actor}>
                    <Avatar name={e.actor} size="sm" decorative />
                    <span className={styles.nowrap}>{e.actor}</span>
                  </span>
                </td>
                <td className={styles.nowrap}>{e.action}</td>
                <td className={styles.nowrap}>{e.target}</td>
                <td>
                  <Popover
                    title="Request metadata"
                    trigger="Details"
                    triggerVariant="ghost"
                    triggerSize="sm"
                  >
                    <dl className={styles.meta}>
                      <dt>IP address</dt>
                      <dd className={styles.mono}>{e.ip}</dd>
                      <dt>Request ID</dt>
                      <dd className={styles.mono}>{e.requestId}</dd>
                    </dl>
                  </Popover>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </main>
  );
}
