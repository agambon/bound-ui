import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Input, Menu, Skeleton, Table, ToggleGroup } from '@boundui/ui';
import styles from './patterns.module.css';

export type OrderStatus = 'paid' | 'pending' | 'failed';

export interface OrderRecord {
  readonly id: string;
  readonly customer: string;
  readonly total: string;
  readonly status: OrderStatus;
}

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
] as const;

const STATUS_TONE = {
  paid: 'success',
  pending: 'warning',
  failed: 'danger',
} as const;

const STATUS_LABEL: Readonly<Record<OrderStatus, string>> = {
  paid: 'Paid',
  pending: 'Pending',
  failed: 'Failed',
};

function MoreDotsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="3" cy="8" r="1.5" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="13" cy="8" r="1.5" />
    </svg>
  );
}

export interface FilterableTablePatternProps {
  readonly orders: readonly OrderRecord[];
  readonly loading?: boolean;
  readonly onInspect: (order: OrderRecord) => void;
  readonly onRefund: (order: OrderRecord) => void;
}

/** Golden pattern: searchable Table with Badge status pills, row Menu, loading Skeleton, and Card empty state. */
export function FilterableTablePattern({
  orders,
  loading = false,
  onInspect,
  onRefund,
}: FilterableTablePatternProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');

  const visibleOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (status !== 'all' && order.status !== status) return false;
      if (!needle) return true;
      return (
        order.customer.toLowerCase().includes(needle) || order.id.toLowerCase().includes(needle)
      );
    });
  }, [orders, query, status]);

  return (
    <div className={styles.group}>
      <div className={styles.toolbar}>
        <div className={styles.searchSlot}>
          <Input
            label="Search orders"
            labelHidden
            type="search"
            placeholder="Filter by customer or order ID"
            value={query}
            onValueChange={setQuery}
          />
        </div>
        <ToggleGroup
          label="Order status"
          size="sm"
          options={STATUS_FILTERS}
          value={status}
          onValueChange={setStatus}
        />
      </div>

      {loading ? (
        <div className={styles.stack} aria-busy="true">
          <Skeleton lines={4} label="Loading orders" />
        </div>
      ) : visibleOrders.length === 0 ? (
        <Card surface="subtle" padding="lg">
          <div className={styles.stack}>
            <Alert title="No matching orders" tone="info">
              Clear the active search or status filter to view all orders.
            </Alert>
            <div className={styles.actions}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setStatus('all');
                }}
              >
                Clear filters
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Table caption="Recent orders" stickyHeader>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Status</th>
              <th scope="col" className={styles.numericCell}>
                Total
              </th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleOrders.map((order) => (
              <tr key={order.id}>
                <td>{order.id}</td>
                <td>{order.customer}</td>
                <td>
                  <Badge tone={STATUS_TONE[order.status]}>{STATUS_LABEL[order.status]}</Badge>
                </td>
                <td className={styles.numericCell}>{order.total}</td>
                <td>
                  <Menu
                    trigger={<MoreDotsIcon />}
                    triggerIconOnly
                    triggerLabel={`Actions for order ${order.id}`}
                    triggerVariant="ghost"
                    triggerSize="sm"
                    align="end"
                    items={[
                      {
                        id: 'inspect',
                        label: 'View details',
                        onSelect: () => onInspect(order),
                      },
                      {
                        id: 'refund',
                        label: 'Issue refund',
                        tone: 'danger',
                        separatorBefore: true,
                        disabled: order.status !== 'paid',
                        onSelect: () => onRefund(order),
                      },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
