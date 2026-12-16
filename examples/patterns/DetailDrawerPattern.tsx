import { Badge, Button, Collapsible, Drawer, Separator, Tabs, Tooltip } from '@boundui/ui';
import styles from './patterns.module.css';

export interface AccountSummary {
  readonly name: string;
  readonly domain: string;
  readonly plan: string;
  readonly seatsUsed: number;
  readonly seatLimit: number;
  readonly webhookUrl: string;
}

export interface DetailDrawerPatternProps {
  readonly account: AccountSummary;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onExportAudit: () => void;
}

/** Golden pattern: RTL-safe logical end Drawer holding Tabs, Badge, Separator, Collapsible, and Tooltip. */
export function DetailDrawerPattern({
  account,
  open,
  onOpenChange,
  onExportAudit,
}: DetailDrawerPatternProps) {
  const nearLimit = account.seatsUsed >= account.seatLimit;

  return (
    <Drawer
      side="end"
      title={account.name}
      description={account.domain}
      open={open}
      onOpenChange={onOpenChange}
      footer={{ cancelLabel: 'Close' }}
    >
      <div className={styles.group}>
        <div className={styles.actions}>
          <Badge tone={nearLimit ? 'warning' : 'success'}>
            {account.seatsUsed} of {account.seatLimit} seats
          </Badge>
          <Badge tone="neutral">{account.plan}</Badge>
        </div>

        <Tabs
          defaultValue="overview"
          items={[
            {
              value: 'overview',
              label: 'Overview',
              content: (
                <div className={styles.stack}>
                  <dl className={styles.metaList}>
                    <div>
                      <dt className={styles.metaTerm}>Primary domain</dt>
                      <dd className={styles.metaValue}>{account.domain}</dd>
                    </div>
                    <div>
                      <dt className={styles.metaTerm}>Plan tier</dt>
                      <dd className={styles.metaValue}>{account.plan}</dd>
                    </div>
                  </dl>
                  <Separator />
                  <Collapsible trigger="Webhook configuration">
                    <p className={styles.hint}>Endpoint: {account.webhookUrl}</p>
                  </Collapsible>
                </div>
              ),
            },
            {
              value: 'security',
              label: 'Security',
              content: (
                <div className={styles.stack}>
                  <p className={styles.hint}>
                    Export the last 30 days of sign-in and token-rotation events as CSV.
                  </p>
                  <div className={styles.actions}>
                    <Tooltip content="Downloads a timestamped CSV of workspace events">
                      <Button variant="secondary" size="sm" onClick={onExportAudit}>
                        Export audit log
                      </Button>
                    </Tooltip>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </div>
    </Drawer>
  );
}
