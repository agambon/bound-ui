import { useMemo, useState } from 'react';
import { Badge, Button, Card, Combobox, Pagination, Select, Table, useToast } from '@bound/ui';
import styles from './Component.module.css';

type Status = 'Paid' | 'Pending' | 'Overdue';

interface Invoice {
  id: string;
  vendor: string;
  issued: string;
  due: string;
  amount: number;
  status: Status;
}

const INVOICES: readonly Invoice[] = [
  { id: 'INV-1042', vendor: 'Acme Cloud Hosting', issued: '2026-10-02', due: '2026-11-01', amount: 4820.5, status: 'Paid' },
  { id: 'INV-1043', vendor: 'Northwind Design', issued: '2026-10-15', due: '2026-11-14', amount: 2150, status: 'Pending' },
  { id: 'INV-1044', vendor: 'Globex Legal', issued: '2026-09-18', due: '2026-10-18', amount: 7300.25, status: 'Overdue' },
  { id: 'INV-1045', vendor: 'Acme Cloud Hosting', issued: '2026-11-02', due: '2026-12-02', amount: 5012.8, status: 'Pending' },
  { id: 'INV-1046', vendor: 'Initech Software', issued: '2026-08-30', due: '2026-09-29', amount: 1299, status: 'Overdue' },
  { id: 'INV-1047', vendor: 'Northwind Design', issued: '2026-11-20', due: '2026-12-20', amount: 980.75, status: 'Paid' },
];

const VENDOR_OPTIONS = Array.from(new Set(INVOICES.map((i) => i.vendor)))
  .sort()
  .map((v) => ({ value: v, label: v }));

const STATUS_OPTIONS = [
  { value: 'All', label: 'All' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Overdue', label: 'Overdue' },
] as const;

const TONES = { Paid: 'success', Pending: 'warning', Overdue: 'danger' } as const;

const PAGE_SIZE = 4;

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function DownloadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [vendor, setVendor] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('All');
  const [page, setPage] = useState(1);

  const filtered = useMemo(
    () =>
      INVOICES.filter((i) => (vendor === null || i.vendor === vendor) && (status === 'All' || i.status === status)),
    [vendor, status],
  );

  const total = filtered.reduce((sum, i) => sum + i.amount, 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function exportCsv() {
    if (filtered.length === 0) {
      toast({ id: 'export', title: 'Nothing to export', description: 'Adjust the filters to include invoices.', tone: 'warning' });
      return;
    }
    const header = ['Invoice', 'Vendor', 'Issued', 'Due', 'Amount (USD)', 'Status'];
    const lines = filtered.map((i) => [i.id, i.vendor, i.issued, i.due, i.amount.toFixed(2), i.status].map(csvCell).join(','));
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'invoices.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast({
      id: 'export',
      title: 'CSV exported',
      description: `${filtered.length} ${filtered.length === 1 ? 'invoice' : 'invoices'} saved to invoices.csv.`,
      tone: 'success',
    });
  }

  return (
    <Card
      title="Billing invoice ledger"
      description="Search by vendor, filter by status, and export what you see."
      headingLevel={2}
      headerAction={
        <Button variant="secondary" onClick={exportCsv}>
          <span className={styles.buttonContent}>
            <DownloadIcon />
            Export CSV
          </span>
        </Button>
      }
    >
      <div className={styles.panel}>
        <div className={styles.filters}>
          <Combobox
            label="Vendor"
            options={VENDOR_OPTIONS}
            value={vendor}
            onValueChange={(v) => {
              setVendor(v);
              setPage(1);
            }}
            placeholder="Search vendors"
            emptyMessage="No vendors match. Try a shorter name."
          />
          <Select
            label="Status"
            options={STATUS_OPTIONS}
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
        </div>

        <div className={styles.summary} role="status" aria-live="polite">
          <span className={styles.summaryLabel}>
            {filtered.length} {filtered.length === 1 ? 'invoice' : 'invoices'} shown, filtered total
          </span>
          <strong className={styles.amount}>{usd.format(total)}</strong>
        </div>

        <Table caption="Invoices">
          <thead>
            <tr>
              <th scope="col">Invoice</th>
              <th scope="col">Vendor</th>
              <th scope="col">Due</th>
              <th scope="col" className={styles.numeric}>
                Amount
              </th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5}>No invoices match these filters. Clear the vendor or set Status to All.</td>
              </tr>
            ) : (
              rows.map((i) => (
                <tr key={i.id}>
                  <td>{i.id}</td>
                  <td>{i.vendor}</td>
                  <td className={styles.numeric}>{i.due}</td>
                  <td className={styles.numeric}>{usd.format(i.amount)}</td>
                  <td>
                    <Badge tone={TONES[i.status]}>{i.status}</Badge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>

        <div className={styles.pager}>
          <Pagination label="Invoice pages" page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </div>
    </Card>
  );
}
