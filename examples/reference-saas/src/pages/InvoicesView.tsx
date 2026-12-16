import { useMemo, useState } from 'react';
import {
  AlertDialog,
  Badge,
  Button,
  Card,
  Checkbox,
  Drawer,
  EmptyState,
  Input,
  Menu,
  Skeleton,
  Switch,
  Table,
  ToggleGroup,
  useToast,
} from '@boundui/ui';
import {
  INITIAL_INVOICES,
  formatCurrency,
  type InvoiceRecord,
  type InvoiceStatus,
} from '../data/saas-data';
import styles from '../styles/app.module.css';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
] as const;

const STATUS_TONE: Readonly<Record<InvoiceStatus, 'success' | 'warning' | 'danger'>> = {
  paid: 'success',
  pending: 'warning',
  failed: 'danger',
};

const STATUS_LABEL: Readonly<Record<InvoiceStatus, string>> = {
  paid: 'Paid',
  pending: 'Pending',
  failed: 'Failed',
};

type SortCol = 'id' | 'customer' | 'amountCents';

export function InvoicesView() {
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<readonly InvoiceRecord[]>(INITIAL_INVOICES);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(false);
  const [sortCol, setSortCol] = useState<SortCol>('id');
  const [sortDir, setSortDir] = useState<'ascending' | 'descending'>('ascending');
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [inspecting, setInspecting] = useState<InvoiceRecord | null>(null);
  const [refundTarget, setRefundTarget] = useState<InvoiceRecord | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = invoices.filter((inv) => {
      if (status !== 'all' && inv.status !== status) return false;
      if (!needle) return true;
      return inv.customer.toLowerCase().includes(needle) || inv.id.toLowerCase().includes(needle);
    });
    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortCol === 'amountCents') return (a.amountCents - b.amountCents) * factor;
      return a[sortCol].localeCompare(b[sortCol]) * factor;
    });
  }, [invoices, query, sortCol, sortDir, status]);

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) setSortDir((d) => (d === 'ascending' ? 'descending' : 'ascending'));
    else {
      setSortCol(col);
      setSortDir('ascending');
    }
  };

  const visibleIds = visible.map((i) => i.id);
  const selectedCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const allSelected = visibleIds.length > 0 && selectedCount === visibleIds.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const confirmRefund = () => {
    if (!refundTarget) return;
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === refundTarget.id ? { ...inv, status: 'pending' } : inv)),
    );
    toast({
      title: `Refund queued for ${refundTarget.id}`,
      description: `${refundTarget.customer} will receive ${formatCurrency(refundTarget.amountCents)}.`,
      tone: 'success',
    });
    setRefundTarget(null);
  };

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeading}>
          <h1 className={styles.pageTitle}>Invoices</h1>
          <p className={styles.pageLead}>
            Filter customer invoices, export selected records, or issue refunds.
          </p>
        </div>
        <Switch label="Preview loading state" checked={loading} onCheckedChange={setLoading} />
      </header>

      <Card surface="elevated" padding="md">
        <div className={styles.stack}>
          <div className={styles.toolbar}>
            <div className={styles.searchSlot}>
              <Input
                label="Search invoices"
                labelHidden
                type="search"
                placeholder="Search customer or invoice ID"
                value={query}
                onValueChange={setQuery}
              />
            </div>
            <div className={styles.actions}>
              {selectedIds.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    toast({
                      title: `Exported ${selectedIds.length} invoice(s)`,
                      tone: 'info',
                    })
                  }
                >
                  {`Export selected (${selectedIds.length})`}
                </Button>
              ) : null}
              <ToggleGroup
                label="Status filter"
                size="sm"
                options={STATUS_OPTIONS}
                value={status}
                onValueChange={setStatus}
              />
            </div>
          </div>

          {loading ? (
            <div aria-busy="true">
              <Skeleton lines={4} label="Loading invoices" />
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              title="No invoices match your filters"
              description="Reset the search query or status filter to show all invoices."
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
            <Table caption="Workspace invoices" stickyHeader>
              <thead>
                <tr>
                  <th scope="col" className={styles.checkboxCol}>
                    <Checkbox
                      label="Select all visible invoices"
                      labelHidden
                      checked={allSelected}
                      indeterminate={someSelected}
                      onCheckedChange={(checked) =>
                        setSelectedIds(
                          checked
                            ? Array.from(new Set([...selectedIds, ...visibleIds]))
                            : selectedIds.filter((id) => !visibleIds.includes(id)),
                        )
                      }
                    />
                  </th>
                  <th scope="col" aria-sort={sortCol === 'id' ? sortDir : 'none'}>
                    <Button variant="ghost" size="sm" onClick={() => toggleSort('id')}>
                      {`Invoice${sortCol === 'id' ? (sortDir === 'ascending' ? ' ↑' : ' ↓') : ''}`}
                    </Button>
                  </th>
                  <th scope="col" aria-sort={sortCol === 'customer' ? sortDir : 'none'}>
                    <Button variant="ghost" size="sm" onClick={() => toggleSort('customer')}>
                      {`Customer${sortCol === 'customer' ? (sortDir === 'ascending' ? ' ↑' : ' ↓') : ''}`}
                    </Button>
                  </th>
                  <th scope="col">Status</th>
                  <th
                    scope="col"
                    className={styles.numericCell}
                    aria-sort={sortCol === 'amountCents' ? sortDir : 'none'}
                  >
                    <span className={styles.sortHeaderNumeric}>
                      <Button variant="ghost" size="sm" onClick={() => toggleSort('amountCents')}>
                        {`Amount${sortCol === 'amountCents' ? (sortDir === 'ascending' ? ' ↑' : ' ↓') : ''}`}
                      </Button>
                    </span>
                  </th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((inv) => (
                  <tr key={inv.id}>
                    <td className={styles.checkboxCol}>
                      <Checkbox
                        label={`Select invoice ${inv.id}`}
                        labelHidden
                        checked={selectedIds.includes(inv.id)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((prev) =>
                            checked ? [...prev, inv.id] : prev.filter((id) => id !== inv.id),
                          )
                        }
                      />
                    </td>
                    <td>{inv.id}</td>
                    <td>{inv.customer}</td>
                    <td>
                      <Badge tone={STATUS_TONE[inv.status]}>{STATUS_LABEL[inv.status]}</Badge>
                    </td>
                    <td className={styles.numericCell}>{formatCurrency(inv.amountCents)}</td>
                    <td>
                      <Menu
                        trigger="Manage"
                        triggerLabel={`Manage ${inv.id}`}
                        triggerVariant="secondary"
                        triggerSize="sm"
                        align="end"
                        items={[
                          {
                            id: 'view',
                            label: 'Inspect details',
                            onSelect: () => setInspecting(inv),
                          },
                          {
                            id: 'refund',
                            label: 'Issue refund',
                            tone: 'danger',
                            separatorBefore: true,
                            disabled: inv.status !== 'paid',
                            onSelect: () => setRefundTarget(inv),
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
      </Card>

      <Drawer
        open={inspecting !== null}
        onOpenChange={(open) => {
          if (!open) setInspecting(null);
        }}
        title={inspecting ? `Invoice ${inspecting.id}` : 'Invoice details'}
        description={inspecting?.customer}
      >
        {inspecting ? (
          <div className={styles.stack}>
            <p className={styles.activityTitle}>{inspecting.plan}</p>
            <p className={styles.activityMeta}>
              {`Issued ${inspecting.issuedOn} · ${formatCurrency(inspecting.amountCents)}`}
            </p>
            <Badge tone={STATUS_TONE[inspecting.status]}>{STATUS_LABEL[inspecting.status]}</Badge>
          </div>
        ) : null}
      </Drawer>

      <AlertDialog
        open={refundTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRefundTarget(null);
        }}
        title={refundTarget ? `Refund ${refundTarget.id}?` : 'Refund invoice?'}
        description={
          refundTarget
            ? `This queues a full ${formatCurrency(refundTarget.amountCents)} refund for ${refundTarget.customer}.`
            : 'This action queues a full refund.'
        }
        confirmLabel="Confirm refund"
        cancelLabel="Cancel"
        onConfirm={confirmRefund}
      />
    </div>
  );
}
