import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import styles from "./Component.module.css";

type Status = "Paid" | "Pending" | "Overdue";
type StatusFilter = "All" | Status;

interface Invoice {
  id: string;
  vendor: string;
  issued: string;
  due: string;
  amount: number;
  status: Status;
}

const INVOICES: Invoice[] = [
  { id: "INV-2041", vendor: "Northwind Cloud", issued: "2026-10-02", due: "2026-11-01", amount: 12480.5, status: "Paid" },
  { id: "INV-2042", vendor: "Acme Logistics", issued: "2026-10-09", due: "2026-11-08", amount: 3920.0, status: "Overdue" },
  { id: "INV-2043", vendor: "Brightside Analytics", issued: "2026-11-01", due: "2026-12-01", amount: 8750.75, status: "Pending" },
  { id: "INV-2044", vendor: "Northwind Cloud", issued: "2026-11-03", due: "2026-12-03", amount: 12480.5, status: "Pending" },
  { id: "INV-2045", vendor: "Harbor Legal LLP", issued: "2026-11-12", due: "2026-12-12", amount: 5600.0, status: "Overdue" },
  { id: "INV-2046", vendor: "Acme Logistics", issued: "2026-11-20", due: "2026-12-20", amount: 1875.25, status: "Paid" },
];

const STATUS_OPTIONS: StatusFilter[] = ["All", "Paid", "Pending", "Overdue"];
const PAGE_SIZE = 4;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function StatusIcon({ status }: { status: Status }) {
  if (status === "Paid") {
    return (
      <svg className={styles.badgeIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5.2 8.2l2 2 3.6-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === "Pending") {
    return (
      <svg className={styles.badgeIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4.5V8l2.3 1.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className={styles.badgeIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M8 2.2l6.1 10.6H1.9L8 2.2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8 6.4v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="11.2" r="0.8" fill="currentColor" />
    </svg>
  );
}

export default function Component() {
  const uid = useId();
  const vendorInputId = `${uid}-vendor`;
  const listboxId = `${uid}-vendor-list`;
  const statusId = `${uid}-status`;
  const titleId = `${uid}-title`;

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [status, setStatus] = useState<StatusFilter>("All");
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const allVendors = useMemo(() => Array.from(new Set(INVOICES.map((i) => i.vendor))).sort(), []);

  const vendorOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || allVendors.some((v) => v.toLowerCase() === q)) return allVendors;
    return allVendors.filter((v) => v.toLowerCase().includes(q));
  }, [query, allVendors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INVOICES.filter(
      (inv) => (!q || inv.vendor.toLowerCase().includes(q)) && (status === "All" || inv.status === status),
    );
  }, [query, status]);

  const total = useMemo(() => filtered.reduce((sum, inv) => sum + inv.amount, 0), [filtered]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const showToast = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  };

  const chooseVendor = (vendor: string) => {
    setQuery(vendor);
    setOpen(false);
    setActiveIndex(-1);
    setPage(1);
  };

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
      } else {
        setActiveIndex((i) => (vendorOptions.length ? (i + 1) % vendorOptions.length : -1));
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(vendorOptions.length - 1);
      } else {
        setActiveIndex((i) => (vendorOptions.length ? (i <= 0 ? vendorOptions.length - 1 : i - 1) : -1));
      }
    } else if (e.key === "Enter") {
      if (open && activeIndex >= 0 && vendorOptions[activeIndex]) {
        e.preventDefault();
        chooseVendor(vendorOptions[activeIndex]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActiveIndex(-1);
      } else if (query) {
        setQuery("");
        setPage(1);
      }
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      setActiveIndex(vendorOptions.length - 1);
    }
  };

  const exportCsv = () => {
    const header = ["Invoice", "Vendor", "Issued", "Due", "Status", "Amount (USD)"];
    const lines = [
      header.join(","),
      ...filtered.map((i) =>
        [i.id, i.vendor, i.issued, i.due, i.status, i.amount.toFixed(2)].map(csvCell).join(","),
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "invoices.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} ${filtered.length === 1 ? "invoice" : "invoices"} to invoices.csv`);
  };

  const resetFilters = () => {
    setQuery("");
    setStatus("All");
    setPage(1);
    setOpen(false);
  };

  const activeId = open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;
  const rangeStart = filtered.length === 0 ? 0 : startIdx + 1;
  const rangeEnd = startIdx + pageRows.length;

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 id={titleId} className={styles.title}>Billing invoices</h2>
          <p className={styles.subtitle}>Review vendor invoices and export what you see.</p>
        </div>
        <button type="button" className={styles.secondaryButton} onClick={exportCsv} disabled={filtered.length === 0}>
          <svg className={styles.buttonIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M8 2v8M4.8 7.2L8 10.4l3.2-3.2M2.8 12.8h10.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Export CSV
        </button>
      </header>

      <div className={styles.filters}>
        <div className={styles.field}>
          <label htmlFor={vendorInputId} className={styles.label}>Vendor</label>
          <div
            className={styles.comboWrap}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setOpen(false);
                setActiveIndex(-1);
              }
            }}
          >
            <svg className={styles.searchIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              id={vendorInputId}
              className={styles.comboInput}
              type="text"
              role="combobox"
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-activedescendant={activeId}
              placeholder="Search vendors"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
                setActiveIndex(-1);
                setPage(1);
              }}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onKeyDown={onInputKeyDown}
            />
            {query && (
              <button
                type="button"
                className={styles.clearButton}
                aria-label="Clear vendor filter"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setActiveIndex(-1);
                  document.getElementById(vendorInputId)?.focus();
                }}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.buttonIcon}>
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            )}
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Vendors"
              className={styles.listbox}
              hidden={!open}
            >
              {vendorOptions.length === 0 ? (
                <li className={styles.noOptions} role="presentation">No matching vendors</li>
              ) : (
                vendorOptions.map((v, idx) => (
                  <li
                    key={v}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={v === query}
                    className={`${styles.option} ${idx === activeIndex ? styles.optionActive : ""}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => chooseVendor(v)}
                  >
                    {v}
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={statusId} className={styles.label}>Status</label>
          <select
            id={statusId}
            className={styles.select}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StatusFilter);
              setPage(1);
            }}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.summary} role="status" aria-live="polite">
        <span className={styles.summaryCount}>
          {filtered.length} {filtered.length === 1 ? "invoice" : "invoices"}
        </span>
        <span className={styles.summaryTotal}>
          <span className={styles.summaryLabel}>Filtered total</span>
          <strong className={styles.summaryValue}>{usd.format(total)}</strong>
        </span>
      </div>

      <div className={styles.tableScroll} role="region" aria-label="Invoice table" tabIndex={0}>
        <table className={styles.table}>
          <caption className={styles.srOnly}>
            Invoices, showing {rangeStart} to {rangeEnd} of {filtered.length}
          </caption>
          <thead>
            <tr>
              <th scope="col" className={styles.th}>Invoice</th>
              <th scope="col" className={styles.th}>Vendor</th>
              <th scope="col" className={styles.th}>Due</th>
              <th scope="col" className={styles.th}>Status</th>
              <th scope="col" className={`${styles.th} ${styles.num}`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={5} className={styles.empty}>
                  <p className={styles.emptyText}>No invoices match these filters.</p>
                  <button type="button" className={styles.linkButton} onClick={resetFilters}>
                    Reset filters
                  </button>
                </td>
              </tr>
            ) : (
              pageRows.map((inv) => (
                <tr key={inv.id} className={styles.row}>
                  <th scope="row" className={`${styles.td} ${styles.mono}`}>{inv.id}</th>
                  <td className={styles.td}>{inv.vendor}</td>
                  <td className={`${styles.td} ${styles.date}`}>{formatDate(inv.due)}</td>
                  <td className={styles.td}>
                    <span
                      className={`${styles.badge} ${
                        inv.status === "Paid"
                          ? styles.badgeSuccess
                          : inv.status === "Pending"
                            ? styles.badgeWarning
                            : styles.badgeDanger
                      }`}
                    >
                      <StatusIcon status={inv.status} />
                      {inv.status}
                    </span>
                  </td>
                  <td className={`${styles.td} ${styles.num} ${styles.amount}`}>{usd.format(inv.amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <nav className={styles.pagination} aria-label="Invoice pagination">
        <p className={styles.range}>
          {rangeStart}&ndash;{rangeEnd} of {filtered.length}
        </p>
        <div className={styles.pageControls}>
          <button
            type="button"
            className={styles.pageButton}
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label="Previous page"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.buttonIcon}>
              <path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              className={`${styles.pageButton} ${p === currentPage ? styles.pageButtonCurrent : ""}`}
              aria-label={`Page ${p}`}
              aria-current={p === currentPage ? "page" : undefined}
              onClick={() => setPage(p)}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            className={styles.pageButton}
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage >= pageCount}
            aria-label="Next page"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.buttonIcon}>
              <path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </nav>

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          <svg className={styles.badgeIcon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5.2 8.2l2 2 3.6-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{toast}</span>
          <button type="button" className={styles.toastClose} aria-label="Dismiss notification" onClick={() => setToast(null)}>
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.buttonIcon}>
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
