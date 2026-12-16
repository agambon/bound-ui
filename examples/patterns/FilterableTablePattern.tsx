import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Input,
  Menu,
  Skeleton,
  Table,
  ToggleGroup,
} from '@boundui/ui';
import styles from './patterns.module.css';

export type OrderStatus = 'paid' | 'pending' | 'failed';
export type SortField = 'id' | 'customer' | 'amountCents';
export type SortDirection = 'ascending' | 'descending';

export interface OrderRecord {
  readonly id: string;
  readonly customer: string;
  readonly total: string;
  readonly amountCents?: number;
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

function parseCents(order: OrderRecord): number {
  if (order.amountCents !== undefined) return order.amountCents;
  const digits = order.total.replace(/[^0-9.]/g, '');
  return Math.round(Number(digits || '0') * 100);
}

export interface FilterableTablePatternProps {
  readonly orders: readonly OrderRecord[];
  readonly loading?: boolean;
  readonly onInspect: (order: OrderRecord) => void;
  readonly onRefund: (order: OrderRecord) => void;
  readonly onBulkExport?: (selectedIds: readonly string[]) => void;
}

/**
 * Golden pattern: sortable, searchable Table with aria-sort column headers, select-all and
 * indeterminate checkboxes, Badge status pills, row Menu, Skeleton loading rows, and EmptyState
 * zero-results recovery. Keeps table state logic in app code (or TanStack Table) without coupling
 * a third-party table library into @boundui/ui.
 */
export function FilterableTablePattern({
  orders,
  loading = false,
  onInspect,
  onRefund,
  onBulkExport,
}: FilterableTablePatternProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [sortField, setSortField] = useState<SortField>('id');
  const [sortDir, setSortDir] = useState<SortDirection>('ascending');
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);

  const visibleOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = orders.filter((order) => {
      if (status !== 'all' && order.status !== status) return false;
      if (!needle) return true;
      return (
        order.customer.toLowerCase().includes(needle) || order.id.toLowerCase().includes(needle)
      );
    });
    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'amountCents') return (parseCents(a) - parseCents(b)) * factor;
      return a[sortField].localeCompare(b[sortField]) * factor;
    });
  }, [orders, query, sortDir, sortField, status]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'ascending' ? 'descending' : 'ascending'));
    } else {
      setSortField(field);
      setSortDir('ascending');
    }
  };

  const visibleIds = visibleOrders.map((order) => order.id);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const allSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someSelected = selectedVisibleCount > 0 && !allSelected;

  const toggleAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    } else {
      setSelectedIds(selectedIds.filter((id) => !visibleIds.includes(id)));
    }
  };

  const toggleRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)));
  };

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
        <div className={styles.actions}>
          {selectedIds.length > 0 && onBulkExport ? (
            <Button variant="secondary" size="sm" onClick={() => onBulkExport(selectedIds)}>
              {`Export selected (${selectedIds.length})`}
            </Button>
          ) : null}
          <ToggleGroup
            label="Order status"
            size="sm"
            options={STATUS_FILTERS}
            value={status}
            onValueChange={setStatus}
          />
        </div>
      </div>

      {loading ? (
        <div className={styles.stack} aria-busy="true">
          <Skeleton lines={4} label="Loading orders" />
        </div>
      ) : visibleOrders.length === 0 ? (
        <EmptyState
          title="No matching orders"
          description="Clear the active search or status filter to view all orders."
          action={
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
          }
        />
      ) : (
        <Table caption="Recent orders" stickyHeader>
          <thead>
            <tr>
              <th scope="col">
                <Checkbox
                  label="Select all visible orders"
                  labelHidden
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={toggleAll}
                />
              </th>
              <th scope="col" aria-sort={sortField === 'id' ? sortDir : 'none'}>
                <Button variant="ghost" size="sm" onClick={() => toggleSort('id')}>
                  Order
                </Button>
              </th>
              <th scope="col" aria-sort={sortField === 'customer' ? sortDir : 'none'}>
                <Button variant="ghost" size="sm" onClick={() => toggleSort('customer')}>
                  Customer
                </Button>
              </th>
              <th scope="col">Status</th>
              <th
                scope="col"
                className={styles.numericCell}
                aria-sort={sortField === 'amountCents' ? sortDir : 'none'}
              >
                <Button variant="ghost" size="sm" onClick={() => toggleSort('amountCents')}>
                  Total
                </Button>
              </th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleOrders.map((order) => {
              const checked = selectedIds.includes(order.id);
              return (
                <tr key={order.id}>
                  <td>
                    <Checkbox
                      label={`Select order ${order.id}`}
                      labelHidden
                      checked={checked}
                      onCheckedChange={(next) => toggleRow(order.id, next)}
                    />
                  </td>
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
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}
