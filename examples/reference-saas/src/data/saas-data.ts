export type InvoiceStatus = 'paid' | 'pending' | 'failed';

export interface InvoiceRecord {
  readonly id: string;
  readonly customer: string;
  readonly plan: string;
  readonly amountCents: number;
  readonly issuedOn: string;
  readonly status: InvoiceStatus;
}

export const INITIAL_INVOICES: readonly InvoiceRecord[] = [
  {
    id: 'INV-2041',
    customer: 'Helios Robotics',
    plan: 'Enterprise Annual',
    amountCents: 1_840_000,
    issuedOn: '2026-06-02',
    status: 'paid',
  },
  {
    id: 'INV-2042',
    customer: 'Verve BioLabs',
    plan: 'Growth Monthly',
    amountCents: 420_000,
    issuedOn: '2026-06-05',
    status: 'pending',
  },
  {
    id: 'INV-2043',
    customer: 'Kestrel Freight',
    plan: 'Enterprise Annual',
    amountCents: 2_150_000,
    issuedOn: '2026-06-08',
    status: 'paid',
  },
  {
    id: 'INV-2044',
    customer: 'Marrow Energy',
    plan: 'Growth Monthly',
    amountCents: 380_000,
    issuedOn: '2026-06-11',
    status: 'failed',
  },
  {
    id: 'INV-2045',
    customer: 'Lumen Civic',
    plan: 'Scale Annual',
    amountCents: 960_000,
    issuedOn: '2026-06-14',
    status: 'paid',
  },
];

export const REVENUE_SEGMENTS = [
  { segment: 'Enterprise', amountK: 228, label: '$228k', series: 1 },
  { segment: 'Mid-market', amountK: 134, label: '$134k', series: 2 },
  { segment: 'Self-serve', amountK: 76, label: '$76k', series: 3 },
  { segment: 'Add-ons', amountK: 44, label: '$44k', series: 4 },
] as const;

export const REVIEWER_OPTIONS = [
  { value: 'finance', label: 'Finance Ops', description: 'Billing and invoice approvals' },
  { value: 'security', label: 'Security Review', description: 'SOC 2 and access checks' },
  { value: 'platform', label: 'Platform Eng', description: 'API and webhook schemas' },
  { value: 'legal', label: 'Legal Counsel', description: 'MSA and DPA compliance' },
] as const;

export const RECENT_ACTIVITY = [
  {
    id: 'act-1',
    title: 'Enterprise invoice INV-2043 settled',
    meta: 'Kestrel Freight · 18m ago',
    tone: 'success' as const,
    badge: 'Settled',
  },
  {
    id: 'act-2',
    title: 'Payment retry queued for INV-2044',
    meta: 'Marrow Energy · 2h ago',
    tone: 'danger' as const,
    badge: 'Retry',
  },
  {
    id: 'act-3',
    title: 'Quarterly SOC 2 packet uploaded',
    meta: 'Finance Ops · Yesterday',
    tone: 'info' as const,
    badge: 'Verified',
  },
] as const;

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(cents / 100);
}
